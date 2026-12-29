import Link from 'next/link';
import { MailCheck } from 'lucide-react';
import { AuthShell } from '@/components/auth-shell';
import { Button } from '@/components/ui/button';
import { COPY } from '@/lib/copy';

export const dynamic = 'force-dynamic';

interface CheckEmailPageProps {
  searchParams: Promise<{ type?: string }>;
}

export default async function CheckEmailPage({ searchParams }: CheckEmailPageProps) {
  const params = await searchParams;
  const isReset = params.type === 'reset';

  return (
    <AuthShell
      title={COPY.auth.checkEmail.title}
      subtitle={isReset ? COPY.auth.checkEmail.resetMessage : COPY.auth.checkEmail.signupMessage}
    >
      <div className="space-y-5">
        <div className="border-brand/20 bg-brand-soft text-brand mx-auto flex h-12 w-12 items-center justify-center rounded-full border">
          <MailCheck className="h-6 w-6" aria-hidden="true" />
        </div>
        <div className="flex flex-col gap-2">
          <Button asChild className="w-full">
            <Link href="/login">{COPY.auth.checkEmail.loginButton}</Link>
          </Button>
          <Button asChild variant="outline" className="w-full">
            <Link href="/">{COPY.auth.checkEmail.homeButton}</Link>
          </Button>
        </div>
      </div>
    </AuthShell>
  );
}
