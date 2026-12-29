'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Eye, Search, X } from 'lucide-react';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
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
import type { InvoiceRecord, InvoiceStatus, Platform } from '@/lib/types';

const STATUS_OPTIONS: InvoiceStatus[] = ['paid', 'part_paid', 'unpaid', 'returned'];
const PLATFORM_OPTIONS: Platform[] = [
  'amazon',
  'flipkart',
  'meesho',
  'website',
  'instagram',
  'whatsapp',
];

interface InvoicesTableProps {
  invoices: InvoiceRecord[];
  initialSearch?: string;
}

export function InvoicesTable({ invoices, initialSearch = '' }: InvoicesTableProps) {
  const [search, setSearch] = useState(initialSearch);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [platformFilter, setPlatformFilter] = useState<string>('all');

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return invoices.filter((invoice) => {
      if (statusFilter !== 'all' && invoice.status !== statusFilter) return false;
      if (platformFilter !== 'all' && invoice.platform !== platformFilter) return false;
      if (!query) return true;
      return (
        invoice.invoiceNo.toLowerCase().includes(query) ||
        invoice.buyer.name.toLowerCase().includes(query) ||
        invoice.orderId.toLowerCase().includes(query) ||
        COPY.platforms[invoice.platform].toLowerCase().includes(query)
      );
    });
  }, [invoices, search, statusFilter, platformFilter]);

  const hasFilters = search.trim() !== '' || statusFilter !== 'all' || platformFilter !== 'all';

  function resetFilters() {
    setSearch('');
    setStatusFilter('all');
    setPlatformFilter('all');
  }

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="grid gap-3 md:grid-cols-12 md:items-end">
          <div className="space-y-1.5 md:col-span-5">
            <Label htmlFor="invoice-search">{COPY.common.search}</Label>
            <div className="relative">
              <Search
                className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2"
                aria-hidden="true"
              />
              <Input
                id="invoice-search"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={COPY.invoices.searchPlaceholder}
                aria-label={COPY.invoices.searchLabel}
                className="pl-8"
              />
            </div>
          </div>

          <div className="space-y-1.5 md:col-span-3">
            <Label htmlFor="status-filter">{COPY.invoices.statusFilterLabel}</Label>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger id="status-filter">
                <SelectValue placeholder={COPY.invoices.allStatuses} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{COPY.invoices.allStatuses}</SelectItem>
                {STATUS_OPTIONS.map((status) => (
                  <SelectItem key={status} value={status}>
                    {COPY.statuses[status]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5 md:col-span-3">
            <Label htmlFor="platform-filter">{COPY.invoices.platformFilterLabel}</Label>
            <Select value={platformFilter} onValueChange={setPlatformFilter}>
              <SelectTrigger id="platform-filter">
                <SelectValue placeholder={COPY.invoices.allPlatforms} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{COPY.invoices.allPlatforms}</SelectItem>
                {PLATFORM_OPTIONS.map((platform) => (
                  <SelectItem key={platform} value={platform}>
                    {COPY.platforms[platform]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex md:col-span-1 md:justify-end">
            <Button
              type="button"
              variant="outline"
              size="default"
              onClick={resetFilters}
              disabled={!hasFilters}
              className="w-full md:w-auto"
              aria-label={COPY.common.resetFilters}
              title={COPY.common.resetFilters}
            >
              <X className="h-4 w-4" aria-hidden="true" />
              <span className="md:sr-only">{COPY.common.resetFilters}</span>
            </Button>
          </div>
        </div>

        <p className="text-muted-foreground mt-3 text-xs tabular-nums">
          {COPY.invoices.showingPrefix}{' '}
          <span className="text-foreground font-semibold">{filtered.length}</span>{' '}
          {COPY.invoices.showingOf}{' '}
          <span className="text-foreground font-semibold">{invoices.length}</span>{' '}
          {COPY.invoices.showingSuffix}
        </p>
      </Card>

      <Card className="overflow-hidden">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <p className="text-foreground text-base font-semibold">
              {COPY.invoices.noResultsTitle}
            </p>
            <p className="text-muted-foreground mt-1 max-w-md text-sm">
              {COPY.invoices.noResultsDescription}
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={resetFilters}
              className="mt-4"
            >
              {COPY.common.resetFilters}
            </Button>
          </div>
        ) : (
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
                <TableHead className="text-right">{COPY.invoices.columns.action}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((invoice) => (
                <TableRow key={invoice.id}>
                  <TableCell className="font-semibold whitespace-nowrap tabular-nums">
                    <Link
                      href={`/app/invoices/${invoice.id}`}
                      className="text-brand hover:underline"
                    >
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
                  <TableCell className="text-right whitespace-nowrap">
                    <Button asChild variant="outline" size="sm">
                      <Link href={`/app/invoices/${invoice.id}`}>
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{COPY.common.view}</span>
                      </Link>
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </div>
  );
}
