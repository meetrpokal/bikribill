'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, Eye, Search, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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

export interface RealInvoiceListRow {
  id: string;
  invoice_number: string;
  invoice_date: string;
  document_title: string;
  buyer_name: string;
  platform_code: string;
  source: string;
  status: 'draft' | 'final' | 'cancelled';
  total_paise: number;
}

const PAGE_SIZE = 10;

export function RealInvoicesTable({
  invoices,
  platforms,
  initialSearch = '',
}: {
  invoices: RealInvoiceListRow[];
  platforms: Array<{ code: string; name: string }>;
  initialSearch?: string;
}) {
  const [search, setSearch] = useState(initialSearch);
  const [statusFilter, setStatusFilter] = useState('all');
  const [platformFilter, setPlatformFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);

  const platformMap = new Map(platforms.map((p) => [p.code, p.name]));

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return invoices.filter((inv) => {
      if (statusFilter !== 'all' && inv.status !== statusFilter) return false;
      if (platformFilter !== 'all' && inv.platform_code !== platformFilter) return false;
      if (dateFrom && inv.invoice_date < dateFrom) return false;
      if (dateTo && inv.invoice_date > dateTo) return false;
      if (!q) return true;
      return (
        inv.invoice_number.toLowerCase().includes(q) ||
        inv.buyer_name.toLowerCase().includes(q) ||
        inv.document_title.toLowerCase().includes(q)
      );
    });
  }, [invoices, search, statusFilter, platformFilter, dateFrom, dateTo]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paged = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  function reset() {
    setSearch('');
    setStatusFilter('all');
    setPlatformFilter('all');
    setDateFrom('');
    setDateTo('');
    setPage(1);
  }

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6 lg:items-end">
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="ri-search">{COPY.common.search}</Label>
            <div className="relative">
              <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2" aria-hidden="true" />
              <Input
                id="ri-search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search invoice no. or customer"
                className="pl-8"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ri-status">Status</Label>
            <select
              id="ri-status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm"
            >
              <option value="all">All</option>
              <option value="draft">Draft</option>
              <option value="final">Final</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ri-platform">Platform</Label>
            <select
              id="ri-platform"
              value={platformFilter}
              onChange={(e) => {
                setPlatformFilter(e.target.value);
                setPage(1);
              }}
              className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm"
            >
              <option value="all">All</option>
              {platforms.map((p) => (
                <option key={p.code} value={p.code}>{p.name}</option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ri-from">From</Label>
            <Input
              id="ri-from"
              type="date"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setPage(1);
              }}
            />
          </div>

          <div className="flex items-end gap-2">
            <div className="flex-1 space-y-1.5">
              <Label htmlFor="ri-to">To</Label>
              <Input
                id="ri-to"
                type="date"
                value={dateTo}
                onChange={(e) => {
                  setDateTo(e.target.value);
                  setPage(1);
                }}
              />
            </div>
            <Button type="button" variant="outline" size="icon" onClick={reset} aria-label="Clear filters">
              <X className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </div>
      </Card>

      <Card className="overflow-hidden">
        {paged.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-foreground text-base font-semibold">{COPY.catalog.directInvoices.emptyTitle}</p>
            <p className="text-muted-foreground mt-1 text-sm">{COPY.catalog.directInvoices.emptyBody}</p>
          </div>
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Invoice no.</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead>Platform</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paged.map((inv) => (
                  <TableRow key={inv.id}>
                    <TableCell className="font-semibold whitespace-nowrap tabular-nums">
                      <Link href={`/app/invoices/${inv.id}`} className="text-brand hover:underline">
                        {inv.invoice_number}
                      </Link>
                    </TableCell>
                    <TableCell className="text-muted-foreground whitespace-nowrap tabular-nums">
                      {formatDateIN(inv.invoice_date)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">{inv.buyer_name}</TableCell>
                    <TableCell className="text-muted-foreground whitespace-nowrap">
                      {platformMap.get(inv.platform_code) ?? inv.platform_code}
                    </TableCell>
                    <TableCell className="text-right font-semibold whitespace-nowrap tabular-nums">
                      {formatINR(inv.total_paise)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <Badge variant={inv.status === 'final' ? 'paid' : inv.status === 'draft' ? 'part_paid' : 'unpaid'}>
                        {inv.status === 'final' ? 'Final' : inv.status === 'draft' ? 'Draft' : 'Cancelled'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      <Button asChild variant="outline" size="sm">
                        <Link href={`/app/invoices/${inv.id}`}>
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{inv.status === 'draft' ? 'Edit' : 'View'}</span>
                        </Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>

            {totalPages > 1 ? (
              <div className="border-border flex items-center justify-between border-t px-4 py-3 text-sm">
                <span className="text-muted-foreground">
                  Page {safePage} of {totalPages} ({filtered.length} invoices)
                </span>
                <div className="flex gap-2">
                  <Button type="button" variant="outline" size="sm" disabled={safePage <= 1} onClick={() => setPage((p) => p - 1)}>
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  </Button>
                  <Button type="button" variant="outline" size="sm" disabled={safePage >= totalPages} onClick={() => setPage((p) => p + 1)}>
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            ) : null}
          </>
        )}
      </Card>
    </div>
  );
}
