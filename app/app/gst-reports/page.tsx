import Link from 'next/link';
import {
  AlertTriangle,
  BarChart3,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  Layers,
  Scale,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { GstReportControls } from '@/components/gst-report-controls';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { loadGstWorkspaceAndBundle, parseGstFilterFromSearchParams } from '@/lib/gst-report-loader';
import { buildGstr1Report, buildGstr3bReport, runGstValidation } from '@/lib/gst-reports';
import { formatINR } from '@/lib/money';

export const dynamic = 'force-dynamic';

const REPORT_LINKS = [
  { href: '/app/gst-reports/gstr-1', title: 'GSTR-1 Summary', desc: 'B2B, B2C Large/Small, Credit Notes, HSN & period totals.', icon: FileSpreadsheet },
  { href: '/app/gst-reports/gstr-3b', title: 'GSTR-3B Summary', desc: 'Outward taxable/exempt supplies, ITC review & net liability.', icon: FileCheck2 },
  { href: '/app/gst-reports/b2b-b2c', title: 'B2B & B2C Reports', desc: 'Recipient GSTIN classification, validation & state splits.', icon: Users },
  { href: '/app/gst-reports/notes', title: 'Credit & Debit Notes', desc: 'Customer credit notes & supplier-return debit adjustments.', icon: FileText },
  { href: '/app/gst-reports/hsn', title: 'HSN-wise Summary', desc: 'Grouped by HSN code and GST rate with missing HSN alerts.', icon: Layers },
  { href: '/app/gst-reports/tax-summary', title: 'Tax Summary & Charts', desc: 'Monthly sales, GST collected, ITC, net liability & charts.', icon: BarChart3 },
  { href: '/app/gst-reports/reconciliation', title: 'Marketplace GST Reconciliation', desc: 'Compare Meesho reported amounts vs calculated tax & TCS/TDS.', icon: Scale },
  { href: '/app/gst-reports/validation', title: 'Validation & Error Report', desc: 'Pre-return checks for GSTIN, HSN, duplicates & mismatches.', icon: ShieldCheck },
];

export default async function GstReportsDashboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const filter = parseGstFilterFromSearchParams(sp);
  const loaded = await loadGstWorkspaceAndBundle(filter, '/app/gst-reports');

  if (!loaded.allowed || !loaded.bundle) {
    return (
      <div className="space-y-2">
        <h1 className="text-foreground text-2xl font-bold">GST Reports</h1>
        <p className="text-muted-foreground text-sm">Only owners, admins, or accountants can access GST working reports and exports.</p>
      </div>
    );
  }

  const b = loaded.bundle;
  const g1 = buildGstr1Report(b);
  const g3b = buildGstr3bReport(b);
  const val = runGstValidation(b);
  const qs = new URLSearchParams();
  qs.set('fy', filter.financialYear);
  qs.set('mode', filter.mode);
  if (filter.quarter) qs.set('quarter', filter.quarter);
  if (filter.month) qs.set('month', filter.month);
  if (filter.startDate) qs.set('from', filter.startDate);
  if (filter.endDate) qs.set('to', filter.endDate);
  const suffix = `?${qs.toString()}`;

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-foreground text-2xl font-bold tracking-tight">GST Reports & Compliance</h1>
        <p className="text-muted-foreground text-sm">Live working summaries derived from your finalised invoices, credit notes, purchases, and marketplace imports.</p>
      </div>

      <GstReportControls
        filter={filter}
        exportKey="gstr1"
        businessName={b.businessName}
        gstin={b.sellerGstin}
        periodLabel={b.periodLabel}
        generatedOn={b.generatedOn}
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card><CardContent className="p-4"><p className="text-muted-foreground text-xs">Net outward taxable (GSTR-1)</p><p className="mt-1 text-xl font-bold tabular-nums">{formatINR(g1.totals.netOutward.taxablePaise)}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-muted-foreground text-xs">Confirmed eligible ITC (GSTR-3B)</p><p className="mt-1 text-xl font-bold tabular-nums">{formatINR(g3b.netItcAvailable.cgstPaise + g3b.netItcAvailable.sgstPaise + g3b.netItcAvailable.igstPaise)}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-muted-foreground text-xs">Estimated net GST liability</p><p className="mt-1 text-xl font-bold tabular-nums">{formatINR(g3b.netTaxLiability.totalPaise)}</p></CardContent></Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-muted-foreground text-xs">Validation checks</p>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <Badge variant={val.errorCount > 0 ? 'unpaid' : 'paid'}>{val.errorCount} errors</Badge>
              <Badge variant={val.warningCount > 0 ? 'part_paid' : 'paid'}>{val.warningCount} warnings</Badge>
            </div>
            {g3b.unconfirmedPurchaseCount > 0 ? (
              <p className="text-status-part-paid mt-1 flex items-center gap-1 text-xs">
                <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                {g3b.unconfirmedPurchaseCount} purchase(s) need ITC review
              </p>
            ) : null}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {REPORT_LINKS.map((item) => {
          const Icon = item.icon;
          return (
            <Link key={item.href} href={`${item.href}${suffix}`} className="group">
              <Card className="h-full transition-colors group-hover:border-brand">
                <CardHeader className="pb-2">
                  <Icon className="text-brand h-5 w-5" aria-hidden="true" />
                  <CardTitle className="mt-2 text-base">{item.title}</CardTitle>
                  <CardDescription className="text-xs">{item.desc}</CardDescription>
                </CardHeader>
              </Card>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
