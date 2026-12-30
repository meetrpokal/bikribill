import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { GstReportControls } from '@/components/gst-report-controls';
import { Badge } from '@/components/ui/badge';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatDateIN } from '@/lib/date';
import { loadGstWorkspaceAndBundle, parseGstFilterFromSearchParams } from '@/lib/gst-report-loader';
import { formatINR } from '@/lib/money';

export const dynamic = 'force-dynamic';

export default async function CreditDebitNotesReportPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const filter = parseGstFilterFromSearchParams(await searchParams);
  const loaded = await loadGstWorkspaceAndBundle(filter, '/app/gst-reports/notes');
  if (!loaded.allowed || !loaded.bundle) {
    return <p className="text-muted-foreground text-sm">Access restricted to owners, admins, and accountants.</p>;
  }
  const b = loaded.bundle;

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <Link href="/app/gst-reports" className="text-brand inline-flex items-center gap-1.5 text-sm font-medium hover:underline">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to GST Reports</span>
        </Link>
        <h1 className="text-foreground text-2xl font-bold tracking-tight">Credit Notes &amp; Debit Notes Report</h1>
        <p className="text-muted-foreground text-sm">Final documents adjust tax totals; draft and cancelled notes are shown separately for audit visibility.</p>
      </div>

      <GstReportControls filter={filter} exportKey="credit-notes" businessName={b.businessName} gstin={b.sellerGstin} periodLabel={b.periodLabel} generatedOn={b.generatedOn} />

      <Card className="overflow-hidden">
        <CardHeader><CardTitle>Credit Notes ({b.creditNotes.length})</CardTitle></CardHeader>
        {b.creditNotes.length === 0 ? (
          <p className="text-muted-foreground px-6 pb-6 text-sm">No credit notes in this period.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Credit Note No.</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Original Invoice</TableHead>
                <TableHead>Customer GSTIN</TableHead>
                <TableHead className="text-right">Taxable</TableHead>
                <TableHead className="text-right">CGST</TableHead>
                <TableHead className="text-right">SGST</TableHead>
                <TableHead className="text-right">IGST</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {b.creditNotes.map((cn) => (
                <TableRow key={cn.id}>
                  <TableCell className="font-semibold whitespace-nowrap">{cn.credit_note_number}</TableCell>
                  <TableCell className="tabular-nums whitespace-nowrap">{formatDateIN(cn.credit_note_date)}</TableCell>
                  <TableCell className="whitespace-nowrap">{cn.original_invoice_number || '—'}</TableCell>
                  <TableCell className="whitespace-nowrap">{cn.customer_gstin || '—'}</TableCell>
                  <TableCell className="text-right tabular-nums whitespace-nowrap">{formatINR(cn.taxable_paise)}</TableCell>
                  <TableCell className="text-right tabular-nums whitespace-nowrap">{formatINR(cn.cgst_paise)}</TableCell>
                  <TableCell className="text-right tabular-nums whitespace-nowrap">{formatINR(cn.sgst_paise)}</TableCell>
                  <TableCell className="text-right tabular-nums whitespace-nowrap">{formatINR(cn.igst_paise)}</TableCell>
                  <TableCell className="text-right font-semibold tabular-nums whitespace-nowrap">{formatINR(cn.total_paise)}</TableCell>
                  <TableCell><Badge variant={cn.status === 'final' ? 'paid' : cn.status === 'cancelled' ? 'unpaid' : 'part_paid'}>{cn.status}</Badge></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>

      <Card className="overflow-hidden">
        <CardHeader>
          <CardTitle>Debit Notes / Supplier Return Adjustments ({b.supplierReturns.length})</CardTitle>
          <CardDescription>Derived from existing supplier returns. Standalone sales debit notes are not yet modeled in the database schema.</CardDescription>
        </CardHeader>
        {b.supplierReturns.length === 0 ? (
          <p className="text-muted-foreground px-6 pb-6 text-sm">No supplier returns / debit adjustments in this period.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Original Bill</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Supplier GSTIN</TableHead>
                <TableHead>Reason</TableHead>
                <TableHead className="text-right">Taxable</TableHead>
                <TableHead className="text-right">CGST</TableHead>
                <TableHead className="text-right">SGST</TableHead>
                <TableHead className="text-right">IGST</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {b.supplierReturns.map((sr) => (
                <TableRow key={sr.id}>
                  <TableCell className="font-semibold whitespace-nowrap">{sr.original_bill_number || '—'}</TableCell>
                  <TableCell className="tabular-nums whitespace-nowrap">{formatDateIN(sr.return_date)}</TableCell>
                  <TableCell className="whitespace-nowrap">{sr.supplier_gstin || '—'}</TableCell>
                  <TableCell className="max-w-[180px] truncate">{sr.reason || '—'}</TableCell>
                  <TableCell className="text-right tabular-nums whitespace-nowrap">{formatINR(sr.taxable_paise)}</TableCell>
                  <TableCell className="text-right tabular-nums whitespace-nowrap">{formatINR(sr.cgst_paise)}</TableCell>
                  <TableCell className="text-right tabular-nums whitespace-nowrap">{formatINR(sr.sgst_paise)}</TableCell>
                  <TableCell className="text-right tabular-nums whitespace-nowrap">{formatINR(sr.igst_paise)}</TableCell>
                  <TableCell className="text-right font-semibold tabular-nums whitespace-nowrap">{formatINR(sr.total_paise)}</TableCell>
                  <TableCell><Badge variant={sr.status === 'final' ? 'paid' : 'unpaid'}>{sr.status}</Badge></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </div>
  );
}
