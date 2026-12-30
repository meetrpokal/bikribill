import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { GstItcSelector } from '@/components/gst-itc-selector';
import { GstReportControls } from '@/components/gst-report-controls';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatDateIN } from '@/lib/date';
import { loadGstWorkspaceAndBundle, parseGstFilterFromSearchParams } from '@/lib/gst-report-loader';
import { buildGstr3bReport } from '@/lib/gst-reports';
import { formatINR } from '@/lib/money';

export const dynamic = 'force-dynamic';

export default async function Gstr3bReportPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const filter = parseGstFilterFromSearchParams(await searchParams);
  const loaded = await loadGstWorkspaceAndBundle(filter, '/app/gst-reports/gstr-3b');
  if (!loaded.allowed || !loaded.bundle) {
    return <p className="text-muted-foreground text-sm">Access restricted to owners, admins, and accountants.</p>;
  }
  const b = loaded.bundle;
  const r = buildGstr3bReport(b);
  const canEditItc = loaded.role === 'owner' || loaded.role === 'admin';
  const finalPurchases = b.purchases.filter((p) => p.status === 'final');

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <Link href="/app/gst-reports" className="text-brand inline-flex items-center gap-1.5 text-sm font-medium hover:underline">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to GST Reports</span>
        </Link>
        <h1 className="text-foreground text-2xl font-bold tracking-tight">GSTR-3B Working Summary</h1>
        <p className="text-muted-foreground text-sm">Only purchases explicitly confirmed as Eligible (Yes) are counted in available ITC. Unconfirmed (&quot;Ask CA&quot;) purchases remain excluded.</p>
      </div>

      <GstReportControls
        filter={filter}
        exportKey="gstr3b"
        businessName={b.businessName}
        gstin={b.sellerGstin}
        periodLabel={b.periodLabel}
        generatedOn={b.generatedOn}
      />

      <Card className="overflow-hidden">
        <CardHeader><CardTitle>3.1 Outward supplies &amp; 4 Eligible ITC summary</CardTitle></CardHeader>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Description</TableHead>
              <TableHead className="text-right">Taxable</TableHead>
              <TableHead className="text-right">IGST</TableHead>
              <TableHead className="text-right">CGST</TableHead>
              <TableHead className="text-right">SGST</TableHead>
              <TableHead className="text-right">Cess</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow>
              <TableCell className="font-medium">Outward taxable supplies (net of credit notes)</TableCell>
              <TableCell className="text-right tabular-nums">{formatINR(r.outwardTaxable.taxablePaise)}</TableCell>
              <TableCell className="text-right tabular-nums">{formatINR(r.outwardTaxable.igstPaise)}</TableCell>
              <TableCell className="text-right tabular-nums">{formatINR(r.outwardTaxable.cgstPaise)}</TableCell>
              <TableCell className="text-right tabular-nums">{formatINR(r.outwardTaxable.sgstPaise)}</TableCell>
              <TableCell className="text-right tabular-nums">{formatINR(r.outwardTaxable.cessPaise)}</TableCell>
            </TableRow>
            <TableRow>
              <TableCell className="font-medium">Zero-rated / Nil-rated / Exempt supplies</TableCell>
              <TableCell className="text-right tabular-nums">{formatINR(r.outwardNilOrExempt.taxablePaise)}</TableCell>
              <TableCell className="text-right tabular-nums">₹0.00</TableCell>
              <TableCell className="text-right tabular-nums">₹0.00</TableCell>
              <TableCell className="text-right tabular-nums">₹0.00</TableCell>
              <TableCell className="text-right tabular-nums">₹0.00</TableCell>
            </TableRow>
            <TableRow>
              <TableCell className="font-medium">Eligible ITC (confirmed &quot;Yes&quot;)</TableCell>
              <TableCell className="text-right tabular-nums">{formatINR(r.itcEligible.taxablePaise)}</TableCell>
              <TableCell className="text-right tabular-nums">{formatINR(r.itcEligible.igstPaise)}</TableCell>
              <TableCell className="text-right tabular-nums">{formatINR(r.itcEligible.cgstPaise)}</TableCell>
              <TableCell className="text-right tabular-nums">{formatINR(r.itcEligible.sgstPaise)}</TableCell>
              <TableCell className="text-right tabular-nums">{formatINR(r.itcEligible.cessPaise)}</TableCell>
            </TableRow>
            <TableRow>
              <TableCell className="text-muted-foreground">Ineligible ITC (confirmed &quot;No&quot; — excluded)</TableCell>
              <TableCell className="text-right tabular-nums">{formatINR(r.itcIneligible.taxablePaise)}</TableCell>
              <TableCell className="text-right tabular-nums">{formatINR(r.itcIneligible.igstPaise)}</TableCell>
              <TableCell className="text-right tabular-nums">{formatINR(r.itcIneligible.cgstPaise)}</TableCell>
              <TableCell className="text-right tabular-nums">{formatINR(r.itcIneligible.sgstPaise)}</TableCell>
              <TableCell className="text-right tabular-nums">{formatINR(r.itcIneligible.cessPaise)}</TableCell>
            </TableRow>
            <TableRow>
              <TableCell className="text-status-part-paid font-medium">Unconfirmed ITC (&quot;Ask CA&quot; — excluded)</TableCell>
              <TableCell className="text-right tabular-nums">{formatINR(r.itcUnconfirmedAskCa.taxablePaise)}</TableCell>
              <TableCell className="text-right tabular-nums">{formatINR(r.itcUnconfirmedAskCa.igstPaise)}</TableCell>
              <TableCell className="text-right tabular-nums">{formatINR(r.itcUnconfirmedAskCa.cgstPaise)}</TableCell>
              <TableCell className="text-right tabular-nums">{formatINR(r.itcUnconfirmedAskCa.sgstPaise)}</TableCell>
              <TableCell className="text-right tabular-nums">{formatINR(r.itcUnconfirmedAskCa.cessPaise)}</TableCell>
            </TableRow>
            <TableRow>
              <TableCell className="font-medium">ITC Reversals (supplier returns on eligible bills)</TableCell>
              <TableCell className="text-right tabular-nums">{formatINR(r.itcReversals.taxablePaise)}</TableCell>
              <TableCell className="text-right tabular-nums">{formatINR(r.itcReversals.igstPaise)}</TableCell>
              <TableCell className="text-right tabular-nums">{formatINR(r.itcReversals.cgstPaise)}</TableCell>
              <TableCell className="text-right tabular-nums">{formatINR(r.itcReversals.sgstPaise)}</TableCell>
              <TableCell className="text-right tabular-nums">{formatINR(r.itcReversals.cessPaise)}</TableCell>
            </TableRow>
            <TableRow className="bg-page font-semibold">
              <TableCell>Estimated Net Tax Liability (after net ITC)</TableCell>
              <TableCell className="text-right">—</TableCell>
              <TableCell className="text-right tabular-nums">{formatINR(r.netTaxLiability.igstPaise)}</TableCell>
              <TableCell className="text-right tabular-nums">{formatINR(r.netTaxLiability.cgstPaise)}</TableCell>
              <TableCell className="text-right tabular-nums">{formatINR(r.netTaxLiability.sgstPaise)}</TableCell>
              <TableCell className="text-right tabular-nums">{formatINR(r.netTaxLiability.cessPaise)}</TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </Card>

      <Card className="overflow-hidden">
        <CardHeader>
          <CardTitle>Purchase &amp; Input Tax Credit (ITC) review</CardTitle>
          <CardDescription>
            {canEditItc ? 'Owners and admins can review ITC eligibility per bill. Tax amounts are never altered.' : 'View-only for accountants. Owners or admins can update ITC eligibility.'}
          </CardDescription>
        </CardHeader>
        {finalPurchases.length === 0 ? (
          <CardContent><p className="text-muted-foreground text-sm">No finalised purchases in this period.</p></CardContent>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Bill No.</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Supplier</TableHead>
                <TableHead className="text-right">Taxable</TableHead>
                <TableHead className="text-right">Total GST</TableHead>
                <TableHead>ITC Eligibility</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {finalPurchases.map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="font-semibold whitespace-nowrap">{p.bill_number}</TableCell>
                  <TableCell className="tabular-nums whitespace-nowrap">{formatDateIN(p.bill_date)}</TableCell>
                  <TableCell className="whitespace-nowrap">{p.supplier_name}</TableCell>
                  <TableCell className="text-right tabular-nums whitespace-nowrap">{formatINR(p.taxable_paise)}</TableCell>
                  <TableCell className="text-right tabular-nums whitespace-nowrap">{formatINR(p.cgst_paise + p.sgst_paise + p.igst_paise)}</TableCell>
                  <TableCell className="whitespace-nowrap">
                    <GstItcSelector purchaseId={p.id} value={p.input_tax_credit} disabled={!canEditItc} />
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
