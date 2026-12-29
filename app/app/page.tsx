import Link from 'next/link';
import { AlertTriangle, ArrowDownLeft, ArrowUpRight, IndianRupee } from 'lucide-react';
import { DashboardCharts } from '@/components/dashboard-charts';
import { SampleDataBadge } from '@/components/sample-data-badge';
import { StatusBadge } from '@/components/status-badge';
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
import { COPY } from '@/lib/copy';
import { formatDateIN } from '@/lib/date';
import { formatINR } from '@/lib/money';
import {
  SAMPLE_DASHBOARD_SUMMARY,
  SAMPLE_INVOICES,
  SAMPLE_MONTHLY_SALES,
  SAMPLE_PLATFORM_SALES,
} from '@/lib/sample-data';

export default function DashboardPage() {
  const recentInvoices = SAMPLE_INVOICES.slice(0, 6);

  const kpis = [
    {
      label: COPY.dashboard.kpis.salesThisMonth,
      value: formatINR(SAMPLE_DASHBOARD_SUMMARY.salesThisMonthPaise),
      hint: `${COPY.dashboard.kpis.salesThisMonthHint}: ${formatINR(SAMPLE_DASHBOARD_SUMMARY.salesLastMonthPaise)}`,
      icon: IndianRupee,
      tone: 'brand' as const,
    },
    {
      label: COPY.dashboard.kpis.moneyToReceive,
      value: formatINR(SAMPLE_DASHBOARD_SUMMARY.toReceivePaise),
      hint: `${SAMPLE_DASHBOARD_SUMMARY.toReceiveCount} ${COPY.dashboard.kpis.moneyToReceiveHint}`,
      icon: ArrowDownLeft,
      tone: 'paid' as const,
    },
    {
      label: COPY.dashboard.kpis.moneyToPay,
      value: formatINR(SAMPLE_DASHBOARD_SUMMARY.toPayPaise),
      hint: `${SAMPLE_DASHBOARD_SUMMARY.toPayCount} ${COPY.dashboard.kpis.moneyToPayHint}`,
      icon: ArrowUpRight,
      tone: 'part_paid' as const,
    },
    {
      label: COPY.dashboard.kpis.lowStockItems,
      value: String(SAMPLE_DASHBOARD_SUMMARY.lowStockCount),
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

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-foreground text-2xl font-bold tracking-tight">
              {COPY.dashboard.title}
            </h1>
            <SampleDataBadge />
          </div>
          <p className="text-muted-foreground text-sm">{COPY.dashboard.subtitle}</p>
        </div>
        <p className="text-muted-foreground text-xs">{COPY.common.sampleNote}</p>
      </div>

      {/* KPI Cards */}
      <section aria-label="Key numbers" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Card key={kpi.label}>
              <CardContent className="p-5">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-muted-foreground text-sm font-medium">{kpi.label}</p>
                  <span
                    className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border ${iconToneClass[kpi.tone]}`}
                    aria-hidden="true"
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                </div>
                <p className="text-foreground mt-3 text-2xl font-bold tracking-tight tabular-nums">
                  {kpi.value}
                </p>
                <p className="text-muted-foreground mt-1 text-xs tabular-nums">{kpi.hint}</p>
              </CardContent>
            </Card>
          );
        })}
      </section>

      {/* Charts */}
      <DashboardCharts monthlySales={SAMPLE_MONTHLY_SALES} platformSales={SAMPLE_PLATFORM_SALES} />

      {/* Recent Invoices */}
      <Card className="overflow-hidden">
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>{COPY.dashboard.recentInvoices.title}</CardTitle>
            <CardDescription>{COPY.dashboard.recentInvoices.subtitle}</CardDescription>
          </div>
          <Button asChild variant="outline" size="sm" className="w-full sm:w-auto">
            <Link href="/app/invoices">{COPY.dashboard.recentInvoices.viewAll}</Link>
          </Button>
        </CardHeader>

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{COPY.invoices.columns.invoiceNo}</TableHead>
              <TableHead>{COPY.invoices.columns.date}</TableHead>
              <TableHead>{COPY.invoices.columns.customer}</TableHead>
              <TableHead>{COPY.invoices.columns.platform}</TableHead>
              <TableHead>{COPY.invoices.columns.orderId}</TableHead>
              <TableHead className="text-right">{COPY.invoices.columns.amount}</TableHead>
              <TableHead>{COPY.invoices.columns.status}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {recentInvoices.map((invoice) => (
              <TableRow key={invoice.id}>
                <TableCell className="font-semibold whitespace-nowrap tabular-nums">
                  <Link href={`/app/invoices/${invoice.id}`} className="text-brand hover:underline">
                    {invoice.invoiceNo}
                  </Link>
                </TableCell>
                <TableCell className="text-muted-foreground whitespace-nowrap tabular-nums">
                  {formatDateIN(invoice.invoiceDate)}
                </TableCell>
                <TableCell className="text-foreground font-medium whitespace-nowrap">
                  {invoice.buyer.name}
                </TableCell>
                <TableCell className="text-muted-foreground whitespace-nowrap">
                  {COPY.platforms[invoice.platform]}
                </TableCell>
                <TableCell className="text-muted-foreground whitespace-nowrap tabular-nums">
                  {invoice.orderId}
                </TableCell>
                <TableCell className="text-foreground text-right font-semibold whitespace-nowrap tabular-nums">
                  {formatINR(invoice.totals.grandTotalPaise)}
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  <StatusBadge status={invoice.status} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
