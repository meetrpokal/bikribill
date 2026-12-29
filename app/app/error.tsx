'use client';

import Link from 'next/link';
import { AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { COPY } from '@/lib/copy';

export default function DashboardError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <Card className="mx-auto mt-8 max-w-lg">
      <CardContent className="flex flex-col items-center p-8 text-center">
        <div className="border-status-unpaid-border bg-status-unpaid-bg text-status-unpaid mb-4 inline-flex h-11 w-11 items-center justify-center rounded-md border">
          <AlertTriangle className="h-5 w-5" aria-hidden="true" />
        </div>
        <h1 className="text-foreground text-xl font-bold">{COPY.states.errorTitle}</h1>
        <p className="text-muted-foreground mt-2 text-sm">{COPY.states.errorDescription}</p>
        <div className="mt-6 flex flex-col gap-2 sm:flex-row">
          <Button type="button" onClick={reset}>
            {COPY.common.retry}
          </Button>
          <Button asChild variant="outline">
            <Link href="/app">{COPY.common.backToDashboard}</Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
