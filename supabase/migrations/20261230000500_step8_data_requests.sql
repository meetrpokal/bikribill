-- Migration 11: Step 8 — Data export & account deletion request tracking.
-- Never automatically deletes invoices, ledgers, stock movements, or audit logs.

CREATE TABLE IF NOT EXISTS public.data_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  requested_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  request_type text NOT NULL CHECK (request_type IN ('data_export', 'account_deletion')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'cancelled')),
  reason text,
  confirmed_retention_notice boolean NOT NULL DEFAULT false,
  reviewed_at timestamptz,
  reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, id)
);

CREATE INDEX IF NOT EXISTS data_requests_business_idx
  ON public.data_requests (business_id, created_at DESC);

CREATE TRIGGER set_updated_at_data_requests
  BEFORE UPDATE ON public.data_requests
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

CREATE TRIGGER audit_data_requests
  AFTER INSERT OR UPDATE OR DELETE ON public.data_requests
  FOR EACH ROW EXECUTE FUNCTION private.audit_row_change();

ALTER TABLE public.data_requests ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.data_requests FROM anon;
GRANT SELECT, INSERT, UPDATE ON TABLE public.data_requests TO authenticated;

CREATE POLICY data_requests_select ON public.data_requests
  FOR SELECT TO authenticated
  USING (private.has_any_role(business_id, ARRAY['owner', 'admin']));

CREATE POLICY data_requests_insert ON public.data_requests
  FOR INSERT TO authenticated
  WITH CHECK (
    requested_by = (SELECT auth.uid())
    AND private.has_any_role(business_id, ARRAY['owner'])
  );

CREATE POLICY data_requests_update ON public.data_requests
  FOR UPDATE TO authenticated
  USING (private.has_any_role(business_id, ARRAY['owner']))
  WITH CHECK (private.has_any_role(business_id, ARRAY['owner']));
