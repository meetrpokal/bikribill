-- Migration 9: Step 5 remediation — credit note refunds, atomic payment+allocation RPC,
-- atomic draft invoice/purchase replacement RPCs, and atomic CSV product import RPC.

-- ---------------------------------------------------------------------------
-- 1. Credit note refund linkage on payments + refund balance view
-- ---------------------------------------------------------------------------

ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS credit_note_id uuid;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'payments_business_credit_note_fk') THEN
    ALTER TABLE public.payments
      ADD CONSTRAINT payments_business_credit_note_fk
      FOREIGN KEY (business_id, credit_note_id)
      REFERENCES public.credit_notes (business_id, id);
  END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS payments_business_credit_note_idx
  ON public.payments (business_id, credit_note_id)
  WHERE credit_note_id IS NOT NULL;

-- Ensure credit_note_id cannot be mutated on cancellation either.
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
     OR (NEW.credit_note_id IS DISTINCT FROM OLD.credit_note_id)
     OR (NEW.amount_paise IS DISTINCT FROM OLD.amount_paise)
     OR (NEW.payment_date IS DISTINCT FROM OLD.payment_date)
     OR (NEW.payment_mode IS DISTINCT FROM OLD.payment_mode) THEN
    RAISE EXCEPTION 'Only cancellation metadata may be updated when cancelling a payment.';
  END IF;

  RETURN NEW;
END;
$$;

-- Derived refund balance view per credit note (security_invoker = true).
CREATE OR REPLACE VIEW public.credit_note_refund_balances
WITH (security_invoker = true)
AS
SELECT
  cn.id AS credit_note_id,
  cn.business_id,
  cn.invoice_id,
  cn.total_paise,
  cn.settlement_mode,
  cn.status,
  COALESCE((
    SELECT SUM(p.amount_paise)
    FROM public.payments p
    WHERE p.business_id = cn.business_id
      AND p.credit_note_id = cn.id
      AND p.direction = 'out'
      AND p.status = 'active'
  ), 0)::bigint AS refunded_paise,
  CASE
    WHEN cn.status <> 'final' OR cn.settlement_mode <> 'refund' THEN 0::bigint
    ELSE GREATEST(
      cn.total_paise - COALESCE((
        SELECT SUM(p.amount_paise)
        FROM public.payments p
        WHERE p.business_id = cn.business_id
          AND p.credit_note_id = cn.id
          AND p.direction = 'out'
          AND p.status = 'active'
      ), 0),
      0
    )::bigint
  END AS refundable_paise,
  CASE
    WHEN cn.status <> 'final' OR cn.settlement_mode <> 'refund' THEN 'not_applicable'
    WHEN COALESCE((
      SELECT SUM(p.amount_paise)
      FROM public.payments p
      WHERE p.business_id = cn.business_id
        AND p.credit_note_id = cn.id
        AND p.direction = 'out'
        AND p.status = 'active'
    ), 0) = 0 THEN 'none'
    WHEN COALESCE((
      SELECT SUM(p.amount_paise)
      FROM public.payments p
      WHERE p.business_id = cn.business_id
        AND p.credit_note_id = cn.id
        AND p.direction = 'out'
        AND p.status = 'active'
    ), 0) >= cn.total_paise THEN 'refunded'
    ELSE 'partial'
  END AS refund_status
FROM public.credit_notes cn;

-- Update invoice_balances so cash refunded on a credit note keeps net due accurate:
-- due = GREATEST(total - paid - credited + refunded, 0).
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
    ), 0)
    + COALESCE((
      SELECT SUM(p.amount_paise)
      FROM public.payments p
      JOIN public.credit_notes cn ON cn.business_id = p.business_id AND cn.id = p.credit_note_id
      WHERE p.business_id = i.business_id
        AND cn.invoice_id = i.id
        AND cn.status = 'final'
        AND p.direction = 'out'
        AND p.status = 'active'
    ), 0),
    0
  )::bigint AS due_paise
FROM public.invoices i;

-- ---------------------------------------------------------------------------
-- 2. Atomic payment + allocations RPC
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.record_payment_with_allocations(
  p_business_id uuid,
  p_direction text,
  p_bank_account_id uuid,
  p_party_type text,
  p_customer_id uuid DEFAULT NULL,
  p_supplier_id uuid DEFAULT NULL,
  p_payment_date date DEFAULT CURRENT_DATE,
  p_payment_mode text DEFAULT 'upi',
  p_reference_no text DEFAULT NULL,
  p_amount_paise bigint DEFAULT 0,
  p_notes text DEFAULT NULL,
  p_idempotency_key text DEFAULT NULL,
  p_allocations jsonb DEFAULT '[]'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_clean_key text := NULLIF(btrim(COALESCE(p_idempotency_key, '')), '');
  v_existing public.payments%ROWTYPE;
  v_payment_id uuid;
  v_alloc_total bigint := 0;
  v_alloc_item jsonb;
  v_inv_id uuid;
  v_pr_id uuid;
  v_alloc_paise bigint;
  v_existing_alloc bigint := 0;
  v_bill_owner uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF p_business_id IS NULL OR NOT private.has_any_role(p_business_id, ARRAY['owner', 'admin', 'accountant']) THEN
    RAISE EXCEPTION 'You do not have permission to record payments for this business.';
  END IF;

  IF p_direction NOT IN ('in', 'out') THEN
    RAISE EXCEPTION 'Invalid payment direction.';
  END IF;

  IF p_party_type NOT IN ('customer', 'supplier', 'marketplace', 'expense', 'other') THEN
    RAISE EXCEPTION 'Invalid party type.';
  END IF;

  IF p_payment_mode NOT IN ('upi', 'neft', 'rtgs', 'imps', 'cash', 'card', 'cheque', 'marketplace_payout', 'other') THEN
    RAISE EXCEPTION 'Invalid payment mode.';
  END IF;

  IF p_amount_paise IS NULL OR p_amount_paise <= 0 THEN
    RAISE EXCEPTION 'Payment amount must be greater than zero.';
  END IF;

  IF p_payment_date IS NULL THEN
    RAISE EXCEPTION 'Payment date is required.';
  END IF;

  -- Idempotency guard (serialize duplicate submissions per business/key via transaction).
  IF v_clean_key IS NOT NULL THEN
    SELECT * INTO v_existing
    FROM public.payments p
    WHERE p.business_id = p_business_id
      AND p.idempotency_key = v_clean_key
    LIMIT 1;
    IF v_existing.id IS NOT NULL THEN
      SELECT COALESCE(SUM(pa.amount_paise), 0)::bigint INTO v_existing_alloc
      FROM public.payment_allocations pa
      WHERE pa.business_id = p_business_id AND pa.payment_id = v_existing.id;
      RETURN jsonb_build_object(
        'id', v_existing.id,
        'amount_paise', v_existing.amount_paise,
        'allocated_paise', v_existing_alloc,
        'advance_paise', GREATEST(v_existing.amount_paise - v_existing_alloc, 0),
        'already_recorded', true
      );
    END IF;
  END IF;

  -- Verify bank account belongs to this business and is active (if provided).
  IF p_bank_account_id IS NOT NULL THEN
    PERFORM 1 FROM public.bank_accounts ba
    WHERE ba.business_id = p_business_id AND ba.id = p_bank_account_id AND ba.is_active = true;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Selected payment account is invalid or inactive for this business.';
    END IF;
  END IF;

  IF p_customer_id IS NOT NULL THEN
    PERFORM 1 FROM public.customers c WHERE c.business_id = p_business_id AND c.id = p_customer_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Selected customer does not belong to this business.';
    END IF;
  END IF;

  IF p_supplier_id IS NOT NULL THEN
    PERFORM 1 FROM public.suppliers s WHERE s.business_id = p_business_id AND s.id = p_supplier_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Selected supplier does not belong to this business.';
    END IF;
  END IF;

  IF p_allocations IS NOT NULL AND jsonb_typeof(p_allocations) <> 'array' THEN
    RAISE EXCEPTION 'Allocations must be an array.';
  END IF;

  INSERT INTO public.payments (
    business_id, bank_account_id, direction, party_type,
    customer_id, supplier_id, payment_date, payment_mode,
    reference_no, amount_paise, notes, status, idempotency_key, created_by
  ) VALUES (
    p_business_id, p_bank_account_id, p_direction, p_party_type,
    p_customer_id, p_supplier_id, p_payment_date, p_payment_mode,
    NULLIF(btrim(COALESCE(p_reference_no, '')), ''), p_amount_paise,
    NULLIF(btrim(COALESCE(p_notes, '')), ''), 'active', v_clean_key, v_uid
  )
  RETURNING id INTO v_payment_id;

  IF p_allocations IS NOT NULL THEN
    FOR v_alloc_item IN SELECT * FROM jsonb_array_elements(p_allocations)
    LOOP
      v_inv_id := NULLIF(btrim(COALESCE(v_alloc_item ->> 'invoice_id', '')), '')::uuid;
      v_pr_id := NULLIF(btrim(COALESCE(v_alloc_item ->> 'purchase_id', '')), '')::uuid;
      v_alloc_paise := (v_alloc_item ->> 'amount_paise')::bigint;

      IF v_alloc_paise IS NULL OR v_alloc_paise <= 0 THEN
        RAISE EXCEPTION 'Every allocation amount must be greater than zero.';
      END IF;

      IF num_nonnulls(v_inv_id, v_pr_id) <> 1 THEN
        RAISE EXCEPTION 'Each allocation must reference exactly one invoice or purchase bill.';
      END IF;

      IF p_direction = 'in' AND v_inv_id IS NULL THEN
        RAISE EXCEPTION 'Money received can only be allocated to sales invoices.';
      END IF;
      IF p_direction = 'out' AND v_pr_id IS NULL THEN
        RAISE EXCEPTION 'Money paid can only be allocated to supplier purchase bills.';
      END IF;

      IF v_inv_id IS NOT NULL THEN
        SELECT i.business_id INTO v_bill_owner
        FROM public.invoices i
        WHERE i.id = v_inv_id AND i.business_id = p_business_id AND i.status = 'final'
        FOR UPDATE;
        IF v_bill_owner IS NULL THEN
          RAISE EXCEPTION 'Invoice not found, not finalised, or belongs to another business.';
        END IF;
      END IF;

      IF v_pr_id IS NOT NULL THEN
        SELECT pr.business_id INTO v_bill_owner
        FROM public.purchases pr
        WHERE pr.id = v_pr_id AND pr.business_id = p_business_id AND pr.status = 'final'
        FOR UPDATE;
        IF v_bill_owner IS NULL THEN
          RAISE EXCEPTION 'Purchase bill not found, not finalised, or belongs to another business.';
        END IF;
      END IF;

      v_alloc_total := v_alloc_total + v_alloc_paise;
      IF v_alloc_total > p_amount_paise THEN
        RAISE EXCEPTION 'Total allocated amount (%) exceeds payment amount (%).', v_alloc_total, p_amount_paise;
      END IF;

      -- Trigger private.guard_payment_allocation_limit also verifies remaining bill due under row lock.
      INSERT INTO public.payment_allocations (
        business_id, payment_id, invoice_id, purchase_id, amount_paise, created_by
      ) VALUES (
        p_business_id, v_payment_id, v_inv_id, v_pr_id, v_alloc_paise, v_uid
      );
    END LOOP;
  END IF;

  RETURN jsonb_build_object(
    'id', v_payment_id,
    'amount_paise', p_amount_paise,
    'allocated_paise', v_alloc_total,
    'advance_paise', GREATEST(p_amount_paise - v_alloc_total, 0),
    'already_recorded', false
  );
END;
$$;

-- ---------------------------------------------------------------------------
-- 3. Atomic customer refund RPC for credit notes
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.record_credit_note_refund(
  p_credit_note_id uuid,
  p_bank_account_id uuid,
  p_payment_date date,
  p_payment_mode text,
  p_amount_paise bigint,
  p_reference_no text DEFAULT NULL,
  p_notes text DEFAULT NULL,
  p_idempotency_key text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_cn public.credit_notes%ROWTYPE;
  v_clean_key text := NULLIF(btrim(COALESCE(p_idempotency_key, '')), '');
  v_existing public.payments%ROWTYPE;
  v_refunded bigint := 0;
  v_payment_id uuid;
  v_new_refunded bigint;
  v_refundable bigint;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF p_payment_mode NOT IN ('upi', 'neft', 'rtgs', 'imps', 'cash', 'card', 'cheque', 'other') THEN
    RAISE EXCEPTION 'Invalid refund payment mode.';
  END IF;

  IF p_payment_date IS NULL THEN
    RAISE EXCEPTION 'Refund date is required.';
  END IF;

  IF p_amount_paise IS NULL OR p_amount_paise <= 0 THEN
    RAISE EXCEPTION 'Refund amount must be greater than zero.';
  END IF;

  -- Lock credit note row so concurrent refund requests serialize safely.
  SELECT * INTO v_cn
  FROM public.credit_notes cn
  WHERE cn.id = p_credit_note_id
  FOR UPDATE;

  IF v_cn.id IS NULL THEN
    RAISE EXCEPTION 'Credit note not found.';
  END IF;

  IF NOT private.has_any_role(v_cn.business_id, ARRAY['owner', 'admin', 'accountant']) THEN
    RAISE EXCEPTION 'Only owners, admins, or accountants can issue customer refunds.';
  END IF;

  IF v_cn.status <> 'final' THEN
    RAISE EXCEPTION 'Refunds can only be issued for finalised credit notes.';
  END IF;

  IF v_cn.settlement_mode <> 'refund' THEN
    RAISE EXCEPTION 'This credit note is marked as "%" — only refund-mode credit notes can have cash/bank refunds recorded.', v_cn.settlement_mode;
  END IF;

  -- Idempotency guard (per business).
  IF v_clean_key IS NOT NULL THEN
    SELECT * INTO v_existing
    FROM public.payments p
    WHERE p.business_id = v_cn.business_id
      AND p.idempotency_key = v_clean_key
    LIMIT 1;
    IF v_existing.id IS NOT NULL THEN
      SELECT COALESCE(SUM(p.amount_paise), 0)::bigint INTO v_refunded
      FROM public.payments p
      WHERE p.business_id = v_cn.business_id
        AND p.credit_note_id = v_cn.id
        AND p.direction = 'out'
        AND p.status = 'active';
      v_refundable := GREATEST(v_cn.total_paise - v_refunded, 0);
      RETURN jsonb_build_object(
        'payment_id', v_existing.id,
        'credit_note_id', v_cn.id,
        'refunded_paise', v_refunded,
        'refundable_paise', v_refundable,
        'refund_status', CASE WHEN v_refunded >= v_cn.total_paise THEN 'refunded' WHEN v_refunded > 0 THEN 'partial' ELSE 'none' END,
        'already_recorded', true
      );
    END IF;
  END IF;

  -- Validate bank/cash account belongs to this business and is active.
  IF p_bank_account_id IS NULL THEN
    RAISE EXCEPTION 'Please select the account used to pay the refund.';
  END IF;
  PERFORM 1 FROM public.bank_accounts ba
  WHERE ba.business_id = v_cn.business_id AND ba.id = p_bank_account_id AND ba.is_active = true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Selected account is invalid or inactive for this business.';
  END IF;

  SELECT COALESCE(SUM(p.amount_paise), 0)::bigint INTO v_refunded
  FROM public.payments p
  WHERE p.business_id = v_cn.business_id
    AND p.credit_note_id = v_cn.id
    AND p.direction = 'out'
    AND p.status = 'active';

  IF (v_refunded + p_amount_paise) > v_cn.total_paise THEN
    RAISE EXCEPTION 'Refund amount (%) exceeds remaining refundable amount (%).',
      p_amount_paise, GREATEST(v_cn.total_paise - v_refunded, 0);
  END IF;

  INSERT INTO public.payments (
    business_id, bank_account_id, direction, party_type,
    customer_id, credit_note_id, payment_date, payment_mode,
    reference_no, amount_paise, notes, status, idempotency_key, created_by
  ) VALUES (
    v_cn.business_id, p_bank_account_id, 'out', 'customer',
    v_cn.customer_id, v_cn.id, p_payment_date, p_payment_mode,
    NULLIF(btrim(COALESCE(p_reference_no, '')), ''), p_amount_paise,
    COALESCE(NULLIF(btrim(COALESCE(p_notes, '')), ''), 'Refund for credit note ' || v_cn.credit_note_number),
    'active', v_clean_key, v_uid
  )
  RETURNING id INTO v_payment_id;

  v_new_refunded := v_refunded + p_amount_paise;
  v_refundable := GREATEST(v_cn.total_paise - v_new_refunded, 0);

  RETURN jsonb_build_object(
    'payment_id', v_payment_id,
    'credit_note_id', v_cn.id,
    'refunded_paise', v_new_refunded,
    'refundable_paise', v_refundable,
    'refund_status', CASE WHEN v_new_refunded >= v_cn.total_paise THEN 'refunded' ELSE 'partial' END,
    'already_recorded', false
  );
END;
$$;

-- ---------------------------------------------------------------------------
-- 4. Atomic draft invoice & purchase replacement RPCs
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.save_draft_invoice_atomic(
  p_business_id uuid,
  p_invoice_id uuid DEFAULT NULL,
  p_gst_registration_id uuid DEFAULT NULL,
  p_customer_id uuid DEFAULT NULL,
  p_invoice_date date DEFAULT CURRENT_DATE,
  p_place_of_supply_state_code text DEFAULT '24',
  p_stock_location_id uuid DEFAULT NULL,
  p_buyer_snapshot jsonb DEFAULT '{}'::jsonb,
  p_notes text DEFAULT NULL,
  p_items jsonb DEFAULT '[]'::jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_fy text;
  v_invoice_id uuid := p_invoice_id;
  v_draft_no text;
  v_item jsonb;
  v_qty numeric(12,3);
  v_price bigint;
  v_disc_bps integer;
  v_disc_paise bigint;
  v_name text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF p_business_id IS NULL OR NOT private.has_any_role(p_business_id, ARRAY['owner', 'admin', 'staff']) THEN
    RAISE EXCEPTION 'You do not have permission to create or edit invoices.';
  END IF;

  IF p_invoice_date IS NULL THEN
    RAISE EXCEPTION 'Invoice date is required.';
  END IF;

  IF p_place_of_supply_state_code IS NULL OR p_place_of_supply_state_code !~ '^[0-9]{2}$' THEN
    RAISE EXCEPTION 'Valid place of supply state code is required.';
  END IF;

  IF p_stock_location_id IS NULL THEN
    RAISE EXCEPTION 'Stock location is required.';
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Add at least one item.';
  END IF;

  v_fy := private.financial_year_for_date(p_invoice_date);

  IF v_invoice_id IS NOT NULL THEN
    PERFORM 1 FROM public.invoices i
    WHERE i.id = v_invoice_id AND i.business_id = p_business_id AND i.status = 'draft'
    FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Draft invoice not found or already finalised.';
    END IF;

    UPDATE public.invoices
    SET gst_registration_id = p_gst_registration_id,
        customer_id = p_customer_id,
        invoice_date = p_invoice_date,
        financial_year = v_fy,
        place_of_supply_state_code = p_place_of_supply_state_code,
        stock_location_id = p_stock_location_id,
        buyer_snapshot = COALESCE(p_buyer_snapshot, '{}'::jsonb),
        notes = NULLIF(btrim(COALESCE(p_notes, '')), ''),
        updated_at = now()
    WHERE id = v_invoice_id AND business_id = p_business_id AND status = 'draft';

    DELETE FROM public.invoice_items
    WHERE invoice_id = v_invoice_id AND business_id = p_business_id;
  ELSE
    v_draft_no := 'DFT-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
    INSERT INTO public.invoices (
      business_id, gst_registration_id, customer_id, platform_code, source, status,
      invoice_number, financial_year, invoice_date, place_of_supply_state_code,
      stock_location_id, buyer_snapshot, notes, created_by
    ) VALUES (
      p_business_id, p_gst_registration_id, p_customer_id, 'direct', 'bikribill', 'draft',
      v_draft_no, v_fy, p_invoice_date, p_place_of_supply_state_code,
      p_stock_location_id, COALESCE(p_buyer_snapshot, '{}'::jsonb),
      NULLIF(btrim(COALESCE(p_notes, '')), ''), v_uid
    )
    RETURNING id INTO v_invoice_id;
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_name := btrim(COALESCE(v_item ->> 'product_name', ''));
    v_qty := (v_item ->> 'quantity')::numeric(12,3);
    v_price := (v_item ->> 'unit_price_paise')::bigint;
    v_disc_bps := COALESCE((v_item ->> 'discount_bps')::integer, 0);
    v_disc_paise := COALESCE((v_item ->> 'discount_paise')::bigint, 0);

    IF char_length(v_name) = 0 THEN
      RAISE EXCEPTION 'Every item needs a product name.';
    END IF;
    IF v_qty IS NULL OR v_qty <= 0 THEN
      RAISE EXCEPTION 'Invalid quantity for "%".', v_name;
    END IF;
    IF v_price IS NULL OR v_price < 0 THEN
      RAISE EXCEPTION 'Invalid price for "%".', v_name;
    END IF;
    IF v_disc_bps < 0 OR v_disc_bps > 10000 THEN
      RAISE EXCEPTION 'Discount percentage for "%" must be between 0%% and 100%%.', v_name;
    END IF;
    IF v_disc_paise < 0 THEN
      RAISE EXCEPTION 'Discount amount for "%" cannot be negative.', v_name;
    END IF;

    INSERT INTO public.invoice_items (
      business_id, invoice_id, variant_id, order_item_id, product_name,
      variant_label, hsn_code, unit, tax_rate_id, tax_rate_bps,
      quantity, unit_price_paise, price_includes_gst, discount_bps, discount_paise,
      taxable_paise, cgst_paise, sgst_paise, igst_paise, cess_paise, line_total_paise
    ) VALUES (
      p_business_id,
      v_invoice_id,
      NULLIF(btrim(COALESCE(v_item ->> 'variant_id', '')), '')::uuid,
      NULLIF(btrim(COALESCE(v_item ->> 'order_item_id', '')), '')::uuid,
      v_name,
      NULLIF(btrim(COALESCE(v_item ->> 'variant_label', '')), ''),
      NULLIF(btrim(COALESCE(v_item ->> 'hsn_code', '')), ''),
      COALESCE(NULLIF(btrim(COALESCE(v_item ->> 'unit', '')), ''), 'PCS'),
      NULLIF(btrim(COALESCE(v_item ->> 'tax_rate_id', '')), '')::uuid,
      0,
      v_qty,
      v_price,
      COALESCE((v_item ->> 'price_includes_gst')::boolean, false),
      v_disc_bps,
      v_disc_paise,
      0, 0, 0, 0, 0, 0
    );
  END LOOP;

  RETURN v_invoice_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.save_draft_purchase_atomic(
  p_business_id uuid,
  p_purchase_id uuid DEFAULT NULL,
  p_supplier_id uuid DEFAULT NULL,
  p_bill_number text DEFAULT NULL,
  p_bill_date date DEFAULT CURRENT_DATE,
  p_gst_registration_id uuid DEFAULT NULL,
  p_stock_location_id uuid DEFAULT NULL,
  p_input_tax_credit text DEFAULT 'ask_ca',
  p_notes text DEFAULT NULL,
  p_items jsonb DEFAULT '[]'::jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_bill_no text := btrim(COALESCE(p_bill_number, ''));
  v_fy text;
  v_purchase_id uuid := p_purchase_id;
  v_item jsonb;
  v_name text;
  v_qty numeric(12,3);
  v_price bigint;
  v_disc_bps integer;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF p_business_id IS NULL OR NOT private.has_any_role(p_business_id, ARRAY['owner', 'admin']) THEN
    RAISE EXCEPTION 'Only owners or admins can manage purchases.';
  END IF;

  IF p_supplier_id IS NULL THEN
    RAISE EXCEPTION 'Please select a supplier.';
  END IF;
  IF char_length(v_bill_no) = 0 THEN
    RAISE EXCEPTION 'Supplier bill number is required.';
  END IF;
  IF p_bill_date IS NULL THEN
    RAISE EXCEPTION 'Valid bill date is required.';
  END IF;
  IF p_stock_location_id IS NULL THEN
    RAISE EXCEPTION 'Please select a stock location.';
  END IF;
  IF p_input_tax_credit NOT IN ('yes', 'no', 'ask_ca') THEN
    RAISE EXCEPTION 'Invalid input tax credit option.';
  END IF;
  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Add at least one item.';
  END IF;

  v_fy := private.financial_year_for_date(p_bill_date);

  IF v_purchase_id IS NOT NULL THEN
    PERFORM 1 FROM public.purchases pr
    WHERE pr.id = v_purchase_id AND pr.business_id = p_business_id AND pr.status = 'draft'
    FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Draft purchase not found or already finalised.';
    END IF;

    UPDATE public.purchases
    SET supplier_id = p_supplier_id,
        bill_number = v_bill_no,
        bill_date = p_bill_date,
        financial_year = v_fy,
        gst_registration_id = p_gst_registration_id,
        stock_location_id = p_stock_location_id,
        input_tax_credit = p_input_tax_credit,
        notes = NULLIF(btrim(COALESCE(p_notes, '')), ''),
        updated_at = now()
    WHERE id = v_purchase_id AND business_id = p_business_id AND status = 'draft';

    DELETE FROM public.purchase_items
    WHERE purchase_id = v_purchase_id AND business_id = p_business_id;
  ELSE
    INSERT INTO public.purchases (
      business_id, supplier_id, bill_number, bill_date, financial_year,
      gst_registration_id, stock_location_id, input_tax_credit, status, notes, created_by
    ) VALUES (
      p_business_id, p_supplier_id, v_bill_no, p_bill_date, v_fy,
      p_gst_registration_id, p_stock_location_id, p_input_tax_credit, 'draft',
      NULLIF(btrim(COALESCE(p_notes, '')), ''), v_uid
    )
    RETURNING id INTO v_purchase_id;
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_name := btrim(COALESCE(v_item ->> 'product_name', ''));
    v_qty := (v_item ->> 'quantity')::numeric(12,3);
    v_price := (v_item ->> 'unit_price_paise')::bigint;
    v_disc_bps := COALESCE((v_item ->> 'discount_bps')::integer, 0);

    IF char_length(v_name) = 0 THEN
      RAISE EXCEPTION 'Every item needs a product name.';
    END IF;
    IF v_qty IS NULL OR v_qty <= 0 THEN
      RAISE EXCEPTION 'Invalid quantity for "%".', v_name;
    END IF;
    IF v_price IS NULL OR v_price < 0 THEN
      RAISE EXCEPTION 'Invalid price for "%".', v_name;
    END IF;
    IF v_disc_bps < 0 OR v_disc_bps > 10000 THEN
      RAISE EXCEPTION 'Discount percentage for "%" must be between 0%% and 100%%.', v_name;
    END IF;

    INSERT INTO public.purchase_items (
      business_id, purchase_id, variant_id, product_name, hsn_code, unit,
      tax_rate_id, tax_rate_bps, quantity, unit_price_paise,
      price_includes_gst, discount_bps,
      taxable_paise, cgst_paise, sgst_paise, igst_paise, cess_paise, line_total_paise
    ) VALUES (
      p_business_id,
      v_purchase_id,
      NULLIF(btrim(COALESCE(v_item ->> 'variant_id', '')), '')::uuid,
      v_name,
      NULLIF(btrim(COALESCE(v_item ->> 'hsn_code', '')), ''),
      COALESCE(NULLIF(btrim(COALESCE(v_item ->> 'unit', '')), ''), 'PCS'),
      NULLIF(btrim(COALESCE(v_item ->> 'tax_rate_id', '')), '')::uuid,
      0,
      v_qty,
      v_price,
      COALESCE((v_item ->> 'price_includes_gst')::boolean, false),
      v_disc_bps,
      0, 0, 0, 0, 0, 0
    );
  END LOOP;

  RETURN v_purchase_id;
END;
$$;

-- ---------------------------------------------------------------------------
-- 5. Atomic CSV product import RPC (all valid rows succeed together or roll back)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.import_products_csv_atomic(
  p_business_id uuid,
  p_rows jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_row jsonb;
  v_row_no integer;
  v_name text;
  v_sku text;
  v_hsn text;
  v_tax_rate_id uuid;
  v_purchase_paise bigint;
  v_selling_paise bigint;
  v_low_stock numeric(12,3);
  v_product_id uuid;
  v_seen_skus text[] := ARRAY[]::text[];
  v_inserted integer := 0;
  v_skipped integer := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF p_business_id IS NULL OR NOT private.has_any_role(p_business_id, ARRAY['owner', 'admin', 'staff']) THEN
    RAISE EXCEPTION 'You do not have permission to import products.';
  END IF;

  IF p_rows IS NULL OR jsonb_typeof(p_rows) <> 'array' THEN
    RAISE EXCEPTION 'CSV rows must be an array.';
  END IF;

  IF jsonb_array_length(p_rows) = 0 THEN
    RAISE EXCEPTION 'No valid new rows to import.';
  END IF;

  IF jsonb_array_length(p_rows) > 2000 THEN
    RAISE EXCEPTION 'Maximum 2000 rows per import.';
  END IF;

  FOR v_row IN SELECT * FROM jsonb_array_elements(p_rows)
  LOOP
    v_row_no := COALESCE((v_row ->> 'row_number')::integer, v_inserted + v_skipped + 1);
    v_name := btrim(COALESCE(v_row ->> 'name', ''));
    v_sku := upper(btrim(COALESCE(v_row ->> 'sku', '')));
    v_hsn := NULLIF(btrim(COALESCE(v_row ->> 'hsn_code', '')), '');
    v_tax_rate_id := NULLIF(btrim(COALESCE(v_row ->> 'tax_rate_id', '')), '')::uuid;
    v_purchase_paise := COALESCE((v_row ->> 'purchase_price_paise')::bigint, 0);
    v_selling_paise := COALESCE((v_row ->> 'selling_price_paise')::bigint, 0);
    v_low_stock := COALESCE((v_row ->> 'low_stock_level')::numeric(12,3), 0);

    IF char_length(v_name) = 0 THEN
      RAISE EXCEPTION 'Row %: Product name is required.', v_row_no;
    END IF;
    IF char_length(v_sku) = 0 THEN
      RAISE EXCEPTION 'Row %: SKU is required.', v_row_no;
    END IF;
    IF v_hsn IS NOT NULL AND v_hsn !~ '^[0-9]{4}([0-9]{2}([0-9]{2})?)?$' THEN
      RAISE EXCEPTION 'Row %: HSN must be 4, 6 or 8 digits.', v_row_no;
    END IF;
    IF v_purchase_paise < 0 THEN
      RAISE EXCEPTION 'Row %: Purchase price cannot be negative.', v_row_no;
    END IF;
    IF v_selling_paise < 0 THEN
      RAISE EXCEPTION 'Row %: Selling price cannot be negative.', v_row_no;
    END IF;
    IF v_low_stock < 0 THEN
      RAISE EXCEPTION 'Row %: Low stock level cannot be negative.', v_row_no;
    END IF;
    IF v_tax_rate_id IS NOT NULL THEN
      PERFORM 1 FROM public.tax_rates tr WHERE tr.id = v_tax_rate_id;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'Row %: Selected GST rate does not exist.', v_row_no;
      END IF;
    END IF;

    -- Skip existing SKUs (never silently overwrite) and intra-batch duplicates.
    IF v_sku = ANY (v_seen_skus) OR EXISTS (
      SELECT 1 FROM public.product_variants pv
      WHERE pv.business_id = p_business_id AND upper(pv.sku) = v_sku
    ) THEN
      v_skipped := v_skipped + 1;
      CONTINUE;
    END IF;

    INSERT INTO public.products (
      business_id, name, category, brand, hsn_code, unit, tax_rate_id, is_active, created_by
    ) VALUES (
      p_business_id,
      v_name,
      NULLIF(btrim(COALESCE(v_row ->> 'category', '')), ''),
      NULLIF(btrim(COALESCE(v_row ->> 'brand', '')), ''),
      v_hsn,
      COALESCE(NULLIF(upper(btrim(COALESCE(v_row ->> 'unit', ''))), ''), 'PCS'),
      v_tax_rate_id,
      true,
      v_uid
    )
    RETURNING id INTO v_product_id;

    INSERT INTO public.product_variants (
      business_id, product_id, sku, colour, size, capacity, barcode,
      purchase_price_paise, purchase_price_includes_gst,
      selling_price_paise, selling_price_includes_gst,
      low_stock_level, is_active, created_by
    ) VALUES (
      p_business_id,
      v_product_id,
      v_sku,
      NULLIF(btrim(COALESCE(v_row ->> 'colour', '')), ''),
      NULLIF(btrim(COALESCE(v_row ->> 'size', '')), ''),
      NULLIF(btrim(COALESCE(v_row ->> 'capacity', '')), ''),
      NULLIF(btrim(COALESCE(v_row ->> 'barcode', '')), ''),
      v_purchase_paise,
      COALESCE((v_row ->> 'purchase_includes_gst')::boolean, false),
      v_selling_paise,
      COALESCE((v_row ->> 'selling_includes_gst')::boolean, false),
      v_low_stock,
      true,
      v_uid
    );

    v_seen_skus := array_append(v_seen_skus, v_sku);
    v_inserted := v_inserted + 1;
  END LOOP;

  RETURN jsonb_build_object('inserted', v_inserted, 'skipped', v_skipped);
END;
$$;

-- ---------------------------------------------------------------------------
-- 6. Grants & revokes
-- ---------------------------------------------------------------------------

REVOKE ALL ON public.credit_note_refund_balances FROM anon;
GRANT SELECT ON TABLE public.credit_note_refund_balances TO authenticated;

REVOKE ALL ON FUNCTION public.record_payment_with_allocations(uuid, text, uuid, text, uuid, uuid, date, text, text, bigint, text, text, jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.record_credit_note_refund(uuid, uuid, date, text, bigint, text, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.save_draft_invoice_atomic(uuid, uuid, uuid, uuid, date, text, uuid, jsonb, text, jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.save_draft_purchase_atomic(uuid, uuid, uuid, text, date, uuid, uuid, text, text, jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.import_products_csv_atomic(uuid, jsonb) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.record_payment_with_allocations(uuid, text, uuid, text, uuid, uuid, date, text, text, bigint, text, text, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.record_credit_note_refund(uuid, uuid, date, text, bigint, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_draft_invoice_atomic(uuid, uuid, uuid, uuid, date, text, uuid, jsonb, text, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_draft_purchase_atomic(uuid, uuid, uuid, text, date, uuid, uuid, text, text, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.import_products_csv_atomic(uuid, jsonb) TO authenticated;
