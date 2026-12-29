import { redirect } from 'next/navigation';
import { AuthShell } from '@/components/auth-shell';
import { SignupForm } from '@/components/signup-form';
import { getVerifiedUser } from '@/lib/auth';
import { COPY } from '@/lib/copy';

export const dynamic = 'force-dynamic';

export default async function SignupPage() {
  const user = await getVerifiedUser();
  if (user) {
    redirect('/app');
  }

  return (
    <AuthShell title={COPY.auth.signup.title} subtitle={COPY.auth.signup.subtitle}>
      <SignupForm />
    </AuthShell>
  );
}
