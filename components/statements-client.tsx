'use client';

import { useMemo, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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
import { serializeCsv } from '@/lib/csv';
import { formatDateIN } from '@/lib/date';
import { formatINR } from '@/lib/money';

export interface StatementEntry {
  partyType: 'customer' | 'supplier';
  partyId: string;
  date: string;
  label: string;
  debitPaise: number;
  creditPaise: number;
}

export function StatementsClient({
  customers,
  suppliers,
  entries,
}: {
  customers: Array<{ id: string; name: string }>;
  suppliers: Array<{ id: string; name: string }>;
  entries: StatementEntry[];
}) {
  const [partyType, setPartyType] = useState<'customer' | 'supplier'>('customer');
  const [partyId, setPartyId] = useState(customers[0]?.id ?? '');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const list = partyType === 'customer' ? customers : suppliers;
  const partyEntries = useMemo(
    () =>
      entries
        .filter((e) => e.partyType === partyType && e.partyId === partyId)
        .sort((a, b) => a.date.localeCompare(b.date)),
    [entries, partyType, partyId]
  );

  const openingBalance = useMemo(
    () =>
      dateFrom
        ? partyEntries
            .filter((e) => e.date < dateFrom)
            .reduce((s, e) => s + e.debitPaise - e.creditPaise, 0)
        : 0,
    [partyEntries, dateFrom]
  );

  const visible = useMemo(
    () =>
      partyEntries.filter((e) => {
        if (dateFrom && e.date < dateFrom) return false;
        if (dateTo && e.date > dateTo) return false;
        return true;
      }),
    [partyEntries, dateFrom, dateTo]
  );

  const closingBalance = visible.reduce(
    (s, e) => s + e.debitPaise - e.creditPaise,
    openingBalance
  );

  function handleExportCsv() {
    const rows = [
      ['', 'Opening balance', '', '', (openingBalance / 100).toFixed(2)],
      ...visible.map((e) => [
        e.date,
        e.label,
        (e.debitPaise / 100).toFixed(2),
        (e.creditPaise / 100).toFixed(2),
        '',
      ]),
      ['', 'Closing balance', '', '', (closingBalance / 100).toFixed(2)],
    ];
    const csv = serializeCsv(['date', 'description', 'debit', 'credit', 'balance'], rows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bikribill-${partyType}-statement.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-4">
      <Card className="no-print p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 lg:items-end">
          <div className="space-y-1">
            <Label>Type</Label>
            <select
              value={partyType}
              onChange={(e) => {
                const next = e.target.value as 'customer' | 'supplier';
                setPartyType(next);
                setPartyId((next === 'customer' ? customers : suppliers)[0]?.id ?? '');
              }}
              className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm"
            >
              <option value="customer">Customer</option>
              <option value="supplier">Supplier</option>
            </select>
          </div>
          <div className="space-y-1">
            <Label>{partyType === 'customer' ? 'Customer' : 'Supplier'}</Label>
            <select value={partyId} onChange={(e) => setPartyId(e.target.value)} className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm">
              {list.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
          <div className="space-y-1">
            <Label>From</Label>
            <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label>To</Label>
            <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => window.print()}>
              <Printer className="h-4 w-4" aria-hidden="true" />
              <span>Print</span>
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={handleExportCsv}>
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>CSV</span>
            </Button>
          </div>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <CardHeader>
          <CardTitle className="capitalize">{partyType} Statement</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Entry</TableHead>
                <TableHead className="text-right">Debit</TableHead>
                <TableHead className="text-right">Credit</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow>
                <TableCell>—</TableCell>
                <TableCell className="font-semibold">Opening balance</TableCell>
                <TableCell className="text-right tabular-nums">{openingBalance > 0 ? formatINR(openingBalance) : '—'}</TableCell>
                <TableCell className="text-right tabular-nums">{openingBalance < 0 ? formatINR(-openingBalance) : '—'}</TableCell>
              </TableRow>
              {visible.map((e, idx) => (
                <TableRow key={idx}>
                  <TableCell className="tabular-nums whitespace-nowrap">{formatDateIN(e.date)}</TableCell>
                  <TableCell>{e.label}</TableCell>
                  <TableCell className="text-right tabular-nums">{e.debitPaise > 0 ? formatINR(e.debitPaise) : '—'}</TableCell>
                  <TableCell className="text-right tabular-nums">{e.creditPaise > 0 ? formatINR(e.creditPaise) : '—'}</TableCell>
                </TableRow>
              ))}
              <TableRow>
                <TableCell>—</TableCell>
                <TableCell className="font-bold">Closing balance</TableCell>
                <TableCell className="text-right font-bold tabular-nums">{closingBalance >= 0 ? formatINR(closingBalance) : '—'}</TableCell>
                <TableCell className="text-right font-bold tabular-nums">{closingBalance < 0 ? formatINR(-closingBalance) : '—'}</TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
