'use client';

import { useActionState } from 'react';
import Link from 'next/link';
import { resetPasswordAction, type AuthActionState } from '@/app/actions/auth';
import { PasswordInput } from '@/components/password-input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { COPY } from '@/lib/copy';
import { MIN_PASSWORD_LENGTH } from '@/lib/validation';

const INITIAL_STATE: AuthActionState = {};

export function ResetPasswordForm({ hasValidSession }: { hasValidSession: boolean }) {
  const [state, formAction, pending] = useActionState(resetPasswordAction, INITIAL_STATE);

  if (!hasValidSession) {
    return (
      <div className="space-y-4">
        <div
          role="alert"
          className="border-status-unpaid-border bg-status-unpaid-bg text-status-unpaid rounded-md border px-3 py-3 text-sm leading-relaxed"
        >
          {COPY.auth.resetPassword.invalidSessionMessage}
        </div>
        <Button asChild className="w-full">
          <Link href="/forgot-password">{COPY.auth.resetPassword.requestNewLink}</Link>
        </Button>
      </div>
    );
  }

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
        <Label htmlFor="reset-password">{COPY.auth.resetPassword.newPasswordLabel}</Label>
        <PasswordInput
          id="reset-password"
          name="password"
          autoComplete="new-password"
          required
          minLength={MIN_PASSWORD_LENGTH}
          placeholder={COPY.auth.common.passwordPlaceholder}
        />
        <p className="text-muted-foreground text-xs">{COPY.auth.signup.passwordHint}</p>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="reset-confirm">{COPY.auth.common.confirmPasswordLabel}</Label>
        <PasswordInput
          id="reset-confirm"
          name="confirmPassword"
          autoComplete="new-password"
          required
          minLength={MIN_PASSWORD_LENGTH}
          placeholder={COPY.auth.common.confirmPasswordPlaceholder}
        />
      </div>

      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? COPY.auth.resetPassword.submitting : COPY.auth.resetPassword.submit}
      </Button>
    </form>
  );
}
