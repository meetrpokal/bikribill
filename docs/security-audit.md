# Security Audit Report (Step 8)

## Checks Passed (Verified Live)
- **Authentication**: Server-side `supabase.auth.getClaims()` enforced on all private pages, middleware (`proxy.ts` → `lib/supabase/middleware.ts`), and server actions. **0** runtime usages of `getSession()` (`lib/auth.ts` contains only a comment explaining it is never used).
- **Secrets Hygiene**: **0** occurrences of `service_role` or `SUPABASE_DB_URL` in `app/`, `components/`, or `lib/`. `.env.local` is ignored by Git and untracked. `.env.example` holds empty placeholders only.
- **Database RLS & Grants** (live check after Migration 11):
  - `43/43` public base tables have RLS enabled (`TABLES_WITHOUT_RLS = []`).
  - `TABLES_WITHOUT_POLICIES = []`.
  - `SECURITY_DEFINER_WITHOUT_SEARCH_PATH = []` (all use `SET search_path = ''`).
  - `5/5` views use `security_invoker = true` (`VIEWS_WITHOUT_SECURITY_INVOKER = []`).
  - `ANON_TABLE_GRANTS = []`, `ANON_EXECUTABLE_FUNCS = []`.
- **Storage Isolation**: Private bucket `marketplace-reports` enforces `<business_id>/...` folder path checks and restricts access to `owner`, `admin`, and `accountant`.
- **Cross-Business Isolation & Roles**: Verified across Vitest DB tests (`tests/database.test.ts`, `tests/step4-database.test.ts`, `tests/step5-database.test.ts`, `tests/step6-database.test.ts`, `tests/step8-readiness.test.ts`) and Playwright E2E (forged business cookie test).
- **Security Headers** (`next.config.ts`): `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, plus `Cache-Control: no-store` on all `/app`, `/onboarding`, and auth routes.
- **Cookies**: Business-switcher cookie uses `httpOnly`, `sameSite: 'lax'`, `secure` in production, and is re-verified against active DB membership on every request.
- **Input & Export Safety**: Server-side Zod/manual validation, safe relative redirect checker (`safeReturnPath`), 10 MB / 5,000-row upload limits (`.csv`/`.xlsx` only), and spreadsheet formula-injection neutralization (`'`) in CSV and XLSX exports.
- **Error Logging**: `lib/logger.ts` scrubs emails, phones, GSTINs, DB URLs, bearer tokens, and sensitive keys.

## `npm audit` Findings (Unmasked — Zero Production Runtime Vulnerabilities)
Total: **3 advisories** (`2 critical`, `1 moderate`, `0 high`, `0 low`) — **ALL** originate solely from the dev-only test runner **`vitest@3`**:

| Package | Severity | Direct? | Advisory | Recommended Action |
| --- | --- | --- | --- | --- |
| `tinypool` (`<=2.1.1`) | Critical | No (via `vitest`) | GHSA-5gmw-xhrv-c9v3, GHSA-85c8-ppgw-ccpr (prototype pollution gadget in worker options) | Plan breaking upgrade to `vitest@4.1.12+` in a dedicated maintenance PR (dev-only; not shipped in Next.js production bundle). |
| `@vitest/mocker` (`<=4.1.11`) | Moderate | No (via `vitest`) | GHSA-82fw-gwwq-j7x9, GHSA-qxg6-89mg-rqv8 (mock path traversal / code injection) | Resolved by upgrading `vitest@4.1.12+` (dev-only). |
| `vitest` (`0.0.95–4.1.10`) | Critical (rollup) | Yes (devDep) | Transitive from `tinypool` & `@vitest/mocker` | Do **NOT** run `npm audit fix --force`; schedule tested upgrade to Vitest 4. |

## Items Requiring External Action
- **Supabase Security Advisor**: Run inside the production Supabase Dashboard once created (`NEEDS MY ACTION`).
- **Rate Limiting**: Rely on Supabase Auth built-in rate limits for login/signup/reset; consider adding edge/WAF rate limiting (e.g., Vercel Firewall / Upstash) on public endpoints before high-volume launch (`NEEDS MY ACTION / APPROVAL`).
- **Penetration Test**: Recommended before onboarding high-value commercial sellers (`NEEDS EXTERNAL VERIFICATION`).
