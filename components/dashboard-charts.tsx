'use client';

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { COPY } from '@/lib/copy';
import { formatINR, formatINRShort } from '@/lib/money';
import type { MonthlySalesPoint, PlatformSalesPoint } from '@/lib/types';

interface DashboardChartsProps {
  monthlySales: MonthlySalesPoint[];
  platformSales: PlatformSalesPoint[];
}

export function DashboardCharts({ monthlySales, platformSales }: DashboardChartsProps) {
  const totalPlatformSalesPaise = platformSales.reduce((sum, item) => sum + item.salesPaise, 0);

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Last 6 months sales */}
      <Card className="lg:col-span-7">
        <CardHeader>
          <CardTitle>{COPY.dashboard.salesChart.title}</CardTitle>
          <CardDescription>{COPY.dashboard.salesChart.subtitle}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlySales} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="#DCE1E1" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#4E5B5E', fontSize: 12 }}
                  axisLine={{ stroke: '#DCE1E1' }}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={(value: number) => formatINRShort(value)}
                  tick={{ fill: '#4E5B5E', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                  width={56}
                />
                <Tooltip
                  cursor={{ fill: '#EFF2F2' }}
                  formatter={(value: number) => [
                    formatINR(value),
                    COPY.dashboard.kpis.salesThisMonth,
                  ]}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#DCE1E1',
                    borderRadius: '6px',
                    fontSize: '13px',
                    color: '#1B2426',
                  }}
                />
                <Bar dataKey="salesPaise" fill="#0F6B6B" radius={[4, 4, 0, 0]} maxBarSize={44} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      {/* Sales by platform */}
      <Card className="lg:col-span-5">
        <CardHeader>
          <CardTitle>{COPY.dashboard.platformChart.title}</CardTitle>
          <CardDescription>{COPY.dashboard.platformChart.subtitle}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-3.5">
            {platformSales.map((item) => {
              const sharePercent =
                totalPlatformSalesPaise > 0
                  ? Math.round((item.salesPaise / totalPlatformSalesPaise) * 100)
                  : 0;
              return (
                <div key={item.platform} className="space-y-1">
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <span className="text-foreground font-medium">
                      {COPY.platforms[item.platform]}
                      <span className="text-muted-foreground ml-1.5 text-xs font-normal">
                        ({item.orderCount} {COPY.dashboard.platformChart.ordersLabel})
                      </span>
                    </span>
                    <span className="text-foreground font-semibold tabular-nums">
                      {formatINR(item.salesPaise)}
                    </span>
                  </div>
                  <div className="bg-muted h-2 w-full overflow-hidden rounded-sm">
                    <div
                      className="bg-brand h-full rounded-sm"
                      style={{ width: `${sharePercent}%` }}
                      aria-hidden="true"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
