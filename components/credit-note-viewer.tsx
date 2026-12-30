'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Printer } from 'lucide-react';
import { InvoiceDocument } from '@/components/invoice-document';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { formatINR } from '@/lib/money';
import type { BankDetails, InvoiceRecord, PaperSize } from '@/lib/types';
import { cn } from '@/lib/utils';

const PAGE_CSS: Record<PaperSize, string> = {
  a4: '@page { size: A4 portrait; margin: 12mm; }',
  a5: '@page { size: A5 portrait; margin: 8mm; }',
  'thermal-4x6': '@page { size: 4in 6in; margin: 4mm; }',
};

export function CreditNoteViewer({
  creditNote,
  priorFyWarning,
  settlementMode,
  refundedPaise = 0,
  refundablePaise = 0,
  refundStatus = 'not_applicable',
  bank,
}: {
  creditNote: InvoiceRecord;
  priorFyWarning: boolean;
  settlementMode: string;
  refundedPaise?: number;
  refundablePaise?: number;
  refundStatus?: 'none' | 'partial' | 'refunded' | 'not_applicable';
  bank: BankDetails;
}) {
  const [paperSize, setPaperSize] = useState<'a4' | 'a5'>('a4');

  const statusBadge =
    settlementMode === 'refund'
      ? refundStatus === 'refunded'
        ? { variant: 'paid' as const, label: 'Refunded' }
        : refundStatus === 'partial'
          ? { variant: 'part_paid' as const, label: `Part refunded (${formatINR(refundedPaise)} / ${formatINR(creditNote.totals.grandTotalPaise)})` }
          : { variant: 'unpaid' as const, label: `Refund pending (${formatINR(refundablePaise)})` }
      : { variant: 'paid' as const, label: settlementMode.replace('_', ' ') };

  return (
    <div className="space-y-5">
      <style media="print">{PAGE_CSS[paperSize]}</style>
      <div className="no-print flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <Link href="/app/returns" className="text-brand inline-flex items-center gap-1.5 text-sm font-medium hover:underline">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to returns</span>
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-foreground text-2xl font-bold tabular-nums">Credit Note {creditNote.invoiceNo}</h1>
            <Badge variant={statusBadge.variant}>{statusBadge.label}</Badge>
          </div>
          {priorFyWarning ? (
            <p className="text-status-part-paid text-sm">Check the credit note time limit with your CA.</p>
          ) : null}
        </div>

        <div className="flex items-center gap-2">
          <div className="border-border bg-card inline-flex rounded-md border p-1">
            {(['a4', 'a5'] as const).map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => setPaperSize(sz)}
                className={cn('rounded-sm px-2.5 py-1.5 text-xs font-medium uppercase', paperSize === sz ? 'bg-brand text-white' : 'text-muted-foreground hover:bg-muted')}
              >
                {sz}
              </button>
            ))}
          </div>
          <Button type="button" onClick={() => window.print()}>
            <Printer className="h-4 w-4" aria-hidden="true" />
            <span>Print / Save PDF</span>
          </Button>
        </div>
      </div>

      <InvoiceDocument invoice={creditNote} bank={bank} signatoryLabel={creditNote.seller.name} paperSize={paperSize} />
    </div>
  );
}
