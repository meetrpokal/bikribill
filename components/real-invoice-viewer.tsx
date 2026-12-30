'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Ban, MessageCircle, Printer } from 'lucide-react';
import { cancelInvoiceAction } from '@/app/actions/invoices';
import { InvoiceDocument } from '@/components/invoice-document';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { COPY } from '@/lib/copy';
import { formatINR } from '@/lib/money';
import type { BankDetails, InvoiceRecord, PaperSize } from '@/lib/types';
import { cn } from '@/lib/utils';

const PAPER_SIZES: PaperSize[] = ['a4', 'a5', 'thermal-4x6'];
const PAGE_CSS: Record<PaperSize, string> = {
  a4: '@page { size: A4 portrait; margin: 12mm; }',
  a5: '@page { size: A5 portrait; margin: 8mm; }',
  'thermal-4x6': '@page { size: 4in 6in; margin: 4mm; }',
};

interface RealInvoiceViewerProps {
  invoice: InvoiceRecord;
  documentTitle: string;
  dbStatus: 'final' | 'cancelled';
  cancelReason: string | null;
  bank: BankDetails;
  signatoryLabel: string;
  canCancel: boolean;
}

export function RealInvoiceViewer({
  invoice,
  documentTitle,
  dbStatus,
  cancelReason,
  bank,
  signatoryLabel,
  canCancel,
}: RealInvoiceViewerProps) {
  const router = useRouter();
  const [paperSize, setPaperSize] = useState<PaperSize>('a4');
  const [showCancel, setShowCancel] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const whatsappText = encodeURIComponent(
    `Hello ${invoice.buyer.name}, here are your bill details from ${invoice.seller.name}: ${documentTitle} ${invoice.invoiceNo} for ${formatINR(invoice.totals.grandTotalPaise)}. Please check the attached PDF.`
  );
  const whatsappUrl = `https://wa.me/?text=${whatsappText}`;

  function handleCancel() {
    setError(null);
    if (!reason.trim()) {
      setError('Please enter a reason.');
      return;
    }
    startTransition(async () => {
      const res = await cancelInvoiceAction(invoice.id, reason);
      if (!res.ok) {
        setError(res.error ?? 'Could not cancel invoice.');
        return;
      }
      setShowCancel(false);
      router.refresh();
    });
  }

  return (
    <div className="space-y-5">
      <style media="print">{PAGE_CSS[paperSize]}</style>

      {/* Toolbar */}
      <div className="no-print flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-1.5">
          <Link href="/app/invoices" className="text-brand inline-flex items-center gap-1.5 text-sm font-medium hover:underline">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>{COPY.common.backToInvoices}</span>
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-foreground text-2xl font-bold tracking-tight tabular-nums">
              {documentTitle} {invoice.invoiceNo}
            </h1>
            <Badge variant={dbStatus === 'cancelled' ? 'unpaid' : 'paid'}>
              {dbStatus === 'cancelled' ? 'CANCELLED' : 'Final'}
            </Badge>
          </div>
          {dbStatus === 'cancelled' && cancelReason ? (
            <p className="text-status-unpaid text-sm">Cancelled reason: {cancelReason}</p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label={COPY.invoiceView.paperSizeLabel} className="border-border bg-card inline-flex rounded-md border p-1">
            {PAPER_SIZES.map((size) => (
              <button
                key={size}
                type="button"
                onClick={() => setPaperSize(size)}
                aria-pressed={paperSize === size}
                className={cn(
                  'rounded-sm px-2.5 py-1.5 text-xs font-medium transition-colors',
                  paperSize === size ? 'bg-brand text-white' : 'text-muted-foreground hover:bg-muted'
                )}
              >
                {COPY.paperSizes[size].label}
              </button>
            ))}
          </div>

          <Button type="button" onClick={() => window.print()}>
            <Printer className="h-4 w-4" aria-hidden="true" />
            <span>{COPY.catalog.directInvoices.printPdfButton}</span>
          </Button>

          <Button asChild type="button" variant="outline">
            <a href={whatsappUrl} target="_blank" rel="noopener noreferrer">
              <MessageCircle className="h-4 w-4" aria-hidden="true" />
              <span>{COPY.catalog.directInvoices.shareWhatsAppButton}</span>
            </a>
          </Button>

          {canCancel && dbStatus === 'final' ? (
            <Button type="button" variant="outline" onClick={() => setShowCancel((v) => !v)}>
              <Ban className="h-4 w-4" aria-hidden="true" />
              <span>{COPY.catalog.directInvoices.cancelInvoiceButton}</span>
            </Button>
          ) : null}
        </div>
      </div>

      <p className="no-print text-muted-foreground text-xs">
        {COPY.catalog.directInvoices.whatsappAttachHint}
      </p>

      {showCancel ? (
        <Card className="no-print">
          <CardContent className="space-y-3 p-5">
            {error ? (
              <p role="alert" className="text-status-unpaid text-sm">{error}</p>
            ) : null}
            <div className="space-y-1.5">
              <Label htmlFor="cancel-reason">Reason for cancelling (required)</Label>
              <Input id="cancel-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Customer cancelled / billing error" />
            </div>
            <div className="flex gap-2">
              <Button type="button" disabled={pending} onClick={handleCancel}>Confirm cancel</Button>
              <Button type="button" variant="outline" onClick={() => setShowCancel(false)}>Keep invoice</Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <div className="relative">
        {dbStatus === 'cancelled' ? (
          <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
            <span className="border-status-unpaid text-status-unpaid -rotate-12 rounded-md border-4 px-8 py-3 text-4xl font-extrabold tracking-widest opacity-30 sm:text-6xl">
              CANCELLED
            </span>
          </div>
        ) : null}
        <InvoiceDocument invoice={invoice} bank={bank} signatoryLabel={signatoryLabel} paperSize={paperSize} />
      </div>
    </div>
  );
}
