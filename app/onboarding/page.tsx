import Link from 'next/link';
import { BrandLogo } from '@/components/brand-logo';
import { OnboardingWizard } from '@/components/onboarding-wizard';
import { Button } from '@/components/ui/button';
import { logoutAction } from '@/app/actions/auth';
import { getUserBusinesses, requireVerifiedUser } from '@/lib/auth';
import { COPY } from '@/lib/copy';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export default async function OnboardingPage() {
  const user = await requireVerifiedUser('/onboarding');
  const existingBusinesses = await getUserBusinesses(user.id);
  const supabase = await createClient();

  const { data: states } = await supabase
    .from('states')
    .select('code, name')
    .eq('is_active', true)
    .order('code', { ascending: true });

  return (
    <div className="bg-page text-foreground flex min-h-screen flex-col">
      <header className="border-border bg-card border-b">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link href="/" className="shrink-0 rounded-md focus-visible:outline-none">
            <BrandLogo />
          </Link>
          <div className="flex items-center gap-3">
            <span className="text-muted-foreground hidden truncate text-sm sm:inline">
              {user.email}
            </span>
            <form action={logoutAction}>
              <Button type="submit" variant="outline" size="sm">
                {COPY.auth.common.logout}
              </Button>
            </form>
          </div>
        </div>
      </header>

      <main className="flex-1 px-4 py-8 sm:px-6 sm:py-12">
        <OnboardingWizard
          states={states ?? []}
          isAddingAnother={existingBusinesses.length > 0}
        />
      </main>
    </div>
  );
}
