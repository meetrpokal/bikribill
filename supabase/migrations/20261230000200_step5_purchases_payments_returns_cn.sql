-- Migration 8: Step 5 — purchases, supplier returns, payments & transfers,
-- expenses, returns, credit notes, derived balance views, and atomic RPCs.

-- ---------------------------------------------------------------------------
-- 1. Purchases & supplier returns (Part A)
-- ---------------------------------------------------------------------------

ALTER TABLE public.purchases
  ADD COLUMN IF NOT EXISTS financial_year text,
  ADD COLUMN IF NOT EXISTS stock_location_id uuid,
  ADD COLUMN IF NOT EXISTS input_tax_credit text NOT NULL DEFAULT 'ask_ca'
    CHECK (input_tax_credit IN ('yes', 'no', 'ask_ca')),
  ADD COLUMN IF NOT EXISTS discount_paise bigint NOT NULL DEFAULT 0 CHECK (discount_paise >= 0),
  ADD COLUMN IF NOT EXISTS finalise_key text,
  ADD COLUMN IF NOT EXISTS cancelled_at timestamptz,
  ADD COLUMN IF NOT EXISTS cancelled_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS cancel_reason text;

UPDATE public.purchases
SET financial_year = private.financial_year_for_date(bill_date)
WHERE financial_year IS NULL;

ALTER TABLE public.purchases
  ALTER COLUMN financial_year SET NOT NULL;

-- Replace old supplier+bill_number uniqueness with supplier+FY+bill_number.
ALTER TABLE public.purchases
  DROP CONSTRAINT IF EXISTS purchases_business_id_supplier_id_bill_number_key;

CREATE UNIQUE INDEX IF NOT EXISTS purchases_supplier_fy_bill_uidx
  ON public.purchases (business_id, supplier_id, financial_year, bill_number)
  WHERE status <> 'cancelled';

CREATE UNIQUE INDEX IF NOT EXISTS purchases_finalise_key_uidx
  ON public.purchases (business_id, finalise_key)
  WHERE finalise_key IS NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'purchases_business_stock_location_fk') THEN
    ALTER TABLE public.purchases
      ADD CONSTRAINT purchases_business_stock_location_fk
      FOREIGN KEY (business_id, stock_location_id)
      REFERENCES public.stock_locations (business_id, id);
  END IF;
END;
$$;

ALTER TABLE public.purchase_items
  ADD COLUMN IF NOT EXISTS price_includes_gst boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS discount_bps integer NOT NULL DEFAULT 0
    CHECK (discount_bps >= 0 AND discount_bps <= 10000);

CREATE TABLE IF NOT EXISTS public.supplier_returns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  purchase_id uuid NOT NULL,
  supplier_id uuid NOT NULL,
  stock_location_id uuid NOT NULL,
  return_date date NOT NULL,
  reason text,
  status text NOT NULL DEFAULT 'final' CHECK (status IN ('final', 'cancelled')),
  taxable_paise bigint NOT NULL DEFAULT 0 CHECK (taxable_paise >= 0),
  cgst_paise bigint NOT NULL DEFAULT 0 CHECK (cgst_paise >= 0),
  sgst_paise bigint NOT NULL DEFAULT 0 CHECK (sgst_paise >= 0),
  igst_paise bigint NOT NULL DEFAULT 0 CHECK (igst_paise >= 0),
  round_off_paise bigint NOT NULL DEFAULT 0,
  total_paise bigint NOT NULL DEFAULT 0 CHECK (total_paise >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  FOREIGN KEY (business_id, purchase_id) REFERENCES public.purchases (business_id, id),
  FOREIGN KEY (business_id, supplier_id) REFERENCES public.suppliers (business_id, id),
  FOREIGN KEY (business_id, stock_location_id) REFERENCES public.stock_locations (business_id, id),
  UNIQUE (business_id, id)
);

CREATE TABLE IF NOT EXISTS public.supplier_return_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  supplier_return_id uuid NOT NULL,
  purchase_item_id uuid NOT NULL,
  variant_id uuid,
  quantity numeric(12,3) NOT NULL CHECK (quantity > 0),
  unit_price_paise bigint NOT NULL CHECK (unit_price_paise >= 0),
  tax_rate_bps integer NOT NULL CHECK (tax_rate_bps >= 0 AND tax_rate_bps <= 10000),
  taxable_paise bigint NOT NULL DEFAULT 0 CHECK (taxable_paise >= 0),
  cgst_paise bigint NOT NULL DEFAULT 0 CHECK (cgst_paise >= 0),
  sgst_paise bigint NOT NULL DEFAULT 0 CHECK (sgst_paise >= 0),
  igst_paise bigint NOT NULL DEFAULT 0 CHECK (igst_paise >= 0),
  line_total_paise bigint NOT NULL DEFAULT 0 CHECK (line_total_paise >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (business_id, supplier_return_id) REFERENCES public.supplier_returns (business_id, id) ON DELETE CASCADE,
  FOREIGN KEY (business_id, purchase_item_id) REFERENCES public.purchase_items (business_id, id),
  FOREIGN KEY (business_id, variant_id) REFERENCES public.product_variants (business_id, id),
  UNIQUE (business_id, id)
);

CREATE TRIGGER set_updated_at_supplier_returns BEFORE UPDATE ON public.supplier_returns FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();
CREATE TRIGGER set_updated_at_supplier_return_items BEFORE UPDATE ON public.supplier_return_items FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

-- ---------------------------------------------------------------------------
-- 2. Bank accounts (add wallet), payments immutability, transfers, expenses (Part B)
-- ---------------------------------------------------------------------------

ALTER TABLE public.bank_accounts DROP CONSTRAINT IF EXISTS bank_accounts_account_type_check;
ALTER TABLE public.bank_accounts
  ADD CONSTRAINT bank_accounts_account_type_check
  CHECK (account_type IN ('bank', 'cash', 'upi', 'wallet'));

ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'cancelled')),
  ADD COLUMN IF NOT EXISTS cancelled_at timestamptz,
  ADD COLUMN IF NOT EXISTS cancelled_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS cancel_reason text,
  ADD COLUMN IF NOT EXISTS idempotency_key text;

CREATE UNIQUE INDEX IF NOT EXISTS payments_idempotency_uidx
  ON public.payments (business_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

-- Payments cannot be edited or deleted; only cancelled with a reason by owner/admin.
CREATE OR REPLACE FUNCTION private.guard_payment_mutation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Payments cannot be deleted. Cancel the payment with a reason instead.';
  END IF;

  IF OLD.status = 'cancelled' THEN
    RAISE EXCEPTION 'Cancelled payments cannot be edited.';
  END IF;

  IF NEW.status <> 'cancelled' THEN
    RAISE EXCEPTION 'Saved payments cannot be edited. Cancel the payment and create a new one.';
  END IF;

  IF current_user IN ('authenticated', 'anon')
     AND NOT private.has_any_role(OLD.business_id, ARRAY['owner', 'admin']) THEN
    RAISE EXCEPTION 'Only owners or admins can cancel a payment.';
  END IF;

  IF NEW.cancel_reason IS NULL OR char_length(btrim(NEW.cancel_reason)) = 0 THEN
    RAISE EXCEPTION 'Please enter a reason for cancelling the payment.';
  END IF;

  IF (NEW.business_id IS DISTINCT FROM OLD.business_id)
     OR (NEW.bank_account_id IS DISTINCT FROM OLD.bank_account_id)
     OR (NEW.direction IS DISTINCT FROM OLD.direction)
     OR (NEW.party_type IS DISTINCT FROM OLD.party_type)
     OR (NEW.customer_id IS DISTINCT FROM OLD.customer_id)
     OR (NEW.supplier_id IS DISTINCT FROM OLD.supplier_id)
     OR (NEW.amount_paise IS DISTINCT FROM OLD.amount_paise)
     OR (NEW.payment_date IS DISTINCT FROM OLD.payment_date)
     OR (NEW.payment_mode IS DISTINCT FROM OLD.payment_mode) THEN
    RAISE EXCEPTION 'Only cancellation metadata may be updated when cancelling a payment.';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.guard_payment_mutation() FROM PUBLIC, anon;

DROP TRIGGER IF EXISTS trg_guard_payments ON public.payments;
CREATE TRIGGER trg_guard_payments
  BEFORE UPDATE OR DELETE ON public.payments
  FOR EACH ROW EXECUTE FUNCTION private.guard_payment_mutation();

-- Transfers between own accounts (never counted as income or expense).
CREATE TABLE IF NOT EXISTS public.account_transfers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  from_account_id uuid NOT NULL,
  to_account_id uuid NOT NULL,
  transfer_date date NOT NULL,
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  reference_no text,
  notes text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'cancelled')),
  cancelled_at timestamptz,
  cancelled_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  cancel_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  FOREIGN KEY (business_id, from_account_id) REFERENCES public.bank_accounts (business_id, id),
  FOREIGN KEY (business_id, to_account_id) REFERENCES public.bank_accounts (business_id, id),
  CHECK (from_account_id <> to_account_id),
  UNIQUE (business_id, id)
);

CREATE TRIGGER set_updated_at_account_transfers BEFORE UPDATE ON public.account_transfers FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

ALTER TABLE public.expenses
  ADD COLUMN IF NOT EXISTS payment_method text DEFAULT 'cash'
    CHECK (payment_method IN ('cash', 'upi', 'bank', 'card', 'cheque', 'other')),
  ADD COLUMN IF NOT EXISTS cancelled_at timestamptz,
  ADD COLUMN IF NOT EXISTS cancelled_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS cancel_reason text;

-- Update payment allocation trigger: check payment amount AND prevent over-allocating an invoice/purchase concurrently.
CREATE OR REPLACE FUNCTION private.guard_payment_allocation_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_payment_amount bigint;
  v_payment_status text;
  v_existing_total bigint;
  v_bill_total bigint;
  v_bill_credits bigint := 0;
  v_bill_other_alloc bigint := 0;
BEGIN
  SELECT p.amount_paise, p.status INTO v_payment_amount, v_payment_status
  FROM public.payments p
  WHERE p.business_id = NEW.business_id
    AND p.id = NEW.payment_id
  FOR UPDATE;

  IF v_payment_amount IS NULL THEN
    RAISE EXCEPTION 'Payment not found for allocation.';
  END IF;
  IF v_payment_status = 'cancelled' THEN
    RAISE EXCEPTION 'Cannot allocate a cancelled payment.';
  END IF;

  SELECT COALESCE(SUM(pa.amount_paise), 0) INTO v_existing_total
  FROM public.payment_allocations pa
  JOIN public.payments p ON p.business_id = pa.business_id AND p.id = pa.payment_id
  WHERE pa.business_id = NEW.business_id
    AND pa.payment_id = NEW.payment_id
    AND p.status = 'active'
    AND pa.id <> NEW.id;

  IF (v_existing_total + NEW.amount_paise) > v_payment_amount THEN
    RAISE EXCEPTION 'Total allocated paise (%) exceeds payment amount (%).',
      (v_existing_total + NEW.amount_paise), v_payment_amount;
  END IF;

  -- Also lock and guard invoice balance so two concurrent payments cannot overpay an invoice.
  IF NEW.invoice_id IS NOT NULL THEN
    SELECT i.total_paise INTO v_bill_total
    FROM public.invoices i
    WHERE i.business_id = NEW.business_id AND i.id = NEW.invoice_id
    FOR UPDATE;

    SELECT COALESCE(SUM(cn.total_paise), 0) INTO v_bill_credits
    FROM public.credit_notes cn
    WHERE cn.business_id = NEW.business_id AND cn.invoice_id = NEW.invoice_id AND cn.status = 'final';

    SELECT COALESCE(SUM(pa.amount_paise), 0) INTO v_bill_other_alloc
    FROM public.payment_allocations pa
    JOIN public.payments p ON p.business_id = pa.business_id AND p.id = pa.payment_id
    WHERE pa.business_id = NEW.business_id
      AND pa.invoice_id = NEW.invoice_id
      AND p.status = 'active'
      AND pa.id <> NEW.id;

    IF (v_bill_other_alloc + NEW.amount_paise) > GREATEST(v_bill_total - v_bill_credits, 0) THEN
      RAISE EXCEPTION 'Allocation (%) exceeds remaining invoice amount due (%).',
        NEW.amount_paise, GREATEST(v_bill_total - v_bill_credits - v_bill_other_alloc, 0);
    END IF;
  END IF;

  IF NEW.purchase_id IS NOT NULL THEN
    SELECT pr.total_paise INTO v_bill_total
    FROM public.purchases pr
    WHERE pr.business_id = NEW.business_id AND pr.id = NEW.purchase_id
    FOR UPDATE;

    SELECT COALESCE(SUM(sr.total_paise), 0) INTO v_bill_credits
    FROM public.supplier_returns sr
    WHERE sr.business_id = NEW.business_id AND sr.purchase_id = NEW.purchase_id AND sr.status = 'final';

    SELECT COALESCE(SUM(pa.amount_paise), 0) INTO v_bill_other_alloc
    FROM public.payment_allocations pa
    JOIN public.payments p ON p.business_id = pa.business_id AND p.id = pa.payment_id
    WHERE pa.business_id = NEW.business_id
      AND pa.purchase_id = NEW.purchase_id
      AND p.status = 'active'
      AND pa.id <> NEW.id;

    IF (v_bill_other_alloc + NEW.amount_paise) > GREATEST(v_bill_total - v_bill_credits, 0) THEN
      RAISE EXCEPTION 'Allocation (%) exceeds remaining purchase amount due (%).',
        NEW.amount_paise, GREATEST(v_bill_total - v_bill_credits - v_bill_other_alloc, 0);
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------------
-- 3. Credit note series & return/CN enhancements (Part C)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.credit_note_series (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  gst_registration_id uuid NOT NULL,
  financial_year text NOT NULL CHECK (financial_year ~ '^[0-9]{2}-[0-9]{2}$'),
  prefix text NOT NULL DEFAULT 'CN' CHECK (char_length(btrim(prefix)) BETWEEN 1 AND 6),
  separator text NOT NULL DEFAULT '/' CHECK (separator IN ('/', '-', '')),
  next_number integer NOT NULL DEFAULT 1 CHECK (next_number >= 1),
  padding integer NOT NULL DEFAULT 4 CHECK (padding BETWEEN 1 AND 8),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  FOREIGN KEY (business_id, gst_registration_id) REFERENCES public.gst_registrations (business_id, id),
  UNIQUE (business_id, gst_registration_id, financial_year),
  UNIQUE (business_id, id)
);

CREATE TRIGGER set_updated_at_credit_note_series BEFORE UPDATE ON public.credit_note_series FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

ALTER TABLE public.credit_notes
  ADD COLUMN IF NOT EXISTS return_id uuid,
  ADD COLUMN IF NOT EXISTS settlement_mode text NOT NULL DEFAULT 'reduce_due'
    CHECK (settlement_mode IN ('reduce_due', 'refund', 'customer_credit')),
  ADD COLUMN IF NOT EXISTS prior_fy_warning boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS finalise_key text;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'credit_notes_business_return_fk') THEN
    ALTER TABLE public.credit_notes
      ADD CONSTRAINT credit_notes_business_return_fk
      FOREIGN KEY (business_id, return_id)
      REFERENCES public.returns (business_id, id);
  END IF;
END;
$$;

CREATE UNIQUE INDEX IF NOT EXISTS credit_notes_return_uidx
  ON public.credit_notes (business_id, return_id)
  WHERE return_id IS NOT NULL AND status <> 'cancelled';

CREATE UNIQUE INDEX IF NOT EXISTS credit_notes_finalise_key_uidx
  ON public.credit_notes (business_id, finalise_key)
  WHERE finalise_key IS NOT NULL;

ALTER TABLE public.return_items
  ADD COLUMN IF NOT EXISTS invoice_item_id uuid;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'return_items_business_invoice_item_fk') THEN
    ALTER TABLE public.return_items
      ADD CONSTRAINT return_items_business_invoice_item_fk
      FOREIGN KEY (business_id, invoice_item_id)
      REFERENCES public.invoice_items (business_id, id);
  END IF;
END;
$$;

-- ---------------------------------------------------------------------------
-- 4. Derived balance views (security_invoker = true — never editable!)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE VIEW public.account_balances
WITH (security_invoker = true)
AS
SELECT
  ba.id AS account_id,
  ba.business_id,
  ba.account_name,
  ba.account_type,
  ba.bank_name,
  ba.account_number,
  ba.ifsc_code,
  ba.upi_id,
  ba.is_default,
  ba.is_active,
  ba.opening_balance_paise,
  (
    ba.opening_balance_paise
    + COALESCE((SELECT SUM(p.amount_paise) FROM public.payments p WHERE p.business_id = ba.business_id AND p.bank_account_id = ba.id AND p.status = 'active' AND p.direction = 'in'), 0)
    - COALESCE((SELECT SUM(p.amount_paise) FROM public.payments p WHERE p.business_id = ba.business_id AND p.bank_account_id = ba.id AND p.status = 'active' AND p.direction = 'out'), 0)
    - COALESCE((SELECT SUM(e.total_paise) FROM public.expenses e WHERE e.business_id = ba.business_id AND e.bank_account_id = ba.id AND e.status = 'paid'), 0)
    + COALESCE((SELECT SUM(t.amount_paise) FROM public.account_transfers t WHERE t.business_id = ba.business_id AND t.to_account_id = ba.id AND t.status = 'active'), 0)
    - COALESCE((SELECT SUM(t.amount_paise) FROM public.account_transfers t WHERE t.business_id = ba.business_id AND t.from_account_id = ba.id AND t.status = 'active'), 0)
  )::bigint AS balance_paise
FROM public.bank_accounts ba;

CREATE OR REPLACE VIEW public.invoice_balances
WITH (security_invoker = true)
AS
SELECT
  i.id AS invoice_id,
  i.business_id,
  i.total_paise,
  COALESCE((
    SELECT SUM(pa.amount_paise)
    FROM public.payment_allocations pa
    JOIN public.payments p ON p.business_id = pa.business_id AND p.id = pa.payment_id
    WHERE pa.business_id = i.business_id AND pa.invoice_id = i.id AND p.status = 'active'
  ), 0)::bigint AS paid_paise,
  COALESCE((
    SELECT SUM(cn.total_paise)
    FROM public.credit_notes cn
    WHERE cn.business_id = i.business_id AND cn.invoice_id = i.id AND cn.status = 'final'
  ), 0)::bigint AS credited_paise,
  GREATEST(
    i.total_paise
    - COALESCE((
      SELECT SUM(pa.amount_paise)
      FROM public.payment_allocations pa
      JOIN public.payments p ON p.business_id = pa.business_id AND p.id = pa.payment_id
      WHERE pa.business_id = i.business_id AND pa.invoice_id = i.id AND p.status = 'active'
    ), 0)
    - COALESCE((
      SELECT SUM(cn.total_paise)
      FROM public.credit_notes cn
      WHERE cn.business_id = i.business_id AND cn.invoice_id = i.id AND cn.status = 'final'
    ), 0),
    0
  )::bigint AS due_paise
FROM public.invoices i;

CREATE OR REPLACE VIEW public.purchase_balances
WITH (security_invoker = true)
AS
SELECT
  pr.id AS purchase_id,
  pr.business_id,
  pr.total_paise,
  COALESCE((
    SELECT SUM(pa.amount_paise)
    FROM public.payment_allocations pa
    JOIN public.payments p ON p.business_id = pa.business_id AND p.id = pa.payment_id
    WHERE pa.business_id = pr.business_id AND pa.purchase_id = pr.id AND p.status = 'active'
  ), 0)::bigint AS paid_paise,
  COALESCE((
    SELECT SUM(sr.total_paise)
    FROM public.supplier_returns sr
    WHERE sr.business_id = pr.business_id AND sr.purchase_id = pr.id AND sr.status = 'final'
  ), 0)::bigint AS returned_paise,
  GREATEST(
    pr.total_paise
    - COALESCE((
      SELECT SUM(pa.amount_paise)
      FROM public.payment_allocations pa
      JOIN public.payments p ON p.business_id = pa.business_id AND p.id = pa.payment_id
      WHERE pa.business_id = pr.business_id AND pa.purchase_id = pr.id AND p.status = 'active'
    ), 0)
    - COALESCE((
      SELECT SUM(sr.total_paise)
      FROM public.supplier_returns sr
      WHERE sr.business_id = pr.business_id AND sr.purchase_id = pr.id AND sr.status = 'final'
    ), 0),
    0
  )::bigint AS due_paise
FROM public.purchases pr;

-- ---------------------------------------------------------------------------
-- 5. Atomic RPCs: purchases, supplier returns, cancel invoice guard,
--    direct returns, credit notes
-- ---------------------------------------------------------------------------

-- 5a. Update cancel_invoice to block cancelling an invoice with active payment allocations.
CREATE OR REPLACE FUNCTION public.cancel_invoice(
  p_invoice_id uuid,
  p_reason text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_inv public.invoices%ROWTYPE;
  v_clean_reason text := btrim(COALESCE(p_reason, ''));
  v_mv record;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF char_length(v_clean_reason) = 0 THEN
    RAISE EXCEPTION 'Please enter a reason for cancelling this invoice.';
  END IF;

  SELECT * INTO v_inv
  FROM public.invoices i
  WHERE i.id = p_invoice_id
  FOR UPDATE;

  IF v_inv.id IS NULL THEN
    RAISE EXCEPTION 'Invoice not found.';
  END IF;

  IF NOT private.has_any_role(v_inv.business_id, ARRAY['owner', 'admin']) THEN
    RAISE EXCEPTION 'Only owners or admins can cancel an invoice.';
  END IF;

  IF v_inv.status = 'cancelled' THEN
    RETURN jsonb_build_object('id', v_inv.id, 'invoice_number', v_inv.invoice_number, 'status', 'cancelled', 'already_cancelled', true);
  END IF;

  IF v_inv.status <> 'final' THEN
    RAISE EXCEPTION 'Only final invoices can be cancelled.';
  END IF;

  -- Block if any active payment is allocated to this invoice.
  IF EXISTS (
    SELECT 1
    FROM public.payment_allocations pa
    JOIN public.payments p ON p.business_id = pa.business_id AND p.id = pa.payment_id
    WHERE pa.business_id = v_inv.business_id
      AND pa.invoice_id = v_inv.id
      AND p.status = 'active'
  ) THEN
    RAISE EXCEPTION 'This invoice has an active payment. Cancel or move the payment before cancelling the invoice.';
  END IF;

  UPDATE public.invoices
  SET status = 'cancelled',
      cancelled_at = now(),
      cancelled_by = v_uid,
      cancel_reason = v_clean_reason,
      updated_at = now()
  WHERE id = v_inv.id
    AND business_id = v_inv.business_id;

  FOR v_mv IN
    SELECT id, variant_id, location_id, condition, quantity
    FROM public.stock_movements sm
    WHERE sm.business_id = v_inv.business_id
      AND sm.reference_type = 'invoice'
      AND sm.reference_id = v_inv.id
      AND sm.movement_type = 'sale'
  LOOP
    INSERT INTO public.stock_movements (
      business_id, variant_id, location_id, movement_type, condition, quantity,
      reference_type, reference_id, reversal_of_id, notes, created_by
    ) VALUES (
      v_inv.business_id, v_mv.variant_id, v_mv.location_id, 'adjustment', v_mv.condition, -v_mv.quantity,
      'invoice_cancel', v_inv.id, v_mv.id, 'Cancelled invoice ' || v_inv.invoice_number || ': ' || v_clean_reason, v_uid
    );
  END LOOP;

  RETURN jsonb_build_object(
    'id', v_inv.id,
    'invoice_number', v_inv.invoice_number,
    'status', 'cancelled',
    'already_cancelled', false
  );
END;
$$;

-- 5b. Finalise purchase (idempotent, computes totals on server, adds stock in ONE tx).
CREATE OR REPLACE FUNCTION public.finalise_purchase(
  p_purchase_id uuid,
  p_finalise_key text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_pr public.purchases%ROWTYPE;
  v_sup public.suppliers%ROWTYPE;
  v_gst public.gst_registrations%ROWTYPE;
  v_is_same_state boolean;
  v_clean_key text := NULLIF(btrim(COALESCE(p_finalise_key, '')), '');
  v_item record;
  v_rate_bps integer;
  v_gross bigint;
  v_disc bigint;
  v_after bigint;
  v_taxable bigint;
  v_cgst bigint;
  v_sgst bigint;
  v_igst bigint;
  v_line_total bigint;
  v_sum_disc bigint := 0;
  v_sum_taxable bigint := 0;
  v_sum_cgst bigint := 0;
  v_sum_sgst bigint := 0;
  v_sum_igst bigint := 0;
  v_subtotal bigint;
  v_grand bigint;
  v_round bigint;
  v_cnt integer := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  SELECT * INTO v_pr FROM public.purchases WHERE id = p_purchase_id FOR UPDATE;
  IF v_pr.id IS NULL THEN
    RAISE EXCEPTION 'Purchase not found.';
  END IF;

  IF NOT private.has_any_role(v_pr.business_id, ARRAY['owner', 'admin']) THEN
    RAISE EXCEPTION 'Only owners or admins can finalise purchases.';
  END IF;

  IF v_pr.status = 'final' THEN
    RETURN jsonb_build_object('id', v_pr.id, 'status', 'final', 'total_paise', v_pr.total_paise, 'already_final', true);
  END IF;
  IF v_pr.status = 'cancelled' THEN
    RAISE EXCEPTION 'Cancelled purchases cannot be finalised.';
  END IF;
  IF v_pr.stock_location_id IS NULL THEN
    RAISE EXCEPTION 'Please select a stock location before finalising.';
  END IF;

  SELECT count(*) INTO v_cnt FROM public.purchase_items WHERE business_id = v_pr.business_id AND purchase_id = v_pr.id;
  IF v_cnt = 0 THEN
    RAISE EXCEPTION 'Add at least one item before finalising.';
  END IF;

  SELECT * INTO v_sup FROM public.suppliers WHERE business_id = v_pr.business_id AND id = v_pr.supplier_id;
  SELECT * INTO v_gst FROM public.gst_registrations WHERE business_id = v_pr.business_id AND id = v_pr.gst_registration_id;
  IF v_gst.id IS NULL THEN
    SELECT * INTO v_gst FROM public.gst_registrations WHERE business_id = v_pr.business_id AND is_active = true ORDER BY is_default DESC LIMIT 1;
  END IF;

  v_is_same_state := COALESCE(v_sup.state_code, v_gst.state_code) = COALESCE(v_gst.state_code, v_pr.place_of_supply_state_code);

  FOR v_item IN
    SELECT * FROM public.purchase_items WHERE business_id = v_pr.business_id AND purchase_id = v_pr.id ORDER BY created_at, id
  LOOP
    IF v_item.tax_rate_id IS NOT NULL THEN
      SELECT tr.rate_bps INTO v_rate_bps
      FROM public.tax_rates tr
      WHERE tr.id = v_item.tax_rate_id
        AND tr.effective_from <= v_pr.bill_date
        AND (tr.effective_to IS NULL OR tr.effective_to >= v_pr.bill_date);
      IF v_rate_bps IS NULL THEN
        RAISE EXCEPTION 'GST rate for "%" is not valid on bill date %.', v_item.product_name, v_pr.bill_date;
      END IF;
    ELSE
      v_rate_bps := COALESCE(v_item.tax_rate_bps, 0);
    END IF;

    v_gross := private.round_half_away(v_item.quantity * v_item.unit_price_paise::numeric, 1);
    IF v_item.discount_bps > 0 THEN
      v_disc := private.round_half_away(v_gross::numeric * v_item.discount_bps::numeric, 10000);
    ELSE
      v_disc := LEAST(v_item.discount_paise, v_gross);
    END IF;
    v_after := GREATEST(v_gross - v_disc, 0);

    IF v_item.price_includes_gst AND v_rate_bps > 0 THEN
      v_taxable := private.round_half_away(v_after::numeric * 10000, (10000 + v_rate_bps)::numeric);
      IF v_is_same_state THEN
        v_cgst := private.round_half_away((v_after - v_taxable)::numeric, 2);
        v_sgst := (v_after - v_taxable) - v_cgst;
        v_igst := 0;
      ELSE
        v_cgst := 0; v_sgst := 0; v_igst := v_after - v_taxable;
      END IF;
    ELSE
      v_taxable := v_after;
      IF v_is_same_state THEN
        v_cgst := private.round_half_away(v_taxable::numeric * v_rate_bps::numeric, 20000);
        v_sgst := v_cgst; v_igst := 0;
      ELSE
        v_cgst := 0; v_sgst := 0;
        v_igst := private.round_half_away(v_taxable::numeric * v_rate_bps::numeric, 10000);
      END IF;
    END IF;

    v_line_total := v_taxable + v_cgst + v_sgst + v_igst;

    UPDATE public.purchase_items
    SET tax_rate_bps = v_rate_bps,
        discount_paise = v_disc,
        taxable_paise = v_taxable,
        cgst_paise = v_cgst,
        sgst_paise = v_sgst,
        igst_paise = v_igst,
        cess_paise = 0,
        line_total_paise = v_line_total,
        updated_at = now()
    WHERE id = v_item.id AND business_id = v_pr.business_id;

    IF v_item.variant_id IS NOT NULL THEN
      INSERT INTO public.stock_movements (
        business_id, variant_id, location_id, movement_type, condition, quantity,
        unit_cost_paise, reference_type, reference_id, notes, created_by
      ) VALUES (
        v_pr.business_id, v_item.variant_id, v_pr.stock_location_id, 'purchase', 'sellable', v_item.quantity,
        v_item.unit_price_paise, 'purchase', v_pr.id, 'Purchase bill ' || v_pr.bill_number, v_uid
      );
    END IF;

    v_sum_disc := v_sum_disc + v_disc;
    v_sum_taxable := v_sum_taxable + v_taxable;
    v_sum_cgst := v_sum_cgst + v_cgst;
    v_sum_sgst := v_sum_sgst + v_sgst;
    v_sum_igst := v_sum_igst + v_igst;
  END LOOP;

  v_subtotal := v_sum_taxable + v_sum_cgst + v_sum_sgst + v_sum_igst;
  v_grand := private.round_half_away(v_subtotal::numeric, 100) * 100;
  v_round := v_grand - v_subtotal;

  UPDATE public.purchases
  SET status = 'final',
      gst_registration_id = v_gst.id,
      finalise_key = COALESCE(v_clean_key, finalise_key),
      discount_paise = v_sum_disc,
      taxable_paise = v_sum_taxable,
      cgst_paise = v_sum_cgst,
      sgst_paise = v_sum_sgst,
      igst_paise = v_sum_igst,
      round_off_paise = v_round,
      total_paise = v_grand,
      updated_at = now()
  WHERE id = v_pr.id AND business_id = v_pr.business_id;

  RETURN jsonb_build_object(
    'id', v_pr.id,
    'status', 'final',
    'taxable_paise', v_sum_taxable,
    'cgst_paise', v_sum_cgst,
    'sgst_paise', v_sum_sgst,
    'igst_paise', v_sum_igst,
    'round_off_paise', v_round,
    'total_paise', v_grand,
    'already_final', false
  );
END;
$$;

-- 5c. Cancel purchase (owner/admin only, reason required, blocks if purchased stock already sold).
CREATE OR REPLACE FUNCTION public.cancel_purchase(
  p_purchase_id uuid,
  p_reason text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_pr public.purchases%ROWTYPE;
  v_clean_reason text := btrim(COALESCE(p_reason, ''));
  v_mv record;
  v_avail numeric(12,3);
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required.'; END IF;
  IF char_length(v_clean_reason) = 0 THEN RAISE EXCEPTION 'Please enter a reason for cancelling this purchase.'; END IF;

  SELECT * INTO v_pr FROM public.purchases WHERE id = p_purchase_id FOR UPDATE;
  IF v_pr.id IS NULL THEN RAISE EXCEPTION 'Purchase not found.'; END IF;
  IF NOT private.has_any_role(v_pr.business_id, ARRAY['owner', 'admin']) THEN
    RAISE EXCEPTION 'Only owners or admins can cancel a purchase.';
  END IF;
  IF v_pr.status = 'cancelled' THEN
    RETURN jsonb_build_object('id', v_pr.id, 'status', 'cancelled', 'already_cancelled', true);
  END IF;
  IF v_pr.status <> 'final' THEN
    RAISE EXCEPTION 'Only final purchases can be cancelled.';
  END IF;

  -- Check if active payment exists
  IF EXISTS (
    SELECT 1 FROM public.payment_allocations pa
    JOIN public.payments p ON p.business_id = pa.business_id AND p.id = pa.payment_id
    WHERE pa.business_id = v_pr.business_id AND pa.purchase_id = v_pr.id AND p.status = 'active'
  ) THEN
    RAISE EXCEPTION 'This purchase has an active payment. Cancel the payment first.';
  END IF;

  -- Ensure purchased stock has not already been sold.
  FOR v_mv IN
    SELECT id, variant_id, location_id, condition, quantity
    FROM public.stock_movements
    WHERE business_id = v_pr.business_id AND reference_type = 'purchase' AND reference_id = v_pr.id AND movement_type = 'purchase'
    ORDER BY variant_id
  LOOP
    PERFORM 1 FROM public.product_variants WHERE business_id = v_pr.business_id AND id = v_mv.variant_id FOR UPDATE;
    SELECT COALESCE(SUM(sm.quantity), 0)::numeric(12,3) INTO v_avail
    FROM public.stock_movements sm
    WHERE sm.business_id = v_pr.business_id AND sm.variant_id = v_mv.variant_id AND sm.location_id = v_mv.location_id AND sm.condition = 'sellable';
    IF v_avail < v_mv.quantity THEN
      RAISE EXCEPTION 'Cannot cancel purchase: part of this stock has already been sold (available %, purchased %).', v_avail, v_mv.quantity;
    END IF;
  END LOOP;

  FOR v_mv IN
    SELECT id, variant_id, location_id, condition, quantity
    FROM public.stock_movements
    WHERE business_id = v_pr.business_id AND reference_type = 'purchase' AND reference_id = v_pr.id AND movement_type = 'purchase'
  LOOP
    INSERT INTO public.stock_movements (
      business_id, variant_id, location_id, movement_type, condition, quantity,
      reference_type, reference_id, reversal_of_id, notes, created_by
    ) VALUES (
      v_pr.business_id, v_mv.variant_id, v_mv.location_id, 'adjustment', v_mv.condition, -v_mv.quantity,
      'purchase_cancel', v_pr.id, v_mv.id, 'Cancelled purchase ' || v_pr.bill_number || ': ' || v_clean_reason, v_uid
    );
  END LOOP;

  UPDATE public.purchases
  SET status = 'cancelled', cancelled_at = now(), cancelled_by = v_uid, cancel_reason = v_clean_reason, updated_at = now()
  WHERE id = v_pr.id AND business_id = v_pr.business_id;

  RETURN jsonb_build_object('id', v_pr.id, 'status', 'cancelled', 'already_cancelled', false);
END;
$$;

-- 5d. Supplier return (reduces stock & reduces amount payable).
CREATE OR REPLACE FUNCTION public.create_supplier_return(
  p_purchase_id uuid,
  p_return_date date,
  p_reason text,
  p_items jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_pr public.purchases%ROWTYPE;
  v_sr_id uuid;
  v_entry jsonb;
  v_pi public.purchase_items%ROWTYPE;
  v_qty numeric(12,3);
  v_already numeric(12,3);
  v_avail numeric(12,3);
  v_taxable bigint;
  v_cgst bigint;
  v_sgst bigint;
  v_igst bigint;
  v_sum_taxable bigint := 0;
  v_sum_cgst bigint := 0;
  v_sum_sgst bigint := 0;
  v_sum_igst bigint := 0;
  v_subtotal bigint;
  v_grand bigint;
  v_round bigint;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required.'; END IF;
  SELECT * INTO v_pr FROM public.purchases WHERE id = p_purchase_id FOR UPDATE;
  IF v_pr.id IS NULL THEN RAISE EXCEPTION 'Purchase not found.'; END IF;
  IF NOT private.has_any_role(v_pr.business_id, ARRAY['owner', 'admin']) THEN
    RAISE EXCEPTION 'Only owners or admins can record supplier returns.';
  END IF;
  IF v_pr.status <> 'final' THEN RAISE EXCEPTION 'Only finalised purchases can be returned.'; END IF;

  INSERT INTO public.supplier_returns (business_id, purchase_id, supplier_id, stock_location_id, return_date, reason, created_by)
  VALUES (v_pr.business_id, v_pr.id, v_pr.supplier_id, v_pr.stock_location_id, p_return_date, NULLIF(btrim(COALESCE(p_reason, '')), ''), v_uid)
  RETURNING id INTO v_sr_id;

  FOR v_entry IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_qty := (v_entry ->> 'quantity')::numeric(12,3);
    IF v_qty IS NULL OR v_qty <= 0 THEN RAISE EXCEPTION 'Return quantity must be greater than zero.'; END IF;

    SELECT * INTO v_pi FROM public.purchase_items
    WHERE business_id = v_pr.business_id AND purchase_id = v_pr.id AND id = (v_entry ->> 'purchase_item_id')::uuid;
    IF v_pi.id IS NULL THEN RAISE EXCEPTION 'Purchase item not found.'; END IF;

    SELECT COALESCE(SUM(sri.quantity), 0)::numeric(12,3) INTO v_already
    FROM public.supplier_return_items sri
    JOIN public.supplier_returns sr ON sr.business_id = sri.business_id AND sr.id = sri.supplier_return_id
    WHERE sri.business_id = v_pr.business_id AND sri.purchase_item_id = v_pi.id AND sr.status = 'final';

    IF (v_already + v_qty) > v_pi.quantity THEN
      RAISE EXCEPTION 'Return quantity exceeds purchased quantity for "%".', v_pi.product_name;
    END IF;

    IF v_pi.variant_id IS NOT NULL THEN
      PERFORM 1 FROM public.product_variants WHERE business_id = v_pr.business_id AND id = v_pi.variant_id FOR UPDATE;
      SELECT COALESCE(SUM(sm.quantity), 0)::numeric(12,3) INTO v_avail
      FROM public.stock_movements sm
      WHERE sm.business_id = v_pr.business_id AND sm.variant_id = v_pi.variant_id AND sm.location_id = v_pr.stock_location_id AND sm.condition = 'sellable';
      IF v_avail < v_qty THEN
        RAISE EXCEPTION 'Not enough sellable stock to return "%".', v_pi.product_name;
      END IF;
      INSERT INTO public.stock_movements (
        business_id, variant_id, location_id, movement_type, condition, quantity,
        reference_type, reference_id, notes, created_by
      ) VALUES (
        v_pr.business_id, v_pi.variant_id, v_pr.stock_location_id, 'adjustment', 'sellable', -v_qty,
        'supplier_return', v_sr_id, 'Supplier return for bill ' || v_pr.bill_number, v_uid
      );
    END IF;

    v_taxable := private.round_half_away(v_pi.taxable_paise::numeric * v_qty::numeric, v_pi.quantity::numeric);
    v_cgst := private.round_half_away(v_pi.cgst_paise::numeric * v_qty::numeric, v_pi.quantity::numeric);
    v_sgst := private.round_half_away(v_pi.sgst_paise::numeric * v_qty::numeric, v_pi.quantity::numeric);
    v_igst := private.round_half_away(v_pi.igst_paise::numeric * v_qty::numeric, v_pi.quantity::numeric);

    INSERT INTO public.supplier_return_items (
      business_id, supplier_return_id, purchase_item_id, variant_id, quantity,
      unit_price_paise, tax_rate_bps, taxable_paise, cgst_paise, sgst_paise, igst_paise, line_total_paise
    ) VALUES (
      v_pr.business_id, v_sr_id, v_pi.id, v_pi.variant_id, v_qty,
      v_pi.unit_price_paise, v_pi.tax_rate_bps, v_taxable, v_cgst, v_sgst, v_igst, v_taxable + v_cgst + v_sgst + v_igst
    );

    v_sum_taxable := v_sum_taxable + v_taxable;
    v_sum_cgst := v_sum_cgst + v_cgst;
    v_sum_sgst := v_sum_sgst + v_sgst;
    v_sum_igst := v_sum_igst + v_igst;
  END LOOP;

  v_subtotal := v_sum_taxable + v_sum_cgst + v_sum_sgst + v_sum_igst;
  v_grand := private.round_half_away(v_subtotal::numeric, 100) * 100;
  v_round := v_grand - v_subtotal;

  UPDATE public.supplier_returns
  SET taxable_paise = v_sum_taxable, cgst_paise = v_sum_cgst, sgst_paise = v_sum_sgst,
      igst_paise = v_sum_igst, round_off_paise = v_round, total_paise = v_grand
  WHERE id = v_sr_id;

  RETURN v_sr_id;
END;
$$;

-- 5e. Direct invoice return (customer_return or rto, good -> sellable, damaged -> damaged).
-- Locks parent invoice row so two concurrent returns cannot exceed sold qty.
CREATE OR REPLACE FUNCTION public.create_direct_return(
  p_invoice_id uuid,
  p_return_type text,
  p_return_date date,
  p_items jsonb,
  p_notes text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_inv public.invoices%ROWTYPE;
  v_ret_id uuid;
  v_order_id uuid;
  v_entry jsonb;
  v_ii public.invoice_items%ROWTYPE;
  v_qty numeric(12,3);
  v_cond text;
  v_already numeric(12,3);
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required.'; END IF;
  IF p_return_type NOT IN ('customer_return', 'rto') THEN RAISE EXCEPTION 'Invalid return type.'; END IF;

  SELECT * INTO v_inv FROM public.invoices WHERE id = p_invoice_id FOR UPDATE;
  IF v_inv.id IS NULL THEN RAISE EXCEPTION 'Invoice not found.'; END IF;
  IF NOT private.has_any_role(v_inv.business_id, ARRAY['owner', 'admin', 'staff']) THEN
    RAISE EXCEPTION 'You do not have permission to record returns.';
  END IF;
  IF v_inv.status <> 'final' THEN
    RAISE EXCEPTION 'Returns can only be created from a finalised invoice.';
  END IF;

  -- Direct invoices may not have an orders row yet; create a minimal placeholder order if needed (returns.order_id is NOT NULL).
  v_order_id := v_inv.order_id;
  IF v_order_id IS NULL THEN
    INSERT INTO public.orders (
      business_id, platform_code, customer_id, platform_order_id, order_date, status, payment_mode, total_paise, created_by
    ) VALUES (
      v_inv.business_id, COALESCE(v_inv.platform_code, 'direct'), v_inv.customer_id,
      'DIR-' || v_inv.invoice_number, v_inv.invoice_date, 'delivered', 'unknown', v_inv.total_paise, v_uid
    )
    ON CONFLICT DO NOTHING
    RETURNING id INTO v_order_id;

    IF v_order_id IS NULL THEN
      SELECT o.id INTO v_order_id FROM public.orders o
      WHERE o.business_id = v_inv.business_id AND o.platform_order_id = 'DIR-' || v_inv.invoice_number LIMIT 1;
    END IF;
  END IF;

  INSERT INTO public.returns (
    business_id, order_id, invoice_id, return_type, return_date, received_date, status, notes, created_by
  ) VALUES (
    v_inv.business_id, v_order_id, v_inv.id, p_return_type, p_return_date, p_return_date, 'received',
    NULLIF(btrim(COALESCE(p_notes, '')), ''), v_uid
  )
  RETURNING id INTO v_ret_id;

  FOR v_entry IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_qty := (v_entry ->> 'quantity')::numeric(12,3);
    v_cond := lower(COALESCE(v_entry ->> 'condition', 'good'));
    IF v_qty IS NULL OR v_qty <= 0 THEN RAISE EXCEPTION 'Return quantity must be greater than zero.'; END IF;
    IF v_cond NOT IN ('good', 'damaged') THEN RAISE EXCEPTION 'Condition must be good or damaged.'; END IF;

    SELECT * INTO v_ii FROM public.invoice_items
    WHERE business_id = v_inv.business_id AND invoice_id = v_inv.id AND id = (v_entry ->> 'invoice_item_id')::uuid;
    IF v_ii.id IS NULL THEN RAISE EXCEPTION 'Invoice item not found.'; END IF;

    SELECT COALESCE(SUM(ri.quantity), 0)::numeric(12,3) INTO v_already
    FROM public.return_items ri
    JOIN public.returns r ON r.business_id = ri.business_id AND r.id = ri.return_id
    WHERE ri.business_id = v_inv.business_id
      AND ri.invoice_item_id = v_ii.id
      AND r.status <> 'cancelled';

    IF (v_already + v_qty) > v_ii.quantity THEN
      RAISE EXCEPTION 'Cannot return % of "%": sold %, already returned %.', v_qty, v_ii.product_name, v_ii.quantity, v_already;
    END IF;

    INSERT INTO public.return_items (
      business_id, return_id, invoice_item_id, variant_id, quantity, condition, reason
    ) VALUES (
      v_inv.business_id, v_ret_id, v_ii.id, v_ii.variant_id, v_qty, v_cond, NULLIF(btrim(COALESCE(v_entry ->> 'reason', '')), '')
    );

    IF v_ii.variant_id IS NOT NULL AND v_inv.stock_location_id IS NOT NULL THEN
      INSERT INTO public.stock_movements (
        business_id, variant_id, location_id, movement_type, condition, quantity,
        reference_type, reference_id, notes, created_by
      ) VALUES (
        v_inv.business_id,
        v_ii.variant_id,
        v_inv.stock_location_id,
        CASE WHEN v_cond = 'good' THEN 'good_return' ELSE 'damaged_return' END,
        CASE WHEN v_cond = 'good' THEN 'sellable' ELSE 'damaged' END,
        v_qty,
        'return',
        v_ret_id,
        'Return for invoice ' || v_inv.invoice_number,
        v_uid
      );
    END IF;
  END LOOP;

  RETURN v_ret_id;
END;
$$;

-- 5f. Issue credit note from return using ORIGINAL invoice price, discount, GST rate & tax type.
-- When all remaining items of an invoice are returned, adjusts round-off so total CNs = exact invoice total!
CREATE OR REPLACE FUNCTION public.issue_credit_note_from_return(
  p_return_id uuid,
  p_credit_note_date date,
  p_settlement_mode text DEFAULT 'reduce_due',
  p_finalise_key text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_ret public.returns%ROWTYPE;
  v_inv public.invoices%ROWTYPE;
  v_existing_cn public.credit_notes%ROWTYPE;
  v_fy text;
  v_prior_fy boolean;
  v_series_id uuid;
  v_prefix text;
  v_sep text;
  v_issued integer;
  v_pad integer;
  v_cn_number text;
  v_cn_id uuid;

  v_ri record;
  v_ii public.invoice_items%ROWTYPE;
  v_taxable bigint;
  v_cgst bigint;
  v_sgst bigint;
  v_igst bigint;
  v_sum_taxable bigint := 0;
  v_sum_cgst bigint := 0;
  v_sum_sgst bigint := 0;
  v_sum_igst bigint := 0;
  v_subtotal bigint;
  v_already_credited bigint := 0;
  v_remaining_allowed bigint;
  v_all_returned boolean;
  v_grand bigint;
  v_round bigint;
  v_clean_key text := NULLIF(btrim(COALESCE(p_finalise_key, '')), '');
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required.'; END IF;
  IF p_settlement_mode NOT IN ('reduce_due', 'refund', 'customer_credit') THEN
    RAISE EXCEPTION 'Invalid settlement mode.';
  END IF;

  SELECT * INTO v_ret FROM public.returns WHERE id = p_return_id FOR UPDATE;
  IF v_ret.id IS NULL THEN RAISE EXCEPTION 'Return not found.'; END IF;

  IF NOT private.has_any_role(v_ret.business_id, ARRAY['owner', 'admin', 'accountant']) THEN
    RAISE EXCEPTION 'Only owners, admins, or accountants can issue credit notes.';
  END IF;

  SELECT * INTO v_inv FROM public.invoices WHERE business_id = v_ret.business_id AND id = v_ret.invoice_id FOR UPDATE;
  IF v_inv.id IS NULL THEN RAISE EXCEPTION 'Original invoice not found.'; END IF;

  -- Idempotency check
  SELECT * INTO v_existing_cn FROM public.credit_notes
  WHERE business_id = v_ret.business_id AND return_id = v_ret.id AND status <> 'cancelled' LIMIT 1;
  IF v_existing_cn.id IS NOT NULL THEN
    RETURN jsonb_build_object(
      'id', v_existing_cn.id,
      'credit_note_number', v_existing_cn.credit_note_number,
      'total_paise', v_existing_cn.total_paise,
      'prior_fy_warning', v_existing_cn.prior_fy_warning,
      'already_issued', true
    );
  END IF;

  v_fy := private.financial_year_for_date(p_credit_note_date);
  v_prior_fy := (v_inv.financial_year <> v_fy);

  SELECT COALESCE(SUM(cn.total_paise), 0)::bigint INTO v_already_credited
  FROM public.credit_notes cn
  WHERE cn.business_id = v_inv.business_id AND cn.invoice_id = v_inv.id AND cn.status = 'final';

  v_remaining_allowed := GREATEST(v_inv.total_paise - v_already_credited, 0);

  -- Compute totals using ORIGINAL invoice item taxable & tax values proportionally.
  FOR v_ri IN
    SELECT ri.*, ii.quantity AS sold_qty, ii.taxable_paise AS ii_taxable,
           ii.cgst_paise AS ii_cgst, ii.sgst_paise AS ii_sgst, ii.igst_paise AS ii_igst,
           ii.product_name, ii.variant_label, ii.hsn_code, ii.unit, ii.tax_rate_id,
           ii.tax_rate_bps, ii.unit_price_paise
    FROM public.return_items ri
    JOIN public.invoice_items ii ON ii.business_id = ri.business_id AND ii.id = ri.invoice_item_id
    WHERE ri.business_id = v_ret.business_id AND ri.return_id = v_ret.id
  LOOP
    v_taxable := private.round_half_away(v_ri.ii_taxable::numeric * v_ri.quantity::numeric, v_ri.sold_qty::numeric);
    v_cgst := private.round_half_away(v_ri.ii_cgst::numeric * v_ri.quantity::numeric, v_ri.sold_qty::numeric);
    v_sgst := private.round_half_away(v_ri.ii_sgst::numeric * v_ri.quantity::numeric, v_ri.sold_qty::numeric);
    v_igst := private.round_half_away(v_ri.ii_igst::numeric * v_ri.quantity::numeric, v_ri.sold_qty::numeric);

    v_sum_taxable := v_sum_taxable + v_taxable;
    v_sum_cgst := v_sum_cgst + v_cgst;
    v_sum_sgst := v_sum_sgst + v_sgst;
    v_sum_igst := v_sum_igst + v_igst;
  END LOOP;

  -- Check if ALL sold items on the invoice are now credited (including this return).
  SELECT NOT EXISTS (
    SELECT 1
    FROM public.invoice_items ii
    WHERE ii.business_id = v_inv.business_id AND ii.invoice_id = v_inv.id
      AND ii.quantity > (
        COALESCE((
          SELECT SUM(cni.quantity)
          FROM public.credit_note_items cni
          JOIN public.credit_notes cn ON cn.business_id = cni.business_id AND cn.id = cni.credit_note_id
          WHERE cni.business_id = v_inv.business_id AND cni.invoice_item_id = ii.id AND cn.status = 'final'
        ), 0)
        + COALESCE((
          SELECT SUM(ri.quantity)
          FROM public.return_items ri
          WHERE ri.business_id = v_inv.business_id AND ri.return_id = v_ret.id AND ri.invoice_item_id = ii.id
        ), 0)
      )
  ) INTO v_all_returned;

  v_subtotal := v_sum_taxable + v_sum_cgst + v_sum_sgst + v_sum_igst;

  IF v_all_returned THEN
    -- Last partial return: adjust round-off so total credit notes match invoice total EXACTLY!
    v_grand := v_remaining_allowed;
  ELSE
    v_grand := LEAST(private.round_half_away(v_subtotal::numeric, 100) * 100, v_remaining_allowed);
  END IF;
  v_round := v_grand - v_subtotal;

  IF v_grand <= 0 THEN
    RAISE EXCEPTION 'This invoice has already been fully credited.';
  END IF;

  -- Ensure credit note series exists for (business_id, gst_registration_id, fy).
  SELECT id INTO v_series_id FROM public.credit_note_series
  WHERE business_id = v_inv.business_id AND gst_registration_id = v_inv.gst_registration_id AND financial_year = v_fy LIMIT 1;

  IF v_series_id IS NULL THEN
    INSERT INTO public.credit_note_series (business_id, gst_registration_id, financial_year, prefix, separator, next_number, padding, created_by)
    VALUES (v_inv.business_id, v_inv.gst_registration_id, v_fy, 'CN', '/', 1, 4, v_uid)
    ON CONFLICT (business_id, gst_registration_id, financial_year) DO NOTHING;

    SELECT id INTO v_series_id FROM public.credit_note_series
    WHERE business_id = v_inv.business_id AND gst_registration_id = v_inv.gst_registration_id AND financial_year = v_fy LIMIT 1;
  END IF;

  UPDATE public.credit_note_series
  SET next_number = next_number + 1, updated_at = now()
  WHERE id = v_series_id AND business_id = v_inv.business_id
  RETURNING prefix, separator, next_number - 1, padding INTO v_prefix, v_sep, v_issued, v_pad;

  v_cn_number := v_prefix || v_sep || v_fy || v_sep || lpad(v_issued::text, GREATEST(v_pad, char_length(v_issued::text)), '0');
  IF char_length(v_cn_number) > 16 THEN
    RAISE EXCEPTION 'Credit note number exceeds 16 characters: %', v_cn_number;
  END IF;

  INSERT INTO public.credit_notes (
    business_id, invoice_id, order_id, return_id, gst_registration_id, customer_id,
    source, status, credit_note_number, financial_year, credit_note_date, reason,
    place_of_supply_state_code, seller_snapshot, buyer_snapshot,
    taxable_paise, cgst_paise, sgst_paise, igst_paise, cess_paise, round_off_paise, total_paise,
    settlement_mode, prior_fy_warning, finalise_key, created_by
  ) VALUES (
    v_inv.business_id, v_inv.id, v_ret.order_id, v_ret.id, v_inv.gst_registration_id, v_inv.customer_id,
    'bikribill', 'draft', v_cn_number, v_fy, p_credit_note_date, v_ret.notes,
    v_inv.place_of_supply_state_code, v_inv.seller_snapshot, v_inv.buyer_snapshot,
    v_sum_taxable, v_sum_cgst, v_sum_sgst, v_sum_igst, 0, v_round, v_grand,
    p_settlement_mode, v_prior_fy, v_clean_key, v_uid
  )
  RETURNING id INTO v_cn_id;

  FOR v_ri IN
    SELECT ri.*, ii.quantity AS sold_qty, ii.taxable_paise AS ii_taxable,
           ii.cgst_paise AS ii_cgst, ii.sgst_paise AS ii_sgst, ii.igst_paise AS ii_igst,
           ii.product_name, ii.variant_label, ii.hsn_code, ii.unit, ii.tax_rate_id,
           ii.tax_rate_bps, ii.unit_price_paise
    FROM public.return_items ri
    JOIN public.invoice_items ii ON ii.business_id = ri.business_id AND ii.id = ri.invoice_item_id
    WHERE ri.business_id = v_ret.business_id AND ri.return_id = v_ret.id
  LOOP
    v_taxable := private.round_half_away(v_ri.ii_taxable::numeric * v_ri.quantity::numeric, v_ri.sold_qty::numeric);
    v_cgst := private.round_half_away(v_ri.ii_cgst::numeric * v_ri.quantity::numeric, v_ri.sold_qty::numeric);
    v_sgst := private.round_half_away(v_ri.ii_sgst::numeric * v_ri.quantity::numeric, v_ri.sold_qty::numeric);
    v_igst := private.round_half_away(v_ri.ii_igst::numeric * v_ri.quantity::numeric, v_ri.sold_qty::numeric);

    INSERT INTO public.credit_note_items (
      business_id, credit_note_id, invoice_item_id, variant_id,
      product_name, variant_label, hsn_code, unit, tax_rate_id, tax_rate_bps,
      quantity, unit_price_paise, taxable_paise, cgst_paise, sgst_paise, igst_paise, cess_paise, line_total_paise
    ) VALUES (
      v_inv.business_id, v_cn_id, v_ri.invoice_item_id, v_ri.variant_id,
      v_ri.product_name, v_ri.variant_label, v_ri.hsn_code, v_ri.unit, v_ri.tax_rate_id, v_ri.tax_rate_bps,
      v_ri.quantity, v_ri.unit_price_paise, v_taxable, v_cgst, v_sgst, v_igst, 0, v_taxable + v_cgst + v_sgst + v_igst
    );
  END LOOP;

  -- Lock credit note as final and link back to return.
  UPDATE public.credit_notes SET status = 'final' WHERE id = v_cn_id;
  UPDATE public.returns SET credit_note_id = v_cn_id, status = 'closed', updated_at = now() WHERE id = v_ret.id;

  RETURN jsonb_build_object(
    'id', v_cn_id,
    'credit_note_number', v_cn_number,
    'taxable_paise', v_sum_taxable,
    'cgst_paise', v_sum_cgst,
    'sgst_paise', v_sum_sgst,
    'igst_paise', v_sum_igst,
    'round_off_paise', v_round,
    'total_paise', v_grand,
    'prior_fy_warning', v_prior_fy,
    'already_issued', false
  );
END;
$$;

-- ---------------------------------------------------------------------------
-- 6. Grants, RLS, and audit triggers for new tables/views/functions
-- ---------------------------------------------------------------------------

REVOKE ALL ON public.supplier_returns, public.supplier_return_items, public.account_transfers, public.credit_note_series FROM anon;
REVOKE ALL ON public.account_balances, public.invoice_balances, public.purchase_balances FROM anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.supplier_returns,
  public.supplier_return_items,
  public.account_transfers,
  public.credit_note_series
TO authenticated;

GRANT SELECT ON TABLE
  public.account_balances,
  public.invoice_balances,
  public.purchase_balances
TO authenticated;

ALTER TABLE public.supplier_returns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.supplier_return_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.account_transfers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.credit_note_series ENABLE ROW LEVEL SECURITY;

CREATE POLICY supplier_returns_select ON public.supplier_returns FOR SELECT TO authenticated USING (private.has_any_role(business_id, ARRAY['owner', 'admin', 'accountant']));
CREATE POLICY supplier_returns_insert ON public.supplier_returns FOR INSERT TO authenticated WITH CHECK (private.has_any_role(business_id, ARRAY['owner', 'admin']));
CREATE POLICY supplier_returns_update ON public.supplier_returns FOR UPDATE TO authenticated USING (private.has_any_role(business_id, ARRAY['owner', 'admin'])) WITH CHECK (private.has_any_role(business_id, ARRAY['owner', 'admin']));

CREATE POLICY supplier_return_items_select ON public.supplier_return_items FOR SELECT TO authenticated USING (private.has_any_role(business_id, ARRAY['owner', 'admin', 'accountant']));
CREATE POLICY supplier_return_items_insert ON public.supplier_return_items FOR INSERT TO authenticated WITH CHECK (private.has_any_role(business_id, ARRAY['owner', 'admin']));

CREATE POLICY account_transfers_select ON public.account_transfers FOR SELECT TO authenticated USING (private.has_any_role(business_id, ARRAY['owner', 'admin', 'accountant']));
CREATE POLICY account_transfers_insert ON public.account_transfers FOR INSERT TO authenticated WITH CHECK (private.has_any_role(business_id, ARRAY['owner', 'admin', 'accountant']));
CREATE POLICY account_transfers_update ON public.account_transfers FOR UPDATE TO authenticated USING (private.has_any_role(business_id, ARRAY['owner', 'admin'])) WITH CHECK (private.has_any_role(business_id, ARRAY['owner', 'admin']));

CREATE POLICY cn_series_select ON public.credit_note_series FOR SELECT TO authenticated USING (private.is_member(business_id));
CREATE POLICY cn_series_manage ON public.credit_note_series FOR ALL TO authenticated USING (private.has_any_role(business_id, ARRAY['owner', 'admin'])) WITH CHECK (private.has_any_role(business_id, ARRAY['owner', 'admin']));

REVOKE ALL ON FUNCTION public.finalise_purchase(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.cancel_purchase(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.create_supplier_return(uuid, date, text, jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.create_direct_return(uuid, text, date, jsonb, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.issue_credit_note_from_return(uuid, date, text, text) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.finalise_purchase(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_purchase(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_supplier_return(uuid, date, text, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_direct_return(uuid, text, date, jsonb, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.issue_credit_note_from_return(uuid, date, text, text) TO authenticated;

CREATE TRIGGER audit_supplier_returns AFTER INSERT OR UPDATE OR DELETE ON public.supplier_returns FOR EACH ROW EXECUTE FUNCTION private.audit_row_change();
CREATE TRIGGER audit_account_transfers AFTER INSERT OR UPDATE OR DELETE ON public.account_transfers FOR EACH ROW EXECUTE FUNCTION private.audit_row_change();
