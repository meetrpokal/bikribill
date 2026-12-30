# Email & Authentication Readiness (Production)

> **No external email account was created and no API key was added or requested in chat.**

## Built-In Supabase Auth Email Limitation
Supabase's default built-in SMTP server is strictly rate-limited and intended **only for development/testing**. For production signup confirmation and password reset delivery, configure a **custom SMTP provider**.

## Recommended Evaluation Option: Resend (Approval Required Before Paid Plan)
1. **Owner action**: Create an account with your chosen SMTP provider (e.g., Resend, Postmark, AWS SES, or Brevo).
2. Verify your sending domain with **SPF**, **DKIM**, and **DMARC** DNS records.
3. Obtain an SMTP API key / credential directly in your provider dashboard (never paste API keys into chat or Git!).
4. In **Supabase Production Dashboard → Authentication → Emails → SMTP Settings**:
   - **Enable Custom SMTP**: ON
   - **Sender email**: `noreply@<your-verified-domain>`
   - **Sender name**: `BikriBill`
   - **Host**: `smtp.resend.com` *(example for Resend)*
   - **Port**: `465` (SSL) or `587` (TLS)
   - **Username**: `resend` *(example for Resend)*
   - **Password**: `<your-provider-api-key>` (entered directly in Supabase UI only)

## Required Supabase Auth URL & Template Settings
- **Site URL**: `https://<your-production-domain>`
- **Redirect URLs**:
  - `https://<your-production-domain>/auth/confirm`
  - `https://<your-production-domain>/reset-password`
- **Email confirmation template**: Keep `/auth/confirm?token_hash={{ .TokenHash }}&type=email` (already supported by BikriBill's `/auth/confirm` route, which handles both `code` and `token_hash` links!).
- **Password reset template**: Keep `/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/reset-password`.
- **Auth protections**: Minimum password length `10` (matches `MIN_PASSWORD_LENGTH` in `lib/validation.ts`), generic non-enumerating errors on login & forgot-password.

## Verification After Setup
- Test full signup → inbox confirmation → login → logout.
- Test forgot-password → inbox reset link → new password → login.
- Verify emails land in inbox (not spam) and check DMARC/SPF headers.
