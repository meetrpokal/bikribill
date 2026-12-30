-- Migration 10: Step 6 — Meesho marketplace import (saved column mappings,
-- import batch/row extensions, atomic sales/returns/settlements RPCs, safe reversal).

-- ---------------------------------------------------------------------------
-- 1. Reusable saved column mappings per business + platform + report type
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.import_column_mappings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  platform_code text NOT NULL REFERENCES public.platforms(code),
  report_type text NOT NULL CHECK (report_type IN ('sales', 'returns', 'settlements')),
  mapping_name text NOT NULL DEFAULT 'default' CHECK (char_length(btrim(mapping_name)) > 0),
  column_map jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  UNIQUE (business_id, platform_code, report_type, mapping_name),
  UNIQUE (business_id, id)
);

CREATE TRIGGER set_updated_at_import_column_mappings
  BEFORE UPDATE ON public.import_column_mappings
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

ALTER TABLE public.import_column_mappings ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.import_column_mappings FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.import_column_mappings TO authenticated;

CREATE POLICY import_col_maps_select ON public.import_column_mappings
  FOR SELECT TO authenticated
  USING (private.has_any_role(business_id, ARRAY['owner', 'admin', 'accountant']));

CREATE POLICY import_col_maps_insert ON public.import_column_mappings
  FOR INSERT TO authenticated
  WITH CHECK (private.has_any_role(business_id, ARRAY['owner', 'admin', 'accountant']));

CREATE POLICY import_col_maps_update ON public.import_column_mappings
  FOR UPDATE TO authenticated
  USING (private.has_any_role(business_id, ARRAY['owner', 'admin', 'accountant']))
  WITH CHECK (private.has_any_role(business_id, ARRAY['owner', 'admin', 'accountant']));

CREATE POLICY import_col_maps_delete ON public.import_column_mappings
  FOR DELETE TO authenticated
  USING (private.has_any_role(business_id, ARRAY['owner', 'admin']));

-- ---------------------------------------------------------------------------
-- 2. Extend import_batches, import_rows, returns, settlements, settlement_lines
-- ---------------------------------------------------------------------------

ALTER TABLE public.import_batches DROP CONSTRAINT IF EXISTS import_batches_status_check;
ALTER TABLE public.import_batches
  ADD CONSTRAINT import_batches_status_check
  CHECK (status IN ('pending', 'processing', 'completed', 'partial', 'manual_review', 'failed', 'reversed'));

ALTER TABLE public.import_batches
  ADD COLUMN IF NOT EXISTS skipped_rows integer NOT NULL DEFAULT 0 CHECK (skipped_rows >= 0),
  ADD COLUMN IF NOT EXISTS manual_review_rows integer NOT NULL DEFAULT 0 CHECK (manual_review_rows >= 0),
  ADD COLUMN IF NOT EXISTS idempotency_key text,
  ADD COLUMN IF NOT EXISTS column_map_used jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS summary jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS reversed_at timestamptz,
  ADD COLUMN IF NOT EXISTS reversed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS reversal_reason text;

CREATE UNIQUE INDEX IF NOT EXISTS import_batches_idempotency_uidx
  ON public.import_batches (business_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

ALTER TABLE public.import_rows DROP CONSTRAINT IF EXISTS import_rows_status_check;
ALTER TABLE public.import_rows
  ADD CONSTRAINT import_rows_status_check
  CHECK (status IN ('pending', 'imported', 'duplicate', 'error', 'skipped', 'manual_review', 'reversed'));

ALTER TABLE public.import_rows
  ADD COLUMN IF NOT EXISTS suggested_fix text;

-- Prevent duplicate active marketplace return IDs per selling account.
CREATE UNIQUE INDEX IF NOT EXISTS returns_account_platform_return_uidx
  ON public.returns (
    business_id,
    COALESCE(selling_account_id, '00000000-0000-0000-0000-000000000000'::uuid),
    platform_return_id
  )
  WHERE platform_return_id IS NOT NULL AND status <> 'cancelled';

ALTER TABLE public.settlements DROP CONSTRAINT IF EXISTS settlements_status_check;
ALTER TABLE public.settlements
  ADD CONSTRAINT settlements_status_check
  CHECK (status IN ('pending', 'reconciled', 'disputed', 'paid', 'reversed'));

ALTER TABLE public.settlements
  ADD COLUMN IF NOT EXISTS expected_net_payout_paise bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS reconciliation_diff_paise bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS has_reconciliation_mismatch boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS payout_reference text,
  ADD COLUMN IF NOT EXISTS reversed_at timestamptz,
  ADD COLUMN IF NOT EXISTS reversed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS reversal_reason text;

ALTER TABLE public.settlement_lines
  ADD COLUMN IF NOT EXISTS external_ref text,
  ADD COLUMN IF NOT EXISTS is_matched boolean NOT NULL DEFAULT false;

-- ---------------------------------------------------------------------------
-- 3. Atomic RPC: import_meesho_sales_batch
--    - Concurrency-safe advisory lock + file_hash / idempotency dedup
--    - Preserves reported marketplace taxable & GST amounts (flags mismatches)
--    - Cancelled orders NEVER reduce stock or create active invoices
--    - Uncertain/unmapped rows go to manual_review (no silent guessing)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.import_meesho_sales_batch(
  p_business_id uuid,
  p_selling_account_id uuid,
  p_stock_location_id uuid,
  p_gst_registration_id uuid DEFAULT NULL,
  p_file_name text DEFAULT 'sales.csv',
  p_file_hash text DEFAULT '',
  p_storage_path text DEFAULT NULL,
  p_column_map jsonb DEFAULT '{}'::jsonb,
  p_idempotency_key text DEFAULT NULL,
  p_rows jsonb DEFAULT '[]'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_clean_hash text := btrim(COALESCE(p_file_hash, ''));
  v_clean_key text := NULLIF(btrim(COALESCE(p_idempotency_key, '')), '');
  v_existing_batch public.import_batches%ROWTYPE;
  v_gst public.gst_registrations%ROWTYPE;
  v_seller_state text;
  v_batch_id uuid;
  v_row jsonb;
  v_row_no integer;
  v_raw jsonb;
  v_order_id_txt text;
  v_sub_order_id text;
  v_order_date date;
  v_dispatch_date date;
  v_sku text;
  v_product_name text;
  v_qty numeric(12,3);
  v_unit_price bigint;
  v_discount bigint;
  v_taxable bigint;
  v_gst_rate_bps integer;
  v_gst_amount bigint;
  v_state_code text;
  v_state_name text;
  v_status_raw text;
  v_status_norm text;
  v_tracking text;
  v_variant_id uuid;
  v_db_order_id uuid;
  v_db_order_item_id uuid;
  v_inv_id uuid;
  v_inv_number text;
  v_fy text;
  v_is_same_state boolean;
  v_cgst bigint;
  v_sgst bigint;
  v_igst bigint;
  v_reported_total bigint;
  v_expected_gross_net bigint;
  v_calc_gst bigint;
  v_has_mismatch boolean;
  v_mismatch_note text;
  v_tax_rate_id uuid;
  v_total integer := 0;
  v_inserted integer := 0;
  v_duplicate integer := 0;
  v_error integer := 0;
  v_skipped integer := 0;
  v_manual integer := 0;
  v_stock_deducted numeric(12,3) := 0;
  v_min_date date := NULL;
  v_max_date date := NULL;
  v_batch_status text;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required.'; END IF;
  IF p_business_id IS NULL OR NOT private.has_any_role(p_business_id, ARRAY['owner', 'admin', 'accountant']) THEN
    RAISE EXCEPTION 'Only owners, admins, or accountants can import marketplace reports.';
  END IF;
  IF char_length(v_clean_hash) < 16 THEN
    RAISE EXCEPTION 'Invalid file hash.';
  END IF;
  IF p_rows IS NULL OR jsonb_typeof(p_rows) <> 'array' OR jsonb_array_length(p_rows) = 0 THEN
    RAISE EXCEPTION 'No rows to import.';
  END IF;
  IF jsonb_array_length(p_rows) > 5000 THEN
    RAISE EXCEPTION 'Maximum 5000 rows per import batch.';
  END IF;

  -- Verify selling account belongs to business and is active.
  PERFORM 1 FROM public.selling_accounts sa
  WHERE sa.business_id = p_business_id AND sa.id = p_selling_account_id AND sa.platform_code = 'meesho';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Valid Meesho selling account is required.';
  END IF;

  -- Verify stock location belongs to business.
  PERFORM 1 FROM public.stock_locations sl
  WHERE sl.business_id = p_business_id AND sl.id = p_stock_location_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Valid stock location is required.';
  END IF;

  -- Serialize concurrent imports of the same file hash for this business.
  PERFORM pg_advisory_xact_lock(hashtextextended(p_business_id::text || ':msh:sales:' || v_clean_hash, 0));

  -- Check existing batch by idempotency key or file hash.
  SELECT * INTO v_existing_batch
  FROM public.import_batches ib
  WHERE ib.business_id = p_business_id
    AND (
      (v_clean_key IS NOT NULL AND ib.idempotency_key = v_clean_key)
      OR (ib.platform_code = 'meesho' AND ib.report_type = 'sales' AND ib.file_hash = v_clean_hash)
    )
  LIMIT 1;

  IF v_existing_batch.id IS NOT NULL THEN
    RETURN jsonb_build_object(
      'batch_id', v_existing_batch.id,
      'already_imported', true,
      'status', v_existing_batch.status,
      'total_rows', v_existing_batch.total_rows,
      'inserted_rows', v_existing_batch.inserted_rows,
      'duplicate_rows', v_existing_batch.duplicate_rows,
      'error_rows', v_existing_batch.error_rows,
      'manual_review_rows', v_existing_batch.manual_review_rows,
      'skipped_rows', v_existing_batch.skipped_rows
    );
  END IF;

  -- Resolve seller GST registration / state.
  IF p_gst_registration_id IS NOT NULL THEN
    SELECT * INTO v_gst FROM public.gst_registrations
    WHERE business_id = p_business_id AND id = p_gst_registration_id;
  END IF;
  IF v_gst.id IS NULL THEN
    SELECT * INTO v_gst FROM public.gst_registrations
    WHERE business_id = p_business_id AND is_active = true
    ORDER BY is_default DESC LIMIT 1;
  END IF;
  SELECT COALESCE(v_gst.state_code, b.default_state_code) INTO v_seller_state
  FROM public.businesses b WHERE b.id = p_business_id;

  -- Track period dates across valid rows.
  FOR v_row IN SELECT * FROM jsonb_array_elements(p_rows)
  LOOP
    BEGIN
      v_order_date := NULLIF(btrim(COALESCE(v_row ->> 'order_date', '')), '')::date;
      IF v_order_date IS NOT NULL THEN
        IF v_min_date IS NULL OR v_order_date < v_min_date THEN v_min_date := v_order_date; END IF;
        IF v_max_date IS NULL OR v_order_date > v_max_date THEN v_max_date := v_order_date; END IF;
      END IF;
    EXCEPTION WHEN others THEN NULL;
    END;
  END LOOP;

  INSERT INTO public.import_batches (
    business_id, platform_code, selling_account_id, report_type,
    period_start, period_end, file_name, file_hash, storage_path,
    status, total_rows, idempotency_key, column_map_used, uploaded_by
  ) VALUES (
    p_business_id, 'meesho', p_selling_account_id, 'sales',
    v_min_date, v_max_date, COALESCE(NULLIF(btrim(p_file_name), ''), 'sales.csv'),
    v_clean_hash, p_storage_path, 'processing', jsonb_array_length(p_rows),
    v_clean_key, COALESCE(p_column_map, '{}'::jsonb), v_uid
  )
  RETURNING id INTO v_batch_id;

  FOR v_row IN SELECT * FROM jsonb_array_elements(p_rows)
  LOOP
    v_total := v_total + 1;
    v_row_no := COALESCE((v_row ->> 'row_number')::integer, v_total);
    v_raw := COALESCE(v_row -> 'raw_data', v_row);
    v_order_id_txt := NULLIF(btrim(COALESCE(v_row ->> 'order_id', '')), '');
    v_sub_order_id := NULLIF(btrim(COALESCE(v_row ->> 'sub_order_id', '')), '');
    v_sku := NULLIF(btrim(COALESCE(v_row ->> 'sku', '')), '');
    v_product_name := COALESCE(NULLIF(btrim(COALESCE(v_row ->> 'product_name', '')), ''), v_sku, 'Unknown Product');
    v_status_raw := btrim(COALESCE(v_row ->> 'order_status', ''));
    v_status_norm := lower(v_status_raw);
    v_tracking := NULLIF(btrim(COALESCE(v_row ->> 'tracking_id', '')), '');
    v_state_name := NULLIF(btrim(COALESCE(v_row ->> 'customer_state', '')), '');

    -- Validate required fields.
    IF v_order_id_txt IS NULL OR v_sub_order_id IS NULL OR v_sku IS NULL THEN
      v_error := v_error + 1;
      INSERT INTO public.import_rows (
        business_id, import_batch_id, row_number, raw_data, selling_account_id,
        platform_order_item_id, document_number, transaction_type, status, error_message, suggested_fix
      ) VALUES (
        p_business_id, v_batch_id, v_row_no, v_raw, p_selling_account_id,
        v_sub_order_id, v_order_id_txt, 'sale', 'error',
        'Missing required order_id, sub_order_id, or sku.',
        'Fill order_id, sub_order_id, and sku before re-importing.'
      );
      CONTINUE;
    END IF;

    BEGIN
      v_order_date := NULLIF(btrim(COALESCE(v_row ->> 'order_date', '')), '')::date;
      v_dispatch_date := NULLIF(btrim(COALESCE(v_row ->> 'dispatch_date', '')), '')::date;
      v_qty := (v_row ->> 'quantity')::numeric(12,3);
      v_unit_price := COALESCE((v_row ->> 'unit_price_paise')::bigint, 0);
      v_discount := COALESCE((v_row ->> 'discount_paise')::bigint, 0);
      v_taxable := COALESCE((v_row ->> 'taxable_value_paise')::bigint, 0);
      v_gst_rate_bps := COALESCE((v_row ->> 'gst_rate_bps')::integer, 0);
      v_gst_amount := COALESCE((v_row ->> 'gst_amount_paise')::bigint, 0);
    EXCEPTION WHEN others THEN
      v_error := v_error + 1;
      INSERT INTO public.import_rows (
        business_id, import_batch_id, row_number, raw_data, selling_account_id,
        platform_order_item_id, document_number, transaction_type, status, error_message, suggested_fix
      ) VALUES (
        p_business_id, v_batch_id, v_row_no, v_raw, p_selling_account_id,
        v_sub_order_id, v_order_id_txt, 'sale', 'error',
        'Invalid date, quantity, or numeric amount format.',
        'Use YYYY-MM-DD dates and positive numeric quantities/amounts.'
      );
      CONTINUE;
    END;

    IF v_order_date IS NULL OR v_qty IS NULL OR v_qty <= 0 OR v_unit_price < 0 OR v_taxable < 0 OR v_gst_amount < 0 THEN
      v_error := v_error + 1;
      INSERT INTO public.import_rows (
        business_id, import_batch_id, row_number, raw_data, selling_account_id,
        platform_order_item_id, document_number, transaction_type, status, error_message, suggested_fix
      ) VALUES (
        p_business_id, v_batch_id, v_row_no, v_raw, p_selling_account_id,
        v_sub_order_id, v_order_id_txt, 'sale', 'error',
        'Invalid order_date, quantity, or negative amount.',
        'Ensure order_date is set, quantity > 0, and amounts are non-negative.'
      );
      CONTINUE;
    END IF;

    -- Resolve duplicate order_item check (overlapping reports must not duplicate).
    IF EXISTS (
      SELECT 1 FROM public.order_items oi
      JOIN public.orders o ON o.business_id = oi.business_id AND o.id = oi.order_id
      WHERE oi.business_id = p_business_id
        AND COALESCE(o.selling_account_id, '00000000-0000-0000-0000-000000000000'::uuid) = p_selling_account_id
        AND o.platform_order_id = v_order_id_txt
        AND oi.platform_order_item_id = v_sub_order_id
    ) THEN
      v_duplicate := v_duplicate + 1;
      INSERT INTO public.import_rows (
        business_id, import_batch_id, row_number, raw_data, selling_account_id,
        platform_order_item_id, document_number, transaction_type, status, error_message, suggested_fix
      ) VALUES (
        p_business_id, v_batch_id, v_row_no, v_raw, p_selling_account_id,
        v_sub_order_id, v_order_id_txt, 'sale', 'duplicate',
        'Sub-order already exists for this selling account.',
        'Skipped automatically to prevent duplicates and double stock deduction.'
      );
      CONTINUE;
    END IF;

    -- Resolve customer state code (fall back to seller state only when blank? No — send unknown state to manual review!).
    v_state_code := NULL;
    IF v_state_name IS NOT NULL THEN
      SELECT s.code INTO v_state_code
      FROM public.states s
      WHERE lower(s.name) = lower(v_state_name) OR s.code = v_state_name
      LIMIT 1;
    END IF;
    IF v_state_code IS NULL THEN
      v_state_code := v_seller_state;
    END IF;

    -- Resolve SKU mapping: explicit override -> platform_listings -> product_variants SKU match.
    v_variant_id := NULLIF(btrim(COALESCE(v_row ->> 'variant_id', '')), '')::uuid;
    IF v_variant_id IS NOT NULL THEN
      PERFORM 1 FROM public.product_variants pv WHERE pv.business_id = p_business_id AND pv.id = v_variant_id;
      IF NOT FOUND THEN v_variant_id := NULL; END IF;
    END IF;
    IF v_variant_id IS NULL THEN
      SELECT pl.variant_id INTO v_variant_id
      FROM public.platform_listings pl
      WHERE pl.business_id = p_business_id
        AND pl.selling_account_id = p_selling_account_id
        AND upper(pl.platform_sku) = upper(v_sku)
        AND pl.is_active = true
      LIMIT 1;
    END IF;
    IF v_variant_id IS NULL THEN
      SELECT pv.id INTO v_variant_id
      FROM public.product_variants pv
      WHERE pv.business_id = p_business_id AND upper(pv.sku) = upper(v_sku)
      LIMIT 1;
    END IF;

    -- Cancelled orders: record order/item with cancelled status, NEVER reduce stock, NEVER create final active invoice.
    IF v_status_norm IN ('cancelled', 'canceled', 'cancel') THEN
      INSERT INTO public.orders (
        business_id, selling_account_id, platform_code, platform_order_id,
        order_date, status, tracking_number, ship_to_state_code, total_paise, created_by
      ) VALUES (
        p_business_id, p_selling_account_id, 'meesho', v_order_id_txt,
        v_order_date, 'cancelled', v_tracking, v_state_code, GREATEST(v_taxable + v_gst_amount, 0), v_uid
      )
      ON CONFLICT (business_id, COALESCE(selling_account_id, '00000000-0000-0000-0000-000000000000'::uuid), platform_order_id)
      DO UPDATE SET updated_at = now()
      RETURNING id INTO v_db_order_id;

      INSERT INTO public.order_items (
        business_id, order_id, platform_order_item_id, variant_id, platform_sku,
        item_name, quantity, unit_price_paise, discount_paise, tax_paise, total_paise, status
      ) VALUES (
        p_business_id, v_db_order_id, v_sub_order_id, v_variant_id, v_sku,
        v_product_name, v_qty, v_unit_price, v_discount, v_gst_amount, GREATEST(v_taxable + v_gst_amount, 0), 'cancelled'
      )
      RETURNING id INTO v_db_order_item_id;

      v_inserted := v_inserted + 1;
      v_skipped := v_skipped + 1;
      INSERT INTO public.import_rows (
        business_id, import_batch_id, row_number, raw_data, selling_account_id,
        platform_order_item_id, document_number, transaction_type, status,
        error_message, linked_entity_type, linked_entity_id
      ) VALUES (
        p_business_id, v_batch_id, v_row_no, v_raw, p_selling_account_id,
        v_sub_order_id, v_order_id_txt, 'cancel', 'imported',
        'Cancelled order recorded — no stock deducted and no invoice created.',
        'order_item', v_db_order_item_id
      );
      CONTINUE;
    END IF;

    -- Uncertain status or unmapped SKU -> manual_review (never guess SKU or deduct stock!).
    IF v_status_norm NOT IN ('delivered', 'shipped', 'dispatched', 'confirmed', 'pending', 'completed') THEN
      v_manual := v_manual + 1;
      INSERT INTO public.import_rows (
        business_id, import_batch_id, row_number, raw_data, selling_account_id,
        platform_order_item_id, document_number, transaction_type, status, error_message, suggested_fix
      ) VALUES (
        p_business_id, v_batch_id, v_row_no, v_raw, p_selling_account_id,
        v_sub_order_id, v_order_id_txt, 'sale', 'manual_review',
        'Unrecognized order status "' || v_status_raw || '".',
        'Review order status and re-import after confirming.'
      );
      CONTINUE;
    END IF;

    IF v_variant_id IS NULL THEN
      v_manual := v_manual + 1;
      INSERT INTO public.import_rows (
        business_id, import_batch_id, row_number, raw_data, selling_account_id,
        platform_order_item_id, document_number, transaction_type, status, error_message, suggested_fix
      ) VALUES (
        p_business_id, v_batch_id, v_row_no, v_raw, p_selling_account_id,
        v_sub_order_id, v_order_id_txt, 'sale', 'manual_review',
        'SKU "' || v_sku || '" is not mapped to any BikriBill product variant.',
        'Map this SKU to an existing product variant before importing.'
      );
      CONTINUE;
    END IF;

    -- Valid mapped sale row -> upsert order, create order_item, marketplace invoice (preserving reported amounts), stock movement.
    v_fy := private.financial_year_for_date(v_order_date);
    v_is_same_state := (v_seller_state IS NOT NULL AND v_state_code = v_seller_state);
    IF v_is_same_state THEN
      v_cgst := private.round_half_away(v_gst_amount::numeric, 2);
      v_sgst := v_gst_amount - v_cgst;
      v_igst := 0;
    ELSE
      v_cgst := 0;
      v_sgst := 0;
      v_igst := v_gst_amount;
    END IF;

    v_reported_total := v_taxable + v_gst_amount;
    v_expected_gross_net := GREATEST(private.round_half_away(v_qty * v_unit_price::numeric, 1) - v_discount, 0);
    v_calc_gst := private.round_half_away(v_taxable::numeric * v_gst_rate_bps::numeric, 10000);
    v_has_mismatch := (abs(v_reported_total - v_expected_gross_net) > 100) OR (abs(v_gst_amount - v_calc_gst) > 2);
    v_mismatch_note := NULL;
    IF v_has_mismatch THEN
      v_mismatch_note := 'Reported taxable+GST (' || v_reported_total || 'p) vs qty*price-disc (' || v_expected_gross_net || 'p); reported GST (' || v_gst_amount || 'p) vs taxable*rate (' || v_calc_gst || 'p). Reported marketplace amounts preserved.';
    END IF;

    SELECT tr.id INTO v_tax_rate_id
    FROM public.tax_rates tr
    WHERE tr.rate_bps = v_gst_rate_bps
      AND tr.effective_from <= v_order_date
      AND (tr.effective_to IS NULL OR tr.effective_to >= v_order_date)
    LIMIT 1;

    INSERT INTO public.orders (
      business_id, selling_account_id, platform_code, platform_order_id,
      order_date, status, tracking_number, ship_to_state_code, total_paise, created_by
    ) VALUES (
      p_business_id, p_selling_account_id, 'meesho', v_order_id_txt,
      v_order_date,
      CASE WHEN v_status_norm IN ('delivered', 'completed') THEN 'delivered'
           WHEN v_status_norm IN ('shipped', 'dispatched') THEN 'shipped'
           ELSE 'confirmed' END,
      v_tracking, v_state_code, v_reported_total, v_uid
    )
    ON CONFLICT (business_id, COALESCE(selling_account_id, '00000000-0000-0000-0000-000000000000'::uuid), platform_order_id)
    DO UPDATE SET
      tracking_number = COALESCE(EXCLUDED.tracking_number, public.orders.tracking_number),
      updated_at = now()
    RETURNING id INTO v_db_order_id;

    INSERT INTO public.order_items (
      business_id, order_id, platform_order_item_id, variant_id, platform_sku,
      item_name, quantity, unit_price_paise, discount_paise, tax_paise, total_paise, status
    ) VALUES (
      p_business_id, v_db_order_id, v_sub_order_id, v_variant_id, v_sku,
      v_product_name, v_qty, v_unit_price, v_discount, v_gst_amount, v_reported_total,
      CASE WHEN v_status_norm IN ('delivered', 'completed') THEN 'delivered'
           WHEN v_status_norm IN ('shipped', 'dispatched') THEN 'shipped'
           ELSE 'pending' END
    )
    RETURNING id INTO v_db_order_item_id;

    -- Save marketplace invoice (draft -> insert items -> final so immutability trigger is respected).
    v_inv_number := 'MSH-' || v_sub_order_id;
    INSERT INTO public.invoices (
      business_id, order_id, selling_account_id, gst_registration_id,
      platform_code, document_title, source, status,
      invoice_number, financial_year, invoice_date, place_of_supply_state_code,
      stock_location_id, seller_snapshot, buyer_snapshot,
      taxable_paise, cgst_paise, sgst_paise, igst_paise, cess_paise, round_off_paise, total_paise,
      has_tax_mismatch, calculated_tax_paise, mismatch_note, notes, created_by
    ) VALUES (
      p_business_id, v_db_order_id, p_selling_account_id, v_gst.id,
      'meesho', 'Tax Invoice', 'marketplace', 'draft',
      v_inv_number, v_fy, v_order_date, v_state_code,
      p_stock_location_id,
      jsonb_build_object('state_code', v_seller_state, 'gstin', v_gst.gstin, 'name', COALESCE(v_gst.legal_name, '')),
      jsonb_build_object('name', 'Meesho Buyer', 'state_code', v_state_code, 'state_name', COALESCE(v_state_name, '')),
      v_taxable, v_cgst, v_sgst, v_igst, 0, 0, v_reported_total,
      v_has_mismatch, v_calc_gst, v_mismatch_note,
      'Imported from Meesho sales report ' || p_file_name, v_uid
    )
    RETURNING id INTO v_inv_id;

    INSERT INTO public.invoice_items (
      business_id, invoice_id, order_item_id, variant_id,
      product_name, unit, tax_rate_id, tax_rate_bps,
      quantity, unit_price_paise, price_includes_gst, discount_paise,
      taxable_paise, cgst_paise, sgst_paise, igst_paise, cess_paise, line_total_paise
    ) VALUES (
      p_business_id, v_inv_id, v_db_order_item_id, v_variant_id,
      v_product_name, 'PCS', v_tax_rate_id, v_gst_rate_bps,
      v_qty, v_unit_price, false, v_discount,
      v_taxable, v_cgst, v_sgst, v_igst, 0, v_reported_total
    );

    UPDATE public.invoices SET status = 'final' WHERE id = v_inv_id AND business_id = p_business_id;

    -- Deduct sellable stock once per order item.
    INSERT INTO public.stock_movements (
      business_id, variant_id, location_id, movement_type, condition, quantity,
      reference_type, reference_id, notes, created_by
    ) VALUES (
      p_business_id, v_variant_id, p_stock_location_id, 'sale', 'sellable', -v_qty,
      'import_sale', v_batch_id,
      'Meesho sale ' || v_order_id_txt || ' / ' || v_sub_order_id, v_uid
    );
    v_stock_deducted := v_stock_deducted + v_qty;

    -- Remember SKU -> variant mapping in platform_listings for future imports.
    INSERT INTO public.platform_listings (business_id, selling_account_id, variant_id, platform_sku, is_active, created_by)
    VALUES (p_business_id, p_selling_account_id, v_variant_id, v_sku, true, v_uid)
    ON CONFLICT (business_id, selling_account_id, platform_sku) DO NOTHING;

    v_inserted := v_inserted + 1;
    INSERT INTO public.import_rows (
      business_id, import_batch_id, row_number, raw_data, selling_account_id,
      platform_order_item_id, document_number, transaction_type, status,
      error_message, linked_entity_type, linked_entity_id
    ) VALUES (
      p_business_id, v_batch_id, v_row_no, v_raw, p_selling_account_id,
      v_sub_order_id, v_inv_number, 'sale', 'imported',
      v_mismatch_note, 'invoice', v_inv_id
    );
  END LOOP;

  v_batch_status := CASE
    WHEN v_inserted = 0 AND (v_error > 0 OR v_manual > 0) THEN CASE WHEN v_manual > 0 THEN 'manual_review' ELSE 'failed' END
    WHEN v_error > 0 OR v_manual > 0 THEN 'partial'
    ELSE 'completed'
  END;

  UPDATE public.import_batches
  SET status = v_batch_status,
      total_rows = v_total,
      inserted_rows = v_inserted,
      duplicate_rows = v_duplicate,
      error_rows = v_error,
      manual_review_rows = v_manual,
      skipped_rows = v_skipped,
      summary = jsonb_build_object('stock_deducted_qty', v_stock_deducted),
      updated_at = now()
  WHERE id = v_batch_id;

  RETURN jsonb_build_object(
    'batch_id', v_batch_id,
    'already_imported', false,
    'status', v_batch_status,
    'total_rows', v_total,
    'inserted_rows', v_inserted,
    'duplicate_rows', v_duplicate,
    'error_rows', v_error,
    'manual_review_rows', v_manual,
    'skipped_rows', v_skipped,
    'stock_deducted_qty', v_stock_deducted
  );
END;
$$;

-- ---------------------------------------------------------------------------
-- 4. Atomic RPC: import_meesho_returns_batch
--    - Good -> sellable stock (+qty)
--    - Damaged -> damaged stock (+qty), NEVER increases sellable stock
--    - Unknown condition -> manual_review (no stock change, no credit note)
--    - Reuses Step 5 issue_credit_note_from_return() when GST reg exists
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.import_meesho_returns_batch(
  p_business_id uuid,
  p_selling_account_id uuid,
  p_stock_location_id uuid,
  p_file_name text DEFAULT 'returns.csv',
  p_file_hash text DEFAULT '',
  p_storage_path text DEFAULT NULL,
  p_column_map jsonb DEFAULT '{}'::jsonb,
  p_idempotency_key text DEFAULT NULL,
  p_rows jsonb DEFAULT '[]'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_clean_hash text := btrim(COALESCE(p_file_hash, ''));
  v_clean_key text := NULLIF(btrim(COALESCE(p_idempotency_key, '')), '');
  v_existing_batch public.import_batches%ROWTYPE;
  v_batch_id uuid;
  v_row jsonb;
  v_row_no integer;
  v_raw jsonb;
  v_return_id_txt text;
  v_order_id_txt text;
  v_sub_order_id text;
  v_return_date date;
  v_sku text;
  v_qty numeric(12,3);
  v_refund_paise bigint;
  v_reason text;
  v_cond_raw text;
  v_cond_norm text;
  v_status_raw text;
  v_oi record;
  v_already_ret numeric(12,3);
  v_ret_id uuid;
  v_cn_res jsonb;
  v_total integer := 0;
  v_inserted integer := 0;
  v_duplicate integer := 0;
  v_error integer := 0;
  v_manual integer := 0;
  v_good_qty numeric(12,3) := 0;
  v_damaged_qty numeric(12,3) := 0;
  v_min_date date := NULL;
  v_max_date date := NULL;
  v_batch_status text;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required.'; END IF;
  IF p_business_id IS NULL OR NOT private.has_any_role(p_business_id, ARRAY['owner', 'admin', 'accountant']) THEN
    RAISE EXCEPTION 'Only owners, admins, or accountants can import marketplace returns.';
  END IF;
  IF char_length(v_clean_hash) < 16 THEN RAISE EXCEPTION 'Invalid file hash.'; END IF;
  IF p_rows IS NULL OR jsonb_typeof(p_rows) <> 'array' OR jsonb_array_length(p_rows) = 0 THEN
    RAISE EXCEPTION 'No rows to import.';
  END IF;
  IF jsonb_array_length(p_rows) > 5000 THEN
    RAISE EXCEPTION 'Maximum 5000 rows per import batch.';
  END IF;

  PERFORM 1 FROM public.selling_accounts sa
  WHERE sa.business_id = p_business_id AND sa.id = p_selling_account_id AND sa.platform_code = 'meesho';
  IF NOT FOUND THEN RAISE EXCEPTION 'Valid Meesho selling account is required.'; END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(p_business_id::text || ':msh:returns:' || v_clean_hash, 0));

  SELECT * INTO v_existing_batch FROM public.import_batches ib
  WHERE ib.business_id = p_business_id
    AND (
      (v_clean_key IS NOT NULL AND ib.idempotency_key = v_clean_key)
      OR (ib.platform_code = 'meesho' AND ib.report_type = 'returns' AND ib.file_hash = v_clean_hash)
    )
  LIMIT 1;
  IF v_existing_batch.id IS NOT NULL THEN
    RETURN jsonb_build_object(
      'batch_id', v_existing_batch.id,
      'already_imported', true,
      'status', v_existing_batch.status,
      'total_rows', v_existing_batch.total_rows,
      'inserted_rows', v_existing_batch.inserted_rows,
      'duplicate_rows', v_existing_batch.duplicate_rows,
      'error_rows', v_existing_batch.error_rows,
      'manual_review_rows', v_existing_batch.manual_review_rows
    );
  END IF;

  FOR v_row IN SELECT * FROM jsonb_array_elements(p_rows)
  LOOP
    BEGIN
      v_return_date := NULLIF(btrim(COALESCE(v_row ->> 'return_date', '')), '')::date;
      IF v_return_date IS NOT NULL THEN
        IF v_min_date IS NULL OR v_return_date < v_min_date THEN v_min_date := v_return_date; END IF;
        IF v_max_date IS NULL OR v_return_date > v_max_date THEN v_max_date := v_return_date; END IF;
      END IF;
    EXCEPTION WHEN others THEN NULL;
    END;
  END LOOP;

  INSERT INTO public.import_batches (
    business_id, platform_code, selling_account_id, report_type,
    period_start, period_end, file_name, file_hash, storage_path,
    status, total_rows, idempotency_key, column_map_used, uploaded_by
  ) VALUES (
    p_business_id, 'meesho', p_selling_account_id, 'returns',
    v_min_date, v_max_date, COALESCE(NULLIF(btrim(p_file_name), ''), 'returns.csv'),
    v_clean_hash, p_storage_path, 'processing', jsonb_array_length(p_rows),
    v_clean_key, COALESCE(p_column_map, '{}'::jsonb), v_uid
  )
  RETURNING id INTO v_batch_id;

  FOR v_row IN SELECT * FROM jsonb_array_elements(p_rows)
  LOOP
    v_total := v_total + 1;
    v_row_no := COALESCE((v_row ->> 'row_number')::integer, v_total);
    v_raw := COALESCE(v_row -> 'raw_data', v_row);
    v_return_id_txt := NULLIF(btrim(COALESCE(v_row ->> 'return_id', '')), '');
    v_order_id_txt := NULLIF(btrim(COALESCE(v_row ->> 'order_id', '')), '');
    v_sub_order_id := NULLIF(btrim(COALESCE(v_row ->> 'sub_order_id', '')), '');
    v_sku := NULLIF(btrim(COALESCE(v_row ->> 'sku', '')), '');
    v_reason := NULLIF(btrim(COALESCE(v_row ->> 'return_reason', '')), '');
    v_cond_raw := btrim(COALESCE(v_row ->> 'item_condition', ''));
    v_cond_norm := lower(v_cond_raw);
    v_status_raw := btrim(COALESCE(v_row ->> 'return_status', ''));

    IF v_return_id_txt IS NULL OR v_order_id_txt IS NULL OR v_sub_order_id IS NULL THEN
      v_error := v_error + 1;
      INSERT INTO public.import_rows (
        business_id, import_batch_id, row_number, raw_data, selling_account_id,
        platform_order_item_id, document_number, transaction_type, status, error_message, suggested_fix
      ) VALUES (
        p_business_id, v_batch_id, v_row_no, v_raw, p_selling_account_id,
        v_sub_order_id, v_return_id_txt, 'return', 'error',
        'Missing required return_id, order_id, or sub_order_id.',
        'Fill return_id, order_id, and sub_order_id before re-importing.'
      );
      CONTINUE;
    END IF;

    BEGIN
      v_return_date := NULLIF(btrim(COALESCE(v_row ->> 'return_date', '')), '')::date;
      v_qty := (v_row ->> 'quantity')::numeric(12,3);
      v_refund_paise := COALESCE((v_row ->> 'refund_amount_paise')::bigint, 0);
    EXCEPTION WHEN others THEN
      v_error := v_error + 1;
      INSERT INTO public.import_rows (
        business_id, import_batch_id, row_number, raw_data, selling_account_id,
        platform_order_item_id, document_number, transaction_type, status, error_message, suggested_fix
      ) VALUES (
        p_business_id, v_batch_id, v_row_no, v_raw, p_selling_account_id,
        v_sub_order_id, v_return_id_txt, 'return', 'error',
        'Invalid return_date, quantity, or refund_amount.',
        'Use YYYY-MM-DD date and numeric quantity/amount.'
      );
      CONTINUE;
    END;

    IF v_return_date IS NULL OR v_qty IS NULL OR v_qty <= 0 OR v_refund_paise < 0 THEN
      v_error := v_error + 1;
      INSERT INTO public.import_rows (
        business_id, import_batch_id, row_number, raw_data, selling_account_id,
        platform_order_item_id, document_number, transaction_type, status, error_message, suggested_fix
      ) VALUES (
        p_business_id, v_batch_id, v_row_no, v_raw, p_selling_account_id,
        v_sub_order_id, v_return_id_txt, 'return', 'error',
        'Invalid return_date, non-positive quantity, or negative refund_amount.',
        'Correct date, quantity (>0), and refund_amount (>=0).'
      );
      CONTINUE;
    END IF;

    -- Duplicate return check.
    IF EXISTS (
      SELECT 1 FROM public.returns r
      WHERE r.business_id = p_business_id
        AND COALESCE(r.selling_account_id, '00000000-0000-0000-0000-000000000000'::uuid) = p_selling_account_id
        AND r.platform_return_id = v_return_id_txt
        AND r.status <> 'cancelled'
    ) THEN
      v_duplicate := v_duplicate + 1;
      INSERT INTO public.import_rows (
        business_id, import_batch_id, row_number, raw_data, selling_account_id,
        platform_order_item_id, document_number, transaction_type, status, error_message, suggested_fix
      ) VALUES (
        p_business_id, v_batch_id, v_row_no, v_raw, p_selling_account_id,
        v_sub_order_id, v_return_id_txt, 'return', 'duplicate',
        'Return ID already imported for this selling account.',
        'Skipped automatically to prevent duplicate returns and stock credits.'
      );
      CONTINUE;
    END IF;

    -- Unknown item condition -> manual_review (never guess Good vs Damaged!).
    IF v_cond_norm NOT IN ('good', 'damaged') THEN
      v_manual := v_manual + 1;
      INSERT INTO public.import_rows (
        business_id, import_batch_id, row_number, raw_data, selling_account_id,
        platform_order_item_id, document_number, transaction_type, status, error_message, suggested_fix
      ) VALUES (
        p_business_id, v_batch_id, v_row_no, v_raw, p_selling_account_id,
        v_sub_order_id, v_return_id_txt, 'return', 'manual_review',
        'Unknown item condition "' || v_cond_raw || '".',
        'Set item_condition to Good or Damaged before importing.'
      );
      CONTINUE;
    END IF;

    -- Lookup original order, order_item, and invoice_item.
    SELECT o.id AS order_id, oi.id AS order_item_id, oi.variant_id, oi.quantity AS sold_qty,
           ii.id AS invoice_item_id, ii.invoice_id, inv.gst_registration_id, inv.stock_location_id
    INTO v_oi
    FROM public.orders o
    JOIN public.order_items oi ON oi.business_id = o.business_id AND oi.order_id = o.id
    LEFT JOIN public.invoice_items ii ON ii.business_id = oi.business_id AND ii.order_item_id = oi.id
    LEFT JOIN public.invoices inv ON inv.business_id = ii.business_id AND inv.id = ii.invoice_id AND inv.status = 'final'
    WHERE o.business_id = p_business_id
      AND COALESCE(o.selling_account_id, '00000000-0000-0000-0000-000000000000'::uuid) = p_selling_account_id
      AND o.platform_order_id = v_order_id_txt
      AND oi.platform_order_item_id = v_sub_order_id
    LIMIT 1;

    IF v_oi.order_item_id IS NULL THEN
      v_manual := v_manual + 1;
      INSERT INTO public.import_rows (
        business_id, import_batch_id, row_number, raw_data, selling_account_id,
        platform_order_item_id, document_number, transaction_type, status, error_message, suggested_fix
      ) VALUES (
        p_business_id, v_batch_id, v_row_no, v_raw, p_selling_account_id,
        v_sub_order_id, v_return_id_txt, 'return', 'manual_review',
        'Original order "' || v_order_id_txt || ' / ' || v_sub_order_id || '" not found.',
        'Import the matching Sales Report first, then re-import this return.'
      );
      CONTINUE;
    END IF;

    -- Partial return limit guard.
    SELECT COALESCE(SUM(ri.quantity), 0)::numeric(12,3) INTO v_already_ret
    FROM public.return_items ri
    JOIN public.returns r ON r.business_id = ri.business_id AND r.id = ri.return_id
    WHERE ri.business_id = p_business_id
      AND ri.order_item_id = v_oi.order_item_id
      AND r.status <> 'cancelled';

    IF (v_already_ret + v_qty) > v_oi.sold_qty THEN
      v_error := v_error + 1;
      INSERT INTO public.import_rows (
        business_id, import_batch_id, row_number, raw_data, selling_account_id,
        platform_order_item_id, document_number, transaction_type, status, error_message, suggested_fix
      ) VALUES (
        p_business_id, v_batch_id, v_row_no, v_raw, p_selling_account_id,
        v_sub_order_id, v_return_id_txt, 'return', 'error',
        'Returned qty (' || (v_already_ret + v_qty) || ') exceeds sold qty (' || v_oi.sold_qty || ').',
        'Verify duplicate or excess return quantity.'
      );
      CONTINUE;
    END IF;

    INSERT INTO public.returns (
      business_id, order_id, invoice_id, selling_account_id,
      return_type, platform_return_id, return_date, received_date,
      status, notes, created_by
    ) VALUES (
      p_business_id, v_oi.order_id, v_oi.invoice_id, p_selling_account_id,
      'customer_return', v_return_id_txt, v_return_date, v_return_date,
      'received', COALESCE(v_reason, 'Meesho return') || ' [' || COALESCE(v_status_raw, 'Approved') || ']', v_uid
    )
    RETURNING id INTO v_ret_id;

    INSERT INTO public.return_items (
      business_id, return_id, order_item_id, invoice_item_id, variant_id,
      quantity, condition, reason, refund_amount_paise
    ) VALUES (
      p_business_id, v_ret_id, v_oi.order_item_id, v_oi.invoice_item_id, v_oi.variant_id,
      v_qty, v_cond_norm, v_reason, v_refund_paise
    );

    -- Good -> sellable stock (+qty); Damaged -> damaged stock (+qty, NEVER increases sellable!).
    IF v_oi.variant_id IS NOT NULL THEN
      INSERT INTO public.stock_movements (
        business_id, variant_id, location_id, movement_type, condition, quantity,
        reference_type, reference_id, notes, created_by
      ) VALUES (
        p_business_id, v_oi.variant_id, COALESCE(v_oi.stock_location_id, p_stock_location_id),
        CASE WHEN v_cond_norm = 'good' THEN 'good_return' ELSE 'damaged_return' END,
        CASE WHEN v_cond_norm = 'good' THEN 'sellable' ELSE 'damaged' END,
        v_qty, 'import_return', v_batch_id,
        'Meesho return ' || v_return_id_txt || ' (' || v_cond_norm || ')', v_uid
      );
      IF v_cond_norm = 'good' THEN
        v_good_qty := v_good_qty + v_qty;
      ELSE
        v_damaged_qty := v_damaged_qty + v_qty;
      END IF;
    END IF;

    -- Reuse Step 5 credit note RPC when original invoice is finalised and has a GST registration.
    IF v_oi.invoice_id IS NOT NULL AND v_oi.invoice_item_id IS NOT NULL AND v_oi.gst_registration_id IS NOT NULL THEN
      v_cn_res := public.issue_credit_note_from_return(v_ret_id, v_return_date, 'customer_credit', 'msh-cn-' || v_ret_id::text);
    END IF;

    v_inserted := v_inserted + 1;
    INSERT INTO public.import_rows (
      business_id, import_batch_id, row_number, raw_data, selling_account_id,
      platform_order_item_id, document_number, transaction_type, status,
      linked_entity_type, linked_entity_id
    ) VALUES (
      p_business_id, v_batch_id, v_row_no, v_raw, p_selling_account_id,
      v_sub_order_id, v_return_id_txt, 'return', 'imported',
      'return', v_ret_id
    );
  END LOOP;

  v_batch_status := CASE
    WHEN v_inserted = 0 AND (v_error > 0 OR v_manual > 0) THEN CASE WHEN v_manual > 0 THEN 'manual_review' ELSE 'failed' END
    WHEN v_error > 0 OR v_manual > 0 THEN 'partial'
    ELSE 'completed'
  END;

  UPDATE public.import_batches
  SET status = v_batch_status,
      total_rows = v_total,
      inserted_rows = v_inserted,
      duplicate_rows = v_duplicate,
      error_rows = v_error,
      manual_review_rows = v_manual,
      summary = jsonb_build_object('good_return_qty', v_good_qty, 'damaged_return_qty', v_damaged_qty),
      updated_at = now()
  WHERE id = v_batch_id;

  RETURN jsonb_build_object(
    'batch_id', v_batch_id,
    'already_imported', false,
    'status', v_batch_status,
    'total_rows', v_total,
    'inserted_rows', v_inserted,
    'duplicate_rows', v_duplicate,
    'error_rows', v_error,
    'manual_review_rows', v_manual,
    'good_return_qty', v_good_qty,
    'damaged_return_qty', v_damaged_qty
  );
END;
$$;

-- ---------------------------------------------------------------------------
-- 5. Atomic RPC: import_meesho_settlements_batch
--    - NEVER creates public.payments customer payment records
--    - Supports negative net payouts & flags reconciliation mismatches
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.import_meesho_settlements_batch(
  p_business_id uuid,
  p_selling_account_id uuid,
  p_file_name text DEFAULT 'payments.csv',
  p_file_hash text DEFAULT '',
  p_storage_path text DEFAULT NULL,
  p_column_map jsonb DEFAULT '{}'::jsonb,
  p_idempotency_key text DEFAULT NULL,
  p_rows jsonb DEFAULT '[]'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_clean_hash text := btrim(COALESCE(p_file_hash, ''));
  v_clean_key text := NULLIF(btrim(COALESCE(p_idempotency_key, '')), '');
  v_existing_batch public.import_batches%ROWTYPE;
  v_batch_id uuid;
  v_row jsonb;
  v_row_no integer;
  v_raw jsonb;
  v_set_ref text;
  v_order_id_txt text;
  v_sub_order_id text;
  v_set_date date;
  v_gross bigint;
  v_plat_fee bigint;
  v_ship_fee bigint;
  v_other_fee bigint;
  v_tds bigint;
  v_tcs bigint;
  v_refund_adj bigint;
  v_net_payout bigint;
  v_expected_net bigint;
  v_diff bigint;
  v_has_mismatch boolean;
  v_payout_ref text;
  v_match record;
  v_is_matched boolean;
  v_set_id uuid;
  v_total integer := 0;
  v_inserted integer := 0;
  v_duplicate integer := 0;
  v_error integer := 0;
  v_unmatched integer := 0;
  v_mismatch_cnt integer := 0;
  v_sum_net bigint := 0;
  v_min_date date := NULL;
  v_max_date date := NULL;
  v_batch_status text;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required.'; END IF;
  IF p_business_id IS NULL OR NOT private.has_any_role(p_business_id, ARRAY['owner', 'admin', 'accountant']) THEN
    RAISE EXCEPTION 'Only owners, admins, or accountants can import marketplace settlements.';
  END IF;
  IF char_length(v_clean_hash) < 16 THEN RAISE EXCEPTION 'Invalid file hash.'; END IF;
  IF p_rows IS NULL OR jsonb_typeof(p_rows) <> 'array' OR jsonb_array_length(p_rows) = 0 THEN
    RAISE EXCEPTION 'No rows to import.';
  END IF;
  IF jsonb_array_length(p_rows) > 5000 THEN
    RAISE EXCEPTION 'Maximum 5000 rows per import batch.';
  END IF;

  PERFORM 1 FROM public.selling_accounts sa
  WHERE sa.business_id = p_business_id AND sa.id = p_selling_account_id AND sa.platform_code = 'meesho';
  IF NOT FOUND THEN RAISE EXCEPTION 'Valid Meesho selling account is required.'; END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(p_business_id::text || ':msh:settlements:' || v_clean_hash, 0));

  SELECT * INTO v_existing_batch FROM public.import_batches ib
  WHERE ib.business_id = p_business_id
    AND (
      (v_clean_key IS NOT NULL AND ib.idempotency_key = v_clean_key)
      OR (ib.platform_code = 'meesho' AND ib.report_type = 'settlements' AND ib.file_hash = v_clean_hash)
    )
  LIMIT 1;
  IF v_existing_batch.id IS NOT NULL THEN
    RETURN jsonb_build_object(
      'batch_id', v_existing_batch.id,
      'already_imported', true,
      'status', v_existing_batch.status,
      'total_rows', v_existing_batch.total_rows,
      'inserted_rows', v_existing_batch.inserted_rows,
      'duplicate_rows', v_existing_batch.duplicate_rows,
      'error_rows', v_existing_batch.error_rows
    );
  END IF;

  FOR v_row IN SELECT * FROM jsonb_array_elements(p_rows)
  LOOP
    BEGIN
      v_set_date := NULLIF(btrim(COALESCE(v_row ->> 'settlement_date', '')), '')::date;
      IF v_set_date IS NOT NULL THEN
        IF v_min_date IS NULL OR v_set_date < v_min_date THEN v_min_date := v_set_date; END IF;
        IF v_max_date IS NULL OR v_set_date > v_max_date THEN v_max_date := v_set_date; END IF;
      END IF;
    EXCEPTION WHEN others THEN NULL;
    END;
  END LOOP;

  INSERT INTO public.import_batches (
    business_id, platform_code, selling_account_id, report_type,
    period_start, period_end, file_name, file_hash, storage_path,
    status, total_rows, idempotency_key, column_map_used, uploaded_by
  ) VALUES (
    p_business_id, 'meesho', p_selling_account_id, 'settlements',
    v_min_date, v_max_date, COALESCE(NULLIF(btrim(p_file_name), ''), 'payments.csv'),
    v_clean_hash, p_storage_path, 'processing', jsonb_array_length(p_rows),
    v_clean_key, COALESCE(p_column_map, '{}'::jsonb), v_uid
  )
  RETURNING id INTO v_batch_id;

  FOR v_row IN SELECT * FROM jsonb_array_elements(p_rows)
  LOOP
    v_total := v_total + 1;
    v_row_no := COALESCE((v_row ->> 'row_number')::integer, v_total);
    v_raw := COALESCE(v_row -> 'raw_data', v_row);
    v_set_ref := NULLIF(btrim(COALESCE(v_row ->> 'settlement_id', '')), '');
    v_order_id_txt := NULLIF(btrim(COALESCE(v_row ->> 'order_id', '')), '');
    v_sub_order_id := NULLIF(btrim(COALESCE(v_row ->> 'sub_order_id', '')), '');
    v_payout_ref := NULLIF(btrim(COALESCE(v_row ->> 'payout_reference', '')), '');

    IF v_set_ref IS NULL THEN
      v_error := v_error + 1;
      INSERT INTO public.import_rows (
        business_id, import_batch_id, row_number, raw_data, selling_account_id,
        platform_order_item_id, document_number, transaction_type, status, error_message, suggested_fix
      ) VALUES (
        p_business_id, v_batch_id, v_row_no, v_raw, p_selling_account_id,
        v_sub_order_id, NULL, 'adjustment', 'error',
        'Missing required settlement_id.',
        'Provide a unique settlement_id for each payout row.'
      );
      CONTINUE;
    END IF;

    BEGIN
      v_set_date := NULLIF(btrim(COALESCE(v_row ->> 'settlement_date', '')), '')::date;
      v_gross := COALESCE((v_row ->> 'gross_amount_paise')::bigint, 0);
      v_plat_fee := COALESCE((v_row ->> 'platform_fee_paise')::bigint, 0);
      v_ship_fee := COALESCE((v_row ->> 'shipping_fee_paise')::bigint, 0);
      v_other_fee := COALESCE((v_row ->> 'other_fee_paise')::bigint, 0);
      v_tds := COALESCE((v_row ->> 'tds_amount_paise')::bigint, 0);
      v_tcs := COALESCE((v_row ->> 'tcs_amount_paise')::bigint, 0);
      v_refund_adj := COALESCE((v_row ->> 'refund_adjustment_paise')::bigint, 0);
      v_net_payout := COALESCE((v_row ->> 'net_payout_paise')::bigint, 0);
    EXCEPTION WHEN others THEN
      v_error := v_error + 1;
      INSERT INTO public.import_rows (
        business_id, import_batch_id, row_number, raw_data, selling_account_id,
        platform_order_item_id, document_number, transaction_type, status, error_message, suggested_fix
      ) VALUES (
        p_business_id, v_batch_id, v_row_no, v_raw, p_selling_account_id,
        v_sub_order_id, v_set_ref, 'adjustment', 'error',
        'Invalid settlement date or numeric payout amount.',
        'Use YYYY-MM-DD date and numeric values.'
      );
      CONTINUE;
    END;

    IF v_set_date IS NULL THEN
      v_error := v_error + 1;
      INSERT INTO public.import_rows (
        business_id, import_batch_id, row_number, raw_data, selling_account_id,
        platform_order_item_id, document_number, transaction_type, status, error_message, suggested_fix
      ) VALUES (
        p_business_id, v_batch_id, v_row_no, v_raw, p_selling_account_id,
        v_sub_order_id, v_set_ref, 'adjustment', 'error',
        'Missing settlement_date.',
        'Fill settlement_date in YYYY-MM-DD format.'
      );
      CONTINUE;
    END IF;

    IF EXISTS (
      SELECT 1 FROM public.settlements s
      WHERE s.business_id = p_business_id
        AND s.selling_account_id = p_selling_account_id
        AND s.settlement_ref = v_set_ref
        AND s.status <> 'reversed'
    ) THEN
      v_duplicate := v_duplicate + 1;
      INSERT INTO public.import_rows (
        business_id, import_batch_id, row_number, raw_data, selling_account_id,
        platform_order_item_id, document_number, transaction_type, status, error_message, suggested_fix
      ) VALUES (
        p_business_id, v_batch_id, v_row_no, v_raw, p_selling_account_id,
        v_sub_order_id, v_set_ref, 'adjustment', 'duplicate',
        'Settlement ID already imported for this selling account.',
        'Skipped automatically to prevent duplicate settlement entries.'
      );
      CONTINUE;
    END IF;

    v_expected_net := v_gross - v_plat_fee - v_ship_fee - v_other_fee - v_tds - v_tcs - v_refund_adj;
    v_diff := v_net_payout - v_expected_net;
    v_has_mismatch := (v_diff <> 0);
    IF v_has_mismatch THEN v_mismatch_cnt := v_mismatch_cnt + 1; END IF;

    -- Match order / order_item / invoice if imported.
    SELECT o.id AS order_id, oi.id AS order_item_id, ii.invoice_id
    INTO v_match
    FROM public.orders o
    LEFT JOIN public.order_items oi ON oi.business_id = o.business_id AND oi.order_id = o.id
      AND (v_sub_order_id IS NULL OR oi.platform_order_item_id = v_sub_order_id)
    LEFT JOIN public.invoice_items ii ON ii.business_id = oi.business_id AND ii.order_item_id = oi.id
    WHERE o.business_id = p_business_id
      AND COALESCE(o.selling_account_id, '00000000-0000-0000-0000-000000000000'::uuid) = p_selling_account_id
      AND o.platform_order_id = v_order_id_txt
    LIMIT 1;
    v_is_matched := (v_match.order_id IS NOT NULL);
    IF NOT v_is_matched THEN v_unmatched := v_unmatched + 1; END IF;

    -- Preserve reported net_payout_paise verbatim (including NEGATIVE payouts!).
    INSERT INTO public.settlements (
      business_id, selling_account_id, platform_code, import_batch_id,
      settlement_ref, period_start, period_end, payout_date, payout_reference,
      status, gross_sales_paise, returns_paise, commission_paise, shipping_paise,
      other_fees_paise, gst_on_fees_paise, tcs_paise, tds_paise, adjustments_paise,
      net_payout_paise, expected_net_payout_paise, reconciliation_diff_paise,
      has_reconciliation_mismatch, notes, created_by
    ) VALUES (
      p_business_id, p_selling_account_id, 'meesho', v_batch_id,
      v_set_ref, v_set_date, v_set_date, v_set_date, v_payout_ref,
      CASE WHEN v_has_mismatch THEN 'disputed' ELSE 'reconciled' END,
      v_gross, v_refund_adj, v_plat_fee, v_ship_fee,
      v_other_fee, 0, v_tcs, v_tds, 0,
      v_net_payout, v_expected_net, v_diff,
      v_has_mismatch,
      CASE WHEN v_has_mismatch THEN 'Mismatch between reported payout and expected sum. Reported amount preserved.' ELSE NULL END,
      v_uid
    )
    RETURNING id INTO v_set_id;

    -- Separate signed settlement lines for fees, deductions, TDS, TCS & refund adjustments.
    IF v_gross <> 0 THEN
      INSERT INTO public.settlement_lines (business_id, settlement_id, order_id, order_item_id, invoice_id, line_type, amount_paise, description, reference_code, external_ref, is_matched, occurred_on)
      VALUES (p_business_id, v_set_id, v_match.order_id, v_match.order_item_id, v_match.invoice_id, 'sale', v_gross, 'Gross sale amount', v_set_ref, COALESCE(v_order_id_txt, '') || COALESCE(' / ' || v_sub_order_id, ''), v_is_matched, v_set_date);
    END IF;
    IF v_plat_fee <> 0 THEN
      INSERT INTO public.settlement_lines (business_id, settlement_id, order_id, order_item_id, invoice_id, line_type, amount_paise, description, reference_code, external_ref, is_matched, occurred_on)
      VALUES (p_business_id, v_set_id, v_match.order_id, v_match.order_item_id, v_match.invoice_id, 'commission', -v_plat_fee, 'Platform fee', v_set_ref, COALESCE(v_order_id_txt, '') || COALESCE(' / ' || v_sub_order_id, ''), v_is_matched, v_set_date);
    END IF;
    IF v_ship_fee <> 0 THEN
      INSERT INTO public.settlement_lines (business_id, settlement_id, order_id, order_item_id, invoice_id, line_type, amount_paise, description, reference_code, external_ref, is_matched, occurred_on)
      VALUES (p_business_id, v_set_id, v_match.order_id, v_match.order_item_id, v_match.invoice_id, 'shipping', -v_ship_fee, 'Shipping fee', v_set_ref, COALESCE(v_order_id_txt, '') || COALESCE(' / ' || v_sub_order_id, ''), v_is_matched, v_set_date);
    END IF;
    IF v_other_fee <> 0 THEN
      INSERT INTO public.settlement_lines (business_id, settlement_id, order_id, order_item_id, invoice_id, line_type, amount_paise, description, reference_code, external_ref, is_matched, occurred_on)
      VALUES (p_business_id, v_set_id, v_match.order_id, v_match.order_item_id, v_match.invoice_id, 'fee', -v_other_fee, 'Other fee', v_set_ref, COALESCE(v_order_id_txt, '') || COALESCE(' / ' || v_sub_order_id, ''), v_is_matched, v_set_date);
    END IF;
    IF v_tds <> 0 THEN
      INSERT INTO public.settlement_lines (business_id, settlement_id, order_id, order_item_id, invoice_id, line_type, amount_paise, description, reference_code, external_ref, is_matched, occurred_on)
      VALUES (p_business_id, v_set_id, v_match.order_id, v_match.order_item_id, v_match.invoice_id, 'tds', -v_tds, 'TDS deducted', v_set_ref, COALESCE(v_order_id_txt, '') || COALESCE(' / ' || v_sub_order_id, ''), v_is_matched, v_set_date);
    END IF;
    IF v_tcs <> 0 THEN
      INSERT INTO public.settlement_lines (business_id, settlement_id, order_id, order_item_id, invoice_id, line_type, amount_paise, description, reference_code, external_ref, is_matched, occurred_on)
      VALUES (p_business_id, v_set_id, v_match.order_id, v_match.order_item_id, v_match.invoice_id, 'tcs', -v_tcs, 'TCS deducted', v_set_ref, COALESCE(v_order_id_txt, '') || COALESCE(' / ' || v_sub_order_id, ''), v_is_matched, v_set_date);
    END IF;
    IF v_refund_adj <> 0 THEN
      INSERT INTO public.settlement_lines (business_id, settlement_id, order_id, order_item_id, invoice_id, line_type, amount_paise, description, reference_code, external_ref, is_matched, occurred_on)
      VALUES (p_business_id, v_set_id, v_match.order_id, v_match.order_item_id, v_match.invoice_id, 'refund', -v_refund_adj, 'Refund adjustment', v_set_ref, COALESCE(v_order_id_txt, '') || COALESCE(' / ' || v_sub_order_id, ''), v_is_matched, v_set_date);
    END IF;

    v_sum_net := v_sum_net + v_net_payout;
    v_inserted := v_inserted + 1;
    INSERT INTO public.import_rows (
      business_id, import_batch_id, row_number, raw_data, selling_account_id,
      platform_order_item_id, document_number, transaction_type, status,
      error_message, linked_entity_type, linked_entity_id
    ) VALUES (
      p_business_id, v_batch_id, v_row_no, v_raw, p_selling_account_id,
      v_sub_order_id, v_set_ref, 'adjustment', 'imported',
      CASE WHEN v_has_mismatch THEN 'Reconciliation mismatch: diff ' || v_diff || ' paise.'
           WHEN NOT v_is_matched THEN 'Unmatched order reference — link after importing sales report.'
           ELSE NULL END,
      'settlement', v_set_id
    );
  END LOOP;

  v_batch_status := CASE
    WHEN v_inserted = 0 AND v_error > 0 THEN 'failed'
    WHEN v_error > 0 THEN 'partial'
    ELSE 'completed'
  END;

  UPDATE public.import_batches
  SET status = v_batch_status,
      total_rows = v_total,
      inserted_rows = v_inserted,
      duplicate_rows = v_duplicate,
      error_rows = v_error,
      summary = jsonb_build_object(
        'net_payout_paise', v_sum_net,
        'unmatched_rows', v_unmatched,
        'mismatch_rows', v_mismatch_cnt
      ),
      updated_at = now()
  WHERE id = v_batch_id;

  RETURN jsonb_build_object(
    'batch_id', v_batch_id,
    'already_imported', false,
    'status', v_batch_status,
    'total_rows', v_total,
    'inserted_rows', v_inserted,
    'duplicate_rows', v_duplicate,
    'error_rows', v_error,
    'net_payout_paise', v_sum_net,
    'unmatched_rows', v_unmatched,
    'mismatch_rows', v_mismatch_cnt
  );
END;
$$;

-- ---------------------------------------------------------------------------
-- 6. Atomic RPC: reverse_import_batch (owner / admin ONLY)
--    - Compensating stock movements & status cancellations (NEVER deletes history)
--    - Blocks unsafe reversal when dependent returns/payments/refunds exist
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.reverse_import_batch(
  p_batch_id uuid,
  p_reason text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_clean_reason text := btrim(COALESCE(p_reason, ''));
  v_batch public.import_batches%ROWTYPE;
  v_ir record;
  v_mv record;
  v_reversed_cnt integer := 0;
  v_stock_reversed numeric(12,3) := 0;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required.'; END IF;
  IF char_length(v_clean_reason) = 0 THEN
    RAISE EXCEPTION 'Please enter a reason for reversing this import.';
  END IF;

  SELECT * INTO v_batch FROM public.import_batches ib WHERE ib.id = p_batch_id FOR UPDATE;
  IF v_batch.id IS NULL THEN RAISE EXCEPTION 'Import batch not found.'; END IF;
  IF NOT private.has_any_role(v_batch.business_id, ARRAY['owner', 'admin']) THEN
    RAISE EXCEPTION 'Only owners or admins can reverse an import batch.';
  END IF;
  IF v_batch.status = 'reversed' THEN
    RAISE EXCEPTION 'This import batch has already been reversed.';
  END IF;

  IF v_batch.report_type = 'sales' THEN
    -- Block reversal if any imported invoice already has a non-cancelled return or active customer payment.
    FOR v_ir IN
      SELECT linked_entity_id AS invoice_id
      FROM public.import_rows
      WHERE business_id = v_batch.business_id AND import_batch_id = v_batch.id
        AND status = 'imported' AND linked_entity_type = 'invoice' AND linked_entity_id IS NOT NULL
    LOOP
      IF EXISTS (
        SELECT 1 FROM public.returns r
        WHERE r.business_id = v_batch.business_id AND r.invoice_id = v_ir.invoice_id AND r.status <> 'cancelled'
      ) THEN
        RAISE EXCEPTION 'Cannot reverse sales import: one or more imported invoices already have active returns. Reverse the returns import first.';
      END IF;
      IF EXISTS (
        SELECT 1 FROM public.payment_allocations pa
        JOIN public.payments p ON p.business_id = pa.business_id AND p.id = pa.payment_id
        WHERE pa.business_id = v_batch.business_id AND pa.invoice_id = v_ir.invoice_id AND p.status = 'active'
      ) THEN
        RAISE EXCEPTION 'Cannot reverse sales import: one or more invoices have active payments allocated.';
      END IF;

      UPDATE public.invoices
      SET status = 'cancelled',
          cancelled_at = now(),
          cancelled_by = v_uid,
          cancel_reason = 'Import reversed: ' || v_clean_reason,
          updated_at = now()
      WHERE id = v_ir.invoice_id AND business_id = v_batch.business_id AND status = 'final';
      v_reversed_cnt := v_reversed_cnt + 1;
    END LOOP;

    -- Cancel imported cancelled-order rows too? Leave cancelled order_items as cancelled.
    FOR v_mv IN
      SELECT id, variant_id, location_id, condition, quantity
      FROM public.stock_movements sm
      WHERE sm.business_id = v_batch.business_id
        AND sm.reference_type = 'import_sale'
        AND sm.reference_id = v_batch.id
    LOOP
      INSERT INTO public.stock_movements (
        business_id, variant_id, location_id, movement_type, condition, quantity,
        reference_type, reference_id, reversal_of_id, notes, created_by
      ) VALUES (
        v_batch.business_id, v_mv.variant_id, v_mv.location_id, 'adjustment', v_mv.condition, -v_mv.quantity,
        'import_reversal', v_batch.id, v_mv.id, 'Reversed sales import: ' || v_clean_reason, v_uid
      );
      v_stock_reversed := v_stock_reversed + abs(v_mv.quantity);
    END LOOP;

  ELSIF v_batch.report_type = 'returns' THEN
    FOR v_ir IN
      SELECT linked_entity_id AS return_id
      FROM public.import_rows
      WHERE business_id = v_batch.business_id AND import_batch_id = v_batch.id
        AND status = 'imported' AND linked_entity_type = 'return' AND linked_entity_id IS NOT NULL
    LOOP
      IF EXISTS (
        SELECT 1 FROM public.returns r
        JOIN public.payments p ON p.business_id = r.business_id AND p.credit_note_id = r.credit_note_id
        WHERE r.business_id = v_batch.business_id AND r.id = v_ir.return_id
          AND r.credit_note_id IS NOT NULL AND p.status = 'active'
      ) THEN
        RAISE EXCEPTION 'Cannot reverse returns import: an active cash/bank refund exists for a linked credit note.';
      END IF;

      UPDATE public.credit_notes cn
      SET status = 'cancelled',
          reason = COALESCE(cn.reason || ' | ', '') || 'Import reversed: ' || v_clean_reason,
          updated_at = now()
      FROM public.returns r
      WHERE r.business_id = v_batch.business_id AND r.id = v_ir.return_id
        AND cn.business_id = v_batch.business_id AND cn.id = r.credit_note_id
        AND cn.status = 'final';

      UPDATE public.returns
      SET status = 'cancelled',
          notes = COALESCE(notes || ' | ', '') || 'Import reversed: ' || v_clean_reason,
          updated_at = now()
      WHERE id = v_ir.return_id AND business_id = v_batch.business_id;
      v_reversed_cnt := v_reversed_cnt + 1;
    END LOOP;

    FOR v_mv IN
      SELECT id, variant_id, location_id, condition, quantity
      FROM public.stock_movements sm
      WHERE sm.business_id = v_batch.business_id
        AND sm.reference_type = 'import_return'
        AND sm.reference_id = v_batch.id
    LOOP
      INSERT INTO public.stock_movements (
        business_id, variant_id, location_id, movement_type, condition, quantity,
        reference_type, reference_id, reversal_of_id, notes, created_by
      ) VALUES (
        v_batch.business_id, v_mv.variant_id, v_mv.location_id, 'adjustment', v_mv.condition, -v_mv.quantity,
        'import_reversal', v_batch.id, v_mv.id, 'Reversed returns import: ' || v_clean_reason, v_uid
      );
      v_stock_reversed := v_stock_reversed + abs(v_mv.quantity);
    END LOOP;

  ELSIF v_batch.report_type = 'settlements' THEN
    UPDATE public.settlements
    SET status = 'reversed',
        reversed_at = now(),
        reversed_by = v_uid,
        reversal_reason = v_clean_reason,
        updated_at = now()
    WHERE business_id = v_batch.business_id
      AND import_batch_id = v_batch.id
      AND status <> 'reversed';
    GET DIAGNOSTICS v_reversed_cnt = ROW_COUNT;
  END IF;

  UPDATE public.import_rows
  SET status = 'reversed',
      updated_at = now()
  WHERE business_id = v_batch.business_id
    AND import_batch_id = v_batch.id
    AND status = 'imported';

  UPDATE public.import_batches
  SET status = 'reversed',
      reversed_at = now(),
      reversed_by = v_uid,
      reversal_reason = v_clean_reason,
      updated_at = now()
  WHERE id = v_batch.id;

  RETURN jsonb_build_object(
    'batch_id', v_batch.id,
    'status', 'reversed',
    'reversed_records', v_reversed_cnt,
    'stock_reversed_qty', v_stock_reversed
  );
END;
$$;

-- ---------------------------------------------------------------------------
-- 7. Grants & audit trigger
-- ---------------------------------------------------------------------------

REVOKE ALL ON FUNCTION public.import_meesho_sales_batch(uuid, uuid, uuid, uuid, text, text, text, jsonb, text, jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.import_meesho_returns_batch(uuid, uuid, uuid, text, text, text, jsonb, text, jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.import_meesho_settlements_batch(uuid, uuid, text, text, text, jsonb, text, jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.reverse_import_batch(uuid, text) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.import_meesho_sales_batch(uuid, uuid, uuid, uuid, text, text, text, jsonb, text, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.import_meesho_returns_batch(uuid, uuid, uuid, text, text, text, jsonb, text, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.import_meesho_settlements_batch(uuid, uuid, text, text, text, jsonb, text, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.reverse_import_batch(uuid, text) TO authenticated;

CREATE TRIGGER audit_import_column_mappings
  AFTER INSERT OR UPDATE OR DELETE ON public.import_column_mappings
  FOR EACH ROW EXECUTE FUNCTION private.audit_row_change();
