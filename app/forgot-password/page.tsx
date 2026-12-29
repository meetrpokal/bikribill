import { AuthShell } from '@/components/auth-shell';
import { ForgotPasswordForm } from '@/components/forgot-password-form';
import { COPY } from '@/lib/copy';

export const dynamic = 'force-dynamic';

export default function ForgotPasswordPage() {
  return (
    <AuthShell title={COPY.auth.forgotPassword.title} subtitle={COPY.auth.forgotPassword.subtitle}>
      <ForgotPasswordForm />
    </AuthShell>
  );
}
