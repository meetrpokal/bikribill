# Privacy & Data Management Guide

## Public Pages Created
All pages are public, 360px-responsive, linked from the landing page footer, and intentionally contain bracketed `[PLACEHOLDER]` markers until legal review supplies real entity details:
- `/privacy` — Privacy Policy draft
- `/terms` — Terms and Conditions draft
- `/contact` — Contact & Grievance Officer placeholder page
- `/data-export` — Data Export information
- `/account-deletion` — Account Deletion Request information

## Owner Workflows (`/app/settings/data`)
Tracked in RLS-protected table `public.data_requests` (audit-logged via `audit_data_requests`):
- **Data Export**: Strictly **owner only**. Downloads a JSON archive scoped to the active `business_id` containing business details, GST registrations, products, variants, customers, suppliers, invoices, invoice items, credit notes, purchases, purchase items, returns, payments, expenses, stock movements, import batches, and settlements. Logs a `completed` `data_export` row.
- **Account Deletion Request**: Strictly **owner only**. Requires explicit checkbox confirmation acknowledging statutory retention rules. Records a `pending` request for manual review — **never automatically deletes** finalized invoices, ledgers, stock movements, or audit logs.

## Before Public Launch (Legal Review Required)
- Replace all `[PLACEHOLDER]` fields (legal entity name, address, support email, grievance officer, jurisdiction, retention policy).
- Confirm compliance requirements under India's **DPDP Act 2023** and GST/Income Tax record-retention laws with a qualified lawyer and CA.
