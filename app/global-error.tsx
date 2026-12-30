'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Log only digest/name — never raw customer, financial, or form payloads.
    console.error(
      JSON.stringify({
        event: 'app_global_error',
        name: error?.name ?? 'Error',
        digest: error?.digest ?? null,
      })
    );
  }, [error]);

  return (
    <html lang="en">
      <body className="bg-page text-foreground flex min-h-screen flex-col items-center justify-center px-4 text-center">
        <div className="border-border bg-card max-w-md rounded-md border p-8 shadow-sm">
          <div className="border-status-unpaid-border bg-status-unpaid-bg text-status-unpaid mx-auto mb-4 inline-flex h-11 w-11 items-center justify-center rounded-md border">
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          </div>
          <h1 className="text-xl font-bold">Something went wrong</h1>
          <p className="text-muted-foreground mt-2 text-sm">
            We could not complete this request. Please try again. No sensitive details were logged.
          </p>
          {error?.digest ? (
            <p className="text-muted-foreground mt-2 font-mono text-xs">Ref: {error.digest}</p>
          ) : null}
          <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
            <Button type="button" onClick={reset}>Try again</Button>
            <Button asChild variant="outline"><Link href="/app">Go to dashboard</Link></Button>
          </div>
        </div>
      </body>
    </html>
  );
}
