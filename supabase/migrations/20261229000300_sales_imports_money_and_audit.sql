-- Migration 3: sales, marketplace imports, settlements, money, and audit logs.

-- ---------------------------------------------------------------------------
-- 4. Sales
-- ---------------------------------------------------------------------------

CREATE TABLE public.customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  name text,
  phone text,
  email text,
  address_line1 text,
  address_line2 text,
  city text,
  state_code text REFERENCES public.states(code),
  pincode text CHECK (pincode IS NULL OR pincode ~ '^[0-9]{6}$'),
  gstin text CHECK (
    gstin IS NULL OR gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$'
  ),
  customer_type text NOT NULL DEFAULT 'marketplace' CHECK (customer_type IN ('direct', 'marketplace', 'b2b')),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  UNIQUE (business_id, id)
);

CREATE INDEX customers_business_state_idx
  ON public.customers (business_id, state_code);

CREATE TABLE public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  selling_account_id uuid,
  platform_code text NOT NULL REFERENCES public.platforms(code),
  customer_id uuid,
  platform_order_id text NOT NULL CHECK (char_length(btrim(platform_order_id)) > 0),
  order_date date NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (
    status IN ('pending', 'confirmed', 'shipped', 'delivered', 'cancelled', 'returned', 'rto')
  ),
  payment_mode text NOT NULL DEFAULT 'unknown' CHECK (payment_mode IN ('cod', 'prepaid', 'unknown')),
  courier_name text,
  tracking_number text,
  ship_to_state_code text REFERENCES public.states(code),
  ship_to_pincode text CHECK (ship_to_pincode IS NULL OR ship_to_pincode ~ '^[0-9]{6}$'),
  total_paise bigint NOT NULL DEFAULT 0 CHECK (total_paise >= 0),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  FOREIGN KEY (business_id, selling_account_id)
    REFERENCES public.selling_accounts (business_id, id),
  FOREIGN KEY (business_id, customer_id)
    REFERENCES public.customers (business_id, id),
  UNIQUE (business_id, id)
);

CREATE UNIQUE INDEX orders_account_platform_order_uidx
  ON public.orders (
    business_id,
    COALESCE(selling_account_id, '00000000-0000-0000-0000-000000000000'::uuid),
    platform_order_id
  );

CREATE INDEX orders_business_date_idx
  ON public.orders (business_id, order_date DESC);

CREATE TABLE public.order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  order_id uuid NOT NULL,
  platform_order_item_id text,
  variant_id uuid,
  platform_sku text,
  item_name text NOT NULL CHECK (char_length(btrim(item_name)) > 0),
  quantity numeric(12,3) NOT NULL CHECK (quantity > 0),
  unit_price_paise bigint NOT NULL DEFAULT 0 CHECK (unit_price_paise >= 0),
  discount_paise bigint NOT NULL DEFAULT 0 CHECK (discount_paise >= 0),
  tax_paise bigint NOT NULL DEFAULT 0 CHECK (tax_paise >= 0),
  total_paise bigint NOT NULL DEFAULT 0 CHECK (total_paise >= 0),
  status text NOT NULL DEFAULT 'pending' CHECK (
    status IN ('pending', 'shipped', 'delivered', 'cancelled', 'returned', 'rto')
  ),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (business_id, order_id)
    REFERENCES public.orders (business_id, id) ON DELETE CASCADE,
  FOREIGN KEY (business_id, variant_id)
    REFERENCES public.product_variants (business_id, id),
  UNIQUE (business_id, id)
);

CREATE UNIQUE INDEX order_items_platform_item_uidx
  ON public.order_items (business_id, order_id, platform_order_item_id)
  WHERE platform_order_item_id IS NOT NULL;

CREATE TABLE public.invoice_series (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  gst_registration_id uuid NOT NULL,
  financial_year text NOT NULL CHECK (financial_year ~ '^[0-9]{2}-[0-9]{2}$'),
  prefix text NOT NULL DEFAULT 'BB' CHECK (char_length(btrim(prefix)) BETWEEN 1 AND 6),
  separator text NOT NULL DEFAULT '/' CHECK (separator IN ('/', '-', '')),
  next_number integer NOT NULL DEFAULT 1 CHECK (next_number >= 1),
  padding integer NOT NULL DEFAULT 4 CHECK (padding BETWEEN 1 AND 8),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  FOREIGN KEY (business_id, gst_registration_id)
    REFERENCES public.gst_registrations (business_id, id) ON DELETE RESTRICT,
  UNIQUE (business_id, gst_registration_id, financial_year),
  UNIQUE (business_id, id)
);

CREATE TABLE public.invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  order_id uuid,
  selling_account_id uuid,
  gst_registration_id uuid,
  invoice_series_id uuid,
  customer_id uuid,
  source text NOT NULL CHECK (source IN ('marketplace', 'bikribill')),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'final', 'cancelled')),
  invoice_number text NOT NULL CHECK (char_length(btrim(invoice_number)) > 0),
  financial_year text NOT NULL CHECK (financial_year ~ '^[0-9]{2}-[0-9]{2}$'),
  invoice_date date NOT NULL,
  due_date date,
  place_of_supply_state_code text NOT NULL REFERENCES public.states(code),
  is_reverse_charge boolean NOT NULL DEFAULT false,
  -- Point-in-time snapshots so later master data changes never alter old invoices.
  seller_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  buyer_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  -- Monetary amounts in whole paise (bigint).
  taxable_paise bigint NOT NULL DEFAULT 0 CHECK (taxable_paise >= 0),
  cgst_paise bigint NOT NULL DEFAULT 0 CHECK (cgst_paise >= 0),
  sgst_paise bigint NOT NULL DEFAULT 0 CHECK (sgst_paise >= 0),
  igst_paise bigint NOT NULL DEFAULT 0 CHECK (igst_paise >= 0),
  cess_paise bigint NOT NULL DEFAULT 0 CHECK (cess_paise >= 0),
  round_off_paise bigint NOT NULL DEFAULT 0,
  total_paise bigint NOT NULL DEFAULT 0 CHECK (total_paise >= 0),
  -- Keep marketplace reported amounts untouched and flag any mismatch.
  has_tax_mismatch boolean NOT NULL DEFAULT false,
  calculated_tax_paise bigint,
  mismatch_note text,
  cancelled_at timestamptz,
  cancelled_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  cancel_reason text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  FOREIGN KEY (business_id, order_id)
    REFERENCES public.orders (business_id, id),
  FOREIGN KEY (business_id, selling_account_id)
    REFERENCES public.selling_accounts (business_id, id),
  FOREIGN KEY (business_id, gst_registration_id)
    REFERENCES public.gst_registrations (business_id, id),
  FOREIGN KEY (business_id, invoice_series_id)
    REFERENCES public.invoice_series (business_id, id),
  FOREIGN KEY (business_id, customer_id)
    REFERENCES public.customers (business_id, id),
  CHECK (source <> 'bikribill' OR char_length(invoice_number) <= 16),
  CHECK (due_date IS NULL OR due_date >= invoice_date),
  CHECK (financial_year = private.financial_year_for_date(invoice_date)),
  UNIQUE (business_id, id)
);

-- Unique BikriBill invoice number per GSTIN (or unregistered sentinel) and financial year.
CREATE UNIQUE INDEX invoices_bikribill_number_uidx
  ON public.invoices (
    business_id,
    COALESCE(gst_registration_id, '00000000-0000-0000-0000-000000000000'::uuid),
    financial_year,
    invoice_number
  )
  WHERE source = 'bikribill';

-- Keep marketplace's original invoice number unique per selling account.
CREATE UNIQUE INDEX invoices_marketplace_number_uidx
  ON public.invoices (
    business_id,
    COALESCE(selling_account_id, '00000000-0000-0000-0000-000000000000'::uuid),
    invoice_number
  )
  WHERE source = 'marketplace';

CREATE INDEX invoices_business_date_idx
  ON public.invoices (business_id, invoice_date DESC);

CREATE INDEX invoices_order_idx
  ON public.invoices (business_id, order_id)
  WHERE order_id IS NOT NULL;

CREATE TABLE public.invoice_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  invoice_id uuid NOT NULL,
  order_item_id uuid,
  variant_id uuid,
  -- Point-in-time product/tax snapshots.
  product_name text NOT NULL CHECK (char_length(btrim(product_name)) > 0),
  variant_label text,
  hsn_code text,
  unit text NOT NULL DEFAULT 'PCS',
  tax_rate_id uuid REFERENCES public.tax_rates(id),
  tax_rate_bps integer NOT NULL CHECK (tax_rate_bps >= 0 AND tax_rate_bps <= 10000),
  quantity numeric(12,3) NOT NULL CHECK (quantity > 0),
  unit_price_paise bigint NOT NULL CHECK (unit_price_paise >= 0),
  discount_paise bigint NOT NULL DEFAULT 0 CHECK (discount_paise >= 0),
  taxable_paise bigint NOT NULL CHECK (taxable_paise >= 0),
  cgst_paise bigint NOT NULL DEFAULT 0 CHECK (cgst_paise >= 0),
  sgst_paise bigint NOT NULL DEFAULT 0 CHECK (sgst_paise >= 0),
  igst_paise bigint NOT NULL DEFAULT 0 CHECK (igst_paise >= 0),
  cess_paise bigint NOT NULL DEFAULT 0 CHECK (cess_paise >= 0),
  line_total_paise bigint NOT NULL CHECK (line_total_paise >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (business_id, invoice_id)
    REFERENCES public.invoices (business_id, id) ON DELETE CASCADE,
  FOREIGN KEY (business_id, order_item_id)
    REFERENCES public.order_items (business_id, id),
  FOREIGN KEY (business_id, variant_id)
    REFERENCES public.product_variants (business_id, id),
  UNIQUE (business_id, id)
);

CREATE INDEX invoice_items_invoice_idx
  ON public.invoice_items (business_id, invoice_id);

CREATE INDEX invoice_items_order_item_idx
  ON public.invoice_items (business_id, order_item_id)
  WHERE order_item_id IS NOT NULL;

CREATE TABLE public.credit_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  invoice_id uuid,
  order_id uuid,
  selling_account_id uuid,
  gst_registration_id uuid,
  customer_id uuid,
  source text NOT NULL CHECK (source IN ('marketplace', 'bikribill')),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'final', 'cancelled')),
  credit_note_number text NOT NULL CHECK (char_length(btrim(credit_note_number)) > 0),
  financial_year text NOT NULL CHECK (financial_year ~ '^[0-9]{2}-[0-9]{2}$'),
  credit_note_date date NOT NULL,
  reason text,
  place_of_supply_state_code text NOT NULL REFERENCES public.states(code),
  seller_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  buyer_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  taxable_paise bigint NOT NULL DEFAULT 0 CHECK (taxable_paise >= 0),
  cgst_paise bigint NOT NULL DEFAULT 0 CHECK (cgst_paise >= 0),
  sgst_paise bigint NOT NULL DEFAULT 0 CHECK (sgst_paise >= 0),
  igst_paise bigint NOT NULL DEFAULT 0 CHECK (igst_paise >= 0),
  cess_paise bigint NOT NULL DEFAULT 0 CHECK (cess_paise >= 0),
  round_off_paise bigint NOT NULL DEFAULT 0,
  total_paise bigint NOT NULL DEFAULT 0 CHECK (total_paise >= 0),
  has_tax_mismatch boolean NOT NULL DEFAULT false,
  calculated_tax_paise bigint,
  mismatch_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  FOREIGN KEY (business_id, invoice_id)
    REFERENCES public.invoices (business_id, id),
  FOREIGN KEY (business_id, order_id)
    REFERENCES public.orders (business_id, id),
  FOREIGN KEY (business_id, selling_account_id)
    REFERENCES public.selling_accounts (business_id, id),
  FOREIGN KEY (business_id, gst_registration_id)
    REFERENCES public.gst_registrations (business_id, id),
  FOREIGN KEY (business_id, customer_id)
    REFERENCES public.customers (business_id, id),
  CHECK (source <> 'bikribill' OR char_length(credit_note_number) <= 16),
  CHECK (financial_year = private.financial_year_for_date(credit_note_date)),
  UNIQUE (business_id, id)
);

CREATE UNIQUE INDEX credit_notes_bikribill_number_uidx
  ON public.credit_notes (
    business_id,
    COALESCE(gst_registration_id, '00000000-0000-0000-0000-000000000000'::uuid),
    financial_year,
    credit_note_number
  )
  WHERE source = 'bikribill';

CREATE UNIQUE INDEX credit_notes_marketplace_number_uidx
  ON public.credit_notes (
    business_id,
    COALESCE(selling_account_id, '00000000-0000-0000-0000-000000000000'::uuid),
    credit_note_number
  )
  WHERE source = 'marketplace';

CREATE TABLE public.credit_note_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  credit_note_id uuid NOT NULL,
  invoice_item_id uuid,
  order_item_id uuid,
  variant_id uuid,
  product_name text NOT NULL CHECK (char_length(btrim(product_name)) > 0),
  variant_label text,
  hsn_code text,
  unit text NOT NULL DEFAULT 'PCS',
  tax_rate_id uuid REFERENCES public.tax_rates(id),
  tax_rate_bps integer NOT NULL CHECK (tax_rate_bps >= 0 AND tax_rate_bps <= 10000),
  quantity numeric(12,3) NOT NULL CHECK (quantity > 0),
  unit_price_paise bigint NOT NULL CHECK (unit_price_paise >= 0),
  taxable_paise bigint NOT NULL CHECK (taxable_paise >= 0),
  cgst_paise bigint NOT NULL DEFAULT 0 CHECK (cgst_paise >= 0),
  sgst_paise bigint NOT NULL DEFAULT 0 CHECK (sgst_paise >= 0),
  igst_paise bigint NOT NULL DEFAULT 0 CHECK (igst_paise >= 0),
  cess_paise bigint NOT NULL DEFAULT 0 CHECK (cess_paise >= 0),
  line_total_paise bigint NOT NULL CHECK (line_total_paise >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (business_id, credit_note_id)
    REFERENCES public.credit_notes (business_id, id) ON DELETE CASCADE,
  FOREIGN KEY (business_id, invoice_item_id)
    REFERENCES public.invoice_items (business_id, id),
  FOREIGN KEY (business_id, order_item_id)
    REFERENCES public.order_items (business_id, id),
  FOREIGN KEY (business_id, variant_id)
    REFERENCES public.product_variants (business_id, id),
  UNIQUE (business_id, id)
);

CREATE TABLE public.returns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  order_id uuid NOT NULL,
  invoice_id uuid,
  credit_note_id uuid,
  selling_account_id uuid,
  return_type text NOT NULL CHECK (return_type IN ('customer_return', 'rto')),
  platform_return_id text,
  return_date date NOT NULL,
  received_date date,
  status text NOT NULL DEFAULT 'initiated' CHECK (
    status IN ('initiated', 'in_transit', 'received', 'closed', 'cancelled')
  ),
  courier_name text,
  tracking_number text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  FOREIGN KEY (business_id, order_id)
    REFERENCES public.orders (business_id, id),
  FOREIGN KEY (business_id, invoice_id)
    REFERENCES public.invoices (business_id, id),
  FOREIGN KEY (business_id, credit_note_id)
    REFERENCES public.credit_notes (business_id, id),
  FOREIGN KEY (business_id, selling_account_id)
    REFERENCES public.selling_accounts (business_id, id),
  UNIQUE (business_id, id)
);

CREATE INDEX returns_business_order_idx
  ON public.returns (business_id, order_id);

CREATE TABLE public.return_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  return_id uuid NOT NULL,
  order_item_id uuid,
  variant_id uuid,
  quantity numeric(12,3) NOT NULL CHECK (quantity > 0),
  condition text NOT NULL CHECK (condition IN ('good', 'damaged', 'missing')),
  reason text,
  refund_amount_paise bigint NOT NULL DEFAULT 0 CHECK (refund_amount_paise >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (business_id, return_id)
    REFERENCES public.returns (business_id, id) ON DELETE CASCADE,
  FOREIGN KEY (business_id, order_item_id)
    REFERENCES public.order_items (business_id, id),
  FOREIGN KEY (business_id, variant_id)
    REFERENCES public.product_variants (business_id, id),
  UNIQUE (business_id, id)
);

-- ---------------------------------------------------------------------------
-- 5. Marketplace imports and payouts (settlements)
-- ---------------------------------------------------------------------------

CREATE TABLE public.import_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  platform_code text NOT NULL REFERENCES public.platforms(code),
  selling_account_id uuid,
  report_type text NOT NULL CHECK (
    report_type IN ('orders', 'sales', 'returns', 'settlements', 'mtr', 'gstr', 'other')
  ),
  period_start date,
  period_end date,
  file_name text NOT NULL CHECK (char_length(btrim(file_name)) > 0),
  file_hash text NOT NULL CHECK (char_length(btrim(file_hash)) >= 16),
  storage_path text,
  status text NOT NULL DEFAULT 'pending' CHECK (
    status IN ('pending', 'processing', 'completed', 'partial', 'failed')
  ),
  total_rows integer NOT NULL DEFAULT 0 CHECK (total_rows >= 0),
  inserted_rows integer NOT NULL DEFAULT 0 CHECK (inserted_rows >= 0),
  duplicate_rows integer NOT NULL DEFAULT 0 CHECK (duplicate_rows >= 0),
  error_rows integer NOT NULL DEFAULT 0 CHECK (error_rows >= 0),
  uploaded_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (business_id, selling_account_id)
    REFERENCES public.selling_accounts (business_id, id),
  CHECK (period_end IS NULL OR period_start IS NULL OR period_end >= period_start),
  UNIQUE (business_id, platform_code, report_type, file_hash),
  UNIQUE (business_id, id)
);

CREATE TABLE public.import_rows (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  import_batch_id uuid NOT NULL,
  row_number integer NOT NULL CHECK (row_number >= 1),
  raw_data jsonb NOT NULL,
  selling_account_id uuid,
  platform_order_item_id text,
  document_number text,
  transaction_type text NOT NULL CHECK (
    transaction_type IN (
      'sale',
      'return',
      'refund',
      'replacement',
      'cancel',
      'adjustment',
      'commission',
      'shipping',
      'fee',
      'tax_on_fee',
      'tcs',
      'tds',
      'other'
    )
  ),
  status text NOT NULL DEFAULT 'pending' CHECK (
    status IN ('pending', 'imported', 'duplicate', 'error', 'skipped')
  ),
  error_message text,
  linked_entity_type text,
  linked_entity_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (business_id, import_batch_id)
    REFERENCES public.import_batches (business_id, id) ON DELETE CASCADE,
  FOREIGN KEY (business_id, selling_account_id)
    REFERENCES public.selling_accounts (business_id, id),
  UNIQUE (business_id, import_batch_id, row_number),
  UNIQUE (business_id, id)
);

-- Duplicate check includes selling account, order item ID, invoice/CN number, and transaction type,
-- so sales and returns for the same order item are both kept while duplicate sales are blocked.
CREATE UNIQUE INDEX import_rows_dedup_uidx
  ON public.import_rows (
    business_id,
    COALESCE(selling_account_id, '00000000-0000-0000-0000-000000000000'::uuid),
    COALESCE(platform_order_item_id, ''),
    COALESCE(document_number, ''),
    transaction_type
  )
  WHERE status = 'imported';

CREATE TABLE public.settlements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  selling_account_id uuid NOT NULL,
  platform_code text NOT NULL REFERENCES public.platforms(code),
  import_batch_id uuid,
  settlement_ref text NOT NULL CHECK (char_length(btrim(settlement_ref)) > 0),
  period_start date NOT NULL,
  period_end date NOT NULL,
  payout_date date,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'reconciled', 'disputed', 'paid')),
  gross_sales_paise bigint NOT NULL DEFAULT 0,
  returns_paise bigint NOT NULL DEFAULT 0,
  commission_paise bigint NOT NULL DEFAULT 0,
  shipping_paise bigint NOT NULL DEFAULT 0,
  other_fees_paise bigint NOT NULL DEFAULT 0,
  gst_on_fees_paise bigint NOT NULL DEFAULT 0,
  tcs_paise bigint NOT NULL DEFAULT 0,
  tds_paise bigint NOT NULL DEFAULT 0,
  adjustments_paise bigint NOT NULL DEFAULT 0,
  net_payout_paise bigint NOT NULL DEFAULT 0,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  FOREIGN KEY (business_id, selling_account_id)
    REFERENCES public.selling_accounts (business_id, id),
  FOREIGN KEY (business_id, import_batch_id)
    REFERENCES public.import_batches (business_id, id),
  CHECK (period_end >= period_start),
  UNIQUE (business_id, selling_account_id, settlement_ref),
  UNIQUE (business_id, id)
);

CREATE TABLE public.settlement_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  settlement_id uuid NOT NULL,
  order_id uuid,
  order_item_id uuid,
  invoice_id uuid,
  credit_note_id uuid,
  line_type text NOT NULL CHECK (
    line_type IN ('sale', 'refund', 'commission', 'shipping', 'fee', 'gst_on_fee', 'tcs', 'tds', 'adjustment')
  ),
  -- Signed paise: sales/credits positive, fees/refunds/TCS/TDS negative.
  amount_paise bigint NOT NULL,
  tcs_rate_id uuid REFERENCES public.tcs_rates(id),
  description text,
  reference_code text,
  occurred_on date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (business_id, settlement_id)
    REFERENCES public.settlements (business_id, id) ON DELETE CASCADE,
  FOREIGN KEY (business_id, order_id)
    REFERENCES public.orders (business_id, id),
  FOREIGN KEY (business_id, order_item_id)
    REFERENCES public.order_items (business_id, id),
  FOREIGN KEY (business_id, invoice_id)
    REFERENCES public.invoices (business_id, id),
  FOREIGN KEY (business_id, credit_note_id)
    REFERENCES public.credit_notes (business_id, id),
  UNIQUE (business_id, id)
);

CREATE INDEX settlement_lines_settlement_idx
  ON public.settlement_lines (business_id, settlement_id);

-- ---------------------------------------------------------------------------
-- 6. Money: suppliers, purchases, bank accounts, payments, expenses
-- ---------------------------------------------------------------------------

CREATE TABLE public.suppliers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(btrim(name)) > 0),
  contact_name text,
  phone text,
  email text,
  address_line1 text,
  address_line2 text,
  city text,
  state_code text REFERENCES public.states(code),
  pincode text CHECK (pincode IS NULL OR pincode ~ '^[0-9]{6}$'),
  gstin text CHECK (
    gstin IS NULL OR gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$'
  ),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  UNIQUE (business_id, id)
);

CREATE TABLE public.purchases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  supplier_id uuid NOT NULL,
  gst_registration_id uuid,
  bill_number text NOT NULL CHECK (char_length(btrim(bill_number)) > 0),
  bill_date date NOT NULL,
  due_date date,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'final', 'cancelled')),
  place_of_supply_state_code text REFERENCES public.states(code),
  taxable_paise bigint NOT NULL DEFAULT 0 CHECK (taxable_paise >= 0),
  cgst_paise bigint NOT NULL DEFAULT 0 CHECK (cgst_paise >= 0),
  sgst_paise bigint NOT NULL DEFAULT 0 CHECK (sgst_paise >= 0),
  igst_paise bigint NOT NULL DEFAULT 0 CHECK (igst_paise >= 0),
  cess_paise bigint NOT NULL DEFAULT 0 CHECK (cess_paise >= 0),
  round_off_paise bigint NOT NULL DEFAULT 0,
  total_paise bigint NOT NULL DEFAULT 0 CHECK (total_paise >= 0),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  FOREIGN KEY (business_id, supplier_id)
    REFERENCES public.suppliers (business_id, id),
  FOREIGN KEY (business_id, gst_registration_id)
    REFERENCES public.gst_registrations (business_id, id),
  CHECK (due_date IS NULL OR due_date >= bill_date),
  UNIQUE (business_id, supplier_id, bill_number),
  UNIQUE (business_id, id)
);

CREATE TABLE public.purchase_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  purchase_id uuid NOT NULL,
  variant_id uuid,
  product_name text NOT NULL CHECK (char_length(btrim(product_name)) > 0),
  hsn_code text,
  unit text NOT NULL DEFAULT 'PCS',
  tax_rate_id uuid REFERENCES public.tax_rates(id),
  tax_rate_bps integer NOT NULL CHECK (tax_rate_bps >= 0 AND tax_rate_bps <= 10000),
  quantity numeric(12,3) NOT NULL CHECK (quantity > 0),
  unit_price_paise bigint NOT NULL CHECK (unit_price_paise >= 0),
  discount_paise bigint NOT NULL DEFAULT 0 CHECK (discount_paise >= 0),
  taxable_paise bigint NOT NULL CHECK (taxable_paise >= 0),
  cgst_paise bigint NOT NULL DEFAULT 0 CHECK (cgst_paise >= 0),
  sgst_paise bigint NOT NULL DEFAULT 0 CHECK (sgst_paise >= 0),
  igst_paise bigint NOT NULL DEFAULT 0 CHECK (igst_paise >= 0),
  cess_paise bigint NOT NULL DEFAULT 0 CHECK (cess_paise >= 0),
  line_total_paise bigint NOT NULL CHECK (line_total_paise >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (business_id, purchase_id)
    REFERENCES public.purchases (business_id, id) ON DELETE CASCADE,
  FOREIGN KEY (business_id, variant_id)
    REFERENCES public.product_variants (business_id, id),
  UNIQUE (business_id, id)
);

CREATE TABLE public.bank_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  account_name text NOT NULL CHECK (char_length(btrim(account_name)) > 0),
  bank_name text,
  account_number text,
  ifsc_code text,
  branch text,
  upi_id text,
  account_type text NOT NULL DEFAULT 'bank' CHECK (account_type IN ('bank', 'cash', 'upi')),
  opening_balance_paise bigint NOT NULL DEFAULT 0,
  is_default boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  UNIQUE (business_id, id)
);

CREATE UNIQUE INDEX bank_accounts_default_uidx
  ON public.bank_accounts (business_id)
  WHERE is_default = true;

CREATE TABLE public.expense_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(btrim(name)) > 0),
  description text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  UNIQUE (business_id, name),
  UNIQUE (business_id, id)
);

CREATE TABLE public.expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  category_id uuid NOT NULL,
  supplier_id uuid,
  bank_account_id uuid,
  gst_registration_id uuid,
  expense_date date NOT NULL,
  description text NOT NULL CHECK (char_length(btrim(description)) > 0),
  vendor_name text,
  bill_number text,
  taxable_paise bigint NOT NULL DEFAULT 0 CHECK (taxable_paise >= 0),
  cgst_paise bigint NOT NULL DEFAULT 0 CHECK (cgst_paise >= 0),
  sgst_paise bigint NOT NULL DEFAULT 0 CHECK (sgst_paise >= 0),
  igst_paise bigint NOT NULL DEFAULT 0 CHECK (igst_paise >= 0),
  total_paise bigint NOT NULL DEFAULT 0 CHECK (total_paise >= 0),
  status text NOT NULL DEFAULT 'unpaid' CHECK (status IN ('unpaid', 'paid', 'cancelled')),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  FOREIGN KEY (business_id, category_id)
    REFERENCES public.expense_categories (business_id, id),
  FOREIGN KEY (business_id, supplier_id)
    REFERENCES public.suppliers (business_id, id),
  FOREIGN KEY (business_id, bank_account_id)
    REFERENCES public.bank_accounts (business_id, id),
  FOREIGN KEY (business_id, gst_registration_id)
    REFERENCES public.gst_registrations (business_id, id),
  UNIQUE (business_id, id)
);

CREATE INDEX expenses_business_date_idx
  ON public.expenses (business_id, expense_date DESC);

CREATE TABLE public.payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  bank_account_id uuid,
  direction text NOT NULL CHECK (direction IN ('in', 'out')),
  party_type text NOT NULL CHECK (party_type IN ('customer', 'supplier', 'marketplace', 'expense', 'other')),
  customer_id uuid,
  supplier_id uuid,
  settlement_id uuid,
  payment_date date NOT NULL,
  payment_mode text NOT NULL CHECK (
    payment_mode IN ('upi', 'neft', 'rtgs', 'imps', 'cash', 'card', 'cheque', 'marketplace_payout', 'other')
  ),
  reference_no text,
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  FOREIGN KEY (business_id, bank_account_id)
    REFERENCES public.bank_accounts (business_id, id),
  FOREIGN KEY (business_id, customer_id)
    REFERENCES public.customers (business_id, id),
  FOREIGN KEY (business_id, supplier_id)
    REFERENCES public.suppliers (business_id, id),
  FOREIGN KEY (business_id, settlement_id)
    REFERENCES public.settlements (business_id, id),
  UNIQUE (business_id, id)
);

CREATE INDEX payments_business_date_idx
  ON public.payments (business_id, payment_date DESC);

CREATE TABLE public.payment_allocations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  payment_id uuid NOT NULL,
  invoice_id uuid,
  purchase_id uuid,
  expense_id uuid,
  settlement_id uuid,
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  FOREIGN KEY (business_id, payment_id)
    REFERENCES public.payments (business_id, id) ON DELETE CASCADE,
  FOREIGN KEY (business_id, invoice_id)
    REFERENCES public.invoices (business_id, id),
  FOREIGN KEY (business_id, purchase_id)
    REFERENCES public.purchases (business_id, id),
  FOREIGN KEY (business_id, expense_id)
    REFERENCES public.expenses (business_id, id),
  FOREIGN KEY (business_id, settlement_id)
    REFERENCES public.settlements (business_id, id),
  CHECK (
    num_nonnulls(invoice_id, purchase_id, expense_id, settlement_id) = 1
  ),
  UNIQUE (business_id, id)
);

CREATE INDEX payment_allocations_payment_idx
  ON public.payment_allocations (business_id, payment_id);

-- ---------------------------------------------------------------------------
-- 7. Audit logs (append-only, written by trigger only)
-- ---------------------------------------------------------------------------

CREATE TABLE public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL,
  actor_id uuid,
  table_name text NOT NULL,
  record_id uuid,
  action text NOT NULL CHECK (action IN ('INSERT', 'UPDATE', 'DELETE')),
  old_data jsonb,
  new_data jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX audit_logs_business_created_idx
  ON public.audit_logs (business_id, created_at DESC);

CREATE INDEX audit_logs_table_record_idx
  ON public.audit_logs (business_id, table_name, record_id);

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------

CREATE TRIGGER set_updated_at_customers BEFORE UPDATE ON public.customers FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();
CREATE TRIGGER set_updated_at_orders BEFORE UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();
CREATE TRIGGER set_updated_at_order_items BEFORE UPDATE ON public.order_items FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();
CREATE TRIGGER set_updated_at_invoice_series BEFORE UPDATE ON public.invoice_series FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();
CREATE TRIGGER set_updated_at_invoices BEFORE UPDATE ON public.invoices FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();
CREATE TRIGGER set_updated_at_invoice_items BEFORE UPDATE ON public.invoice_items FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();
CREATE TRIGGER set_updated_at_credit_notes BEFORE UPDATE ON public.credit_notes FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();
CREATE TRIGGER set_updated_at_credit_note_items BEFORE UPDATE ON public.credit_note_items FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();
CREATE TRIGGER set_updated_at_returns BEFORE UPDATE ON public.returns FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();
CREATE TRIGGER set_updated_at_return_items BEFORE UPDATE ON public.return_items FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();
CREATE TRIGGER set_updated_at_import_batches BEFORE UPDATE ON public.import_batches FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();
CREATE TRIGGER set_updated_at_import_rows BEFORE UPDATE ON public.import_rows FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();
CREATE TRIGGER set_updated_at_settlements BEFORE UPDATE ON public.settlements FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();
CREATE TRIGGER set_updated_at_settlement_lines BEFORE UPDATE ON public.settlement_lines FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();
CREATE TRIGGER set_updated_at_suppliers BEFORE UPDATE ON public.suppliers FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();
CREATE TRIGGER set_updated_at_purchases BEFORE UPDATE ON public.purchases FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();
CREATE TRIGGER set_updated_at_purchase_items BEFORE UPDATE ON public.purchase_items FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();
CREATE TRIGGER set_updated_at_bank_accounts BEFORE UPDATE ON public.bank_accounts FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();
CREATE TRIGGER set_updated_at_expense_categories BEFORE UPDATE ON public.expense_categories FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();
CREATE TRIGGER set_updated_at_expenses BEFORE UPDATE ON public.expenses FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();
CREATE TRIGGER set_updated_at_payments BEFORE UPDATE ON public.payments FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();
CREATE TRIGGER set_updated_at_payment_allocations BEFORE UPDATE ON public.payment_allocations FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();
