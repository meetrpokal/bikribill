-- Migration 6: atomic onboarding setup RPC, idempotency key on businesses, and invoice prefix lock.

-- Idempotency key so double-clicking "Complete setup" never creates two businesses.
ALTER TABLE public.businesses
  ADD COLUMN IF NOT EXISTS idempotency_key text;

CREATE UNIQUE INDEX IF NOT EXISTS businesses_creator_idempotency_uidx
  ON public.businesses (created_by, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

-- Prevent changing an invoice series prefix/separator/financial year once invoices exist for it.
CREATE OR REPLACE FUNCTION private.guard_invoice_series_prefix()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF (NEW.prefix IS DISTINCT FROM OLD.prefix)
     OR (NEW.separator IS DISTINCT FROM OLD.separator)
     OR (NEW.financial_year IS DISTINCT FROM OLD.financial_year)
     OR (NEW.gst_registration_id IS DISTINCT FROM OLD.gst_registration_id) THEN
    IF EXISTS (
      SELECT 1
      FROM public.invoices i
      WHERE i.business_id = OLD.business_id
        AND i.invoice_series_id = OLD.id
    ) THEN
      RAISE EXCEPTION 'Invoice prefix cannot be changed after invoices have been created in this series.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.guard_invoice_series_prefix() FROM PUBLIC, anon;

DROP TRIGGER IF EXISTS trg_guard_invoice_series_prefix ON public.invoice_series;
CREATE TRIGGER trg_guard_invoice_series_prefix
  BEFORE UPDATE ON public.invoice_series
  FOR EACH ROW EXECUTE FUNCTION private.guard_invoice_series_prefix();

-- Atomic onboarding setup: creates business, owner member, GST registration,
-- selling accounts, default stock location, and first invoice series in ONE transaction.
CREATE OR REPLACE FUNCTION public.setup_business(
  p_name text,
  p_legal_name text,
  p_phone text,
  p_address_line1 text,
  p_address_line2 text,
  p_city text,
  p_state_code text,
  p_pincode text,
  p_has_gstin boolean,
  p_gstin text,
  p_enrolment_no text,
  p_selling_accounts jsonb,
  p_invoice_prefix text,
  p_idempotency_key text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_existing_id uuid;
  v_business_id uuid;
  v_gst_reg_id uuid;
  v_clean_name text := btrim(COALESCE(p_name, ''));
  v_clean_legal text := NULLIF(btrim(COALESCE(p_legal_name, '')), '');
  v_clean_phone text := NULLIF(btrim(COALESCE(p_phone, '')), '');
  v_clean_addr1 text := btrim(COALESCE(p_address_line1, ''));
  v_clean_addr2 text := btrim(COALESCE(p_address_line2, ''));
  v_clean_city text := btrim(COALESCE(p_city, ''));
  v_clean_pincode text := NULLIF(btrim(COALESCE(p_pincode, '')), '');
  v_clean_gstin text := NULLIF(upper(btrim(COALESCE(p_gstin, ''))), '');
  v_clean_enrol text := NULLIF(btrim(COALESCE(p_enrolment_no, '')), '');
  v_clean_prefix text := upper(btrim(COALESCE(p_invoice_prefix, '')));
  v_clean_idem text := NULLIF(btrim(COALESCE(p_idempotency_key, '')), '');
  v_today_ist date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
  v_fy text;
  v_sample_no text;
  v_acct jsonb;
  v_platform_code text;
  v_account_name text;
  v_acct_count integer := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required to set up a business.';
  END IF;

  -- Idempotency check: serialize on (user_id, idempotency_key) so double-click returns existing business.
  IF v_clean_idem IS NOT NULL THEN
    PERFORM pg_advisory_xact_lock(
      hashtextextended(v_uid::text || ':setup:' || v_clean_idem, 0)
    );
    SELECT b.id INTO v_existing_id
    FROM public.businesses b
    WHERE b.created_by = v_uid
      AND b.idempotency_key = v_clean_idem
    LIMIT 1;
    IF v_existing_id IS NOT NULL THEN
      RETURN v_existing_id;
    END IF;
  END IF;

  IF char_length(v_clean_name) = 0 THEN
    RAISE EXCEPTION 'Business name is required.';
  END IF;

  IF p_state_code IS NULL OR NOT EXISTS (SELECT 1 FROM public.states s WHERE s.code = p_state_code) THEN
    RAISE EXCEPTION 'Please select a valid Indian state.';
  END IF;

  IF v_clean_pincode IS NOT NULL AND v_clean_pincode !~ '^[0-9]{6}$' THEN
    RAISE EXCEPTION 'Pincode must be 6 digits.';
  END IF;

  IF p_has_gstin THEN
    IF v_clean_gstin IS NULL OR v_clean_gstin !~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$' THEN
      RAISE EXCEPTION 'Please enter a valid 15-character GSTIN.';
    END IF;
    IF substring(v_clean_gstin FROM 1 FOR 2) <> p_state_code THEN
      RAISE EXCEPTION 'GSTIN state code does not match the selected state.';
    END IF;
    v_clean_enrol := NULL;
  ELSE
    v_clean_gstin := NULL;
  END IF;

  IF v_clean_prefix !~ '^[A-Z0-9]{1,6}$' THEN
    RAISE EXCEPTION 'Invoice prefix must be 1 to 6 letters or numbers.';
  END IF;

  v_fy := private.financial_year_for_date(v_today_ist);
  v_sample_no := v_clean_prefix || '/' || v_fy || '/0001';
  IF char_length(v_sample_no) > 16 THEN
    RAISE EXCEPTION 'Full invoice number (%) exceeds 16 characters.', v_sample_no;
  END IF;

  -- Ensure profile row exists without overwriting user edits.
  INSERT INTO public.profiles (id)
  VALUES (v_uid)
  ON CONFLICT (id) DO NOTHING;

  -- 1. Create business
  INSERT INTO public.businesses (
    name,
    legal_name,
    default_state_code,
    enrolment_no,
    phone,
    idempotency_key,
    created_by
  ) VALUES (
    v_clean_name,
    COALESCE(v_clean_legal, v_clean_name),
    p_state_code,
    v_clean_enrol,
    v_clean_phone,
    v_clean_idem,
    v_uid
  )
  RETURNING id INTO v_business_id;

  -- 2. Create owner membership
  INSERT INTO public.business_members (
    business_id,
    user_id,
    role,
    status,
    invited_by
  ) VALUES (
    v_business_id,
    v_uid,
    'owner',
    'active',
    v_uid
  );

  -- 3. Create default GST registration (supports unregistered businesses with gstin = NULL)
  INSERT INTO public.gst_registrations (
    business_id,
    gstin,
    enrolment_no,
    legal_name,
    trade_name,
    state_code,
    address_line1,
    address_line2,
    city,
    pincode,
    is_default,
    is_active,
    created_by
  ) VALUES (
    v_business_id,
    v_clean_gstin,
    v_clean_enrol,
    COALESCE(v_clean_legal, v_clean_name),
    v_clean_name,
    p_state_code,
    v_clean_addr1,
    v_clean_addr2,
    v_clean_city,
    v_clean_pincode,
    true,
    true,
    v_uid
  )
  RETURNING id INTO v_gst_reg_id;

  -- 4. Create selling accounts
  IF p_selling_accounts IS NULL OR jsonb_typeof(p_selling_accounts) <> 'array' THEN
    RAISE EXCEPTION 'At least one selling account is required.';
  END IF;

  FOR v_acct IN SELECT * FROM jsonb_array_elements(p_selling_accounts)
  LOOP
    v_platform_code := lower(btrim(COALESCE(v_acct ->> 'platform_code', '')));
    v_account_name := btrim(COALESCE(v_acct ->> 'account_name', ''));

    IF NOT EXISTS (SELECT 1 FROM public.platforms pl WHERE pl.code = v_platform_code) THEN
      RAISE EXCEPTION 'Invalid platform: %', v_platform_code;
    END IF;
    IF char_length(v_account_name) = 0 THEN
      RAISE EXCEPTION 'Seller account name is required for %.', v_platform_code;
    END IF;

    INSERT INTO public.selling_accounts (
      business_id,
      platform_code,
      account_name,
      gst_registration_id,
      is_active,
      created_by
    ) VALUES (
      v_business_id,
      v_platform_code,
      v_account_name,
      v_gst_reg_id,
      true,
      v_uid
    );
    v_acct_count := v_acct_count + 1;
  END LOOP;

  IF v_acct_count = 0 THEN
    RAISE EXCEPTION 'Please add at least one selling channel.';
  END IF;

  -- 5. Create default stock location
  INSERT INTO public.stock_locations (
    business_id,
    name,
    location_type,
    state_code,
    address,
    is_active,
    created_by
  ) VALUES (
    v_business_id,
    'Main Godown',
    'godown',
    p_state_code,
    NULLIF(btrim(v_clean_addr1 || CASE WHEN v_clean_city <> '' THEN ', ' || v_clean_city ELSE '' END), ''),
    true,
    v_uid
  );

  -- 6. Create first invoice number series
  INSERT INTO public.invoice_series (
    business_id,
    gst_registration_id,
    financial_year,
    prefix,
    separator,
    next_number,
    padding,
    is_active,
    created_by
  ) VALUES (
    v_business_id,
    v_gst_reg_id,
    v_fy,
    v_clean_prefix,
    '/',
    1,
    4,
    true,
    v_uid
  );

  RETURN v_business_id;
END;
$$;

REVOKE ALL ON FUNCTION public.setup_business(
  text, text, text, text, text, text, text, text, boolean, text, text, jsonb, text, text
) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.setup_business(
  text, text, text, text, text, text, text, text, boolean, text, text, jsonb, text, text
) TO authenticated;
