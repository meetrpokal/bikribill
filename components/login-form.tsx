'use client';

import { useActionState } from 'react';
import Link from 'next/link';
import { loginAction, type AuthActionState } from '@/app/actions/auth';
import { PasswordInput } from '@/components/password-input';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { COPY } from '@/lib/copy';

const INITIAL_STATE: AuthActionState = {};

export function LoginForm({ nextPath }: { nextPath: string }) {
  const [state, formAction, pending] = useActionState(loginAction, INITIAL_STATE);

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="next" value={nextPath} />

      {state.error ? (
        <div
          role="alert"
          className="border-status-unpaid-border bg-status-unpaid-bg text-status-unpaid rounded-md border px-3 py-2.5 text-sm"
        >
          {state.error}
        </div>
      ) : null}

      <div className="space-y-1.5">
        <Label htmlFor="login-email">{COPY.auth.common.emailLabel}</Label>
        <Input
          id="login-email"
          name="email"
          type="email"
          autoComplete="email"
          required
          placeholder={COPY.auth.common.emailPlaceholder}
        />
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor="login-password">{COPY.auth.common.passwordLabel}</Label>
          <Link href="/forgot-password" className="text-brand text-xs font-medium hover:underline">
            {COPY.auth.login.forgotLink}
          </Link>
        </div>
        <PasswordInput
          id="login-password"
          name="password"
          autoComplete="current-password"
          required
          placeholder={COPY.auth.common.passwordPlaceholder}
        />
      </div>

      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? COPY.auth.login.submitting : COPY.auth.login.submit}
      </Button>

      <p className="text-muted-foreground pt-2 text-center text-sm">
        {COPY.auth.login.noAccountPrefix}{' '}
        <Link href="/signup" className="text-brand font-medium hover:underline">
          {COPY.auth.login.signupLink}
        </Link>
      </p>
    </form>
  );
}
