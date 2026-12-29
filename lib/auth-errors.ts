import { COPY } from '@/lib/copy';

/**
 * Translates Supabase Auth errors into simple, safe messages
 * that never reveal whether an email address has an account.
 */
export function mapAuthError(rawMessage: string | undefined, status?: number): string {
  const msg = (rawMessage ?? '').toLowerCase();

  if (status === 429 || msg.includes('rate limit') || msg.includes('too many requests')) {
    return COPY.auth.errors.tooManyAttempts;
  }

  if (msg.includes('email not confirmed') || msg.includes('not confirmed')) {
    return COPY.auth.errors.emailNotConfirmed;
  }

  if (
    msg.includes('expired') ||
    msg.includes('invalid token') ||
    msg.includes('otp_expired') ||
    msg.includes('token has expired')
  ) {
    return COPY.auth.errors.expiredLink;
  }

  if (
    msg.includes('invalid login credentials') ||
    msg.includes('invalid email or password') ||
    msg.includes('invalid credentials')
  ) {
    return COPY.auth.errors.invalidCredentials;
  }

  if (msg.includes('password should be at least')) {
    return COPY.auth.errors.passwordTooShort;
  }

  return COPY.auth.errors.generic;
}
