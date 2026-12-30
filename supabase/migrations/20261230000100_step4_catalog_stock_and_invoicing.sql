-- Migration 7: Step 4 columns, immutable invoice fields, bank snapshot,
-- and atomic RPCs for stock transfer, invoice finalise, and invoice cancel.

-- 1. GST-inclusive price flags on product variants.
ALTER TABLE public.product_variants
  ADD COLUMN IF NOT EXISTS purchase_price_includes_gst boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS selling_price_includes_gst boolean NOT NULL DEFAULT false;

-- 2. Helpful indexes for soft duplicate warnings on customers & suppliers.
CREATE INDEX IF NOT EXISTS customers_business_phone_idx
  ON public.customers (business_id, phone)
  WHERE phone IS NOT NULL AND phone <> '';

CREATE INDEX IF NOT EXISTS customers_business_gstin_idx
  ON public.customers (business_id, gstin)
  WHERE gstin IS NOT NULL AND gstin <> '';

CREATE INDEX IF NOT EXISTS suppliers_business_phone_idx
  ON public.suppliers (business_id, phone)
  WHERE phone IS NOT NULL AND phone <> '';

CREATE INDEX IF NOT EXISTS suppliers_business_gstin_idx
  ON public.suppliers (business_id, gstin)
  WHERE gstin IS NOT NULL AND gstin <> '';

-- 3. Direct invoice fields (platform, stock location, title, bank snapshot, discount, idempotency key).
ALTER TABLE public.invoices
  ADD COLUMN IF NOT EXISTS platform_code text NOT NULL DEFAULT 'direct' REFERENCES public.platforms(code),
  ADD COLUMN IF NOT EXISTS stock_location_id uuid,
  ADD COLUMN IF NOT EXISTS document_title text NOT NULL DEFAULT 'Tax Invoice'
    CHECK (document_title IN ('Tax Invoice', 'Bill of Supply', 'Invoice')),
  ADD COLUMN IF NOT EXISTS bank_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS discount_paise bigint NOT NULL DEFAULT 0 CHECK (discount_paise >= 0),
  ADD COLUMN IF NOT EXISTS finalise_key text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'invoices_business_stock_location_fk'
  ) THEN
    ALTER TABLE public.invoices
      ADD CONSTRAINT invoices_business_stock_location_fk
      FOREIGN KEY (business_id, stock_location_id)
      REFERENCES public.stock_locations (business_id, id);
  END IF;
END;
$$;

CREATE UNIQUE INDEX IF NOT EXISTS invoices_finalise_key_uidx
  ON public.invoices (business_id, finalise_key)
  WHERE finalise_key IS NOT NULL;

ALTER TABLE public.invoice_items
  ADD COLUMN IF NOT EXISTS price_includes_gst boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS discount_bps integer NOT NULL DEFAULT 0
    CHECK (discount_bps >= 0 AND discount_bps <= 10000);

-- 4. Update guard_invoice_mutation to also protect new immutable invoice columns.
CREATE OR REPLACE FUNCTION private.guard_invoice_mutation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.status IN ('final', 'cancelled') THEN
      RAISE EXCEPTION 'Final or cancelled invoices cannot be deleted.';
    END IF;
    RETURN OLD;
  END IF;

  IF OLD.status = 'cancelled' THEN
    RAISE EXCEPTION 'Cancelled invoices cannot be edited.';
  END IF;

  IF OLD.status = 'final' THEN
    IF NEW.status <> 'cancelled' THEN
      RAISE EXCEPTION 'Final invoices cannot be edited. Cancel the invoice or issue a credit note.';
    END IF;

    IF current_user IN ('authenticated', 'anon')
       AND NOT private.has_any_role(OLD.business_id, ARRAY['owner', 'admin']) THEN
      RAISE EXCEPTION 'Only owners or admins can cancel a final invoice.';
    END IF;

    IF (NEW.business_id IS DISTINCT FROM OLD.business_id)
       OR (NEW.order_id IS DISTINCT FROM OLD.order_id)
       OR (NEW.selling_account_id IS DISTINCT FROM OLD.selling_account_id)
       OR (NEW.gst_registration_id IS DISTINCT FROM OLD.gst_registration_id)
       OR (NEW.invoice_series_id IS DISTINCT FROM OLD.invoice_series_id)
       OR (NEW.customer_id IS DISTINCT FROM OLD.customer_id)
       OR (NEW.platform_code IS DISTINCT FROM OLD.platform_code)
       OR (NEW.stock_location_id IS DISTINCT FROM OLD.stock_location_id)
       OR (NEW.document_title IS DISTINCT FROM OLD.document_title)
       OR (NEW.source IS DISTINCT FROM OLD.source)
       OR (NEW.invoice_number IS DISTINCT FROM OLD.invoice_number)
       OR (NEW.financial_year IS DISTINCT FROM OLD.financial_year)
       OR (NEW.invoice_date IS DISTINCT FROM OLD.invoice_date)
       OR (NEW.due_date IS DISTINCT FROM OLD.due_date)
       OR (NEW.place_of_supply_state_code IS DISTINCT FROM OLD.place_of_supply_state_code)
       OR (NEW.is_reverse_charge IS DISTINCT FROM OLD.is_reverse_charge)
       OR (NEW.seller_snapshot IS DISTINCT FROM OLD.seller_snapshot)
       OR (NEW.buyer_snapshot IS DISTINCT FROM OLD.buyer_snapshot)
       OR (NEW.bank_snapshot IS DISTINCT FROM OLD.bank_snapshot)
       OR (NEW.discount_paise IS DISTINCT FROM OLD.discount_paise)
       OR (NEW.taxable_paise IS DISTINCT FROM OLD.taxable_paise)
       OR (NEW.cgst_paise IS DISTINCT FROM OLD.cgst_paise)
       OR (NEW.sgst_paise IS DISTINCT FROM OLD.sgst_paise)
       OR (NEW.igst_paise IS DISTINCT FROM OLD.igst_paise)
       OR (NEW.cess_paise IS DISTINCT FROM OLD.cess_paise)
       OR (NEW.round_off_paise IS DISTINCT FROM OLD.round_off_paise)
       OR (NEW.total_paise IS DISTINCT FROM OLD.total_paise)
       OR (NEW.has_tax_mismatch IS DISTINCT FROM OLD.has_tax_mismatch)
       OR (NEW.calculated_tax_paise IS DISTINCT FROM OLD.calculated_tax_paise)
       OR (NEW.mismatch_note IS DISTINCT FROM OLD.mismatch_note)
       OR (NEW.notes IS DISTINCT FROM OLD.notes) THEN
      RAISE EXCEPTION 'Only cancellation metadata may be updated when cancelling a final invoice.';
    END IF;
  END IF;

  IF NEW.source = 'bikribill' AND OLD.status = 'draft' AND NEW.status = 'final' THEN
    IF EXISTS (
      SELECT 1
      FROM public.invoice_items my_item
      JOIN public.invoice_items other_item
        ON other_item.business_id = my_item.business_id
       AND other_item.order_item_id = my_item.order_item_id
      JOIN public.invoices other_inv
        ON other_inv.business_id = other_item.business_id
       AND other_inv.id = other_item.invoice_id
      WHERE my_item.business_id = NEW.business_id
        AND my_item.invoice_id = NEW.id
        AND my_item.order_item_id IS NOT NULL
        AND other_inv.id <> NEW.id
        AND other_inv.source = 'marketplace'
        AND other_inv.status <> 'cancelled'
    ) THEN
      RAISE EXCEPTION 'Cannot finalize a BikriBill invoice for an order item that already has a marketplace invoice.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- 5. Exact integer division helper: round half away from zero (no floats).
CREATE OR REPLACE FUNCTION private.round_half_away(p_num numeric, p_den numeric)
RETURNS bigint
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
DECLARE
  v_abs_num numeric := abs(p_num);
  v_abs_den numeric := abs(p_den);
  v_q numeric;
  v_r numeric;
  v_res numeric;
BEGIN
  IF p_den = 0 THEN
    RAISE EXCEPTION 'Division by zero';
  END IF;
  v_q := trunc(v_abs_num / v_abs_den);
  v_r := v_abs_num - (v_q * v_abs_den);
  v_res := CASE WHEN (v_r * 2) >= v_abs_den THEN v_q + 1 ELSE v_q END;
  IF (p_num < 0) <> (p_den < 0) THEN
    RETURN (-v_res)::bigint;
  END IF;
  RETURN v_res::bigint;
END;
$$;

REVOKE ALL ON FUNCTION private.round_half_away(numeric, numeric) FROM PUBLIC, anon;

-- 6. Atomic stock transfer RPC (writes both transfer_out and transfer_in or neither).
CREATE OR REPLACE FUNCTION public.transfer_stock(
  p_business_id uuid,
  p_variant_id uuid,
  p_from_location_id uuid,
  p_to_location_id uuid,
  p_quantity numeric(12,3),
  p_notes text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_available numeric(12,3);
  v_sku text;
  v_transfer_ref uuid := gen_random_uuid();
BEGIN
  IF v_uid IS NULL OR NOT private.has_any_role(p_business_id, ARRAY['owner', 'admin', 'staff']) THEN
    RAISE EXCEPTION 'You do not have permission to transfer stock for this business.';
  END IF;
  IF p_from_location_id = p_to_location_id THEN
    RAISE EXCEPTION 'Choose two different locations for a transfer.';
  END IF;
  IF p_quantity IS NULL OR p_quantity <= 0 THEN
    RAISE EXCEPTION 'Transfer quantity must be greater than zero.';
  END IF;

  -- Lock variant row to serialize concurrent stock deductions.
  SELECT pv.sku INTO v_sku
  FROM public.product_variants pv
  WHERE pv.business_id = p_business_id
    AND pv.id = p_variant_id
  FOR UPDATE;

  IF v_sku IS NULL THEN
    RAISE EXCEPTION 'Product variant not found.';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.stock_locations WHERE business_id = p_business_id AND id = p_from_location_id)
     OR NOT EXISTS (SELECT 1 FROM public.stock_locations WHERE business_id = p_business_id AND id = p_to_location_id) THEN
    RAISE EXCEPTION 'Stock location not found.';
  END IF;

  SELECT COALESCE(SUM(sm.quantity), 0)::numeric(12,3) INTO v_available
  FROM public.stock_movements sm
  WHERE sm.business_id = p_business_id
    AND sm.variant_id = p_variant_id
    AND sm.location_id = p_from_location_id
    AND sm.condition = 'sellable';

  IF v_available < p_quantity THEN
    RAISE EXCEPTION 'Not enough sellable stock for % (available %, needed %).', v_sku, v_available, p_quantity;
  END IF;

  INSERT INTO public.stock_movements (
    business_id, variant_id, location_id, movement_type, condition, quantity,
    reference_type, reference_id, notes, created_by
  ) VALUES
  (
    p_business_id, p_variant_id, p_from_location_id, 'transfer_out', 'sellable', -p_quantity,
    'transfer', v_transfer_ref, NULLIF(btrim(COALESCE(p_notes, '')), ''), v_uid
  ),
  (
    p_business_id, p_variant_id, p_to_location_id, 'transfer_in', 'sellable', p_quantity,
    'transfer', v_transfer_ref, NULLIF(btrim(COALESCE(p_notes, '')), ''), v_uid
  );
END;
$$;

-- 7. Atomic stock adjustment/reduction RPC (checks available stock under row lock).
CREATE OR REPLACE FUNCTION public.record_stock_movement(
  p_business_id uuid,
  p_variant_id uuid,
  p_location_id uuid,
  p_action text, -- 'opening' | 'add' | 'reduce' | 'mark_damaged'
  p_quantity numeric(12,3),
  p_notes text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_sku text;
  v_available numeric(12,3);
  v_mv_id uuid;
  v_note text := NULLIF(btrim(COALESCE(p_notes, '')), '');
BEGIN
  IF v_uid IS NULL OR NOT private.has_any_role(p_business_id, ARRAY['owner', 'admin', 'staff']) THEN
    RAISE EXCEPTION 'You do not have permission to update stock for this business.';
  END IF;
  IF p_quantity IS NULL OR p_quantity <= 0 THEN
    RAISE EXCEPTION 'Quantity must be greater than zero.';
  END IF;

  SELECT pv.sku INTO v_sku
  FROM public.product_variants pv
  WHERE pv.business_id = p_business_id
    AND pv.id = p_variant_id
  FOR UPDATE;

  IF v_sku IS NULL THEN
    RAISE EXCEPTION 'Product variant not found.';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.stock_locations WHERE business_id = p_business_id AND id = p_location_id) THEN
    RAISE EXCEPTION 'Stock location not found.';
  END IF;

  IF p_action IN ('reduce', 'mark_damaged') THEN
    IF p_action = 'reduce' AND v_note IS NULL THEN
      RAISE EXCEPTION 'Please enter a reason for reducing stock.';
    END IF;

    SELECT COALESCE(SUM(sm.quantity), 0)::numeric(12,3) INTO v_available
    FROM public.stock_movements sm
    WHERE sm.business_id = p_business_id
      AND sm.variant_id = p_variant_id
      AND sm.location_id = p_location_id
      AND sm.condition = 'sellable';

    IF v_available < p_quantity THEN
      RAISE EXCEPTION 'Not enough sellable stock for % (available %, needed %).', v_sku, v_available, p_quantity;
    END IF;
  END IF;

  IF p_action = 'opening' THEN
    INSERT INTO public.stock_movements (
      business_id, variant_id, location_id, movement_type, condition, quantity,
      reference_type, notes, created_by
    ) VALUES (
      p_business_id, p_variant_id, p_location_id, 'opening', 'sellable', p_quantity,
      'manual', COALESCE(v_note, 'Opening stock'), v_uid
    ) RETURNING id INTO v_mv_id;
  ELSIF p_action = 'add' THEN
    INSERT INTO public.stock_movements (
      business_id, variant_id, location_id, movement_type, condition, quantity,
      reference_type, notes, created_by
    ) VALUES (
      p_business_id, p_variant_id, p_location_id, 'adjustment', 'sellable', p_quantity,
      'manual', COALESCE(v_note, 'Stock added'), v_uid
    ) RETURNING id INTO v_mv_id;
  ELSIF p_action = 'reduce' THEN
    INSERT INTO public.stock_movements (
      business_id, variant_id, location_id, movement_type, condition, quantity,
      reference_type, notes, created_by
    ) VALUES (
      p_business_id, p_variant_id, p_location_id, 'adjustment', 'sellable', -p_quantity,
      'manual', v_note, v_uid
    ) RETURNING id INTO v_mv_id;
  ELSIF p_action = 'mark_damaged' THEN
    -- Move quantity from sellable to damaged in one atomic transaction.
    INSERT INTO public.stock_movements (
      business_id, variant_id, location_id, movement_type, condition, quantity,
      reference_type, notes, created_by
    ) VALUES (
      p_business_id, p_variant_id, p_location_id, 'adjustment', 'sellable', -p_quantity,
      'damage', COALESCE(v_note, 'Marked damaged'), v_uid
    );
    INSERT INTO public.stock_movements (
      business_id, variant_id, location_id, movement_type, condition, quantity,
      reference_type, notes, created_by
    ) VALUES (
      p_business_id, p_variant_id, p_location_id, 'adjustment', 'damaged', p_quantity,
      'damage', COALESCE(v_note, 'Marked damaged'), v_uid
    ) RETURNING id INTO v_mv_id;
  ELSE
    RAISE EXCEPTION 'Invalid stock action: %', p_action;
  END IF;

  RETURN v_mv_id;
END;
$$;

-- 8. Atomic invoice finalisation RPC.
-- Recomputes all totals on the server in whole paise, checks dated GST rates,
-- locks variants for stock, takes next invoice number, copies snapshots, and locks invoice.
CREATE OR REPLACE FUNCTION public.finalise_invoice(
  p_invoice_id uuid,
  p_finalise_key text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_inv public.invoices%ROWTYPE;
  v_gst public.gst_registrations%ROWTYPE;
  v_biz public.businesses%ROWTYPE;
  v_cust public.customers%ROWTYPE;
  v_bank public.bank_accounts%ROWTYPE;
  v_seller_state_name text;
  v_buyer_state_name text;
  v_pos_state_name text;
  v_has_gstin boolean;
  v_is_same_state boolean;
  v_series_id uuid;
  v_prefix text;
  v_separator text;
  v_fy text;
  v_issued integer;
  v_padding integer;
  v_number text;
  v_clean_key text := NULLIF(btrim(COALESCE(p_finalise_key, '')), '');

  v_item record;
  v_tax_rate_bps integer;
  v_gross bigint;
  v_discount bigint;
  v_after_discount bigint;
  v_taxable bigint;
  v_cgst bigint;
  v_sgst bigint;
  v_igst bigint;
  v_line_total bigint;

  v_sum_discount bigint := 0;
  v_sum_taxable bigint := 0;
  v_sum_cgst bigint := 0;
  v_sum_sgst bigint := 0;
  v_sum_igst bigint := 0;
  v_subtotal bigint;
  v_grand_total bigint;
  v_round_off bigint;
  v_any_taxable boolean := false;
  v_item_count integer := 0;
  v_doc_title text;
  v_available numeric(12,3);
  v_needed numeric(12,3);
  v_lock_var record;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  -- Lock invoice row first to prevent concurrent double-finalisation.
  SELECT * INTO v_inv
  FROM public.invoices i
  WHERE i.id = p_invoice_id
  FOR UPDATE;

  IF v_inv.id IS NULL THEN
    RAISE EXCEPTION 'Invoice not found.';
  END IF;

  IF NOT private.has_any_role(v_inv.business_id, ARRAY['owner', 'admin', 'staff']) THEN
    RAISE EXCEPTION 'You do not have permission to finalise invoices for this business.';
  END IF;

  -- Idempotency: if already finalised, return the existing invoice without touching stock or numbering.
  IF v_inv.status = 'final' THEN
    RETURN jsonb_build_object(
      'id', v_inv.id,
      'invoice_number', v_inv.invoice_number,
      'status', v_inv.status,
      'total_paise', v_inv.total_paise,
      'already_final', true
    );
  END IF;

  IF v_inv.status = 'cancelled' THEN
    RAISE EXCEPTION 'Cancelled invoices cannot be finalised.';
  END IF;

  IF v_inv.source <> 'bikribill' THEN
    RAISE EXCEPTION 'Only BikriBill invoices can be finalised here.';
  END IF;

  -- Check duplicate finalise_key across invoices in this business.
  IF v_clean_key IS NOT NULL THEN
    PERFORM 1 FROM public.invoices i
    WHERE i.business_id = v_inv.business_id
      AND i.finalise_key = v_clean_key
      AND i.id <> v_inv.id;
    IF FOUND THEN
      RAISE EXCEPTION 'This invoice submission key was already used.';
    END IF;
  END IF;

  SELECT * INTO v_biz FROM public.businesses b WHERE b.id = v_inv.business_id;

  IF v_inv.gst_registration_id IS NULL THEN
    SELECT * INTO v_gst
    FROM public.gst_registrations gr
    WHERE gr.business_id = v_inv.business_id
      AND gr.is_active = true
    ORDER BY gr.is_default DESC, gr.created_at ASC
    LIMIT 1;
  ELSE
    SELECT * INTO v_gst
    FROM public.gst_registrations gr
    WHERE gr.business_id = v_inv.business_id
      AND gr.id = v_inv.gst_registration_id;
  END IF;

  IF v_gst.id IS NULL THEN
    RAISE EXCEPTION 'No active GST/business registration found.';
  END IF;

  v_has_gstin := (v_gst.gstin IS NOT NULL AND btrim(v_gst.gstin) <> '');
  v_is_same_state := (v_gst.state_code = v_inv.place_of_supply_state_code);
  v_fy := private.financial_year_for_date(v_inv.invoice_date);

  IF v_inv.stock_location_id IS NULL THEN
    RAISE EXCEPTION 'Please select a stock location before finalising.';
  END IF;

  -- Verify at least one item exists and block if any order_item already has a marketplace invoice.
  SELECT count(*) INTO v_item_count
  FROM public.invoice_items ii
  WHERE ii.business_id = v_inv.business_id AND ii.invoice_id = v_inv.id;

  IF v_item_count = 0 THEN
    RAISE EXCEPTION 'Add at least one item before finalising.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.invoice_items my_item
    JOIN public.invoice_items other_item
      ON other_item.business_id = my_item.business_id
     AND other_item.order_item_id = my_item.order_item_id
    JOIN public.invoices other_inv
      ON other_inv.business_id = other_item.business_id
     AND other_inv.id = other_item.invoice_id
    WHERE my_item.business_id = v_inv.business_id
      AND my_item.invoice_id = v_inv.id
      AND my_item.order_item_id IS NOT NULL
      AND other_inv.source = 'marketplace'
      AND other_inv.status <> 'cancelled'
  ) THEN
    RAISE EXCEPTION 'Cannot finalise: an order item already has a marketplace invoice.';
  END IF;

  -- Lock all involved product variants in deterministic ID order and check stock availability.
  FOR v_lock_var IN
    SELECT ii.variant_id, SUM(ii.quantity)::numeric(12,3) AS needed_qty
    FROM public.invoice_items ii
    WHERE ii.business_id = v_inv.business_id
      AND ii.invoice_id = v_inv.id
      AND ii.variant_id IS NOT NULL
    GROUP BY ii.variant_id
    ORDER BY ii.variant_id
  LOOP
    PERFORM 1 FROM public.product_variants pv
    WHERE pv.business_id = v_inv.business_id AND pv.id = v_lock_var.variant_id
    FOR UPDATE;

    SELECT COALESCE(SUM(sm.quantity), 0)::numeric(12,3) INTO v_available
    FROM public.stock_movements sm
    WHERE sm.business_id = v_inv.business_id
      AND sm.variant_id = v_lock_var.variant_id
      AND sm.location_id = v_inv.stock_location_id
      AND sm.condition = 'sellable';

    v_needed := v_lock_var.needed_qty;
    IF v_available < v_needed THEN
      RAISE EXCEPTION 'Not enough stock for % (available %, needed %).',
        (SELECT pv.sku FROM public.product_variants pv WHERE pv.id = v_lock_var.variant_id),
        v_available, v_needed;
    END IF;
  END LOOP;

  -- Recompute every line on the server using dated tax_rates and whole-paise integer arithmetic.
  FOR v_item IN
    SELECT
      ii.id,
      ii.variant_id,
      ii.quantity,
      ii.unit_price_paise,
      ii.discount_paise,
      ii.discount_bps,
      ii.price_includes_gst,
      ii.tax_rate_id,
      ii.product_name,
      ii.variant_label,
      ii.hsn_code,
      ii.unit,
      p.name AS prod_name,
      p.hsn_code AS prod_hsn,
      p.unit AS prod_unit,
      p.tax_rate_id AS prod_tax_rate_id,
      pv.variant_label AS pv_label
    FROM public.invoice_items ii
    LEFT JOIN public.product_variants pv
      ON pv.business_id = ii.business_id AND pv.id = ii.variant_id
    LEFT JOIN public.products p
      ON p.business_id = pv.business_id AND p.id = pv.product_id
    WHERE ii.business_id = v_inv.business_id
      AND ii.invoice_id = v_inv.id
    ORDER BY ii.created_at ASC, ii.id ASC
  LOOP
    -- Business without GSTIN must not charge GST.
    IF NOT v_has_gstin THEN
      v_tax_rate_bps := 0;
    ELSE
      SELECT tr.rate_bps INTO v_tax_rate_bps
      FROM public.tax_rates tr
      WHERE tr.id = COALESCE(v_item.tax_rate_id, v_item.prod_tax_rate_id)
        AND tr.effective_from <= v_inv.invoice_date
        AND (tr.effective_to IS NULL OR tr.effective_to >= v_inv.invoice_date);

      IF v_tax_rate_bps IS NULL THEN
        RAISE EXCEPTION 'GST rate for "%" is not valid on invoice date %.',
          COALESCE(v_item.prod_name, v_item.product_name), v_inv.invoice_date;
      END IF;
    END IF;

    IF v_tax_rate_bps > 0 THEN
      v_any_taxable := true;
    END IF;

    v_gross := private.round_half_away(v_item.quantity * v_item.unit_price_paise::numeric, 1);

    IF v_item.discount_bps > 0 THEN
      v_discount := private.round_half_away(v_gross::numeric * v_item.discount_bps::numeric, 10000);
    ELSE
      v_discount := LEAST(v_item.discount_paise, v_gross);
    END IF;

    v_after_discount := GREATEST(v_gross - v_discount, 0);

    IF v_item.price_includes_gst AND v_tax_rate_bps > 0 THEN
      v_taxable := private.round_half_away(v_after_discount::numeric * 10000, (10000 + v_tax_rate_bps)::numeric);
      IF v_is_same_state THEN
        v_cgst := private.round_half_away((v_after_discount - v_taxable)::numeric, 2);
        v_sgst := (v_after_discount - v_taxable) - v_cgst;
        v_igst := 0;
      ELSE
        v_cgst := 0;
        v_sgst := 0;
        v_igst := v_after_discount - v_taxable;
      END IF;
    ELSE
      v_taxable := v_after_discount;
      IF v_is_same_state THEN
        v_cgst := private.round_half_away(v_taxable::numeric * v_tax_rate_bps::numeric, 20000);
        v_sgst := v_cgst;
        v_igst := 0;
      ELSE
        v_cgst := 0;
        v_sgst := 0;
        v_igst := private.round_half_away(v_taxable::numeric * v_tax_rate_bps::numeric, 10000);
      END IF;
    END IF;

    v_line_total := v_taxable + v_cgst + v_sgst + v_igst;

    UPDATE public.invoice_items
    SET product_name = COALESCE(v_item.prod_name, v_item.product_name),
        variant_label = COALESCE(v_item.pv_label, v_item.variant_label),
        hsn_code = CASE WHEN v_has_gstin THEN COALESCE(v_item.prod_hsn, v_item.hsn_code) ELSE NULL END,
        unit = COALESCE(v_item.prod_unit, v_item.unit),
        tax_rate_id = CASE WHEN v_has_gstin THEN COALESCE(v_item.tax_rate_id, v_item.prod_tax_rate_id) ELSE NULL END,
        tax_rate_bps = v_tax_rate_bps,
        discount_paise = v_discount,
        taxable_paise = v_taxable,
        cgst_paise = v_cgst,
        sgst_paise = v_sgst,
        igst_paise = v_igst,
        cess_paise = 0,
        line_total_paise = v_line_total,
        updated_at = now()
    WHERE id = v_item.id
      AND business_id = v_inv.business_id;

    v_sum_discount := v_sum_discount + v_discount;
    v_sum_taxable := v_sum_taxable + v_taxable;
    v_sum_cgst := v_sum_cgst + v_cgst;
    v_sum_sgst := v_sum_sgst + v_sgst;
    v_sum_igst := v_sum_igst + v_igst;
  END LOOP;

  v_subtotal := v_sum_taxable + v_sum_cgst + v_sum_sgst + v_sum_igst;
  v_grand_total := private.round_half_away(v_subtotal::numeric, 100) * 100;
  v_round_off := v_grand_total - v_subtotal;

  v_doc_title := CASE
    WHEN NOT v_has_gstin THEN 'Invoice'
    WHEN NOT v_any_taxable THEN 'Bill of Supply'
    ELSE 'Tax Invoice'
  END;

  -- Locate or create invoice series for (business_id, gst_registration_id, financial_year), then lock & increment.
  SELECT s.id INTO v_series_id
  FROM public.invoice_series s
  WHERE s.business_id = v_inv.business_id
    AND s.gst_registration_id = v_gst.id
    AND s.financial_year = v_fy
    AND s.is_active = true
  LIMIT 1;

  IF v_series_id IS NULL THEN
    INSERT INTO public.invoice_series (
      business_id, gst_registration_id, financial_year, prefix, separator, next_number, padding, is_active, created_by
    ) VALUES (
      v_inv.business_id, v_gst.id, v_fy, 'BB', '/', 1, 4, true, v_uid
    )
    ON CONFLICT (business_id, gst_registration_id, financial_year) DO NOTHING;

    SELECT s.id INTO v_series_id
    FROM public.invoice_series s
    WHERE s.business_id = v_inv.business_id
      AND s.gst_registration_id = v_gst.id
      AND s.financial_year = v_fy
    LIMIT 1;
  END IF;

  UPDATE public.invoice_series s
  SET next_number = s.next_number + 1,
      updated_at = now()
  WHERE s.id = v_series_id
    AND s.business_id = v_inv.business_id
  RETURNING s.prefix, s.separator, s.next_number - 1, s.padding
  INTO v_prefix, v_separator, v_issued, v_padding;

  v_number := v_prefix || v_separator || v_fy || v_separator
    || lpad(v_issued::text, GREATEST(v_padding, char_length(v_issued::text)), '0');

  IF char_length(v_number) > 16 THEN
    RAISE EXCEPTION 'Generated invoice number exceeds 16 characters: %', v_number;
  END IF;

  -- Build point-in-time snapshots (seller, buyer, and safe bank snapshot — staff never reads bank_accounts directly).
  SELECT s.name INTO v_seller_state_name FROM public.states s WHERE s.code = v_gst.state_code;
  SELECT s.name INTO v_pos_state_name FROM public.states s WHERE s.code = v_inv.place_of_supply_state_code;

  IF v_inv.customer_id IS NOT NULL THEN
    SELECT * INTO v_cust FROM public.customers c
    WHERE c.business_id = v_inv.business_id AND c.id = v_inv.customer_id;
    SELECT s.name INTO v_buyer_state_name FROM public.states s WHERE s.code = COALESCE(v_cust.state_code, v_inv.place_of_supply_state_code);
  ELSE
    v_buyer_state_name := v_pos_state_name;
  END IF;

  SELECT * INTO v_bank
  FROM public.bank_accounts ba
  WHERE ba.business_id = v_inv.business_id
    AND ba.is_active = true
  ORDER BY ba.is_default DESC, ba.created_at ASC
  LIMIT 1;

  -- Reduce stock for each line item linked to a product variant.
  FOR v_item IN
    SELECT ii.variant_id, SUM(ii.quantity)::numeric(12,3) AS qty
    FROM public.invoice_items ii
    WHERE ii.business_id = v_inv.business_id
      AND ii.invoice_id = v_inv.id
      AND ii.variant_id IS NOT NULL
    GROUP BY ii.variant_id
  LOOP
    INSERT INTO public.stock_movements (
      business_id, variant_id, location_id, movement_type, condition, quantity,
      reference_type, reference_id, notes, created_by
    ) VALUES (
      v_inv.business_id, v_item.variant_id, v_inv.stock_location_id, 'sale', 'sellable', -v_item.qty,
      'invoice', v_inv.id, 'Invoice ' || v_number, v_uid
    );
  END LOOP;

  -- Lock invoice as final.
  UPDATE public.invoices
  SET gst_registration_id = v_gst.id,
      invoice_series_id = v_series_id,
      invoice_number = v_number,
      financial_year = v_fy,
      document_title = v_doc_title,
      status = 'final',
      finalise_key = COALESCE(v_clean_key, finalise_key),
      discount_paise = v_sum_discount,
      taxable_paise = v_sum_taxable,
      cgst_paise = v_sum_cgst,
      sgst_paise = v_sum_sgst,
      igst_paise = v_sum_igst,
      cess_paise = 0,
      round_off_paise = v_round_off,
      total_paise = v_grand_total,
      seller_snapshot = jsonb_build_object(
        'name', COALESCE(v_gst.trade_name, v_biz.name),
        'legal_name', v_gst.legal_name,
        'gstin', v_gst.gstin,
        'enrolment_no', COALESCE(v_gst.enrolment_no, v_biz.enrolment_no),
        'address_line1', v_gst.address_line1,
        'address_line2', v_gst.address_line2,
        'city', v_gst.city,
        'state_code', v_gst.state_code,
        'state_name', COALESCE(v_seller_state_name, ''),
        'pincode', COALESCE(v_gst.pincode, ''),
        'phone', COALESCE(v_biz.phone, ''),
        'email', COALESCE(v_biz.email, '')
      ),
      buyer_snapshot = CASE
        WHEN v_cust.id IS NOT NULL THEN jsonb_build_object(
          'name', COALESCE(v_cust.name, 'Walk-in Customer'),
          'address_line1', COALESCE(v_cust.address_line1, ''),
          'address_line2', COALESCE(v_cust.address_line2, ''),
          'city', COALESCE(v_cust.city, ''),
          'state_code', COALESCE(v_cust.state_code, v_inv.place_of_supply_state_code),
          'state_name', COALESCE(v_buyer_state_name, ''),
          'pincode', COALESCE(v_cust.pincode, ''),
          'phone', COALESCE(v_cust.phone, ''),
          'email', COALESCE(v_cust.email, ''),
          'gstin', v_cust.gstin
        )
        ELSE jsonb_build_object(
          'name', COALESCE(NULLIF(btrim(COALESCE(v_inv.buyer_snapshot ->> 'name', '')), ''), 'Walk-in Customer'),
          'address_line1', COALESCE(v_inv.buyer_snapshot ->> 'address_line1', ''),
          'address_line2', COALESCE(v_inv.buyer_snapshot ->> 'address_line2', ''),
          'city', COALESCE(v_inv.buyer_snapshot ->> 'city', ''),
          'state_code', v_inv.place_of_supply_state_code,
          'state_name', COALESCE(v_pos_state_name, ''),
          'pincode', COALESCE(v_inv.buyer_snapshot ->> 'pincode', ''),
          'phone', COALESCE(v_inv.buyer_snapshot ->> 'phone', ''),
          'gstin', v_inv.buyer_snapshot ->> 'gstin'
        )
      END,
      bank_snapshot = CASE
        WHEN v_bank.id IS NOT NULL THEN jsonb_build_object(
          'account_name', v_bank.account_name,
          'bank_name', COALESCE(v_bank.bank_name, ''),
          'account_number', COALESCE(v_bank.account_number, ''),
          'ifsc_code', COALESCE(v_bank.ifsc_code, ''),
          'branch', COALESCE(v_bank.branch, ''),
          'upi_id', COALESCE(v_bank.upi_id, '')
        )
        ELSE '{}'::jsonb
      END,
      updated_at = now()
  WHERE id = v_inv.id
    AND business_id = v_inv.business_id;

  RETURN jsonb_build_object(
    'id', v_inv.id,
    'invoice_number', v_number,
    'document_title', v_doc_title,
    'status', 'final',
    'taxable_paise', v_sum_taxable,
    'cgst_paise', v_sum_cgst,
    'sgst_paise', v_sum_sgst,
    'igst_paise', v_sum_igst,
    'round_off_paise', v_round_off,
    'total_paise', v_grand_total,
    'already_final', false
  );
END;
$$;

-- 9. Atomic invoice cancel RPC (owner/admin only, reason required, restores stock via opposite movements).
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

  -- Cancel invoice (keeps original number and all amounts/snapshots unchanged).
  UPDATE public.invoices
  SET status = 'cancelled',
      cancelled_at = now(),
      cancelled_by = v_uid,
      cancel_reason = v_clean_reason,
      updated_at = now()
  WHERE id = v_inv.id
    AND business_id = v_inv.business_id;

  -- Insert opposite stock movements for every original sale movement on this invoice.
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

REVOKE ALL ON FUNCTION public.transfer_stock(uuid, uuid, uuid, uuid, numeric, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.record_stock_movement(uuid, uuid, uuid, text, numeric, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.finalise_invoice(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.cancel_invoice(uuid, text) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.transfer_stock(uuid, uuid, uuid, uuid, numeric, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.record_stock_movement(uuid, uuid, uuid, text, numeric, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.finalise_invoice(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_invoice(uuid, text) TO authenticated;
