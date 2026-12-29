import { Plus } from 'lucide-react';
import { InvoicesTable } from '@/components/invoices-table';
import { SampleDataBadge } from '@/components/sample-data-badge';
import { Button } from '@/components/ui/button';
import { COPY } from '@/lib/copy';
import { SAMPLE_INVOICES } from '@/lib/sample-data';

interface InvoicesPageProps {
  searchParams: Promise<{ q?: string }>;
}

export default async function InvoicesPage({ searchParams }: InvoicesPageProps) {
  const params = await searchParams;
  const initialSearch = typeof params.q === 'string' ? params.q : '';

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-foreground text-2xl font-bold tracking-tight">
              {COPY.invoices.title}
            </h1>
            <SampleDataBadge />
          </div>
          <p className="text-muted-foreground text-sm">{COPY.invoices.subtitle}</p>
        </div>

        <Button type="button" disabled className="w-full sm:w-auto">
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>
            {COPY.invoices.newInvoiceButton} — {COPY.brand.comingSoon}
          </span>
        </Button>
      </div>

      <InvoicesTable invoices={SAMPLE_INVOICES} initialSearch={initialSearch} />
    </div>
  );
}
