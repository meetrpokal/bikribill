-- Migration 2: business, memberships, GST registrations, products, selling accounts, and stock ledger.

-- ---------------------------------------------------------------------------
-- 1. Business & membership
-- ---------------------------------------------------------------------------

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text,
  email text,
  phone text,
  locale text NOT NULL DEFAULT 'en' CHECK (locale IN ('en', 'hi', 'gu')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.businesses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(btrim(name)) > 0),
  legal_name text,
  default_state_code text REFERENCES public.states(code),
  enrolment_no text,
  timezone text NOT NULL DEFAULT 'Asia/Kolkata',
  currency text NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  financial_year_start_month smallint NOT NULL DEFAULT 4 CHECK (financial_year_start_month = 4),
  phone text,
  email text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL
);

CREATE TABLE public.business_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('owner', 'admin', 'staff', 'accountant')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'invited', 'disabled')),
  invited_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, user_id),
  UNIQUE (business_id, id)
);

CREATE INDEX business_members_user_status_idx
  ON public.business_members (user_id, status);

CREATE TABLE public.gst_registrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  gstin text CHECK (
    gstin IS NULL OR gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$'
  ),
  enrolment_no text,
  legal_name text NOT NULL CHECK (char_length(btrim(legal_name)) > 0),
  trade_name text,
  state_code text NOT NULL REFERENCES public.states(code),
  address_line1 text NOT NULL DEFAULT '',
  address_line2 text NOT NULL DEFAULT '',
  city text NOT NULL DEFAULT '',
  pincode text CHECK (pincode IS NULL OR pincode ~ '^[0-9]{6}$'),
  is_default boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  CHECK (gstin IS NULL OR substring(gstin FROM 1 FOR 2) = state_code),
  UNIQUE (business_id, id)
);

CREATE UNIQUE INDEX gst_registrations_business_gstin_uidx
  ON public.gst_registrations (business_id, gstin)
  WHERE gstin IS NOT NULL;

CREATE UNIQUE INDEX gst_registrations_default_uidx
  ON public.gst_registrations (business_id)
  WHERE is_default = true;

-- ---------------------------------------------------------------------------
-- 2. Products, variants, marketplace accounts, and listings
-- ---------------------------------------------------------------------------

CREATE TABLE public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(btrim(name)) > 0),
  category text,
  brand text,
  -- User selects HSN and GST rate; never guessed or hardcoded.
  hsn_code text CHECK (hsn_code IS NULL OR hsn_code ~ '^[0-9]{4,8}$'),
  unit text NOT NULL DEFAULT 'PCS' CHECK (char_length(btrim(unit)) > 0),
  tax_rate_id uuid REFERENCES public.tax_rates(id),
  description text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  UNIQUE (business_id, id)
);

CREATE INDEX products_business_active_idx
  ON public.products (business_id, is_active);

CREATE TABLE public.product_variants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  product_id uuid NOT NULL,
  sku text NOT NULL CHECK (char_length(btrim(sku)) > 0),
  variant_label text,
  colour text,
  size text,
  capacity text,
  barcode text,
  purchase_price_paise bigint NOT NULL DEFAULT 0 CHECK (purchase_price_paise >= 0),
  selling_price_paise bigint NOT NULL DEFAULT 0 CHECK (selling_price_paise >= 0),
  low_stock_level numeric(12,3) NOT NULL DEFAULT 0 CHECK (low_stock_level >= 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  FOREIGN KEY (business_id, product_id)
    REFERENCES public.products (business_id, id) ON DELETE CASCADE,
  UNIQUE (business_id, sku),
  UNIQUE (business_id, id)
);

CREATE INDEX product_variants_product_idx
  ON public.product_variants (business_id, product_id);

CREATE TABLE public.selling_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  platform_code text NOT NULL REFERENCES public.platforms(code),
  account_name text NOT NULL CHECK (char_length(btrim(account_name)) > 0),
  seller_code text,
  gst_registration_id uuid,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  FOREIGN KEY (business_id, gst_registration_id)
    REFERENCES public.gst_registrations (business_id, id),
  UNIQUE (business_id, platform_code, account_name),
  UNIQUE (business_id, id)
);

CREATE TABLE public.platform_listings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  selling_account_id uuid NOT NULL,
  variant_id uuid NOT NULL,
  platform_sku text NOT NULL CHECK (char_length(btrim(platform_sku)) > 0),
  listing_id text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  FOREIGN KEY (business_id, selling_account_id)
    REFERENCES public.selling_accounts (business_id, id) ON DELETE CASCADE,
  FOREIGN KEY (business_id, variant_id)
    REFERENCES public.product_variants (business_id, id) ON DELETE RESTRICT,
  UNIQUE (business_id, selling_account_id, platform_sku),
  UNIQUE (business_id, id)
);

CREATE INDEX platform_listings_variant_idx
  ON public.platform_listings (business_id, variant_id);

-- ---------------------------------------------------------------------------
-- 3. Stock locations and append-only stock ledger
-- ---------------------------------------------------------------------------

CREATE TABLE public.stock_locations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(btrim(name)) > 0),
  location_type text NOT NULL CHECK (location_type IN ('godown', 'marketplace_warehouse', 'other')),
  platform_code text REFERENCES public.platforms(code),
  state_code text REFERENCES public.states(code),
  address text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  UNIQUE (business_id, name),
  UNIQUE (business_id, id)
);

CREATE TABLE public.stock_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  variant_id uuid NOT NULL,
  location_id uuid NOT NULL,
  movement_type text NOT NULL CHECK (
    movement_type IN (
      'opening',
      'purchase',
      'sale',
      'good_return',
      'damaged_return',
      'transfer_in',
      'transfer_out',
      'adjustment'
    )
  ),
  condition text NOT NULL DEFAULT 'sellable' CHECK (condition IN ('sellable', 'damaged')),
  quantity numeric(12,3) NOT NULL CHECK (quantity <> 0),
  unit_cost_paise bigint CHECK (unit_cost_paise IS NULL OR unit_cost_paise >= 0),
  reference_type text,
  reference_id uuid,
  reversal_of_id uuid,
  notes text,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  FOREIGN KEY (business_id, variant_id)
    REFERENCES public.product_variants (business_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (business_id, location_id)
    REFERENCES public.stock_locations (business_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (business_id, reversal_of_id)
    REFERENCES public.stock_movements (business_id, id) ON DELETE RESTRICT,
  CHECK (
    (movement_type IN ('opening', 'purchase', 'good_return', 'damaged_return', 'transfer_in') AND quantity > 0)
    OR (movement_type IN ('sale', 'transfer_out') AND quantity < 0)
    OR (movement_type = 'adjustment' AND quantity <> 0)
  ),
  CHECK (
    (movement_type = 'good_return' AND condition = 'sellable')
    OR (movement_type = 'damaged_return' AND condition = 'damaged')
    OR (movement_type NOT IN ('good_return', 'damaged_return'))
  ),
  UNIQUE (business_id, id)
);

CREATE INDEX stock_movements_balance_idx
  ON public.stock_movements (business_id, variant_id, location_id, condition);

CREATE INDEX stock_movements_ref_idx
  ON public.stock_movements (business_id, reference_type, reference_id);

-- Current stock is strictly derived from stock_movements (never stored as an editable number).
CREATE VIEW public.stock_balances
WITH (security_invoker = true)
AS
SELECT
  business_id,
  variant_id,
  location_id,
  COALESCE(SUM(CASE WHEN condition = 'sellable' THEN quantity ELSE 0 END), 0)::numeric(12,3) AS sellable_qty,
  COALESCE(SUM(CASE WHEN condition = 'damaged' THEN quantity ELSE 0 END), 0)::numeric(12,3) AS damaged_qty,
  COALESCE(SUM(quantity), 0)::numeric(12,3) AS total_qty
FROM public.stock_movements
GROUP BY business_id, variant_id, location_id;

-- Movements are strictly immutable; mistakes are corrected with an opposite movement.
CREATE OR REPLACE FUNCTION private.block_stock_movement_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'Stock movements cannot be edited or deleted. Add an opposite movement instead.';
END;
$$;

REVOKE ALL ON FUNCTION private.block_stock_movement_mutation() FROM PUBLIC, anon;

CREATE TRIGGER immutable_stock_movements
  BEFORE UPDATE OR DELETE ON public.stock_movements
  FOR EACH ROW EXECUTE FUNCTION private.block_stock_movement_mutation();

-- updated_at triggers
CREATE TRIGGER set_updated_at_profiles BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();
CREATE TRIGGER set_updated_at_businesses BEFORE UPDATE ON public.businesses FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();
CREATE TRIGGER set_updated_at_business_members BEFORE UPDATE ON public.business_members FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();
CREATE TRIGGER set_updated_at_gst_registrations BEFORE UPDATE ON public.gst_registrations FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();
CREATE TRIGGER set_updated_at_products BEFORE UPDATE ON public.products FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();
CREATE TRIGGER set_updated_at_product_variants BEFORE UPDATE ON public.product_variants FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();
CREATE TRIGGER set_updated_at_selling_accounts BEFORE UPDATE ON public.selling_accounts FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();
CREATE TRIGGER set_updated_at_platform_listings BEFORE UPDATE ON public.platform_listings FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();
CREATE TRIGGER set_updated_at_stock_locations BEFORE UPDATE ON public.stock_locations FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();
