import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { GstReportControls } from '@/components/gst-report-controls';
import { Badge } from '@/components/ui/badge';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatDateIN } from '@/lib/date';
import { bpsToPercentString } from '@/lib/gst-export';
import { loadGstWorkspaceAndBundle, parseGstFilterFromSearchParams } from '@/lib/gst-report-loader';
import { buildGstr1Report } from '@/lib/gst-reports';
import { formatINR } from '@/lib/money';

export const dynamic = 'force-dynamic';

export default async function B2bB2cReportPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const filter = parseGstFilterFromSearchParams(await searchParams);
  const loaded = await loadGstWorkspaceAndBundle(filter, '/app/gst-reports/b2b-b2c');
  if (!loaded.allowed || !loaded.bundle) {
    return <p className="text-muted-foreground text-sm">Access restricted to owners, admins, and accountants.</p>;
  }
  const b = loaded.bundle;
  const r = buildGstr1Report(b);
  const b2bAll = [...r.b2b, ...r.b2bInvalid];
  const b2cAll = [...r.b2cl, ...r.b2cs];

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <Link href="/app/gst-reports" className="text-brand inline-flex items-center gap-1.5 text-sm font-medium hover:underline">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to GST Reports</span>
        </Link>
        <h1 className="text-foreground text-2xl font-bold tracking-tight">B2B &amp; B2C Sales Reports</h1>
        <p className="text-muted-foreground text-sm">Classified strictly by recipient GSTIN presence &amp; check-digit validation — never by customer name.</p>
      </div>

      <GstReportControls filter={filter} exportKey="b2b" businessName={b.businessName} gstin={b.sellerGstin} periodLabel={b.periodLabel} generatedOn={b.generatedOn} />

      <Card className="overflow-hidden">
        <CardHeader><CardTitle>B2B Invoices ({b2bAll.length})</CardTitle></CardHeader>
        {b2bAll.length === 0 ? (
          <p className="text-muted-foreground px-6 pb-6 text-sm">No B2B invoices in this period.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Invoice No.</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>GSTIN</TableHead>
                <TableHead>Recipient</TableHead>
                <TableHead>POS</TableHead>
                <TableHead>Rate</TableHead>
                <TableHead className="text-right">Taxable</TableHead>
                <TableHead className="text-right">CGST</TableHead>
                <TableHead className="text-right">SGST</TableHead>
                <TableHead className="text-right">IGST</TableHead>
                <TableHead className="text-right">Total</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {b2bAll.map((i) => (
                <TableRow key={i.id}>
                  <TableCell className="font-semibold whitespace-nowrap">{i.invoice_number}</TableCell>
                  <TableCell className="tabular-nums whitespace-nowrap">{formatDateIN(i.invoice_date)}</TableCell>
                  <TableCell className="whitespace-nowrap">
                    {i.customer_gstin}
                    {i.bucket === 'B2B_INVALID_GSTIN' ? <Badge variant="unpaid" className="ml-2">Invalid GSTIN</Badge> : null}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">{i.customer_name}</TableCell>
                  <TableCell className="whitespace-nowrap">{i.place_of_supply_state_code || '—'}</TableCell>
                  <TableCell className="whitespace-nowrap">{bpsToPercentString(i.effectiveRateBps)}</TableCell>
                  <TableCell className="text-right tabular-nums whitespace-nowrap">{formatINR(i.taxable_paise)}</TableCell>
                  <TableCell className="text-right tabular-nums whitespace-nowrap">{formatINR(i.cgst_paise)}</TableCell>
                  <TableCell className="text-right tabular-nums whitespace-nowrap">{formatINR(i.sgst_paise)}</TableCell>
                  <TableCell className="text-right tabular-nums whitespace-nowrap">{formatINR(i.igst_paise)}</TableCell>
                  <TableCell className="text-right font-semibold tabular-nums whitespace-nowrap">{formatINR(i.total_paise)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>

      <Card className="overflow-hidden">
        <CardHeader><CardTitle>B2C Invoices ({b2cAll.length})</CardTitle></CardHeader>
        {b2cAll.length === 0 ? (
          <p className="text-muted-foreground px-6 pb-6 text-sm">No B2C invoices in this period.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Bucket</TableHead>
                <TableHead>Invoice No.</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>POS</TableHead>
                <TableHead>Rate</TableHead>
                <TableHead className="text-right">Taxable</TableHead>
                <TableHead className="text-right">Tax</TableHead>
                <TableHead className="text-right">Total</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {b2cAll.map((i) => (
                <TableRow key={i.id}>
                  <TableCell><Badge variant={i.bucket === 'B2CL' ? 'part_paid' : 'paid'}>{i.bucket}</Badge></TableCell>
                  <TableCell className="font-semibold whitespace-nowrap">{i.invoice_number}</TableCell>
                  <TableCell className="tabular-nums whitespace-nowrap">{formatDateIN(i.invoice_date)}</TableCell>
                  <TableCell className="whitespace-nowrap">{i.place_of_supply_state_code || '—'}</TableCell>
                  <TableCell className="whitespace-nowrap">{bpsToPercentString(i.effectiveRateBps)}</TableCell>
                  <TableCell className="text-right tabular-nums whitespace-nowrap">{formatINR(i.taxable_paise)}</TableCell>
                  <TableCell className="text-right tabular-nums whitespace-nowrap">{formatINR(i.cgst_paise + i.sgst_paise + i.igst_paise)}</TableCell>
                  <TableCell className="text-right font-semibold tabular-nums whitespace-nowrap">{formatINR(i.total_paise)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </div>
  );
}
