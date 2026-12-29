-- Migration 4: security helpers, business rule triggers, RPCs, RLS policies, audit triggers, and storage bucket.

-- ---------------------------------------------------------------------------
-- Security helper functions in private schema (fixed empty search_path)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION private.is_member(p_business_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.business_members bm
    WHERE bm.business_id = p_business_id
      AND bm.user_id = (SELECT auth.uid())
      AND bm.status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION private.has_any_role(p_business_id uuid, p_roles text[])
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.business_members bm
    WHERE bm.business_id = p_business_id
      AND bm.user_id = (SELECT auth.uid())
      AND bm.status = 'active'
      AND bm.role = ANY (p_roles)
  );
$$;

CREATE OR REPLACE FUNCTION private.shares_business_with(p_other_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.business_members me
    JOIN public.business_members them
      ON them.business_id = me.business_id
    WHERE me.user_id = (SELECT auth.uid())
      AND me.status = 'active'
      AND me.role IN ('owner', 'admin')
      AND them.user_id = p_other_user_id
  );
$$;

REVOKE ALL ON FUNCTION private.is_member(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.has_any_role(uuid, text[]) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.shares_business_with(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.is_member(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION private.has_any_role(uuid, text[]) TO authenticated;
GRANT EXECUTE ON FUNCTION private.shares_business_with(uuid) TO authenticated;

-- ---------------------------------------------------------------------------
-- Business integrity triggers
-- ---------------------------------------------------------------------------

-- Ensure a business always keeps at least one active owner.
-- Runs AFTER UPDATE/DELETE so cascading delete of a whole business succeeds cleanly.
CREATE OR REPLACE FUNCTION private.ensure_at_least_one_owner()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF OLD.role = 'owner' AND OLD.status = 'active' THEN
    IF TG_OP = 'DELETE' OR NEW.role <> 'owner' OR NEW.status <> 'active' THEN
      -- Skip if parent business row itself is being deleted (cascade).
      IF EXISTS (SELECT 1 FROM public.businesses b WHERE b.id = OLD.business_id) THEN
        IF NOT EXISTS (
          SELECT 1
          FROM public.business_members bm
          WHERE bm.business_id = OLD.business_id
            AND bm.role = 'owner'
            AND bm.status = 'active'
        ) THEN
          RAISE EXCEPTION 'A business must always have at least one active owner.';
        END IF;
      END IF;
    END IF;
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$;

-- Prevent self-role escalation and stop admins from creating/editing/removing owners.
CREATE OR REPLACE FUNCTION private.guard_business_member_changes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_caller_role text;
BEGIN
  IF current_user IN ('authenticated', 'anon') AND v_uid IS NOT NULL THEN
    SELECT bm.role INTO v_caller_role
    FROM public.business_members bm
    WHERE bm.business_id = COALESCE(NEW.business_id, OLD.business_id)
      AND bm.user_id = v_uid
      AND bm.status = 'active';

    IF TG_OP = 'INSERT' THEN
      IF v_caller_role IS NULL OR v_caller_role NOT IN ('owner', 'admin') THEN
        RAISE EXCEPTION 'Only owners or admins can add members.';
      END IF;
      IF NEW.role = 'owner' AND v_caller_role <> 'owner' THEN
        RAISE EXCEPTION 'Only owners can add another owner.';
      END IF;
    ELSIF TG_OP = 'UPDATE' THEN
      IF NEW.user_id = v_uid AND NEW.role <> OLD.role THEN
        RAISE EXCEPTION 'You cannot change your own role.';
      END IF;
      IF v_caller_role IS NULL OR v_caller_role NOT IN ('owner', 'admin') THEN
        RAISE EXCEPTION 'Only owners or admins can change members.';
      END IF;
      IF (OLD.role = 'owner' OR NEW.role = 'owner') AND v_caller_role <> 'owner' THEN
        RAISE EXCEPTION 'Only owners can modify owner memberships.';
      END IF;
      IF NEW.business_id <> OLD.business_id OR NEW.user_id <> OLD.user_id THEN
        RAISE EXCEPTION 'Membership business_id and user_id cannot be changed.';
      END IF;
    ELSIF TG_OP = 'DELETE' THEN
      -- Allow FK ON DELETE CASCADE when the parent business row is already deleted.
      IF NOT EXISTS (SELECT 1 FROM public.businesses b WHERE b.id = OLD.business_id) THEN
        RETURN OLD;
      END IF;
      IF v_caller_role IS NULL OR v_caller_role NOT IN ('owner', 'admin') THEN
        RAISE EXCEPTION 'Only owners or admins can remove members.';
      END IF;
      IF OLD.role = 'owner' AND v_caller_role <> 'owner' THEN
        RAISE EXCEPTION 'Only owners can remove an owner.';
      END IF;
    END IF;
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$;

-- Protect final & cancelled invoices from edits or deletion.
-- Only owner/admin may transition final -> cancelled (without altering amounts/snapshots).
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
       OR (NEW.source IS DISTINCT FROM OLD.source)
       OR (NEW.invoice_number IS DISTINCT FROM OLD.invoice_number)
       OR (NEW.financial_year IS DISTINCT FROM OLD.financial_year)
       OR (NEW.invoice_date IS DISTINCT FROM OLD.invoice_date)
       OR (NEW.due_date IS DISTINCT FROM OLD.due_date)
       OR (NEW.place_of_supply_state_code IS DISTINCT FROM OLD.place_of_supply_state_code)
       OR (NEW.is_reverse_charge IS DISTINCT FROM OLD.is_reverse_charge)
       OR (NEW.seller_snapshot IS DISTINCT FROM OLD.seller_snapshot)
       OR (NEW.buyer_snapshot IS DISTINCT FROM OLD.buyer_snapshot)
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

  -- When transitioning a BikriBill invoice to final, double-check no order item already has a marketplace invoice.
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

-- Block item changes on final/cancelled invoices, and block duplicate BikriBill invoice
-- when a marketplace invoice already exists for the same order item.
CREATE OR REPLACE FUNCTION private.guard_invoice_item_mutation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_business_id uuid := COALESCE(NEW.business_id, OLD.business_id);
  v_invoice_id uuid := COALESCE(NEW.invoice_id, OLD.invoice_id);
  v_source text;
  v_status text;
BEGIN
  SELECT i.source, i.status INTO v_source, v_status
  FROM public.invoices i
  WHERE i.business_id = v_business_id
    AND i.id = v_invoice_id
  FOR SHARE;

  IF v_status IN ('final', 'cancelled') THEN
    RAISE EXCEPTION 'Cannot add, edit or delete items on a final or cancelled invoice.';
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;

  IF NEW.order_item_id IS NOT NULL AND v_source = 'bikribill' AND v_status <> 'cancelled' THEN
    -- Serialize concurrent checks for the same order item.
    PERFORM pg_advisory_xact_lock(
      hashtextextended(NEW.business_id::text || ':' || NEW.order_item_id::text, 0)
    );

    IF EXISTS (
      SELECT 1
      FROM public.invoice_items ii
      JOIN public.invoices inv
        ON inv.business_id = ii.business_id
       AND inv.id = ii.invoice_id
      WHERE ii.business_id = NEW.business_id
        AND ii.order_item_id = NEW.order_item_id
        AND inv.source = 'marketplace'
        AND inv.status <> 'cancelled'
    ) THEN
      RAISE EXCEPTION 'A marketplace invoice already exists for this order item.';
    END IF;

    IF EXISTS (
      SELECT 1
      FROM public.invoice_items ii
      JOIN public.invoices inv
        ON inv.business_id = ii.business_id
       AND inv.id = ii.invoice_id
      WHERE ii.business_id = NEW.business_id
        AND ii.order_item_id = NEW.order_item_id
        AND ii.id <> NEW.id
        AND inv.source = 'bikribill'
        AND inv.status <> 'cancelled'
    ) THEN
      RAISE EXCEPTION 'A BikriBill invoice already exists for this order item.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- Protect final & cancelled credit notes (mirror invoice immutability).
CREATE OR REPLACE FUNCTION private.guard_credit_note_mutation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.status IN ('final', 'cancelled') THEN
      RAISE EXCEPTION 'Final or cancelled credit notes cannot be deleted.';
    END IF;
    RETURN OLD;
  END IF;

  IF OLD.status = 'cancelled' THEN
    RAISE EXCEPTION 'Cancelled credit notes cannot be edited.';
  END IF;

  IF OLD.status = 'final' THEN
    IF NEW.status <> 'cancelled' THEN
      RAISE EXCEPTION 'Final credit notes cannot be edited. Cancel the credit note instead.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION private.guard_credit_note_item_mutation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_business_id uuid := COALESCE(NEW.business_id, OLD.business_id);
  v_cn_id uuid := COALESCE(NEW.credit_note_id, OLD.credit_note_id);
  v_status text;
BEGIN
  SELECT cn.status INTO v_status
  FROM public.credit_notes cn
  WHERE cn.business_id = v_business_id
    AND cn.id = v_cn_id
  FOR SHARE;

  IF v_status IN ('final', 'cancelled') THEN
    RAISE EXCEPTION 'Cannot add, edit or delete items on a final or cancelled credit note.';
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$;

-- Prevent allocating more than the payment amount (row-locked against concurrency).
CREATE OR REPLACE FUNCTION private.guard_payment_allocation_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_payment_amount bigint;
  v_existing_total bigint;
BEGIN
  SELECT p.amount_paise INTO v_payment_amount
  FROM public.payments p
  WHERE p.business_id = NEW.business_id
    AND p.id = NEW.payment_id
  FOR UPDATE;

  IF v_payment_amount IS NULL THEN
    RAISE EXCEPTION 'Payment not found for allocation.';
  END IF;

  SELECT COALESCE(SUM(pa.amount_paise), 0) INTO v_existing_total
  FROM public.payment_allocations pa
  WHERE pa.business_id = NEW.business_id
    AND pa.payment_id = NEW.payment_id
    AND pa.id <> NEW.id;

  IF (v_existing_total + NEW.amount_paise) > v_payment_amount THEN
    RAISE EXCEPTION 'Total allocated paise (%) exceeds payment amount (%).',
      (v_existing_total + NEW.amount_paise), v_payment_amount;
  END IF;

  RETURN NEW;
END;
$$;

-- Audit log trigger (writes exclusively to audit_logs as SECURITY DEFINER).
CREATE OR REPLACE FUNCTION private.audit_row_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_row jsonb;
  v_business_id uuid;
  v_record_id uuid;
BEGIN
  v_row := CASE WHEN TG_OP = 'DELETE' THEN to_jsonb(OLD) ELSE to_jsonb(NEW) END;
  IF TG_TABLE_NAME = 'businesses' THEN
    v_business_id := (v_row ->> 'id')::uuid;
  ELSE
    v_business_id := (v_row ->> 'business_id')::uuid;
  END IF;
  v_record_id := private.try_parse_uuid(v_row ->> 'id');

  INSERT INTO public.audit_logs (
    business_id,
    actor_id,
    table_name,
    record_id,
    action,
    old_data,
    new_data
  ) VALUES (
    v_business_id,
    (SELECT auth.uid()),
    TG_TABLE_NAME,
    v_record_id,
    TG_OP,
    CASE WHEN TG_OP IN ('UPDATE', 'DELETE') THEN to_jsonb(OLD) ELSE NULL END,
    CASE WHEN TG_OP IN ('INSERT', 'UPDATE') THEN to_jsonb(NEW) ELSE NULL END
  );

  RETURN COALESCE(NEW, OLD);
END;
$$;

REVOKE ALL ON FUNCTION private.ensure_at_least_one_owner() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.guard_business_member_changes() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.guard_invoice_mutation() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.guard_invoice_item_mutation() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.guard_credit_note_mutation() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.guard_credit_note_item_mutation() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.guard_payment_allocation_limit() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.audit_row_change() FROM PUBLIC, anon;

CREATE TRIGGER trg_guard_business_members
  BEFORE INSERT OR UPDATE OR DELETE ON public.business_members
  FOR EACH ROW EXECUTE FUNCTION private.guard_business_member_changes();

CREATE TRIGGER trg_ensure_last_owner
  AFTER UPDATE OR DELETE ON public.business_members
  FOR EACH ROW EXECUTE FUNCTION private.ensure_at_least_one_owner();

CREATE TRIGGER trg_guard_invoices
  BEFORE UPDATE OR DELETE ON public.invoices
  FOR EACH ROW EXECUTE FUNCTION private.guard_invoice_mutation();

CREATE TRIGGER trg_guard_invoice_items
  BEFORE INSERT OR UPDATE OR DELETE ON public.invoice_items
  FOR EACH ROW EXECUTE FUNCTION private.guard_invoice_item_mutation();

CREATE TRIGGER trg_guard_credit_notes
  BEFORE UPDATE OR DELETE ON public.credit_notes
  FOR EACH ROW EXECUTE FUNCTION private.guard_credit_note_mutation();

CREATE TRIGGER trg_guard_credit_note_items
  BEFORE INSERT OR UPDATE OR DELETE ON public.credit_note_items
  FOR EACH ROW EXECUTE FUNCTION private.guard_credit_note_item_mutation();

CREATE TRIGGER trg_guard_payment_allocations
  BEFORE INSERT OR UPDATE ON public.payment_allocations
  FOR EACH ROW EXECUTE FUNCTION private.guard_payment_allocation_limit();

-- Attach audit triggers to business-critical tables.
CREATE TRIGGER audit_businesses AFTER INSERT OR UPDATE OR DELETE ON public.businesses FOR EACH ROW EXECUTE FUNCTION private.audit_row_change();
CREATE TRIGGER audit_business_members AFTER INSERT OR UPDATE OR DELETE ON public.business_members FOR EACH ROW EXECUTE FUNCTION private.audit_row_change();
CREATE TRIGGER audit_gst_registrations AFTER INSERT OR UPDATE OR DELETE ON public.gst_registrations FOR EACH ROW EXECUTE FUNCTION private.audit_row_change();
CREATE TRIGGER audit_products AFTER INSERT OR UPDATE OR DELETE ON public.products FOR EACH ROW EXECUTE FUNCTION private.audit_row_change();
CREATE TRIGGER audit_product_variants AFTER INSERT OR UPDATE OR DELETE ON public.product_variants FOR EACH ROW EXECUTE FUNCTION private.audit_row_change();
CREATE TRIGGER audit_invoices AFTER INSERT OR UPDATE OR DELETE ON public.invoices FOR EACH ROW EXECUTE FUNCTION private.audit_row_change();
CREATE TRIGGER audit_credit_notes AFTER INSERT OR UPDATE OR DELETE ON public.credit_notes FOR EACH ROW EXECUTE FUNCTION private.audit_row_change();
CREATE TRIGGER audit_returns AFTER INSERT OR UPDATE OR DELETE ON public.returns FOR EACH ROW EXECUTE FUNCTION private.audit_row_change();
CREATE TRIGGER audit_import_batches AFTER INSERT OR UPDATE OR DELETE ON public.import_batches FOR EACH ROW EXECUTE FUNCTION private.audit_row_change();
CREATE TRIGGER audit_settlements AFTER INSERT OR UPDATE OR DELETE ON public.settlements FOR EACH ROW EXECUTE FUNCTION private.audit_row_change();
CREATE TRIGGER audit_purchases AFTER INSERT OR UPDATE OR DELETE ON public.purchases FOR EACH ROW EXECUTE FUNCTION private.audit_row_change();
CREATE TRIGGER audit_bank_accounts AFTER INSERT OR UPDATE OR DELETE ON public.bank_accounts FOR EACH ROW EXECUTE FUNCTION private.audit_row_change();
CREATE TRIGGER audit_payments AFTER INSERT OR UPDATE OR DELETE ON public.payments FOR EACH ROW EXECUTE FUNCTION private.audit_row_change();
CREATE TRIGGER audit_payment_allocations AFTER INSERT OR UPDATE OR DELETE ON public.payment_allocations FOR EACH ROW EXECUTE FUNCTION private.audit_row_change();
CREATE TRIGGER audit_expenses AFTER INSERT OR UPDATE OR DELETE ON public.expenses FOR EACH ROW EXECUTE FUNCTION private.audit_row_change();

-- ---------------------------------------------------------------------------
-- Safe public RPC functions
-- ---------------------------------------------------------------------------

-- Atomically creates a business and makes the current authenticated user its owner.
CREATE OR REPLACE FUNCTION public.create_business(
  p_name text,
  p_legal_name text DEFAULT NULL,
  p_default_state_code text DEFAULT NULL,
  p_enrolment_no text DEFAULT NULL,
  p_phone text DEFAULT NULL,
  p_email text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_business_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required to create a business.';
  END IF;

  IF p_name IS NULL OR char_length(btrim(p_name)) = 0 THEN
    RAISE EXCEPTION 'Business name is required.';
  END IF;

  INSERT INTO public.businesses (
    name,
    legal_name,
    default_state_code,
    enrolment_no,
    phone,
    email,
    created_by
  ) VALUES (
    btrim(p_name),
    NULLIF(btrim(COALESCE(p_legal_name, '')), ''),
    p_default_state_code,
    NULLIF(btrim(COALESCE(p_enrolment_no, '')), ''),
    NULLIF(btrim(COALESCE(p_phone, '')), ''),
    NULLIF(btrim(COALESCE(p_email, '')), ''),
    v_uid
  )
  RETURNING id INTO v_business_id;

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

  RETURN v_business_id;
END;
$$;

-- Atomically increments an invoice series with a row lock and returns a <= 16 char number.
CREATE OR REPLACE FUNCTION public.next_invoice_number(p_series_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_business_id uuid;
  v_prefix text;
  v_separator text;
  v_fy text;
  v_issued integer;
  v_padding integer;
  v_number text;
BEGIN
  SELECT s.business_id INTO v_business_id
  FROM public.invoice_series s
  WHERE s.id = p_series_id
    AND s.is_active = true;

  IF v_business_id IS NULL THEN
    RAISE EXCEPTION 'Active invoice series not found.';
  END IF;

  IF NOT private.has_any_role(v_business_id, ARRAY['owner', 'admin', 'staff']) THEN
    RAISE EXCEPTION 'You do not have permission to generate invoice numbers for this business.';
  END IF;

  UPDATE public.invoice_series s
  SET next_number = s.next_number + 1,
      updated_at = now()
  WHERE s.id = p_series_id
    AND s.business_id = v_business_id
    AND s.is_active = true
  RETURNING s.prefix, s.separator, s.financial_year, s.next_number - 1, s.padding
  INTO v_prefix, v_separator, v_fy, v_issued, v_padding;

  v_number := v_prefix
    || v_separator
    || v_fy
    || v_separator
    || lpad(v_issued::text, GREATEST(v_padding, char_length(v_issued::text)), '0');

  IF char_length(v_number) > 16 THEN
    RAISE EXCEPTION 'Generated invoice number exceeds 16 characters: %', v_number;
  END IF;

  RETURN v_number;
END;
$$;

REVOKE ALL ON FUNCTION public.create_business(text, text, text, text, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.next_invoice_number(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_business(text, text, text, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.next_invoice_number(uuid) TO authenticated;

-- ---------------------------------------------------------------------------
-- Defense-in-depth table grants: anon gets zero access to everything in public
-- ---------------------------------------------------------------------------

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE ALL ON public.stock_balances FROM anon;
GRANT SELECT ON public.stock_balances TO authenticated;

-- Read-only shared tables for signed-in users
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.states, public.platforms, public.tax_rates, public.tcs_rates FROM authenticated;
GRANT SELECT ON public.states, public.platforms, public.tax_rates, public.tcs_rates TO authenticated;

-- Append-only ledger & audit logs
REVOKE UPDATE, DELETE, TRUNCATE ON public.stock_movements FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.audit_logs FROM authenticated;
GRANT SELECT ON public.audit_logs TO authenticated;

-- ---------------------------------------------------------------------------
-- Enable Row Level Security on every table in public schema
-- ---------------------------------------------------------------------------

ALTER TABLE public.states ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platforms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tax_rates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tcs_rates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.businesses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gst_registrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.selling_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_series ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.credit_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.credit_note_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.returns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.return_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.import_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.import_rows ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.settlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.settlement_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bank_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expense_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------------
-- RLS Policies (ALL scoped TO authenticated; anon has ZERO access)
-- ---------------------------------------------------------------------------

-- Shared read-only tables
CREATE POLICY states_select_auth ON public.states FOR SELECT TO authenticated USING (true);
CREATE POLICY platforms_select_auth ON public.platforms FOR SELECT TO authenticated USING (true);
CREATE POLICY tax_rates_select_auth ON public.tax_rates FOR SELECT TO authenticated USING (true);
CREATE POLICY tcs_rates_select_auth ON public.tcs_rates FOR SELECT TO authenticated USING (true);

-- Profiles: own read/insert/update; owner/admin can view profiles of members in their business.
CREATE POLICY profiles_select ON public.profiles FOR SELECT TO authenticated
  USING (id = (SELECT auth.uid()) OR private.shares_business_with(id));
CREATE POLICY profiles_insert ON public.profiles FOR INSERT TO authenticated
  WITH CHECK (id = (SELECT auth.uid()));
CREATE POLICY profiles_update ON public.profiles FOR UPDATE TO authenticated
  USING (id = (SELECT auth.uid())) WITH CHECK (id = (SELECT auth.uid()));

-- Businesses: all active members can read; owner/admin can update; only owner can delete.
-- Creation goes through public.create_business() so owner membership is created atomically.
CREATE POLICY businesses_select ON public.businesses FOR SELECT TO authenticated
  USING (private.is_member(id));
CREATE POLICY businesses_update ON public.businesses FOR UPDATE TO authenticated
  USING (private.has_any_role(id, ARRAY['owner', 'admin']))
  WITH CHECK (private.has_any_role(id, ARRAY['owner', 'admin']));
CREATE POLICY businesses_delete ON public.businesses FOR DELETE TO authenticated
  USING (private.has_any_role(id, ARRAY['owner']));

-- Business members: staff can read only own row; owner/admin/accountant can read all.
-- Owner can manage all; admin can manage non-owners only (enforced by policy + trigger).
CREATE POLICY business_members_select ON public.business_members FOR SELECT TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR private.has_any_role(business_id, ARRAY['owner', 'admin', 'accountant'])
  );
CREATE POLICY business_members_insert ON public.business_members FOR INSERT TO authenticated
  WITH CHECK (
    private.has_any_role(business_id, ARRAY['owner'])
    OR (private.has_any_role(business_id, ARRAY['admin']) AND role <> 'owner')
  );
CREATE POLICY business_members_update ON public.business_members FOR UPDATE TO authenticated
  USING (
    private.has_any_role(business_id, ARRAY['owner'])
    OR (private.has_any_role(business_id, ARRAY['admin']) AND role <> 'owner')
  )
  WITH CHECK (
    private.has_any_role(business_id, ARRAY['owner'])
    OR (private.has_any_role(business_id, ARRAY['admin']) AND role <> 'owner')
  );
CREATE POLICY business_members_delete ON public.business_members FOR DELETE TO authenticated
  USING (
    private.has_any_role(business_id, ARRAY['owner'])
    OR (private.has_any_role(business_id, ARRAY['admin']) AND role <> 'owner')
  );

-- GST registrations & invoice series: all members read; owner/admin manage.
CREATE POLICY gst_reg_select ON public.gst_registrations FOR SELECT TO authenticated USING (private.is_member(business_id));
CREATE POLICY gst_reg_write ON public.gst_registrations FOR INSERT TO authenticated WITH CHECK (private.has_any_role(business_id, ARRAY['owner', 'admin']));
CREATE POLICY gst_reg_update ON public.gst_registrations FOR UPDATE TO authenticated
  USING (private.has_any_role(business_id, ARRAY['owner', 'admin']))
  WITH CHECK (private.has_any_role(business_id, ARRAY['owner', 'admin']));
CREATE POLICY gst_reg_delete ON public.gst_registrations FOR DELETE TO authenticated
  USING (private.has_any_role(business_id, ARRAY['owner', 'admin']));

CREATE POLICY inv_series_select ON public.invoice_series FOR SELECT TO authenticated USING (private.is_member(business_id));
CREATE POLICY inv_series_insert ON public.invoice_series FOR INSERT TO authenticated WITH CHECK (private.has_any_role(business_id, ARRAY['owner', 'admin']));
CREATE POLICY inv_series_update ON public.invoice_series FOR UPDATE TO authenticated
  USING (private.has_any_role(business_id, ARRAY['owner', 'admin']))
  WITH CHECK (private.has_any_role(business_id, ARRAY['owner', 'admin']));
CREATE POLICY inv_series_delete ON public.invoice_series FOR DELETE TO authenticated
  USING (private.has_any_role(business_id, ARRAY['owner', 'admin']));

-- Operations tables (products, variants, selling accounts, listings, locations,
-- customers, orders, order items, invoices, invoice items, returns, return items):
-- All active members can read; owner, admin, staff can write.
DO $$
DECLARE
  v_table text;
  v_ops_tables text[] := ARRAY[
    'products',
    'product_variants',
    'selling_accounts',
    'platform_listings',
    'stock_locations',
    'customers',
    'orders',
    'order_items',
    'invoices',
    'invoice_items',
    'returns',
    'return_items'
  ];
BEGIN
  FOREACH v_table IN ARRAY v_ops_tables LOOP
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (private.is_member(business_id));',
      v_table || '_select', v_table
    );
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK (private.has_any_role(business_id, ARRAY[''owner'', ''admin'', ''staff'']));',
      v_table || '_insert', v_table
    );
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated USING (private.has_any_role(business_id, ARRAY[''owner'', ''admin'', ''staff''])) WITH CHECK (private.has_any_role(business_id, ARRAY[''owner'', ''admin'', ''staff'']));',
      v_table || '_update', v_table
    );
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR DELETE TO authenticated USING (private.has_any_role(business_id, ARRAY[''owner'', ''admin'', ''staff'']));',
      v_table || '_delete', v_table
    );
  END LOOP;
END;
$$;

-- Stock movements: append-only (select for all members; insert for owner/admin/staff; no update/delete).
CREATE POLICY stock_movements_select ON public.stock_movements FOR SELECT TO authenticated
  USING (private.is_member(business_id));
CREATE POLICY stock_movements_insert ON public.stock_movements FOR INSERT TO authenticated
  WITH CHECK (private.has_any_role(business_id, ARRAY['owner', 'admin', 'staff']));

-- Credit notes & items: all active members read; owner, admin, accountant insert/update; owner/admin delete drafts.
CREATE POLICY credit_notes_select ON public.credit_notes FOR SELECT TO authenticated USING (private.is_member(business_id));
CREATE POLICY credit_notes_insert ON public.credit_notes FOR INSERT TO authenticated
  WITH CHECK (private.has_any_role(business_id, ARRAY['owner', 'admin', 'accountant']));
CREATE POLICY credit_notes_update ON public.credit_notes FOR UPDATE TO authenticated
  USING (private.has_any_role(business_id, ARRAY['owner', 'admin', 'accountant']))
  WITH CHECK (private.has_any_role(business_id, ARRAY['owner', 'admin', 'accountant']));
CREATE POLICY credit_notes_delete ON public.credit_notes FOR DELETE TO authenticated
  USING (private.has_any_role(business_id, ARRAY['owner', 'admin']));

CREATE POLICY credit_note_items_select ON public.credit_note_items FOR SELECT TO authenticated USING (private.is_member(business_id));
CREATE POLICY credit_note_items_insert ON public.credit_note_items FOR INSERT TO authenticated
  WITH CHECK (private.has_any_role(business_id, ARRAY['owner', 'admin', 'accountant']));
CREATE POLICY credit_note_items_update ON public.credit_note_items FOR UPDATE TO authenticated
  USING (private.has_any_role(business_id, ARRAY['owner', 'admin', 'accountant']))
  WITH CHECK (private.has_any_role(business_id, ARRAY['owner', 'admin', 'accountant']));
CREATE POLICY credit_note_items_delete ON public.credit_note_items FOR DELETE TO authenticated
  USING (private.has_any_role(business_id, ARRAY['owner', 'admin']));

-- Import batches & rows: owner, admin, accountant read & insert; owner/admin update/delete (staff blocked).
CREATE POLICY import_batches_select ON public.import_batches FOR SELECT TO authenticated
  USING (private.has_any_role(business_id, ARRAY['owner', 'admin', 'accountant']));
CREATE POLICY import_batches_insert ON public.import_batches FOR INSERT TO authenticated
  WITH CHECK (private.has_any_role(business_id, ARRAY['owner', 'admin', 'accountant']));
CREATE POLICY import_batches_update ON public.import_batches FOR UPDATE TO authenticated
  USING (private.has_any_role(business_id, ARRAY['owner', 'admin']))
  WITH CHECK (private.has_any_role(business_id, ARRAY['owner', 'admin']));
CREATE POLICY import_batches_delete ON public.import_batches FOR DELETE TO authenticated
  USING (private.has_any_role(business_id, ARRAY['owner', 'admin']));

CREATE POLICY import_rows_select ON public.import_rows FOR SELECT TO authenticated
  USING (private.has_any_role(business_id, ARRAY['owner', 'admin', 'accountant']));
CREATE POLICY import_rows_insert ON public.import_rows FOR INSERT TO authenticated
  WITH CHECK (private.has_any_role(business_id, ARRAY['owner', 'admin', 'accountant']));
CREATE POLICY import_rows_update ON public.import_rows FOR UPDATE TO authenticated
  USING (private.has_any_role(business_id, ARRAY['owner', 'admin']))
  WITH CHECK (private.has_any_role(business_id, ARRAY['owner', 'admin']));
CREATE POLICY import_rows_delete ON public.import_rows FOR DELETE TO authenticated
  USING (private.has_any_role(business_id, ARRAY['owner', 'admin']));

-- Restricted finance tables (staff CANNOT see or modify):
-- settlements, settlement_lines, bank_accounts, expense_categories, suppliers, purchases, purchase_items
-- Owner & admin: full access. Accountant: read-only.
DO $$
DECLARE
  v_table text;
  v_fin_tables text[] := ARRAY[
    'settlements',
    'settlement_lines',
    'bank_accounts',
    'expense_categories',
    'suppliers',
    'purchases',
    'purchase_items'
  ];
BEGIN
  FOREACH v_table IN ARRAY v_fin_tables LOOP
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (private.has_any_role(business_id, ARRAY[''owner'', ''admin'', ''accountant'']));',
      v_table || '_select', v_table
    );
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK (private.has_any_role(business_id, ARRAY[''owner'', ''admin'']));',
      v_table || '_insert', v_table
    );
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated USING (private.has_any_role(business_id, ARRAY[''owner'', ''admin''])) WITH CHECK (private.has_any_role(business_id, ARRAY[''owner'', ''admin'']));',
      v_table || '_update', v_table
    );
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR DELETE TO authenticated USING (private.has_any_role(business_id, ARRAY[''owner'', ''admin'']));',
      v_table || '_delete', v_table
    );
  END LOOP;
END;
$$;

-- Payments, payment allocations, and expenses:
-- Staff CANNOT access. Accountant can read & insert. Owner/admin have full access.
DO $$
DECLARE
  v_table text;
  v_acc_insert_tables text[] := ARRAY[
    'payments',
    'payment_allocations',
    'expenses'
  ];
BEGIN
  FOREACH v_table IN ARRAY v_acc_insert_tables LOOP
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (private.has_any_role(business_id, ARRAY[''owner'', ''admin'', ''accountant'']));',
      v_table || '_select', v_table
    );
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK (private.has_any_role(business_id, ARRAY[''owner'', ''admin'', ''accountant'']));',
      v_table || '_insert', v_table
    );
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated USING (private.has_any_role(business_id, ARRAY[''owner'', ''admin''])) WITH CHECK (private.has_any_role(business_id, ARRAY[''owner'', ''admin'']));',
      v_table || '_update', v_table
    );
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR DELETE TO authenticated USING (private.has_any_role(business_id, ARRAY[''owner'', ''admin'']));',
      v_table || '_delete', v_table
    );
  END LOOP;
END;
$$;

-- Audit logs: readable by owner and admin only; immutable for all users.
CREATE POLICY audit_logs_select ON public.audit_logs FOR SELECT TO authenticated
  USING (private.has_any_role(business_id, ARRAY['owner', 'admin']));

-- ---------------------------------------------------------------------------
-- Private storage bucket: marketplace-reports (<business_id>/...)
-- ---------------------------------------------------------------------------

INSERT INTO storage.buckets (id, name, public)
VALUES ('marketplace-reports', 'marketplace-reports', false)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY marketplace_reports_select ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'marketplace-reports'
    AND private.has_any_role(
      private.try_parse_uuid((storage.foldername(name))[1]),
      ARRAY['owner', 'admin', 'accountant']
    )
  );

CREATE POLICY marketplace_reports_insert ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'marketplace-reports'
    AND private.has_any_role(
      private.try_parse_uuid((storage.foldername(name))[1]),
      ARRAY['owner', 'admin', 'accountant']
    )
  );

CREATE POLICY marketplace_reports_update ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'marketplace-reports'
    AND private.has_any_role(
      private.try_parse_uuid((storage.foldername(name))[1]),
      ARRAY['owner', 'admin', 'accountant']
    )
  )
  WITH CHECK (
    bucket_id = 'marketplace-reports'
    AND private.has_any_role(
      private.try_parse_uuid((storage.foldername(name))[1]),
      ARRAY['owner', 'admin', 'accountant']
    )
  );

CREATE POLICY marketplace_reports_delete ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'marketplace-reports'
    AND private.has_any_role(
      private.try_parse_uuid((storage.foldername(name))[1]),
      ARRAY['owner', 'admin', 'accountant']
    )
  );
