'use server';

import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { ACTIVE_BUSINESS_COOKIE } from '@/lib/auth';
import { mapAuthError } from '@/lib/auth-errors';
import { COPY } from '@/lib/copy';
import { createClient } from '@/lib/supabase/server';
import { safeReturnPath, validateEmail, validatePassword } from '@/lib/validation';

export interface AuthActionState {
  error?: string;
  success?: string;
}

async function getOrigin(): Promise<string> {
  const hdrs = await headers();
  const origin = hdrs.get('origin');
  if (origin && /^https?:\/\//i.test(origin)) {
    return origin;
  }
  const host = hdrs.get('x-forwarded-host') || hdrs.get('host');
  const proto = hdrs.get('x-forwarded-proto') || 'http';
  if (host) return `${proto}://${host}`;
  return 'http://localhost:3000';
}

export async function loginAction(
  _prev: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const email = String(formData.get('email') ?? '').trim().toLowerCase();
  const password = String(formData.get('password') ?? '');
  const nextRaw = String(formData.get('next') ?? '');
  const nextPath = safeReturnPath(nextRaw, '/app');

  if (!validateEmail(email) || !password) {
    return { error: COPY.auth.errors.invalidCredentials };
  }

  const supabase = await createClient();
  const { data: signInData, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error) {
    return { error: mapAuthError(error.message, error.status) };
  }

  // Send brand-new users with no business straight to /onboarding to avoid an extra redirect hop.
  if (signInData.user && (nextPath === '/app' || nextPath === '/')) {
    const { data: members } = await supabase
      .from('business_members')
      .select('business_id')
      .eq('user_id', signInData.user.id)
      .eq('status', 'active')
      .limit(1);
    if (!members || members.length === 0) {
      redirect('/onboarding');
    }
  }

  redirect(nextPath);
}

export async function signupAction(
  _prev: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const fullName = String(formData.get('fullName') ?? '').trim();
  const email = String(formData.get('email') ?? '').trim().toLowerCase();
  const password = String(formData.get('password') ?? '');
  const confirmPassword = String(formData.get('confirmPassword') ?? '');

  if (fullName.length < 2) {
    return { error: COPY.auth.signup.nameRequired };
  }
  if (!validateEmail(email)) {
    return { error: COPY.auth.errors.invalidEmail };
  }
  const pwCheck = validatePassword(password);
  if (!pwCheck.valid) {
    return { error: pwCheck.error };
  }
  if (password !== confirmPassword) {
    return { error: COPY.auth.signup.passwordMismatch };
  }

  const origin = await getOrigin();
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: fullName },
      emailRedirectTo: `${origin}/auth/confirm?next=/onboarding`,
    },
  });

  if (error) {
    // Rate-limit / obvious policy errors are safe; avoid revealing duplicate emails.
    const msg = (error.message ?? '').toLowerCase();
    if (error.status === 429 || msg.includes('rate limit')) {
      return { error: COPY.auth.errors.tooManyAttempts };
    }
    if (msg.includes('already registered') || msg.includes('user already exists')) {
      redirect('/check-email?type=signup');
    }
    return { error: mapAuthError(error.message, error.status) };
  }

  // If email confirmation is disabled in dev and a session was issued immediately, save profile and onboard.
  if (data.session && data.user) {
    await supabase.from('profiles').upsert({
      id: data.user.id,
      full_name: fullName,
      email,
    });
    redirect('/onboarding');
  }

  redirect('/check-email?type=signup');
}

export async function forgotPasswordAction(
  _prev: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const email = String(formData.get('email') ?? '').trim().toLowerCase();
  if (!validateEmail(email)) {
    return { error: COPY.auth.errors.invalidEmail };
  }

  const origin = await getOrigin();
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${origin}/auth/confirm?next=/reset-password`,
  });

  if (error && (error.status === 429 || (error.message ?? '').toLowerCase().includes('rate limit'))) {
    return { error: COPY.auth.errors.tooManyAttempts };
  }

  // Always show the same neutral success message whether or not the email exists.
  return { success: COPY.auth.forgotPassword.successMessage };
}

export async function resetPasswordAction(
  _prev: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const password = String(formData.get('password') ?? '');
  const confirmPassword = String(formData.get('confirmPassword') ?? '');

  const pwCheck = validatePassword(password);
  if (!pwCheck.valid) {
    return { error: pwCheck.error };
  }
  if (password !== confirmPassword) {
    return { error: COPY.auth.signup.passwordMismatch };
  }

  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  if (!claimsData?.claims?.sub) {
    return { error: COPY.auth.resetPassword.invalidSessionMessage };
  }

  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    return { error: mapAuthError(error.message, error.status) };
  }

  redirect('/app');
}

export async function logoutAction(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();

  const cookieStore = await cookies();
  cookieStore.delete(ACTIVE_BUSINESS_COOKIE);

  redirect('/login');
}

export async function switchBusinessAction(businessId: string): Promise<void> {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;
  if (!userId) {
    redirect('/login');
  }

  // Always verify active membership on the server before updating the active business cookie.
  const { data: member } = await supabase
    .from('business_members')
    .select('business_id')
    .eq('business_id', businessId)
    .eq('user_id', String(userId))
    .eq('status', 'active')
    .maybeSingle();

  if (!member) {
    return;
  }

  const cookieStore = await cookies();
  cookieStore.set(ACTIVE_BUSINESS_COOKIE, member.business_id, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: process.env.NODE_ENV === 'production',
  });
}
