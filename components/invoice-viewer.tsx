'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Printer } from 'lucide-react';
import { InvoiceDocument } from '@/components/invoice-document';
import { SampleDataBadge } from '@/components/sample-data-badge';
import { Button } from '@/components/ui/button';
import { COPY } from '@/lib/copy';
import type { BankDetails, InvoiceRecord, PaperSize } from '@/lib/types';
import { cn } from '@/lib/utils';

const PAPER_SIZES: PaperSize[] = ['a4', 'a5', 'thermal-4x6'];

const PAGE_CSS: Record<PaperSize, string> = {
  a4: '@page { size: A4 portrait; margin: 12mm; }',
  a5: '@page { size: A5 portrait; margin: 8mm; }',
  'thermal-4x6': '@page { size: 4in 6in; margin: 4mm; }',
};

interface InvoiceViewerProps {
  invoice: InvoiceRecord;
  bank: BankDetails;
  signatoryLabel: string;
}

export function InvoiceViewer({ invoice, bank, signatoryLabel }: InvoiceViewerProps) {
  const [paperSize, setPaperSize] = useState<PaperSize>('a4');

  function handlePrint() {
    window.print();
  }

  return (
    <div className="space-y-5">
      {/* Dynamic @page rule matches selected paper size */}
      <style media="print">{PAGE_CSS[paperSize]}</style>

      {/* Toolbar (hidden when printing) */}
      <div className="no-print flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <Link
            href="/app/invoices"
            className="text-brand inline-flex items-center gap-1.5 text-sm font-medium hover:underline"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>{COPY.common.backToInvoices}</span>
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-foreground text-2xl font-bold tracking-tight tabular-nums">
              {COPY.invoiceView.titlePrefix} {invoice.invoiceNo}
            </h1>
            <SampleDataBadge />
          </div>
          <p className="text-muted-foreground text-sm">{COPY.invoiceView.subtitle}</p>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div
            role="group"
            aria-label={COPY.invoiceView.paperSizeLabel}
            className="border-border bg-card inline-flex rounded-md border p-1"
          >
            {PAPER_SIZES.map((size) => (
              <button
                key={size}
                type="button"
                onClick={() => setPaperSize(size)}
                aria-pressed={paperSize === size}
                className={cn(
                  'focus-visible:ring-ring rounded-sm px-2.5 py-1.5 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none',
                  paperSize === size
                    ? 'bg-brand text-white'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                )}
              >
                {COPY.paperSizes[size].label}
              </button>
            ))}
          </div>

          <Button type="button" onClick={handlePrint} className="w-full sm:w-auto">
            <Printer className="h-4 w-4" aria-hidden="true" />
            <span>{COPY.invoiceView.printButton}</span>
          </Button>
        </div>
      </div>

      <p className="no-print text-muted-foreground text-xs">
        {COPY.paperSizes[paperSize].label} ({COPY.paperSizes[paperSize].hint}) ·{' '}
        {COPY.invoiceView.downloadPdfHint}
      </p>

      <InvoiceDocument
        invoice={invoice}
        bank={bank}
        signatoryLabel={signatoryLabel}
        paperSize={paperSize}
      />
    </div>
  );
}
