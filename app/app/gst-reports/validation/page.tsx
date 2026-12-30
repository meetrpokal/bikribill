import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { GstReportControls } from '@/components/gst-report-controls';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { loadGstWorkspaceAndBundle, parseGstFilterFromSearchParams } from '@/lib/gst-report-loader';
import { runGstValidation } from '@/lib/gst-reports';

export const dynamic = 'force-dynamic';

export default async function GstValidationPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const filter = parseGstFilterFromSearchParams(await searchParams);
  const loaded = await loadGstWorkspaceAndBundle(filter, '/app/gst-reports/validation');
  if (!loaded.allowed || !loaded.bundle) {
    return <p className="text-muted-foreground text-sm">Access restricted to owners, admins, and accountants.</p>;
  }
  const b = loaded.bundle;
  const val = runGstValidation(b);

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <Link href="/app/gst-reports" className="text-brand inline-flex items-center gap-1.5 text-sm font-medium hover:underline">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to GST Reports</span>
        </Link>
        <h1 className="text-foreground text-2xl font-bold tracking-tight">GST Validation &amp; Error Report</h1>
        <p className="text-muted-foreground text-sm">Pre-return data quality checks. BikriBill never silently alters tax or financial figures — review and fix flagged items manually.</p>
      </div>

      <GstReportControls filter={filter} exportKey="validation" businessName={b.businessName} gstin={b.sellerGstin} periodLabel={b.periodLabel} generatedOn={b.generatedOn} />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card><CardContent className="p-4"><p className="text-muted-foreground text-xs">Errors</p><p className="text-status-unpaid mt-1 text-2xl font-bold tabular-nums">{val.errorCount}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-muted-foreground text-xs">Warnings</p><p className="text-status-part-paid mt-1 text-2xl font-bold tabular-nums">{val.warningCount}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-muted-foreground text-xs">Valid finalised invoices</p><p className="text-status-paid mt-1 text-2xl font-bold tabular-nums">{val.validInvoicesCount}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-muted-foreground text-xs">Invoices needing review</p><p className="mt-1 text-2xl font-bold tabular-nums">{val.reviewInvoicesCount}</p></CardContent></Card>
      </div>

      <Card className="overflow-hidden">
        <CardHeader><CardTitle>Validation findings ({val.issues.length})</CardTitle></CardHeader>
        {val.issues.length === 0 ? (
          <p className="text-muted-foreground px-6 pb-6 text-sm">No validation issues found for this period.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Severity</TableHead>
                <TableHead>Code</TableHead>
                <TableHead>Entity</TableHead>
                <TableHead>Reference</TableHead>
                <TableHead>Message</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {val.issues.map((it, idx) => (
                <TableRow key={`${it.code}-${idx}`}>
                  <TableCell>
                    <Badge variant={it.severity === 'error' ? 'unpaid' : it.severity === 'warning' ? 'part_paid' : 'paid'}>
                      {it.severity}
                    </Badge>
                  </TableCell>
                  <TableCell className="font-mono text-xs whitespace-nowrap">{it.code}</TableCell>
                  <TableCell className="capitalize whitespace-nowrap">{it.entityType.replace('_', ' ')}</TableCell>
                  <TableCell className="font-medium whitespace-nowrap">{it.reference}</TableCell>
                  <TableCell className="text-xs">{it.message}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </div>
  );
}
