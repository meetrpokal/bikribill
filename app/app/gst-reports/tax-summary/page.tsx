import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { GstReportControls } from '@/components/gst-report-controls';
import { GstTaxCharts } from '@/components/gst-tax-charts';
import { Card, CardContent } from '@/components/ui/card';
import { loadGstWorkspaceAndBundle, parseGstFilterFromSearchParams } from '@/lib/gst-report-loader';
import { buildTaxSummary } from '@/lib/gst-reports';
import { formatINR } from '@/lib/money';

export const dynamic = 'force-dynamic';

export default async function TaxSummaryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const filter = parseGstFilterFromSearchParams(await searchParams);
  const loaded = await loadGstWorkspaceAndBundle(filter, '/app/gst-reports/tax-summary');
  if (!loaded.allowed || !loaded.bundle) {
    return <p className="text-muted-foreground text-sm">Access restricted to owners, admins, and accountants.</p>;
  }
  const b = loaded.bundle;
  const s = buildTaxSummary(b);

  const cards = [
    { label: 'Total taxable sales (net of CN)', value: s.gstr1.totals.netOutward.taxablePaise },
    { label: 'Total taxable purchases', value: s.totalTaxablePurchasesPaise },
    { label: 'CGST collected (net)', value: s.gstr1.totals.netOutward.cgstPaise },
    { label: 'SGST collected (net)', value: s.gstr1.totals.netOutward.sgstPaise },
    { label: 'IGST collected (net)', value: s.gstr1.totals.netOutward.igstPaise },
    { label: 'Eligible Input CGST', value: s.gstr3b.netItcAvailable.cgstPaise },
    { label: 'Eligible Input SGST', value: s.gstr3b.netItcAvailable.sgstPaise },
    { label: 'Eligible Input IGST', value: s.gstr3b.netItcAvailable.igstPaise },
    { label: 'Credit Note tax impact', value: s.gstr1.totals.creditNotes.cgstPaise + s.gstr1.totals.creditNotes.sgstPaise + s.gstr1.totals.creditNotes.igstPaise },
    { label: 'Debit / Supplier return tax impact', value: s.gstr1.totals.debitNotes.cgstPaise + s.gstr1.totals.debitNotes.sgstPaise + s.gstr1.totals.debitNotes.igstPaise },
    { label: 'Estimated net GST liability', value: s.gstr3b.netTaxLiability.totalPaise },
  ];

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <Link href="/app/gst-reports" className="text-brand inline-flex items-center gap-1.5 text-sm font-medium hover:underline">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to GST Reports</span>
        </Link>
        <h1 className="text-foreground text-2xl font-bold tracking-tight">CGST / SGST / IGST Tax Summary</h1>
        <p className="text-muted-foreground text-sm">Monthly output tax, confirmed eligible ITC, credit/debit note impact, and estimated net liability.</p>
      </div>

      <GstReportControls filter={filter} exportKey="tax-summary" businessName={b.businessName} gstin={b.sellerGstin} periodLabel={b.periodLabel} generatedOn={b.generatedOn} />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((c) => (
          <Card key={c.label}>
            <CardContent className="p-4">
              <p className="text-muted-foreground text-xs">{c.label}</p>
              <p className="mt-1 text-lg font-bold tabular-nums">{formatINR(c.value)}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <GstTaxCharts monthly={s.monthly} stateSplit={s.stateSplit} />
    </div>
  );
}
