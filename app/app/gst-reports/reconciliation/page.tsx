import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { GstReportControls } from '@/components/gst-report-controls';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatDateIN } from '@/lib/date';
import { loadGstWorkspaceAndBundle, parseGstFilterFromSearchParams } from '@/lib/gst-report-loader';
import { buildMarketplaceReconciliation } from '@/lib/gst-reports';
import { formatINR } from '@/lib/money';

export const dynamic = 'force-dynamic';

export default async function MarketplaceGstReconciliationPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const filter = parseGstFilterFromSearchParams(await searchParams);
  const loaded = await loadGstWorkspaceAndBundle(filter, '/app/gst-reports/reconciliation');
  if (!loaded.allowed || !loaded.bundle) {
    return <p className="text-muted-foreground text-sm">Access restricted to owners, admins, and accountants.</p>;
  }
  const b = loaded.bundle;
  const rec = buildMarketplaceReconciliation(b);

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <Link href="/app/gst-reports" className="text-brand inline-flex items-center gap-1.5 text-sm font-medium hover:underline">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to GST Reports</span>
        </Link>
        <h1 className="text-foreground text-2xl font-bold tracking-tight">Marketplace GST Reconciliation</h1>
        <p className="text-muted-foreground text-sm">Compares preserved Meesho-reported invoice tax values against calculated values. Settlement payouts and TCS/TDS are kept strictly separate from GST liability.</p>
      </div>

      <GstReportControls filter={filter} exportKey="reconciliation" businessName={b.businessName} gstin={b.sellerGstin} periodLabel={b.periodLabel} generatedOn={b.generatedOn} />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card><CardContent className="p-4"><p className="text-muted-foreground text-xs">Marketplace invoices (matched / flagged)</p><p className="mt-1 text-xl font-bold tabular-nums">{rec.matchedCount} / {rec.mismatchedInvoices.length}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-muted-foreground text-xs">Reported taxable value</p><p className="mt-1 text-xl font-bold tabular-nums">{formatINR(rec.reportedTaxablePaise)}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-muted-foreground text-xs">Reported GST vs Calculated GST</p><p className="mt-1 text-sm font-semibold tabular-nums">{formatINR(rec.reportedGstPaise)} vs {formatINR(rec.calculatedGstPaise)}</p><p className="text-muted-foreground text-xs">Diff: {formatINR(rec.gstDiffPaise)}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-muted-foreground text-xs">TCS &amp; TDS (separate from GST)</p><p className="mt-1 text-sm font-semibold tabular-nums">TCS {formatINR(rec.totalTcsPaise)} · TDS {formatINR(rec.totalTdsPaise)}</p><p className="text-muted-foreground text-xs">Net payout: {formatINR(rec.totalNetPayoutPaise)}</p></CardContent></Card>
      </div>

      <div className="grid gap-3 sm:grid-cols-3 text-sm">
        <Card><CardContent className="p-4"><p className="text-muted-foreground text-xs">Returns without credit notes</p><p className="mt-1 text-lg font-bold tabular-nums">{rec.returnsWithoutCn.length}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-muted-foreground text-xs">Unmatched settlement lines</p><p className="mt-1 text-lg font-bold tabular-nums">{rec.unmatchedSettlementLines}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-muted-foreground text-xs">Duplicate import rows skipped</p><p className="mt-1 text-lg font-bold tabular-nums">{rec.duplicateImportRows}</p></CardContent></Card>
      </div>

      <Card className="overflow-hidden">
        <CardHeader>
          <CardTitle>Tax mismatches flagged ({rec.mismatchedInvoices.length})</CardTitle>
          <CardDescription>Source marketplace amounts are never silently overwritten. Review differences with your CA or marketplace report.</CardDescription>
        </CardHeader>
        {rec.mismatchedInvoices.length === 0 ? (
          <p className="text-muted-foreground px-6 pb-6 text-sm">No marketplace tax mismatches flagged in this period.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Invoice No.</TableHead>
                <TableHead>Date</TableHead>
                <TableHead className="text-right">Reported Taxable</TableHead>
                <TableHead className="text-right">Reported GST</TableHead>
                <TableHead className="text-right">Calculated GST</TableHead>
                <TableHead>Note</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rec.mismatchedInvoices.map((i) => (
                <TableRow key={i.id}>
                  <TableCell className="font-semibold whitespace-nowrap">{i.invoice_number}</TableCell>
                  <TableCell className="tabular-nums whitespace-nowrap">{formatDateIN(i.invoice_date)}</TableCell>
                  <TableCell className="text-right tabular-nums whitespace-nowrap">{formatINR(i.taxable_paise)}</TableCell>
                  <TableCell className="text-right tabular-nums whitespace-nowrap">{formatINR(i.cgst_paise + i.sgst_paise + i.igst_paise)}</TableCell>
                  <TableCell className="text-right tabular-nums whitespace-nowrap">{formatINR(i.calculated_tax_paise ?? 0)}</TableCell>
                  <TableCell className="text-muted-foreground max-w-[280px] text-xs">
                    <Badge variant="part_paid" className="mr-1.5">Flagged</Badge>
                    {i.mismatch_note || 'Reported vs calculated difference.'}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </div>
  );
}
