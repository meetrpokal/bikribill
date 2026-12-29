import type { ReactNode } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { BrandLogo } from '@/components/brand-logo';
import { COPY } from '@/lib/copy';

interface AuthShellProps {
  title: string;
  subtitle: string;
  children: ReactNode;
}

export function AuthShell({ title, subtitle, children }: AuthShellProps) {
  return (
    <div className="bg-page text-foreground flex min-h-screen flex-col">
      <header className="border-border bg-card border-b">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link href="/" className="shrink-0 rounded-md focus-visible:outline-none">
            <BrandLogo />
          </Link>
          <Link
            href="/"
            className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm font-medium"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>{COPY.auth.common.backToHome}</span>
          </Link>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-10 sm:px-6">
        <div className="border-border bg-card w-full max-w-md rounded-md border p-6 shadow-xs sm:p-8">
          <div className="mb-6 space-y-1.5">
            <h1 className="text-foreground text-2xl font-bold tracking-tight">{title}</h1>
            <p className="text-muted-foreground text-sm leading-relaxed">{subtitle}</p>
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
