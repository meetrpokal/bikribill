-- Migration 1: private schema, utility helpers, and read-only reference tables with starting data.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Private schema for SECURITY DEFINER helpers (not exposed through the Data API).
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon;
GRANT USAGE ON SCHEMA private TO authenticated;

-- ---------------------------------------------------------------------------
-- Pure helper functions (fixed empty search_path)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION private.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION private.financial_year_for_date(p_date date)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
DECLARE
  v_start_year integer;
BEGIN
  IF p_date IS NULL THEN
    RETURN NULL;
  END IF;
  IF EXTRACT(MONTH FROM p_date) >= 4 THEN
    v_start_year := EXTRACT(YEAR FROM p_date)::integer;
  ELSE
    v_start_year := EXTRACT(YEAR FROM p_date)::integer - 1;
  END IF;
  RETURN lpad((v_start_year % 100)::text, 2, '0')
    || '-'
    || lpad(((v_start_year + 1) % 100)::text, 2, '0');
END;
$$;

CREATE OR REPLACE FUNCTION private.try_parse_uuid(p_text text)
RETURNS uuid
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
BEGIN
  IF p_text IS NULL THEN
    RETURN NULL;
  END IF;
  RETURN p_text::uuid;
EXCEPTION
  WHEN invalid_text_representation THEN
    RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION private.set_updated_at() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.financial_year_for_date(date) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.try_parse_uuid(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.financial_year_for_date(date) TO authenticated;
GRANT EXECUTE ON FUNCTION private.try_parse_uuid(text) TO authenticated;

-- ---------------------------------------------------------------------------
-- Shared read-only reference tables
-- ---------------------------------------------------------------------------

CREATE TABLE public.states (
  code text PRIMARY KEY CHECK (code ~ '^[0-9]{2}$'),
  name text NOT NULL UNIQUE,
  short_code text NOT NULL UNIQUE CHECK (char_length(short_code) BETWEEN 2 AND 4),
  is_union_territory boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.platforms (
  code text PRIMARY KEY CHECK (code ~ '^[a-z0-9_]+$'),
  name text NOT NULL UNIQUE,
  is_marketplace boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.tax_rates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  label text NOT NULL,
  rate_bps integer NOT NULL CHECK (rate_bps >= 0 AND rate_bps <= 10000),
  cgst_bps integer NOT NULL CHECK (cgst_bps >= 0 AND cgst_bps <= 10000),
  sgst_bps integer NOT NULL CHECK (sgst_bps >= 0 AND sgst_bps <= 10000),
  igst_bps integer NOT NULL CHECK (igst_bps >= 0 AND igst_bps <= 10000),
  effective_from date NOT NULL,
  effective_to date,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (cgst_bps + sgst_bps = rate_bps),
  CHECK (igst_bps = rate_bps),
  CHECK (effective_to IS NULL OR effective_to >= effective_from),
  UNIQUE (rate_bps, effective_from)
);

CREATE INDEX tax_rates_effective_idx
  ON public.tax_rates (rate_bps, effective_from, effective_to);

CREATE TABLE public.tcs_rates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  label text NOT NULL,
  rate_bps integer NOT NULL CHECK (rate_bps >= 0 AND rate_bps <= 10000),
  cgst_bps integer NOT NULL CHECK (cgst_bps >= 0 AND cgst_bps <= 10000),
  sgst_bps integer NOT NULL CHECK (sgst_bps >= 0 AND sgst_bps <= 10000),
  igst_bps integer NOT NULL CHECK (igst_bps >= 0 AND igst_bps <= 10000),
  effective_from date NOT NULL,
  effective_to date,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (cgst_bps + sgst_bps = rate_bps),
  CHECK (igst_bps = rate_bps),
  CHECK (effective_to IS NULL OR effective_to >= effective_from),
  UNIQUE (rate_bps, effective_from)
);

CREATE INDEX tcs_rates_effective_idx
  ON public.tcs_rates (effective_from, effective_to);

CREATE TRIGGER set_updated_at_states
  BEFORE UPDATE ON public.states
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

CREATE TRIGGER set_updated_at_platforms
  BEFORE UPDATE ON public.platforms
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

CREATE TRIGGER set_updated_at_tax_rates
  BEFORE UPDATE ON public.tax_rates
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

CREATE TRIGGER set_updated_at_tcs_rates
  BEFORE UPDATE ON public.tcs_rates
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Starting data
-- ---------------------------------------------------------------------------

-- All 28 Indian States and 8 Union Territories with GST state codes.
INSERT INTO public.states (code, name, short_code, is_union_territory) VALUES
  ('01', 'Jammu and Kashmir', 'JK', true),
  ('02', 'Himachal Pradesh', 'HP', false),
  ('03', 'Punjab', 'PB', false),
  ('04', 'Chandigarh', 'CH', true),
  ('05', 'Uttarakhand', 'UK', false),
  ('06', 'Haryana', 'HR', false),
  ('07', 'Delhi', 'DL', true),
  ('08', 'Rajasthan', 'RJ', false),
  ('09', 'Uttar Pradesh', 'UP', false),
  ('10', 'Bihar', 'BR', false),
  ('11', 'Sikkim', 'SK', false),
  ('12', 'Arunachal Pradesh', 'AR', false),
  ('13', 'Nagaland', 'NL', false),
  ('14', 'Manipur', 'MN', false),
  ('15', 'Mizoram', 'MZ', false),
  ('16', 'Tripura', 'TR', false),
  ('17', 'Meghalaya', 'ML', false),
  ('18', 'Assam', 'AS', false),
  ('19', 'West Bengal', 'WB', false),
  ('20', 'Jharkhand', 'JH', false),
  ('21', 'Odisha', 'OD', false),
  ('22', 'Chhattisgarh', 'CG', false),
  ('23', 'Madhya Pradesh', 'MP', false),
  ('24', 'Gujarat', 'GJ', false),
  ('26', 'Dadra and Nagar Haveli and Daman and Diu', 'DN', true),
  ('27', 'Maharashtra', 'MH', false),
  ('29', 'Karnataka', 'KA', false),
  ('30', 'Goa', 'GA', false),
  ('31', 'Lakshadweep', 'LD', true),
  ('32', 'Kerala', 'KL', false),
  ('33', 'Tamil Nadu', 'TN', false),
  ('34', 'Puducherry', 'PY', true),
  ('35', 'Andaman and Nicobar Islands', 'AN', true),
  ('36', 'Telangana', 'TS', false),
  ('37', 'Andhra Pradesh', 'AP', false),
  ('38', 'Ladakh', 'LA', true)
ON CONFLICT (code) DO NOTHING;

-- The five platforms.
INSERT INTO public.platforms (code, name, is_marketplace, sort_order) VALUES
  ('amazon', 'Amazon', true, 1),
  ('flipkart', 'Flipkart', true, 2),
  ('meesho', 'Meesho', true, 3),
  ('direct', 'Direct', false, 4),
  ('other', 'Other', false, 5)
ON CONFLICT (code) DO NOTHING;

-- GST rates (in basis points): 0%, 5%, 18%, 40% active; 12% and 28% ended 21/09/2025.
INSERT INTO public.tax_rates (label, rate_bps, cgst_bps, sgst_bps, igst_bps, effective_from, effective_to, notes) VALUES
  ('GST 0%',  0,    0,    0,    0,    '2017-07-01', NULL,         'Exempt / zero-rated slab'),
  ('GST 5%',  500,  250,  250,  500,  '2017-07-01', NULL,         'Active slab'),
  ('GST 12%', 1200, 600,  600,  1200, '2017-07-01', '2025-09-21', 'Historical slab ended 21/09/2025'),
  ('GST 18%', 1800, 900,  900,  1800, '2017-07-01', NULL,         'Active slab'),
  ('GST 28%', 2800, 1400, 1400, 2800, '2017-07-01', '2025-09-21', 'Historical slab ended 21/09/2025'),
  ('GST 40%', 4000, 2000, 2000, 4000, '2025-09-22', NULL,         'Active slab effective 22/09/2025')
ON CONFLICT (rate_bps, effective_from) DO NOTHING;

-- TCS rates (in basis points): 1% from 01/10/2018 to 09/07/2024; 0.5% from 10/07/2024.
INSERT INTO public.tcs_rates (label, rate_bps, cgst_bps, sgst_bps, igst_bps, effective_from, effective_to, notes) VALUES
  ('TCS 1%',   100, 50, 50, 100, '2018-10-01', '2024-07-09', 'Historical e-commerce TCS rate'),
  ('TCS 0.5%', 50,  25, 25, 50,  '2024-07-10', NULL,         'Current e-commerce TCS rate (0.25% CGST + 0.25% SGST, or 0.5% IGST)')
ON CONFLICT (rate_bps, effective_from) DO NOTHING;
