'use client';

import { useActionState } from 'react';
import Link from 'next/link';
import { forgotPasswordAction, type AuthActionState } from '@/app/actions/auth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { COPY } from '@/lib/copy';

const INITIAL_STATE: AuthActionState = {};

export function ForgotPasswordForm() {
  const [state, formAction, pending] = useActionState(forgotPasswordAction, INITIAL_STATE);

  if (state.success) {
    return (
      <div className="space-y-4">
        <div
          role="status"
          className="border-status-paid-border bg-status-paid-bg text-status-paid rounded-md border px-3 py-3 text-sm leading-relaxed"
        >
          {state.success}
        </div>
        <Button asChild variant="outline" className="w-full">
          <Link href="/login">{COPY.auth.forgotPassword.backToLogin}</Link>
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
        <Label htmlFor="forgot-email">{COPY.auth.common.emailLabel}</Label>
        <Input
          id="forgot-email"
          name="email"
          type="email"
          autoComplete="email"
          required
          placeholder={COPY.auth.common.emailPlaceholder}
        />
      </div>

      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? COPY.auth.forgotPassword.submitting : COPY.auth.forgotPassword.submit}
      </Button>

      <p className="text-muted-foreground pt-2 text-center text-sm">
        <Link href="/login" className="text-brand font-medium hover:underline">
          {COPY.auth.forgotPassword.backToLogin}
        </Link>
      </p>
    </form>
  );
}
