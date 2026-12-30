'use client';

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import type { MonthlyTaxPoint } from '@/lib/gst-reports';
import { formatINR } from '@/lib/money';

export function GstTaxCharts({
  monthly,
  stateSplit,
}: {
  monthly: MonthlyTaxPoint[];
  stateSplit: Array<{ label: string; taxablePaise: number }>;
}) {
  const monthlyData = monthly.map((m) => ({
    month: m.month,
    'Taxable Sales': Number((m.taxableSalesPaise / 100).toFixed(2)),
    'GST Collected': Number((m.gstCollectedPaise / 100).toFixed(2)),
    'Input Tax (Eligible)': Number((m.inputTaxPaise / 100).toFixed(2)),
    'Est. Net Liability': Number((m.netLiabilityPaise / 100).toFixed(2)),
  }));

  const splitData = stateSplit.map((s) => ({
    type: s.label,
    Taxable: Number((s.taxablePaise / 100).toFixed(2)),
  }));

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Monthly GST breakdown</CardTitle>
          <CardDescription>Taxable sales, GST collected, confirmed eligible ITC, and estimated net liability (₹).</CardDescription>
        </CardHeader>
        <CardContent className="h-72">
          {monthlyData.length === 0 ? (
            <div className="text-muted-foreground flex h-full items-center justify-center text-sm">No data in this period.</div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyData}>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.3} />
                <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip formatter={(v: number) => formatINR(Math.round(v * 100))} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="Taxable Sales" fill="#0f766e" radius={[3, 3, 0, 0]} />
                <Bar dataKey="GST Collected" fill="#2563eb" radius={[3, 3, 0, 0]} />
                <Bar dataKey="Input Tax (Eligible)" fill="#16a34a" radius={[3, 3, 0, 0]} />
                <Bar dataKey="Est. Net Liability" fill="#d97706" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Intra-state vs Inter-state sales</CardTitle>
          <CardDescription>Taxable value split between CGST+SGST and IGST supplies.</CardDescription>
        </CardHeader>
        <CardContent className="h-72">
          {splitData.every((s) => s.Taxable === 0) ? (
            <div className="text-muted-foreground flex h-full items-center justify-center text-sm">No sales in this period.</div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={splitData}>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.3} />
                <XAxis dataKey="type" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip formatter={(v: number) => formatINR(Math.round(v * 100))} />
                <Bar dataKey="Taxable" fill="#0f766e" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
