import type { LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { SampleDataBadge } from '@/components/sample-data-badge';
import { COPY } from '@/lib/copy';

interface EmptyModuleStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  emptyTitle: string;
  emptyBody: string;
  actionLabel: string;
}

export function EmptyModuleState({
  icon: Icon,
  title,
  description,
  emptyTitle,
  emptyBody,
  actionLabel,
}: EmptyModuleStateProps) {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-foreground text-2xl font-bold tracking-tight">{title}</h1>
            <SampleDataBadge />
          </div>
          <p className="text-muted-foreground text-sm">{description}</p>
        </div>
        <Button type="button" disabled className="w-full sm:w-auto">
          {actionLabel} — {COPY.brand.comingSoon}
        </Button>
      </div>

      <Card>
        <CardContent className="flex flex-col items-center justify-center px-6 py-14 text-center">
          <div className="border-border bg-muted text-brand mb-4 inline-flex h-12 w-12 items-center justify-center rounded-md border">
            <Icon className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="text-foreground text-lg font-semibold">{emptyTitle}</h2>
          <p className="text-muted-foreground mt-2 max-w-lg text-sm leading-relaxed">{emptyBody}</p>
          <div className="mt-6">
            <Button type="button" variant="outline" disabled>
              {actionLabel} ({COPY.brand.comingSoon})
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
