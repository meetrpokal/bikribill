# Deployment Guide (Vercel + Production Supabase)

> **Do NOT deploy to production or purchase hosting/domains without explicit approval.**

## Vercel Commercial-Use Terms Check (Verified via Official Documentation)
- **Hobby plan (Free)**: Vercel's Terms of Service explicitly restrict the Hobby plan to **personal, non-commercial use only**. SaaS products, billing apps, business landing pages, and monetized tools violate Hobby terms and risk suspension/pausing.
- **Pro plan (Paid — approval required)**: Starts at **$20 per developer seat/month** (viewer seats free), includes usage credits with pay-as-you-go overages, and legally covers commercial production workloads.
- **Official links to re-check before purchase**: https://vercel.com/pricing and https://vercel.com/docs/limits/fair-use-guidelines.

## Production Supabase Setup Checklist (Separate Project!)
1. Create a **new production Supabase project** in region **`ap-south-1` (Mumbai)** (never reuse dev!).
2. Apply all SQL migrations in `supabase/migrations/` in exact chronological order (`1..11`).
3. Verify RLS enabled on all `43` public tables, `5` views use `security_invoker = true`, `anon` has zero grants, and private storage bucket `marketplace-reports` exists (`public = false`).
4. Run Supabase Security Advisor in the Dashboard and resolve any unexpected advisories.
5. Configure Auth **Site URL** (`https://<your-domain>`) and **Redirect URLs**:
   - `https://<your-domain>/auth/confirm`
   - `https://<your-domain>/reset-password`
6. Configure custom SMTP (`docs/email-setup.md`).

## Vercel Environment Variables
Set inside **Vercel Project Settings → Environment Variables** (Production):
- `NEXT_PUBLIC_SUPABASE_URL` — production project URL (public)
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` — production publishable/anon key (public)
- **Do NOT set** `TEST_USER_*` variables in Production.
- **Do NOT set** `SUPABASE_DB_URL` in Vercel runtime (use only locally/CI for running migrations).

## Build, Rollback & Post-Deployment Verification
- **Build command**: `npm run build` (Next.js 16 Turbopack)
- **Node.js version**: `20.9+` (LTS 22 recommended)
- **Rollback**: In Vercel Deployments, click **Promote to Production** on the previous verified deployment. Database migrations must always be forward-compatible (avoid destructive column drops until old code is retired).
- **Post-deploy smoke check**:
  1. Open `/`, `/privacy`, `/terms`, `/contact` — verify HTTPS & security headers.
  2. Open `/app` logged out — confirm redirect to `/login?next=%2Fapp`.
  3. Sign up / log in with a real test account, confirm emails arrive promptly, complete onboarding, check `/app`, `/app/invoices`, `/app/gst-reports`, `/app/imports`, and `/app/settings/data`.
  4. Verify `Cache-Control: no-store` on `/app` responses and log out → verify browser Back shows no private data.
