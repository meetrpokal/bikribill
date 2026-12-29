import Link from 'next/link';
import { BrandLogo } from '@/components/brand-logo';
import { Button } from '@/components/ui/button';
import { COPY } from '@/lib/copy';

export function HomeHeader() {
  return (
    <header className="border-border bg-card/95 sticky top-0 z-40 border-b backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link href="/" className="shrink-0 rounded-md focus-visible:outline-none">
          <BrandLogo />
        </Link>

        <nav
          aria-label="Primary"
          className="text-muted-foreground hidden items-center gap-6 text-sm font-medium md:flex"
        >
          <a href="#features" className="hover:text-foreground transition-colors">
            {COPY.home.header.features}
          </a>
          <a href="#how-it-works" className="hover:text-foreground transition-colors">
            {COPY.home.header.howItWorks}
          </a>
        </nav>

        <div className="flex items-center gap-2">
          <Button asChild variant="ghost" size="sm" className="px-2.5 sm:px-3">
            <Link href="/login">{COPY.home.header.login}</Link>
          </Button>

          <Button asChild size="sm">
            <Link href="/signup">{COPY.home.header.startBilling}</Link>
          </Button>
        </div>
      </div>
    </header>
  );
}
