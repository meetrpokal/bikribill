import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { GstReportControls } from '@/components/gst-report-controls';
import { Badge } from '@/components/ui/badge';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { bpsToPercentString } from '@/lib/gst-export';
import { loadGstWorkspaceAndBundle, parseGstFilterFromSearchParams } from '@/lib/gst-report-loader';
import { buildGstr1Report } from '@/lib/gst-reports';
import { formatINR } from '@/lib/money';

export const dynamic = 'force-dynamic';

export default async function HsnSummaryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const filter = parseGstFilterFromSearchParams(await searchParams);
  const loaded = await loadGstWorkspaceAndBundle(filter, '/app/gst-reports/hsn');
  if (!loaded.allowed || !loaded.bundle) {
    return <p className="text-muted-foreground text-sm">Access restricted to owners, admins, and accountants.</p>;
  }
  const b = loaded.bundle;
  const r = buildGstr1Report(b);

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <Link href="/app/gst-reports" className="text-brand inline-flex items-center gap-1.5 text-sm font-medium hover:underline">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to GST Reports</span>
        </Link>
        <h1 className="text-foreground text-2xl font-bold tracking-tight">HSN-wise Summary</h1>
        <p className="text-muted-foreground text-sm">Grouped strictly by HSN code and GST rate from finalised invoices. Missing HSN codes are flagged — never guessed.</p>
      </div>

      <GstReportControls filter={filter} exportKey="hsn" businessName={b.businessName} gstin={b.sellerGstin} periodLabel={b.periodLabel} generatedOn={b.generatedOn} />

      <Card className="overflow-hidden">
        <CardHeader>
          <CardTitle>HSN groups ({r.hsnSummary.length})</CardTitle>
          <CardDescription>
            Update missing HSN codes for future invoices in <Link href="/app/products" className="text-brand hover:underline">Products</Link>. Old finalised invoice snapshots stay untouched.
          </CardDescription>
        </CardHeader>
        {r.hsnSummary.length === 0 ? (
          <p className="text-muted-foreground px-6 pb-6 text-sm">No finalised invoice items in this period.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>HSN Code</TableHead>
                <TableHead>Description</TableHead>
                <TableHead>UQC</TableHead>
                <TableHead className="text-right">Qty</TableHead>
                <TableHead>Rate</TableHead>
                <TableHead className="text-right">Taxable</TableHead>
                <TableHead className="text-right">CGST</TableHead>
                <TableHead className="text-right">SGST</TableHead>
                <TableHead className="text-right">IGST</TableHead>
                <TableHead className="text-right">Cess</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {r.hsnSummary.map((h) => (
                <TableRow key={h.key}>
                  <TableCell className="font-semibold whitespace-nowrap">
                    {h.isMissingHsn ? <Badge variant="unpaid">MISSING HSN</Badge> : h.hsnCode}
                  </TableCell>
                  <TableCell className="max-w-[200px] truncate">{h.description}</TableCell>
                  <TableCell>{h.uqc}</TableCell>
                  <TableCell className="text-right tabular-nums">{h.quantity}</TableCell>
                  <TableCell className="whitespace-nowrap">{bpsToPercentString(h.taxRateBps)}</TableCell>
                  <TableCell className="text-right tabular-nums whitespace-nowrap">{formatINR(h.taxablePaise)}</TableCell>
                  <TableCell className="text-right tabular-nums whitespace-nowrap">{formatINR(h.cgstPaise)}</TableCell>
                  <TableCell className="text-right tabular-nums whitespace-nowrap">{formatINR(h.sgstPaise)}</TableCell>
                  <TableCell className="text-right tabular-nums whitespace-nowrap">{formatINR(h.igstPaise)}</TableCell>
                  <TableCell className="text-right tabular-nums whitespace-nowrap">{formatINR(h.cessPaise)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </div>
  );
}
