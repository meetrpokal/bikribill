'use client';

import Link from 'next/link';
import { AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { COPY } from '@/lib/copy';

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="bg-page flex min-h-screen flex-col items-center justify-center px-4 text-center">
      <div className="border-border bg-card max-w-md rounded-md border p-8 shadow-sm">
        <div className="border-status-unpaid-border bg-status-unpaid-bg text-status-unpaid mx-auto mb-4 inline-flex h-11 w-11 items-center justify-center rounded-md border">
          <AlertTriangle className="h-5 w-5" aria-hidden="true" />
        </div>
        <h1 className="text-foreground text-xl font-bold">{COPY.states.errorTitle}</h1>
        <p className="text-muted-foreground mt-2 text-sm">{COPY.states.errorDescription}</p>
        <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
          <Button type="button" onClick={reset}>
            {COPY.common.retry}
          </Button>
          <Button asChild variant="outline">
            <Link href="/app">{COPY.common.backToDashboard}</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
