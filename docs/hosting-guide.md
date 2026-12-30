# BikriBill — Hosting Guide (Vercel + Supabase)

> **Important**: This guide prepares BikriBill for production deployment using **Vercel** (Next.js 16 full-stack app: UI + Server Actions + `proxy.ts`) and **Supabase** (PostgreSQL + Auth + Storage + RLS + RPCs). **Do not use the development Supabase database for production.**

---

## 1. Hosting Architecture

```text
Browser / Mobile (360px+)
        │  HTTPS
        ▼
  Vercel (Next.js 16 App Router)
  ├── Static public pages (/, /privacy, /terms, /contact, /data-export, /account-deletion)
  ├── Dynamic private routes (/app/*, /onboarding, /auth/*) + proxy.ts
  └── Server Actions ('use server') — getClaims(), role checks, atomic RPC calls
        │  HTTPS / TLS
        ▼
  Supabase Production Project (Region: ap-south-1 Mumbai)
  ├── PostgreSQL (43 RLS-protected tables, 5 security_invoker views, 21 RPCs)
  ├── Supabase Auth (email/password + custom SMTP)
  └── Private Storage bucket: marketplace-reports (<business_id>/...)
```

No separate Render/Express server is required. Everything runs cleanly inside the unified Next.js 16 repository at the repo root (`.`).

---

## 2. Required Accounts
1. **GitHub** — Repository hosting (`https://github.com/meetrpokal/bikribill`, private or public as preferred).
2. **Vercel** — Hosts the Next.js 16 frontend and Server Actions.
3. **Supabase** — Separate **production** project (keep the existing dev project strictly for development/tests).
4. **Custom Domain Registrar** *(optional but recommended)* — e.g., Cloudflare Registrar, Namecheap, or GoDaddy.
5. **Custom SMTP Provider** *(recommended before live users)* — e.g., Resend, Postmark, Brevo, or AWS SES (`docs/email-setup.md`).

---

## 3. Environment Variables (Names Only — NEVER Commit Real Values)

| Variable Name | Classification | Set in Vercel? | Purpose |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | **Public browser variable** | **Yes** (Production & Preview) | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | **Public browser variable** | **Yes** (Production & Preview) | Safe publishable/anon key (RLS protects all data) |
| `SUPABASE_DB_URL` | **Server-only / Migration & Test only** | **NO** (keep local/CI only) | PostgreSQL pooler URL used solely to run SQL migrations & Vitest DB tests |
| `TEST_USER_A_EMAIL` | **Dev / E2E test only** | **NO** | Playwright local test user A |
| `TEST_USER_A_PASSWORD` | **Dev / E2E test only** | **NO** | Playwright local test user A password |
| `TEST_USER_B_EMAIL` | **Dev / E2E test only** | **NO** | Playwright local test user B |
| `TEST_USER_B_PASSWORD` | **Dev / E2E test only** | **NO** | Playwright local test user B password |

- `NODE_ENV` is set automatically by Vercel (`production`) — enables `Secure` cookies on business-switcher cookies.
- `.env.local` is ignored by Git (verified with `git check-ignore .env.local`).
- Zero `service_role` or `sb_secret_` keys are used anywhere in website code.

---

## 4. Vercel Configuration

| Setting | Exact Value |
| --- | --- |
| **Framework Preset** | `Next.js` |
| **Root Directory** | `./` *(repository root — do NOT split into frontend/backend)* |
| **Install Command** | `npm install` |
| **Build Command** | `npm run build` |
| **Output Directory** | `.next` *(default — leave empty/auto)* |
| **Node.js Version** | `22.x` LTS *(minimum `20.9.0`, pinned in `package.json` `engines`)* |
| **Environment Variables** | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` |

---

## 5. Supabase Production Setup

1. Create a **new production Supabase project** in region **`ap-south-1` (Mumbai)**.
2. Copy its **Project URL** and **Publishable Key** (enter directly into Vercel — never commit or paste into chat).
3. In **Authentication → URL Configuration**:
   - **Site URL**: `https://<your-production-domain>`
   - **Redirect URLs**:
     - `https://<your-production-domain>/auth/confirm`
     - `https://<your-production-domain>/reset-password`
4. In **Authentication → Providers → Email**:
   - Enable email/password login and email confirmation.
   - Set minimum password length to **10** (matches `MIN_PASSWORD_LENGTH` in app validation).
5. In **Authentication → Emails → SMTP Settings**:
   - Configure custom SMTP after domain DNS verification (see [email-setup.md](./email-setup.md)).
6. After applying migrations (Section 6), open **Database → Security Advisor** in the Supabase Dashboard and confirm no unexpected errors.

---

## 6. Database Migration Procedure (Exact Order `1..11`)

Apply against the **new empty production database** in exact chronological order using `supabase db push` (or the migration runner with `PROD_DB_URL` kept locally outside Git):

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
11. `20261230000500_step8_data_requests.sql`

After applying all 11 migrations, verify:
- **43** base tables in `public`, **0** without RLS.
- **5** views in `public`, all with `security_invoker = true`.
- **0** `anon` table grants or executable functions.
- Storage bucket `marketplace-reports` exists with `public = false`.
- Reference data loaded: `36` Indian states/UTs, `5` platforms, `6` tax rates, `2` TCS rates.

> **Never** run `supabase db reset` or destructive SQL on production.

---

## 7. Domain & DNS Configuration
1. Purchase your domain at a registrar *(approval required before spending money)*.
2. In **Vercel → Project Settings → Domains**, add `your-domain.com` and `www.your-domain.com`.
3. Add the exact `A` / `CNAME` records shown by Vercel at your DNS provider.
4. Wait for TLS/HTTPS certificate provisioning (automatic on Vercel).
5. Add **SPF**, **DKIM**, and **DMARC** DNS records provided by your custom SMTP service so auth emails do not go to spam.
6. Update Supabase Auth **Site URL** and **Redirect URLs** to the final `https://your-domain.com` URL.

---

## 8. Step-by-Step Deployment Procedure
1. Push verified `main` branch to GitHub (`https://github.com/meetrpokal/bikribill`) — confirm `.env.local` is NOT in GitHub.
2. In Vercel, click **Add New → Project → Import Git Repository** and select `meetrpokal/bikribill`.
3. Verify settings match **Section 4** (`Root Directory: ./`, `Framework: Next.js`).
4. Add **only** `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` pointing to the **production** Supabase project.
5. Click **Deploy** and watch build logs finish cleanly (`next build` + `ƒ Proxy (Middleware)`).
6. Run the Post-Deployment Testing Checklist (Section 9) immediately.

---

## 9. Post-Deployment Testing Checklist
- [ ] `/` loads over HTTPS with `HSTS`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`.
- [ ] `/privacy`, `/terms`, `/contact`, `/data-export`, `/account-deletion` load cleanly at 360px and desktop (placeholders replaced before public launch).
- [ ] Opening `/app` while logged out redirects to `/login?next=%2Fapp`.
- [ ] Signup → confirmation email arrives in inbox → clicking link confirms & opens `/onboarding`.
- [ ] Forgot password → reset email arrives → password update works.
- [ ] Complete 3-step onboarding (business, GSTIN check, selling accounts + Meesho, invoice prefix).
- [ ] Create product, add opening stock, create customer, create & finalise direct invoice, verify stock deduction, test print (A4 / A5 / 4×6).
- [ ] Create purchase draft, edit with discount %, finalise, verify stock increase & ITC review.
- [ ] Record partial payment, return item, issue credit note, verify derived balance & dashboard figures.
- [ ] Upload synthetic Meesho Sales, Returns & Settlement CSV (or real seller export), verify reconciliation & reversal.
- [ ] Check `/app/gst-reports/*`, export CSV and Excel (`.xlsx`), verify disclaimer banner.
- [ ] Test `/app/settings/data` JSON export download and deletion request (confirm no auto-delete).
- [ ] Logout → verify browser Back button shows no private data (`Cache-Control: no-store`).

---

## 10. Backup & Rollback Instructions
- **Code rollback (Vercel)**: Open **Deployments**, pick the previous working deployment, click `...` → **Promote to Production** (instant rollback).
- **Database backup**: Automatic daily backups with 7-day retention on **Supabase Pro** (PITR optional add-on). Supplement with manual `pg_dump` and periodic backup of the `marketplace-reports` storage bucket (see [backup-and-restore.md](./backup-and-restore.md)).
- **Database migration rule**: Keep migrations additive and forward-compatible. Never drop tables or columns while older Vercel deployments may still be active. Always test restores into a **separate empty scratch database**.

---

## 11. Estimated Recurring Costs & Plan Limitations

*(Verify live vendor pricing pages before purchasing — no plans have been purchased.)*

| Service | Free Tier Limits | Recommended Production Tier | Approx. Cost |
| --- | --- | --- | --- |
| **Vercel** | Hobby (`$0`): **Strictly non-commercial use only** (business/SaaS apps risk suspension); hard 100 GB/mo bandwidth cap | **Pro** (commercial use allowed, no sudden pauses) | **`$20 / developer seat / month`** |
| **Supabase** | Free (`$0`): Pauses after 1 week inactivity; **NO automatic backups**; max 2 active projects | **Pro** (never pauses, daily backups w/ 7-day retention, 8 GB DB, 100k MAU, 100 GB storage) | **`$25 / month`** *(+ optional PITR add-on)* |
| **Custom Domain** | N/A | Standard `.com` / `.in` | ~**`$10–$15 / year`** *(registrar dependent)* |
| **SMTP (e.g. Resend)** | Limited free tier (varies by provider) | Starter paid tier if volume grows | **`$0–$20 / month`** *(optional initially)* |

- **Total production SaaS baseline (Vercel Pro + Supabase Pro)**: ~**`$45 / month`** (excluding domain & optional add-ons).
- **Security note (`npm audit`)**: 3 dev-only advisories exist via `vitest@3` (`tinypool`, `@vitest/mocker`); zero production runtime vulnerabilities shipped in the Next.js bundle (see [security-audit.md](./security-audit.md)).
