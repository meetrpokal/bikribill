import { COPY } from '@/lib/copy';

export default function RootLoading() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="bg-page flex min-h-screen flex-col items-center justify-center px-4 text-center"
    >
      <div className="border-border border-t-brand h-8 w-8 animate-spin rounded-full border-2" />
      <p className="text-foreground mt-4 text-sm font-semibold">{COPY.states.loadingTitle}</p>
      <p className="text-muted-foreground mt-1 text-xs">{COPY.states.loadingDescription}</p>
    </div>
  );
}
