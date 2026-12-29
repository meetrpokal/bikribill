-- Migration 5: explicit table grants for authenticated role (RLS enforces tenant and role rules).
-- Keeps anon with zero privileges and keeps reference tables, audit_logs, and stock_movements restricted.

GRANT USAGE ON SCHEMA public TO authenticated;

-- Full DML grant gated by Row Level Security policies.
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.profiles,
  public.businesses,
  public.business_members,
  public.gst_registrations,
  public.products,
  public.product_variants,
  public.selling_accounts,
  public.platform_listings,
  public.stock_locations,
  public.customers,
  public.orders,
  public.order_items,
  public.invoice_series,
  public.invoices,
  public.invoice_items,
  public.credit_notes,
  public.credit_note_items,
  public.returns,
  public.return_items,
  public.import_batches,
  public.import_rows,
  public.settlements,
  public.settlement_lines,
  public.suppliers,
  public.purchases,
  public.purchase_items,
  public.bank_accounts,
  public.expense_categories,
  public.expenses,
  public.payments,
  public.payment_allocations
TO authenticated;

-- Append-only stock ledger: read + insert only (no update/delete/truncate).
GRANT SELECT, INSERT ON TABLE public.stock_movements TO authenticated;
REVOKE UPDATE, DELETE, TRUNCATE ON TABLE public.stock_movements FROM authenticated;

-- Read-only reference lists, audit logs, and stock_balances view.
GRANT SELECT ON TABLE
  public.states,
  public.platforms,
  public.tax_rates,
  public.tcs_rates,
  public.audit_logs,
  public.stock_balances
TO authenticated;

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE
  public.states,
  public.platforms,
  public.tax_rates,
  public.tcs_rates,
  public.audit_logs
FROM authenticated;

-- Ensure anon has zero access to any table, view, or sequence in public.
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon;
