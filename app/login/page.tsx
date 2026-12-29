import { redirect } from 'next/navigation';
import { AuthShell } from '@/components/auth-shell';
import { LoginForm } from '@/components/login-form';
import { getVerifiedUser } from '@/lib/auth';
import { COPY } from '@/lib/copy';
import { safeReturnPath } from '@/lib/validation';

export const dynamic = 'force-dynamic';

interface LoginPageProps {
  searchParams: Promise<{ next?: string; error?: string }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const nextPath = safeReturnPath(params.next, '/app');

  const user = await getVerifiedUser();
  if (user) {
    redirect(nextPath);
  }

  return (
    <AuthShell title={COPY.auth.login.title} subtitle={COPY.auth.login.subtitle}>
      {params.error === 'expired' ? (
        <div
          role="alert"
          className="border-status-unpaid-border bg-status-unpaid-bg text-status-unpaid mb-4 rounded-md border px-3 py-2.5 text-sm"
        >
          {COPY.auth.errors.expiredLink}
        </div>
      ) : null}
      <LoginForm nextPath={nextPath} />
    </AuthShell>
  );
}
