# Marketplace Imports (Meesho — Step 6)

> **Important Notice on Sample Reports**: The files under `docs/sample-report/meesho/` (`sales_report_sample.csv`, `returns_report_sample.csv`, `payment_report_sample.csv`) are **synthetic test fixtures** created for BikriBill development. They are **NOT** official Meesho seller-panel exports, and their headers/amounts do not claim to represent official Meesho formats or accounting rules. Before production use, verify headers against actual seller-panel exports and save confirmed column mappings via the mapping step.

## Pages
- `/app/imports` — Marketplace Imports dashboard (owners, admins, and accountants only; `staff` is blocked).
- `/app/imports/upload` — 4-step wizard: Upload (CSV/XLSX up to 10 MB / 5,000 rows) → Column Mapping (with save-for-future) → Validation Preview & Manual SKU Mapping + Error CSV download → Atomic Import & Results.
- `/app/imports/history` — Audit log of batches, error CSV download, and **owner/admin-only** compensating reversal dialog.
- `/app/imports/reconciliation` — Settlement breakdown, fee/TDS/TCS/refund summary, expected vs reported net payout, negative payouts, mismatch badges, and unmatched transactions.

## Accounting & Stock Rules
- **Sales**: Preserves marketplace-reported taxable value and GST amounts verbatim and flags mismatches (`has_tax_mismatch`) rather than silently recalculating. `Cancelled` orders never deduct stock and never create active invoices. Overlapping/duplicate sub-orders are skipped.
- **Returns**: `Good` returns add to `sellable` stock; `Damaged` returns add to `damaged` stock only. Unknown condition goes to `manual_review`. Reuses Step 5 credit note issuance (`issue_credit_note_from_return`) when the original invoice is GST-registered.
- **Settlements**: Kept **strictly separate** from customer `payments` / `payment_allocations`. Supports partial payouts, negative net payouts, and reconciliation diff flags.
- **Storage & Isolation**: Raw files are uploaded to private Supabase Storage bucket `marketplace-reports` under `<business_id>/meesho/<report_type>/...`. Access requires `owner`, `admin`, or `accountant` role for that exact `business_id`.
- **Reversal**: Owner/admin only. Never deletes ledger or stock history — cancels imported invoices/returns/credit notes/settlements and inserts opposite compensating `stock_movements`. Blocks reversal when dependent returns, active customer payments, or active cash refunds exist.
