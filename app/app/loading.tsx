import { COPY } from '@/lib/copy';

export default function DashboardLoading() {
  return (
    <div role="status" aria-live="polite" className="space-y-6">
      <span className="sr-only">{COPY.states.loadingDescription}</span>
      <div className="space-y-2">
        <div className="bg-border/60 h-7 w-48 animate-pulse rounded-md" />
        <div className="bg-border/40 h-4 w-72 max-w-full animate-pulse rounded-md" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((idx) => (
          <div key={idx} className="border-border bg-card h-28 animate-pulse rounded-md border" />
        ))}
      </div>
      <div className="border-border bg-card h-72 animate-pulse rounded-md border" />
    </div>
  );
}
