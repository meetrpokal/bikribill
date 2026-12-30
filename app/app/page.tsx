import Link from 'next/link';
import { AlertTriangle, ArrowDownLeft, ArrowUpRight, IndianRupee, Plus } from 'lucide-react';
import { DashboardCharts } from '@/components/dashboard-charts';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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
import { COPY } from '@/lib/copy';
import { formatDateIN } from '@/lib/date';
import { formatINR } from '@/lib/money';
import { createClient } from '@/lib/supabase/server';
import type { MonthlySalesPoint, Platform, PlatformSalesPoint } from '@/lib/types';

export const dynamic = 'force-dynamic';

function mapToChartPlatform(code: string): Platform {
  if (code === 'amazon' || code === 'flipkart' || code === 'meesho') return code;
  return 'website';
}

export default async function DashboardPage() {
  const workspace = await requireActiveWorkspace('/app');
  const businessId = workspace.activeBusiness.id;
  const isStaff = workspace.activeBusiness.role === 'staff';
  const supabase = await createClient();

  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  const thisMonthKey = today.slice(0, 7);

  // Build last 6 month buckets
  const monthBuckets: Array<{ monthKey: string; label: string }> = [];
  const [curY, curM] = thisMonthKey.split('-').map(Number);
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(Date.UTC(curY!, curM! - 1 - i, 1));
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    monthBuckets.push({ monthKey: key, label: monthNames[d.getUTCMonth()] ?? key });
  }
  const lastMonthKey = monthBuckets[monthBuckets.length - 2]?.monthKey ?? thisMonthKey;

  const [
    { data: finalInvoices },
    { data: finalCns },
    { data: invBalances },
    { data: prBalances },
    { data: variants },
    { data: stockBalances },
  ] = await Promise.all([
    supabase
      .from('invoices')
      .select('id, invoice_number, invoice_date, buyer_snapshot, platform_code, taxable_paise, total_paise, status')
      .eq('business_id', businessId)
      .eq('status', 'final')
      .order('invoice_date', { ascending: false }),
    supabase
      .from('credit_notes')
      .select('id, credit_note_date, taxable_paise, status')
      .eq('business_id', businessId)
      .eq('status', 'final'),
    supabase.from('invoice_balances').select('invoice_id, due_paise').eq('business_id', businessId),
    isStaff
      ? Promise.resolve({ data: [] })
      : supabase.from('purchase_balances').select('purchase_id, due_paise').eq('business_id', businessId),
    supabase.from('product_variants').select('id, low_stock_level').eq('business_id', businessId).eq('is_active', true),
    supabase.from('stock_balances').select('variant_id, sellable_qty').eq('business_id', businessId),
  ]);

  // Net sales ex-GST = finalised invoices - finalised credit notes (no drafts or cancelled!).
  const monthlyMap = new Map<string, { sales: number; count: number }>();
  const platformMap = new Map<Platform, { sales: number; count: number }>();

  for (const inv of finalInvoices ?? []) {
    const mk = inv.invoice_date.slice(0, 7);
    const cur = monthlyMap.get(mk) ?? { sales: 0, count: 0 };
    cur.sales += inv.taxable_paise;
    cur.count += 1;
    monthlyMap.set(mk, cur);

    if (mk === thisMonthKey) {
      const pKey = mapToChartPlatform(inv.platform_code);
      const pc = platformMap.get(pKey) ?? { sales: 0, count: 0 };
      pc.sales += inv.taxable_paise;
      pc.count += 1;
      platformMap.set(pKey, pc);
    }
  }
  for (const cn of finalCns ?? []) {
    const mk = cn.credit_note_date.slice(0, 7);
    const cur = monthlyMap.get(mk) ?? { sales: 0, count: 0 };
    cur.sales -= cn.taxable_paise;
    monthlyMap.set(mk, cur);
  }

  const salesThisMonth = monthlyMap.get(thisMonthKey)?.sales ?? 0;
  const salesLastMonth = monthlyMap.get(lastMonthKey)?.sales ?? 0;

  const finalInvIds = new Set((finalInvoices ?? []).map((i) => i.id));
  const openInvBalances = (invBalances ?? []).filter((b) => finalInvIds.has(b.invoice_id ?? '') && (b.due_paise ?? 0) > 0);
  const toReceivePaise = openInvBalances.reduce((s, b) => s + (b.due_paise ?? 0), 0);
  const toReceiveCount = openInvBalances.length;

  const openPrBalances = (prBalances ?? []).filter((b) => (b.due_paise ?? 0) > 0);
  const toPayPaise = openPrBalances.reduce((s, b) => s + (b.due_paise ?? 0), 0);
  const toPayCount = openPrBalances.length;

  const stockSumMap = new Map<string, number>();
  for (const sb of stockBalances ?? []) {
    if (!sb.variant_id) continue;
    stockSumMap.set(sb.variant_id, (stockSumMap.get(sb.variant_id) ?? 0) + Number(sb.sellable_qty ?? 0));
  }
  const lowStockCount = (variants ?? []).filter(
    (v) => (stockSumMap.get(v.id) ?? 0) <= Number(v.low_stock_level)
  ).length;

  const monthlySales: MonthlySalesPoint[] = monthBuckets.map((b) => ({
    monthKey: b.monthKey,
    label: b.label,
    salesPaise: monthlyMap.get(b.monthKey)?.sales ?? 0,
    invoiceCount: monthlyMap.get(b.monthKey)?.count ?? 0,
  }));

  const platformSales: PlatformSalesPoint[] = Array.from(platformMap.entries()).map(([platform, val]) => ({
    platform,
    salesPaise: val.sales,
    orderCount: val.count,
  }));

  const invBalMap = new Map((invBalances ?? []).map((b) => [b.invoice_id ?? '', b.due_paise ?? 0]));
  const recentInvoices = (finalInvoices ?? []).slice(0, 6);

  const kpis = [
    {
      label: `${COPY.dashboard.kpis.salesThisMonth} (ex-GST)`,
      value: formatINR(salesThisMonth),
      hint: `${COPY.dashboard.kpis.salesThisMonthHint}: ${formatINR(salesLastMonth)}`,
      icon: IndianRupee,
      tone: 'brand' as const,
    },
    {
      label: COPY.dashboard.kpis.moneyToReceive,
      value: formatINR(toReceivePaise),
      hint: `${toReceiveCount} ${COPY.dashboard.kpis.moneyToReceiveHint}`,
      icon: ArrowDownLeft,
      tone: 'paid' as const,
    },
    ...(!isStaff
      ? [
          {
            label: COPY.dashboard.kpis.moneyToPay,
            value: formatINR(toPayPaise),
            hint: `${toPayCount} ${COPY.dashboard.kpis.moneyToPayHint}`,
            icon: ArrowUpRight,
            tone: 'part_paid' as const,
          },
        ]
      : []),
    {
      label: COPY.dashboard.kpis.lowStockItems,
      value: String(lowStockCount),
      hint: COPY.dashboard.kpis.lowStockItemsHint,
      icon: AlertTriangle,
      tone: 'unpaid' as const,
    },
  ];

  const iconToneClass = {
    brand: 'bg-brand-soft text-brand border-brand/20',
    paid: 'bg-status-paid-bg text-status-paid border-status-paid-border',
    part_paid: 'bg-status-part-paid-bg text-status-part-paid border-status-part-paid-border',
    unpaid: 'bg-status-unpaid-bg text-status-unpaid border-status-unpaid-border',
  };

  const isEmpty = (finalInvoices ?? []).length === 0 && (variants ?? []).length === 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-foreground text-2xl font-bold tracking-tight">{COPY.dashboard.title}</h1>
          <p className="text-muted-foreground text-sm">{COPY.dashboard.subtitle}</p>
        </div>
        <div className="flex gap-2">
          {!isStaff ? (
            <Button asChild variant="outline" size="sm">
              <Link href="/app/statements">Statements</Link>
            </Button>
          ) : null}
          <Button asChild size="sm">
            <Link href="/app/invoices/new">
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>New invoice</span>
            </Link>
          </Button>
        </div>
      </div>

      {isEmpty ? (
        <Card>
          <CardContent className="space-y-3 p-8 text-center">
            <p className="text-foreground text-lg font-semibold">Welcome to {workspace.activeBusiness.name}</p>
            <p className="text-muted-foreground mx-auto max-w-md text-sm">
              Add your first product and opening stock, then create a direct GST invoice to see real sales and dues here.
            </p>
            <div className="flex flex-wrap justify-center gap-2 pt-2">
              <Button asChild><Link href="/app/products">Add products</Link></Button>
              <Button asChild variant="outline"><Link href="/app/stock">Add opening stock</Link></Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <section aria-label="Key numbers" className={`grid gap-4 sm:grid-cols-2 ${isStaff ? 'lg:grid-cols-3' : 'lg:grid-cols-4'}`}>
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Card key={kpi.label}>
              <CardContent className="p-5">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-muted-foreground text-sm font-medium">{kpi.label}</p>
                  <span className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border ${iconToneClass[kpi.tone]}`} aria-hidden="true">
                    <Icon className="h-4 w-4" />
                  </span>
                </div>
                <p className="text-foreground mt-3 text-2xl font-bold tracking-tight tabular-nums">{kpi.value}</p>
                <p className="text-muted-foreground mt-1 text-xs tabular-nums">{kpi.hint}</p>
              </CardContent>
            </Card>
          );
        })}
      </section>

      <DashboardCharts monthlySales={monthlySales} platformSales={platformSales} />

      <Card className="overflow-hidden">
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>{COPY.dashboard.recentInvoices.title}</CardTitle>
            <CardDescription>Finalised invoices (drafts and cancelled bills excluded).</CardDescription>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link href="/app/invoices">{COPY.dashboard.recentInvoices.viewAll}</Link>
          </Button>
        </CardHeader>

        {recentInvoices.length === 0 ? (
          <p className="text-muted-foreground px-6 pb-6 text-sm">No finalised invoices yet.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Invoice no.</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead className="text-right">Due</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {recentInvoices.map((inv) => {
                const snap = (inv.buyer_snapshot ?? {}) as Record<string, string | undefined>;
                const due = invBalMap.get(inv.id) ?? inv.total_paise;
                const badge = due === 0 ? 'paid' : due < inv.total_paise ? 'part_paid' : 'unpaid';
                return (
                  <TableRow key={inv.id}>
                    <TableCell className="font-semibold whitespace-nowrap">
                      <Link href={`/app/invoices/${inv.id}`} className="text-brand hover:underline">{inv.invoice_number}</Link>
                    </TableCell>
                    <TableCell className="text-muted-foreground whitespace-nowrap tabular-nums">{formatDateIN(inv.invoice_date)}</TableCell>
                    <TableCell className="whitespace-nowrap">{snap.name ?? 'Walk-in Customer'}</TableCell>
                    <TableCell className="text-right font-semibold tabular-nums whitespace-nowrap">{formatINR(inv.total_paise)}</TableCell>
                    <TableCell className="text-right tabular-nums whitespace-nowrap">{formatINR(due)}</TableCell>
                    <TableCell><Badge variant={badge}>{badge === 'paid' ? 'Paid' : badge === 'part_paid' ? 'Part paid' : 'Unpaid'}</Badge></TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </Card>
    </div>
  );
}
