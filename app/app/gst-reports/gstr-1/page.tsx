import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { GstReportControls } from '@/components/gst-report-controls';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { loadGstWorkspaceAndBundle, parseGstFilterFromSearchParams } from '@/lib/gst-report-loader';
import { buildGstr1Report } from '@/lib/gst-reports';
import { formatINR } from '@/lib/money';

export const dynamic = 'force-dynamic';

export default async function Gstr1ReportPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const filter = parseGstFilterFromSearchParams(await searchParams);
  const loaded = await loadGstWorkspaceAndBundle(filter, '/app/gst-reports/gstr-1');
  if (!loaded.allowed || !loaded.bundle) {
    return <p className="text-muted-foreground text-sm">Access restricted to owners, admins, and accountants.</p>;
  }
  const b = loaded.bundle;
  const r = buildGstr1Report(b);

  const summaryRows = [
    { label: 'B2B Invoices (valid + invalid GSTIN flagged)', count: r.b2b.length + r.b2bInvalid.length, t: r.totals.b2b },
    { label: 'B2C Large (inter-state > ₹1,00,000)', count: r.b2cl.length, t: r.totals.b2cl },
    { label: 'B2C Small', count: r.b2cs.length, t: r.totals.b2cs },
    { label: 'Credit Notes (final, reduces outward)', count: r.creditNotesFinal.length, t: r.totals.creditNotes },
    { label: 'Intra-state supplies (CGST + SGST)', count: null, t: r.totals.intraState },
    { label: 'Inter-state supplies (IGST)', count: null, t: r.totals.interState },
    { label: 'Net Outward Supplies (Sales − CN)', count: null, t: r.totals.netOutward },
  ];

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <Link href="/app/gst-reports" className="text-brand inline-flex items-center gap-1.5 text-sm font-medium hover:underline">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to GST Reports</span>
        </Link>
        <h1 className="text-foreground text-2xl font-bold tracking-tight">GSTR-1 Working Summary</h1>
        <p className="text-muted-foreground text-sm">
          Excluded from taxable sales: {r.excludedDraftCount} draft invoice(s), {r.excludedCancelledCount} cancelled invoice(s). Exports are not separately flagged in the current schema.
        </p>
      </div>

      <GstReportControls
        filter={filter}
        exportKey="gstr1"
        businessName={b.businessName}
        gstin={b.sellerGstin}
        periodLabel={b.periodLabel}
        generatedOn={b.generatedOn}
      />

      <Card className="overflow-hidden">
        <CardHeader>
          <CardTitle>Section summary</CardTitle>
          <CardDescription>Original finalised invoice values preserved. Missing GSTIN/HSN items remain flagged in Validation.</CardDescription>
        </CardHeader>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Section</TableHead>
              <TableHead className="text-right">Docs</TableHead>
              <TableHead className="text-right">Taxable</TableHead>
              <TableHead className="text-right">CGST</TableHead>
              <TableHead className="text-right">SGST</TableHead>
              <TableHead className="text-right">IGST</TableHead>
              <TableHead className="text-right">Cess</TableHead>
              <TableHead className="text-right">Total</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {summaryRows.map((row) => (
              <TableRow key={row.label}>
                <TableCell className="font-medium whitespace-nowrap">{row.label}</TableCell>
                <TableCell className="text-right tabular-nums">{row.count ?? '—'}</TableCell>
                <TableCell className="text-right tabular-nums whitespace-nowrap">{formatINR(row.t.taxablePaise)}</TableCell>
                <TableCell className="text-right tabular-nums whitespace-nowrap">{formatINR(row.t.cgstPaise)}</TableCell>
                <TableCell className="text-right tabular-nums whitespace-nowrap">{formatINR(row.t.sgstPaise)}</TableCell>
                <TableCell className="text-right tabular-nums whitespace-nowrap">{formatINR(row.t.igstPaise)}</TableCell>
                <TableCell className="text-right tabular-nums whitespace-nowrap">{formatINR(row.t.cessPaise)}</TableCell>
                <TableCell className="text-right font-semibold tabular-nums whitespace-nowrap">{formatINR(row.t.totalPaise)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>

      <Card>
        <CardContent className="text-muted-foreground p-4 text-xs">
          Debit Notes / Supplier Return adjustments in this period: <strong>{r.debitNotesSupplierReturns.length}</strong> ({formatINR(r.totals.debitNotes.totalPaise)}). Standalone sales debit notes are not yet modeled in the schema.
        </CardContent>
      </Card>
    </div>
  );
}
