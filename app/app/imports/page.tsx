import Link from 'next/link';
import { History, Scale, Upload } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { requireActiveWorkspace } from '@/lib/auth';
import { formatDateIN } from '@/lib/date';
import { formatINR } from '@/lib/money';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export default async function MarketplaceImportsPage() {
  const workspace = await requireActiveWorkspace('/app/imports');
  const role = workspace.activeBusiness.role;
  if (role === 'staff') {
    return (
      <div className="space-y-2">
        <h1 className="text-foreground text-2xl font-bold">Marketplace Imports</h1>
        <p className="text-muted-foreground text-sm">Only owners, admins, or accountants can access marketplace imports and settlements.</p>
      </div>
    );
  }

  const businessId = workspace.activeBusiness.id;
  const supabase = await createClient();

  const [{ data: batches }, { data: settlements }, { data: meeshoAccounts }] = await Promise.all([
    supabase
      .from('import_batches')
      .select('id, file_name, report_type, status, total_rows, inserted_rows, duplicate_rows, error_rows, manual_review_rows, created_at')
      .eq('business_id', businessId)
      .order('created_at', { ascending: false })
      .limit(10),
    supabase
      .from('settlements')
      .select('net_payout_paise, has_reconciliation_mismatch, status')
      .eq('business_id', businessId)
      .neq('status', 'reversed'),
    supabase
      .from('selling_accounts')
      .select('id, account_name')
      .eq('business_id', businessId)
      .eq('platform_code', 'meesho')
      .eq('is_active', true),
  ]);

  const totalInserted = (batches ?? []).reduce((s, b) => s + b.inserted_rows, 0);
  const totalManual = (batches ?? []).reduce((s, b) => s + b.manual_review_rows, 0);
  const totalNetPayout = (settlements ?? []).reduce((s, st) => s + st.net_payout_paise, 0);
  const mismatchCount = (settlements ?? []).filter((st) => st.has_reconciliation_mismatch).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-foreground text-2xl font-bold tracking-tight">Marketplace Imports</h1>
          <p className="text-muted-foreground text-sm">
            Import Meesho sales, returns, and settlement reports (CSV or XLSX). Synthetic sample headers are supported — verify real seller-panel exports before production use.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild>
            <Link href="/app/imports/upload">
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span>Upload report</span>
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/app/imports/history">
              <History className="h-4 w-4" aria-hidden="true" />
              <span>History</span>
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/app/imports/reconciliation">
              <Scale className="h-4 w-4" aria-hidden="true" />
              <span>Reconciliation</span>
            </Link>
          </Button>
        </div>
      </div>

      {(!meeshoAccounts || meeshoAccounts.length === 0) ? (
        <Card>
          <CardContent className="p-4 text-sm">
            <p className="text-foreground font-medium">No Meesho seller account configured yet.</p>
            <p className="text-muted-foreground mt-1">
              Add a Meesho selling account in <Link href="/app/settings" className="text-brand font-medium hover:underline">Settings</Link> before uploading reports.
            </p>
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-muted-foreground text-xs">Recent import batches</p>
            <p className="text-foreground mt-1 text-2xl font-bold tabular-nums">{(batches ?? []).length}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-muted-foreground text-xs">Rows imported (latest 10)</p>
            <p className="text-foreground mt-1 text-2xl font-bold tabular-nums">{totalInserted}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-muted-foreground text-xs">Rows needing manual review</p>
            <p className="text-foreground mt-1 text-2xl font-bold tabular-nums">{totalManual}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-muted-foreground text-xs">Net settlements (separate from customer payments)</p>
            <p className="text-foreground mt-1 text-2xl font-bold tabular-nums">{formatINR(totalNetPayout)}</p>
            {mismatchCount > 0 ? <p className="text-status-unpaid mt-0.5 text-xs">{mismatchCount} mismatch(es) flagged</p> : null}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Recent imports</CardTitle>
          <CardDescription>Click History to inspect errors or safely reverse an import batch.</CardDescription>
        </CardHeader>
        <CardContent>
          {(!batches || batches.length === 0) ? (
            <div className="py-8 text-center">
              <p className="text-foreground text-sm font-medium">No marketplace reports imported yet</p>
              <p className="text-muted-foreground mt-1 text-xs">Upload a Meesho Sales, Returns, or Payment/Settlement report to get started.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {batches.map((b) => (
                <div key={b.id} className="border-border bg-page flex flex-col gap-2 rounded-md border p-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-foreground truncate text-sm font-semibold">{b.file_name}</p>
                    <p className="text-muted-foreground text-xs capitalize">
                      {b.report_type} · {formatDateIN(b.created_at.slice(0, 10))} · {b.inserted_rows}/{b.total_rows} imported
                      {b.manual_review_rows > 0 ? ` · ${b.manual_review_rows} manual review` : ''}
                      {b.error_rows > 0 ? ` · ${b.error_rows} error` : ''}
                    </p>
                  </div>
                  <Badge variant={b.status === 'completed' ? 'paid' : b.status === 'reversed' || b.status === 'failed' ? 'unpaid' : 'part_paid'}>
                    {b.status.replace('_', ' ')}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
