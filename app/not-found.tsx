import Link from 'next/link';
import { FileQuestion } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { COPY } from '@/lib/copy';

export default function NotFound() {
  return (
    <div className="bg-page flex min-h-screen flex-col items-center justify-center px-4 text-center">
      <div className="border-border bg-card max-w-md rounded-md border p-8 shadow-sm">
        <div className="border-border bg-muted text-brand mx-auto mb-4 inline-flex h-11 w-11 items-center justify-center rounded-md border">
          <FileQuestion className="h-5 w-5" aria-hidden="true" />
        </div>
        <p className="text-muted-foreground text-xs font-semibold tracking-wider uppercase tabular-nums">
          404
        </p>
        <h1 className="text-foreground mt-1 text-xl font-bold">{COPY.states.notFoundTitle}</h1>
        <p className="text-muted-foreground mt-2 text-sm">{COPY.states.notFoundDescription}</p>
        <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
          <Button asChild>
            <Link href="/app">{COPY.common.backToDashboard}</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/">{COPY.common.backToHome}</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
