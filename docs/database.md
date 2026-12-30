# BikriBill Database Guide

This document explains how BikriBill stores business data in Supabase PostgreSQL, how security keeps each business separate, and how the tables connect.

## Simple Overview

- **Multi-business separation**: Every business record carries a `business_id`. Foreign keys also include `business_id`, so a record in Business A can never link to a product, customer, order, or invoice belonging to Business B.
- **Exact money & tax**: All money is stored as whole **paise** (`bigint`, e.g. `₹1,250.00` = `125000`). Tax and TCS rates are stored as **basis points** (`integer`, e.g. `18%` = `1800`, `0.5%` = `50`). Quantities use `numeric(12,3)`.
- **No hardcoded GST rates**: GST rates (`tax_rates`) and e-commerce TCS rates (`tcs_rates`) live in database tables with `effective_from` and `effective_to` dates. Users pick HSN codes and GST rates for each product; BikriBill never guesses them.
- **Marketplace-first invoices**: Imported marketplace invoices keep their original invoice number and reported amounts (mismatch flags highlight differences without overwriting them). A trigger blocks creating a BikriBill invoice for an order item that already has an active marketplace invoice.
- **Immutable history**:
  - `stock_movements` can never be edited or deleted — mistakes are fixed with an opposite movement. Current stock is calculated by the `stock_balances` view (`security_invoker = true`).
  - `final` invoices and credit notes cannot be edited or deleted. A `final` invoice can only be cancelled by an `owner` or `admin` (without changing amounts or snapshots) or adjusted with a credit note.
  - `audit_logs` records who changed what and when, written only by a database trigger.
- **Safe concurrent numbering**: `public.next_invoice_number(series_id)` locks the `invoice_series` row, increments the counter atomically, and formats a number up to **16 characters** (default `BB/26-27/0001`). Two users saving at the same time never get the same number.
- **Duplicate-proof imports**: `import_batches` blocks re-uploading the same file hash for the same platform and report type. `import_rows` uses a partial unique index across `(business_id, selling_account_id, platform_order_item_id, document_number, transaction_type)` for imported rows, so duplicate sales are skipped while returns for the same order are kept.

## Table Groups

### 1. Shared lists (read-only for signed-in users)
- `states` — All 28 Indian states and 8 union territories (36 rows) with 2-digit GST state codes.
- `platforms` — `amazon`, `flipkart`, `meesho`, `direct`, `other`.
- `tax_rates` — GST slabs: `0%`, `5%`, `18%`, `40%` (from `22/09/2025`), plus historical `12%` and `28%` ending `21/09/2025`.
- `tcs_rates` — `1%` (`01/10/2018`–`09/07/2024`) and `0.5%` (from `10/07/2024`).

### 2. Business & access
- `profiles` — User profile linked to `auth.users`.
- `businesses` — Business record (`Asia/Kolkata` timezone, April–March financial year, optional `enrolment_no`).
- `business_members` — Active/invited/disabled members with roles `owner`, `admin`, `staff`, `accountant`. Trigger keeps at least one active `owner`.
- `gst_registrations` — One or more GSTINs per business (state + address, GSTIN prefix validated against `state_code`), or `gstin = NULL` with optional `enrolment_no`.

### 3. Products & stock
- `products`, `product_variants` — Product master and sellable SKUs (colour, size, capacity, barcode, prices in paise, low-stock threshold).
- `selling_accounts`, `platform_listings` — Connects marketplace seller accounts and platform SKUs/listing IDs to product variants.
- `stock_locations`, `stock_movements`, `stock_balances` *(view)* — Own godowns and marketplace warehouses; append-only stock ledger split into `sellable` and `damaged` quantities.

### 4. Sales & returns
- `customers` — Minimal GST buyer details (name if given, state, pincode, GSTIN).
- `orders`, `order_items` — Marketplace/direct order header and item rows.
- `invoice_series` — Separate counter per GSTIN and financial year.
- `invoices`, `invoice_items` — `source` (`marketplace` / `bikribill`), `status` (`draft` / `final` / `cancelled`), point-in-time seller/buyer/product snapshots, tax splits, round-off, total, and mismatch flags.
- `credit_note_series` — Separate credit note counter per GSTIN and financial year (≤ 16 chars).
- `credit_notes`, `credit_note_items` — Returns/adjustments against invoices (`settlement_mode`: `reduce_due`, `refund`, `customer_credit`).
- `credit_note_refund_balances` *(view)* — Derived `refunded_paise`, `refundable_paise`, and `refund_status` (`none` / `partial` / `refunded` / `not_applicable`).
- `returns`, `return_items` — `customer_return` or `rto`, with item condition (`good`, `damaged`, `missing`).

### 5. Imports & payouts
- `import_column_mappings` — Saved reusable header-to-canonical field mappings per business, platform, and report type.
- `import_batches`, `import_rows` — Uploaded report metadata, SHA-256 hash, original JSON rows, duplicate/manual-review/error status, suggested corrections, reversal metadata, and linked records.
- `settlements`, `settlement_lines` — Marketplace payout breakdown (sales − returns − commission − shipping − fees − GST on fees − TCS − TDS ± adjustments), signed negative payout support, expected vs reported reconciliation mismatch flags, and unmatched line tracking. Kept strictly separate from customer `payments`.

### 6. Money & audit
- `suppliers`, `purchases`, `purchase_items` — Purchase bills from suppliers (duplicate bill check per supplier + FY, ITC `yes`/`no`/`ask_ca`).
- `supplier_returns`, `supplier_return_items` — Returns against finalised supplier bills (reduces stock and payable).
- `bank_accounts`, `account_balances` *(view)* — Bank, UPI, cash, and wallet accounts with derived balances (never directly editable).
- `account_transfers` — Transfers between own accounts (excluded from income/expense).
- `payments`, `payment_allocations` — Receipts/payouts allocated to invoices, purchases, expenses, or settlements, plus optional `credit_note_id` for customer refunds (triggers block over-allocation, mutation, and deletion; cancel with reason only).
- `invoice_balances`, `purchase_balances` *(views)* — Derived paid, credited/returned, and due amounts (`invoice_balances.due_paise = GREATEST(total - paid - credited + refunded, 0)`).
- `expense_categories`, `expenses` — Operating expenses with optional GST breakdown.
- `audit_logs` — Append-only change history readable by `owner` and `admin` only.

## Table Relationship Diagram

```mermaid
erDiagram
    businesses ||--o{ business_members : has
    businesses ||--o{ gst_registrations : has
    businesses ||--o{ products : owns
    businesses ||--o{ selling_accounts : connects
    businesses ||--o{ stock_locations : tracks
    businesses ||--o{ customers : serves
    businesses ||--o{ orders : receives
    businesses ||--o{ invoices : issues
    businesses ||--o{ import_batches : uploads
    businesses ||--o{ settlements : reconciles
    businesses ||--o{ suppliers : buys_from
    businesses ||--o{ bank_accounts : holds
    businesses ||--o{ payments : records
    businesses ||--o{ expenses : spends

    products ||--o{ product_variants : has
    tax_rates ||--o{ products : assigns
    platforms ||--o{ selling_accounts : hosts
    selling_accounts ||--o{ platform_listings : maps
    product_variants ||--o{ platform_listings : linked_to
    product_variants ||--o{ stock_movements : moves
    stock_locations ||--o{ stock_movements : stores

    orders ||--o{ order_items : contains
    customers ||--o{ orders : places
    gst_registrations ||--o{ invoice_series : numbers
    invoice_series ||--o{ invoices : issues
    orders ||--o{ invoices : billed_by
    invoices ||--o{ invoice_items : contains
    order_items ||--o{ invoice_items : invoiced_by
    invoices ||--o{ credit_notes : adjusted_by
    credit_notes ||--o{ credit_note_items : contains
    orders ||--o{ returns : has
    returns ||--o{ return_items : contains

    import_batches ||--o{ import_rows : contains
    import_batches ||--o{ settlements : feeds
    settlements ||--o{ settlement_lines : breaks_down
    tcs_rates ||--o{ settlement_lines : references

    suppliers ||--o{ purchases : sends
    purchases ||--o{ purchase_items : contains
    expense_categories ||--o{ expenses : classifies
    payments ||--o{ payment_allocations : splits_into
```

## Security Summary

- **Row Level Security (RLS)** is enabled on all **43** base tables in `public`. All **5** derived views (`stock_balances`, `account_balances`, `invoice_balances`, `purchase_balances`, `credit_note_refund_balances`) use `security_invoker = true`.
- **`anon` (logged-out visitors)**: zero access to all tables, views, RPCs, and storage (including shared lists).
- **Private helper schema (`private`)**: houses `SECURITY DEFINER` helpers with fixed `search_path = ''` and minimal `EXECUTE` grants.
- **Role access**:
  - `owner`: full access to business data, members, and deleting the business (must keep at least 1 active owner).
  - `admin`: full access except deleting the business or adding/modifying/removing owners.
  - `staff`: products, variants, listings, stock (append-only), customers, orders, invoices (cannot cancel `final` invoices), returns, and reading their own membership row. Blocked from `settlements`, `bank_accounts`, `expenses`, `payments`, `purchases`, `suppliers`, `import_batches`/`import_rows`, other members, and `audit_logs`.
  - `accountant`: read-only on business records (except `audit_logs`), plus adding `payments`, `payment_allocations`, refunds, `expenses`, `credit_notes`, and importing files/batches.
- **Private storage bucket (`marketplace-reports`)**: files live under `<business_id>/...`; accessible only to `owner`, `admin`, and `accountant`.
- **Safe RPCs (21 functions in `public`)**:
  - `public.create_business(...)` — creates the business and makes the current user its `owner` in one transaction.
  - `public.setup_business(...)` — atomic onboarding RPC that creates the business, owner member, GST registration, selling accounts, default stock location, and first invoice series in one transaction (with `idempotency_key` so double-clicks never create two businesses).
  - `public.next_invoice_number(series_id)` — concurrency-safe invoice numbering (≤ 16 chars) verifying active membership and role.
  - `public.record_stock_movement(...)`, `public.transfer_stock(...)` — append-only stock operations and atomic transfers.
  - `public.save_draft_invoice_atomic(...)`, `public.finalise_invoice(...)`, `public.cancel_invoice(...)` — atomic draft replacement, server-calculated finalisation with stock deduction, and owner/admin cancellation (blocked when active payment exists).
  - `public.save_draft_purchase_atomic(...)`, `public.finalise_purchase(...)`, `public.cancel_purchase(...)`, `public.create_supplier_return(...)` — atomic purchase draft replacement, finalisation with stock addition, guarded cancellation, and supplier returns.
  - `public.import_products_csv_atomic(...)` — transactional batch CSV import (skips existing/duplicate SKUs without overwriting; rolls back entire batch on invalid row).
  - `public.record_payment_with_allocations(...)` — atomic payment + allocation transaction with idempotency key and account/bill ownership checks.
  - `public.record_credit_note_refund(...)` — atomic customer cash/bank refund against a `refund`-mode credit note (supports partial/full, blocks over-refund and duplicates).
  - `public.create_direct_return(...)`, `public.issue_credit_note_from_return(...)` — concurrency-safe returns (good → sellable, damaged → damaged) and locked credit note issuance with exact final round-off reconciliation.
  - `public.import_meesho_sales_batch(...)`, `public.import_meesho_returns_batch(...)`, `public.import_meesho_settlements_batch(...)`, `public.reverse_import_batch(...)` — advisory-locked, duplicate-proof Meesho marketplace imports (preserving reported amounts, routing cancelled orders away from stock, splitting good vs damaged returns, supporting negative net payouts without creating customer payments) and owner/admin compensating reversals.
  - `public.transfer_stock(...)` — atomic two-sided stock transfer (`transfer_out` + `transfer_in`) under row lock.
  - `public.record_stock_movement(...)` — safe manual stock entry (`opening`, `add`, `reduce` with reason, `mark_damaged`) under row lock.
  - `public.finalise_invoice(invoice_id, finalise_key)` — atomic, idempotent invoice finalisation: computes totals on the server in whole paise using dated `tax_rates`, locks variants to prevent overselling, assigns the next invoice number, saves seller/buyer/bank snapshots (without giving `staff` access to `bank_accounts`), deducts stock, and locks the invoice.
  - `public.cancel_invoice(invoice_id, reason)` — `owner`/`admin` only; blocked if active payments exist; keeps original invoice number, marks `cancelled` with reason, and inserts opposite stock movements.
  - `public.finalise_purchase(...)`, `public.cancel_purchase(...)`, `public.create_supplier_return(...)` — atomic supplier billing, stock addition, cancellation guard (blocks if stock sold), and supplier returns.
  - `public.create_direct_return(...)`, `public.issue_credit_note_from_return(...)` — row-locked returns (good→sellable, damaged→damaged) and credit notes using original invoice prices/GST rates with exact partial-return round-off cap.
- **Derived balance views (`security_invoker = true`)**:
  - `account_balances`, `invoice_balances`, `purchase_balances`, `stock_balances`.

## Migrations

All schema changes live in `supabase/migrations/`:
1. `20261229000100_schemas_helpers_and_reference_data.sql`
2. `20261229000200_business_and_catalog.sql`
3. `20261229000300_sales_imports_money_and_audit.sql`
4. `20261229000400_rls_functions_and_storage.sql`
5. `20261229000500_authenticated_table_grants.sql`
6. `20261229000600_onboarding_and_settings.sql`
7. `20261230000100_step4_catalog_stock_and_invoicing.sql`
8. `20261230000200_step5_purchases_payments_returns_cn.sql`
9. `20261230000300_step5_remediation_atomic_rpcs.sql`
10. `20261230000400_step6_meesho_marketplace_import.sql`
11. `20261230000500_step8_data_requests.sql` (`public.data_requests` for owner data export & reviewed account deletion requests)

> **Step 7 (GST Reports & Compliance)** adds **zero** new tables or migrations — all 9 GST reports are derived live from existing RLS-protected tables (see `docs/gst-reports.md`).
