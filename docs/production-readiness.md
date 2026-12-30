# Production Readiness & Real-Seller Validation Checklist

> **Important**: Passing automated builds and tests does **NOT** mean BikriBill is legally or operationally live in production. Review every category below before onboarding paying customers.

## Status Breakdown

### COMPLETED (Automated / Code)
- Next.js 16 production build, TypeScript strict mode, ESLint, unit/DB/E2E test suites.
- Multi-tenant `business_id` isolation & RLS on all **43** `public` tables, **5** `security_invoker` views, zero `anon` grants/RPCs.
- Server-side `supabase.auth.getClaims()` verification on every private page and server action.
- Baseline HTTP security headers (`HSTS`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`) plus `no-store` on all auth/private routes.
- `.env.example` template separating public vs server-only vs test-only variables (no secrets committed).
- PII-safe structured error logger (`lib/logger.ts`) and `app/global-error.tsx`.
- Draft legal/privacy pages (`/privacy`, `/terms`, `/contact`, `/data-export`, `/account-deletion`).
- Owner-only business data export (JSON) & reviewed account deletion request workflow (`public.data_requests`, `/app/settings/data`).

### NEEDS MY ACTION (Manual Setup)
- Create a **separate production Supabase project** (`ap-south-1` Mumbai recommended). Do NOT reuse the dev DB for production.
- Apply migrations `1..11` to the production database.
- Set production environment variables (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`) in hosting provider settings (omit `TEST_USER_*` in production).
- Configure Supabase Site URL, redirect URLs, and email templates (`docs/email-setup.md`).
- Replace `[PLACEHOLDER]` markers in `/privacy`, `/terms`, and `/contact`.
- Verify Meesho import column headers against real seller-panel exports before production use.

### NEEDS PAID SERVICE APPROVAL
- **Vercel Pro plan** (`$20/developer seat/month`): required for commercial SaaS/business use per Vercel Terms of Service (`docs/deployment.md`).
- **Supabase Pro plan**: recommended for production (automatic daily backups, PITR option, no project auto-pausing).
- **Custom SMTP provider** (e.g., Resend) for reliable production auth emails (`docs/email-setup.md`).
- **External error monitoring** (e.g., Sentry) if desired beyond structured logs (`lib/logger.ts`).
- **Custom production domain** purchase and DNS configuration.

### NEEDS EXTERNAL VERIFICATION (CA / Legal Review)
- Qualified lawyer review of `/privacy`, `/terms`, DPDP Act obligations, and data retention schedule.
- Qualified CA verification of GST working summaries (GSTR-1/3B/B2B/B2C/HSN/ITC/TCS/TDS) against real seller records.

---

## Controlled Real-Seller Validation Checklist

Before public launch, obtain **written consent** from 1 pilot seller (data-handling & confidentiality agreement) and validate **one complete reporting month** side-by-side with their CA:

- [ ] Signup, email confirmation, login, password reset, onboarding (GSTIN vs unregistered)
- [ ] Business & GST registration settings, selling account setup (Meesho)
- [ ] Products, HSN codes, GST rates (from dated DB table), SKUs, opening stock
- [ ] Direct sales invoices (intra-state CGST+SGST, inter-state IGST, GST-inclusive, discounts)
- [ ] Supplier purchase bills (draft edit + finalise + ITC classification `yes`/`no`/`ask_ca`)
- [ ] Customer payments (partial, multi-bill, advance, account transfer, cancel-with-reason)
- [ ] Customer returns & credit notes (good vs damaged stock, partial vs full refund)
- [ ] Supplier returns / debit adjustments
- [ ] Real Meesho Sales, Returns & Payment/Settlement reports (verify header mapping!)
- [ ] Settlement reconciliation (fees, TDS, TCS, refund adjustments, negative payouts)
- [ ] Compare BikriBill monthly figures against seller's own records & CA-reviewed numbers:
  - Sales totals (ex-GST & incl-GST)
  - Purchase totals & ITC eligibility
  - Stock balances (sellable & damaged)
  - Receivables & payables
  - CGST / SGST / IGST collected vs input tax
  - Credit notes & supplier returns
  - Marketplace net payouts, TCS & TDS
- [ ] CSV & Excel (`.xlsx`) GST report exports + Owner JSON data export download
