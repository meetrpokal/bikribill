'use client';

import { useActionState } from 'react';
import Link from 'next/link';
import { signupAction, type AuthActionState } from '@/app/actions/auth';
import { PasswordInput } from '@/components/password-input';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { COPY } from '@/lib/copy';
import { MIN_PASSWORD_LENGTH } from '@/lib/validation';

const INITIAL_STATE: AuthActionState = {};

export function SignupForm() {
  const [state, formAction, pending] = useActionState(signupAction, INITIAL_STATE);

  return (
    <form action={formAction} className="space-y-4">
      {state.error ? (
        <div
          role="alert"
          className="border-status-unpaid-border bg-status-unpaid-bg text-status-unpaid rounded-md border px-3 py-2.5 text-sm"
        >
          {state.error}
        </div>
      ) : null}

      <div className="space-y-1.5">
        <Label htmlFor="signup-name">{COPY.auth.common.fullNameLabel}</Label>
        <Input
          id="signup-name"
          name="fullName"
          type="text"
          autoComplete="name"
          required
          minLength={2}
          placeholder={COPY.auth.common.fullNamePlaceholder}
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="signup-email">{COPY.auth.common.emailLabel}</Label>
        <Input
          id="signup-email"
          name="email"
          type="email"
          autoComplete="email"
          required
          placeholder={COPY.auth.common.emailPlaceholder}
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="signup-password">{COPY.auth.common.passwordLabel}</Label>
        <PasswordInput
          id="signup-password"
          name="password"
          autoComplete="new-password"
          required
          minLength={MIN_PASSWORD_LENGTH}
          placeholder={COPY.auth.common.passwordPlaceholder}
        />
        <p className="text-muted-foreground text-xs">{COPY.auth.signup.passwordHint}</p>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="signup-confirm">{COPY.auth.common.confirmPasswordLabel}</Label>
        <PasswordInput
          id="signup-confirm"
          name="confirmPassword"
          autoComplete="new-password"
          required
          minLength={MIN_PASSWORD_LENGTH}
          placeholder={COPY.auth.common.confirmPasswordPlaceholder}
        />
      </div>

      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? COPY.auth.signup.submitting : COPY.auth.signup.submit}
      </Button>

      <p className="text-muted-foreground pt-2 text-center text-sm">
        {COPY.auth.signup.hasAccountPrefix}{' '}
        <Link href="/login" className="text-brand font-medium hover:underline">
          {COPY.auth.signup.loginLink}
        </Link>
      </p>
    </form>
  );
}
