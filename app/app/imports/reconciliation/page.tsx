import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { requireActiveWorkspace } from '@/lib/auth';
import { formatDateIN } from '@/lib/date';
import { formatINR } from '@/lib/money';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export default async function SettlementReconciliationPage() {
  const workspace = await requireActiveWorkspace('/app/imports/reconciliation');
  if (workspace.activeBusiness.role === 'staff') {
    return (
      <div className="space-y-2">
        <h1 className="text-foreground text-2xl font-bold">Settlement Reconciliation</h1>
        <p className="text-muted-foreground text-sm">Only owners, admins, or accountants can view marketplace settlements.</p>
      </div>
    );
  }

  const businessId = workspace.activeBusiness.id;
  const supabase = await createClient();

  const [{ data: settlements }, { data: unmatchedLines }] = await Promise.all([
    supabase
      .from('settlements')
      .select('id, settlement_ref, payout_date, payout_reference, status, gross_sales_paise, returns_paise, commission_paise, shipping_paise, other_fees_paise, tds_paise, tcs_paise, expected_net_payout_paise, net_payout_paise, reconciliation_diff_paise, has_reconciliation_mismatch')
      .eq('business_id', businessId)
      .order('payout_date', { ascending: false })
      .limit(200),
    supabase
      .from('settlement_lines')
      .select('id, reference_code, external_ref, line_type, amount_paise, occurred_on')
      .eq('business_id', businessId)
      .eq('is_matched', false)
      .order('occurred_on', { ascending: false })
      .limit(100),
  ]);

  const activeSets = (settlements ?? []).filter((s) => s.status !== 'reversed');
  const sumGross = activeSets.reduce((a, s) => a + s.gross_sales_paise, 0);
  const sumFees = activeSets.reduce((a, s) => a + s.commission_paise + s.shipping_paise + s.other_fees_paise, 0);
  const sumTax = activeSets.reduce((a, s) => a + s.tds_paise + s.tcs_paise, 0);
  const sumRefunds = activeSets.reduce((a, s) => a + s.returns_paise, 0);
  const sumNet = activeSets.reduce((a, s) => a + s.net_payout_paise, 0);

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <Link href="/app/imports" className="text-brand inline-flex items-center gap-1.5 text-sm font-medium hover:underline">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Marketplace Imports</span>
        </Link>
        <h1 className="text-foreground text-2xl font-bold tracking-tight">Settlement Reconciliation</h1>
        <p className="text-muted-foreground text-sm">
          Settlement accounting is kept strictly separate from customer invoice payments. Negative net payouts and reconciliation mismatches are preserved and flagged.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Card><CardContent className="p-4"><p className="text-muted-foreground text-xs">Gross sales</p><p className="mt-1 text-lg font-bold tabular-nums">{formatINR(sumGross)}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-muted-foreground text-xs">Platform + shipping + fees</p><p className="mt-1 text-lg font-bold tabular-nums">{formatINR(sumFees)}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-muted-foreground text-xs">TDS + TCS</p><p className="mt-1 text-lg font-bold tabular-nums">{formatINR(sumTax)}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-muted-foreground text-xs">Refund adjustments</p><p className="mt-1 text-lg font-bold tabular-nums">{formatINR(sumRefunds)}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-muted-foreground text-xs">Net payout</p><p className={`mt-1 text-lg font-bold tabular-nums ${sumNet < 0 ? 'text-status-unpaid' : ''}`}>{formatINR(sumNet)}</p></CardContent></Card>
      </div>

      <Card className="overflow-hidden">
        <CardHeader>
          <CardTitle>Imported settlements</CardTitle>
          <CardDescription>Expected payout = gross − fees − TDS − TCS − refund adjustment.</CardDescription>
        </CardHeader>
        {(!settlements || settlements.length === 0) ? (
          <p className="text-muted-foreground px-6 pb-6 text-sm">No settlements imported yet.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Settlement ID</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>UTR</TableHead>
                <TableHead className="text-right">Gross</TableHead>
                <TableHead className="text-right">Fees</TableHead>
                <TableHead className="text-right">TDS/TCS</TableHead>
                <TableHead className="text-right">Refunds</TableHead>
                <TableHead className="text-right">Expected</TableHead>
                <TableHead className="text-right">Reported net</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {settlements.map((s) => (
                <TableRow key={s.id}>
                  <TableCell className="font-semibold whitespace-nowrap">{s.settlement_ref}</TableCell>
                  <TableCell className="tabular-nums whitespace-nowrap">{s.payout_date ? formatDateIN(s.payout_date) : '—'}</TableCell>
                  <TableCell className="text-xs whitespace-nowrap">{s.payout_reference || '—'}</TableCell>
                  <TableCell className="text-right tabular-nums whitespace-nowrap">{formatINR(s.gross_sales_paise)}</TableCell>
                  <TableCell className="text-right tabular-nums whitespace-nowrap">{formatINR(s.commission_paise + s.shipping_paise + s.other_fees_paise)}</TableCell>
                  <TableCell className="text-right tabular-nums whitespace-nowrap">{formatINR(s.tds_paise + s.tcs_paise)}</TableCell>
                  <TableCell className="text-right tabular-nums whitespace-nowrap">{formatINR(s.returns_paise)}</TableCell>
                  <TableCell className="text-right tabular-nums whitespace-nowrap">{formatINR(s.expected_net_payout_paise)}</TableCell>
                  <TableCell className={`text-right font-semibold tabular-nums whitespace-nowrap ${s.net_payout_paise < 0 ? 'text-status-unpaid' : ''}`}>
                    {formatINR(s.net_payout_paise)}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <Badge variant={s.status === 'reconciled' ? 'paid' : s.status === 'reversed' || s.has_reconciliation_mismatch ? 'unpaid' : 'part_paid'}>
                      {s.has_reconciliation_mismatch ? `Mismatch (${formatINR(s.reconciliation_diff_paise)})` : s.status}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>

      {(unmatchedLines && unmatchedLines.length > 0) ? (
        <Card className="overflow-hidden">
          <CardHeader>
            <CardTitle>Unmatched transactions</CardTitle>
            <CardDescription>These settlement lines do not yet match an imported order. Import the matching sales report to reconcile them.</CardDescription>
          </CardHeader>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Settlement ref</TableHead>
                <TableHead>External order / sub-order</TableHead>
                <TableHead>Line type</TableHead>
                <TableHead className="text-right">Amount</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {unmatchedLines.map((ul) => (
                <TableRow key={ul.id}>
                  <TableCell className="whitespace-nowrap">{ul.reference_code || '—'}</TableCell>
                  <TableCell className="whitespace-nowrap">{ul.external_ref || '—'}</TableCell>
                  <TableCell className="capitalize whitespace-nowrap">{ul.line_type.replace('_', ' ')}</TableCell>
                  <TableCell className={`text-right tabular-nums whitespace-nowrap ${ul.amount_paise < 0 ? 'text-status-unpaid' : ''}`}>{formatINR(ul.amount_paise)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      ) : null}
    </div>
  );
}
