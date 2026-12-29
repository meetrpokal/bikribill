import { AuthShell } from '@/components/auth-shell';
import { ResetPasswordForm } from '@/components/reset-password-form';
import { getVerifiedUser } from '@/lib/auth';
import { COPY } from '@/lib/copy';

export const dynamic = 'force-dynamic';

export default async function ResetPasswordPage() {
  const user = await getVerifiedUser();

  return (
    <AuthShell title={COPY.auth.resetPassword.title} subtitle={COPY.auth.resetPassword.subtitle}>
      <ResetPasswordForm hasValidSession={Boolean(user)} />
    </AuthShell>
  );
}
