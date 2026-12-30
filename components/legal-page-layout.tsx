import type { ReactNode } from 'react';
import Link from 'next/link';
import { BrandLogo } from '@/components/brand-logo';

export function LegalPageLayout({
  title,
  updatedDate,
  children,
}: {
  title: string;
  updatedDate: string;
  children: ReactNode;
}) {
  return (
    <div className="bg-page text-foreground flex min-h-screen flex-col">
      <header className="border-border bg-card border-b">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="rounded-md focus-visible:outline-none">
            <BrandLogo />
          </Link>
          <div className="flex items-center gap-3 text-sm">
            <Link href="/login" className="text-muted-foreground hover:text-foreground">Login</Link>
            <Link href="/signup" className="text-brand font-medium hover:underline">Start billing</Link>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-10 sm:px-6">
        <div className="border-border bg-card space-y-6 rounded-lg border p-6 sm:p-8">
          <div className="border-border border-b pb-4">
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
            <p className="text-muted-foreground mt-1 text-xs">Draft template — Last updated: {updatedDate}. Replace bracketed placeholders after legal review.</p>
          </div>
          <div className="space-y-5 text-sm leading-relaxed">{children}</div>
        </div>
      </main>

      <footer className="border-border bg-card border-t">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-xs text-muted-foreground sm:px-6">
          <div className="flex flex-wrap gap-4">
            <Link href="/privacy" className="hover:text-foreground">Privacy Policy</Link>
            <Link href="/terms" className="hover:text-foreground">Terms</Link>
            <Link href="/contact" className="hover:text-foreground">Contact</Link>
            <Link href="/data-export" className="hover:text-foreground">Data Export</Link>
            <Link href="/account-deletion" className="hover:text-foreground">Account Deletion</Link>
          </div>
          <span>© 2026 BikriBill</span>
        </div>
      </footer>
    </div>
  );
}
