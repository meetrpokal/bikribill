'use client';

import Link from 'next/link';
import { BrandLogo } from '@/components/brand-logo';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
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
          <Dialog>
            <DialogTrigger asChild>
              <Button variant="ghost" size="sm" className="px-2.5 sm:px-3">
                {COPY.home.header.login}
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{COPY.home.header.loginModalTitle}</DialogTitle>
                <DialogDescription>{COPY.home.header.loginModalDescription}</DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <DialogClose asChild>
                  <Button variant="outline">{COPY.home.header.close}</Button>
                </DialogClose>
                <Button asChild>
                  <Link href="/app">{COPY.home.header.openSampleDashboard}</Link>
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          <Button asChild size="sm">
            <Link href="/app">{COPY.home.header.startBilling}</Link>
          </Button>
        </div>
      </div>
    </header>
  );
}
