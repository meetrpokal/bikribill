'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { createDirectReturnAction, issueCreditNoteAction } from '@/app/actions/returns';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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
import { formatDateIN } from '@/lib/date';
import { formatINR } from '@/lib/money';
import { cn } from '@/lib/utils';

interface ReturnableInvoice {
  id: string;
  invoice_number: string;
  invoice_date: string;
  items: Array<{ id: string; product_name: string; quantity: number; returned_qty: number }>;
}

interface ReturnsClientProps {
  canCreateReturn: boolean;
  canIssueCreditNote: boolean;
  invoices: ReturnableInvoice[];
  returns: Array<{ id: string; invoice_number: string; return_date: string; return_type: string; status: string; credit_note_id: string | null }>;
  creditNotes: Array<{ id: string; credit_note_number: string; credit_note_date: string; invoice_number: string; total_paise: number; settlement_mode: string; prior_fy_warning: boolean }>;
  todayIso: string;
}

export function ReturnsClient({
  canCreateReturn,
  canIssueCreditNote,
  invoices,
  returns,
  creditNotes,
  todayIso,
}: ReturnsClientProps) {
  const [selectedInvId, setSelectedInvId] = useState(invoices[0]?.id ?? '');
  const [returnType, setReturnType] = useState<'customer_return' | 'rto'>('customer_return');
  const [returnDate, setReturnDate] = useState(todayIso);
  const [itemQty, setItemQty] = useState<Record<string, string>>({});
  const [itemCond, setItemCond] = useState<Record<string, 'good' | 'damaged'>>({});
  const [notes, setNotes] = useState('');
  const [settlementMode, setSettlementMode] = useState<'reduce_due' | 'refund' | 'customer_credit'>('reduce_due');
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'warn' | 'err'; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const selectedInv = invoices.find((i) => i.id === selectedInvId);

  function submitReturn() {
    if (!selectedInv) return;
    const items = selectedInv.items
      .map((it) => ({
        invoice_item_id: it.id,
        quantity: Number(itemQty[it.id] ?? '0'),
        condition: itemCond[it.id] ?? 'good',
      }))
      .filter((i) => i.quantity > 0);
    if (items.length === 0) {
      setFeedback({ kind: 'err', text: 'Enter return quantity for at least one item.' });
      return;
    }

    startTransition(async () => {
      const res = await createDirectReturnAction({
        invoiceId: selectedInv.id,
        returnType,
        returnDate,
        notes,
        items,
      });
      setFeedback({ kind: res.ok ? 'ok' : 'err', text: res.message ?? res.error ?? '' });
      if (res.ok) {
        setItemQty({});
        setNotes('');
      }
    });
  }

  return (
    <div className="space-y-5">
      {feedback ? (
        <div role={feedback.kind === 'err' ? 'alert' : 'status'} className={cn('rounded-md border px-4 py-2.5 text-sm', feedback.kind === 'ok' ? 'border-status-paid-border bg-status-paid-bg text-status-paid' : feedback.kind === 'warn' ? 'border-status-part-paid-border bg-status-part-paid-bg text-status-part-paid' : 'border-status-unpaid-border bg-status-unpaid-bg text-status-unpaid')}>
          {feedback.text}
        </div>
      ) : null}

      {canCreateReturn && invoices.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Record return from invoice</CardTitle>
            <CardDescription>Good items return to sellable stock. Damaged items go to damaged stock.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label>Invoice</Label>
                <select value={selectedInvId} onChange={(e) => { setSelectedInvId(e.target.value); setItemQty({}); }} className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm">
                  {invoices.map((i) => <option key={i.id} value={i.id}>{i.invoice_number} ({formatDateIN(i.invoice_date)})</option>)}
                </select>
              </div>
              <div className="space-y-1">
                <Label>Type</Label>
                <select value={returnType} onChange={(e) => setReturnType(e.target.value as 'customer_return' | 'rto')} className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm">
                  <option value="customer_return">Customer return</option>
                  <option value="rto">RTO (undelivered)</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label>Return date</Label>
                <Input type="date" value={returnDate} onChange={(e) => setReturnDate(e.target.value)} />
              </div>
            </div>

            {selectedInv ? (
              <div className="space-y-2 border-t pt-3">
                {selectedInv.items.map((it) => {
                  const maxQty = Math.max(0, it.quantity - it.returned_qty);
                  return (
                    <div key={it.id} className="border-border bg-page flex flex-col gap-2 rounded-md border p-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="text-sm">
                        <p className="font-medium">{it.product_name}</p>
                        <p className="text-muted-foreground text-xs">Sold {it.quantity} · Returned {it.returned_qty} · Available {maxQty}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Input type="number" step="0.001" min="0" max={String(maxQty)} disabled={maxQty === 0} placeholder="Qty" value={itemQty[it.id] ?? ''} onChange={(e) => setItemQty((p) => ({ ...p, [it.id]: e.target.value }))} className="bg-card w-24" />
                        <select value={itemCond[it.id] ?? 'good'} onChange={(e) => setItemCond((p) => ({ ...p, [it.id]: e.target.value as 'good' | 'damaged' }))} className="border-input bg-card h-9 rounded-md border px-2 text-sm">
                          <option value="good">Good</option>
                          <option value="damaged">Damaged</option>
                        </select>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : null}

            <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes (optional)" />
            <Button type="button" disabled={pending} onClick={submitReturn}>Save return</Button>
          </CardContent>
        </Card>
      ) : null}

      <Card className="overflow-hidden">
        <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <CardTitle>Returns</CardTitle>
          {canIssueCreditNote ? (
            <select value={settlementMode} onChange={(e) => setSettlementMode(e.target.value as 'reduce_due' | 'refund' | 'customer_credit')} className="border-input bg-background h-8 rounded-md border px-2 text-xs">
              <option value="reduce_due">Credit mode: Reduce due</option>
              <option value="refund">Credit mode: Refund</option>
              <option value="customer_credit">Credit mode: Customer credit</option>
            </select>
          ) : null}
        </CardHeader>
        {returns.length === 0 ? (
          <p className="text-muted-foreground px-6 pb-6 text-sm">No returns recorded yet.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Invoice</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {returns.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="tabular-nums whitespace-nowrap">{formatDateIN(r.return_date)}</TableCell>
                  <TableCell className="font-medium whitespace-nowrap">{r.invoice_number}</TableCell>
                  <TableCell className="whitespace-nowrap">{r.return_type === 'rto' ? 'RTO' : 'Customer return'}</TableCell>
                  <TableCell><Badge variant={r.credit_note_id ? 'paid' : 'part_paid'}>{r.credit_note_id ? 'Credited' : r.status}</Badge></TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    {!r.credit_note_id && canIssueCreditNote ? (
                      <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => startTransition(async () => {
                        const res = await issueCreditNoteAction({ returnId: r.id, creditNoteDate: todayIso, settlementMode });
                        if (!res.ok) {
                          setFeedback({ kind: 'err', text: res.error ?? 'Could not issue credit note.' });
                        } else if (res.data?.priorFyWarning) {
                          setFeedback({ kind: 'warn', text: `${res.message} Check the credit note time limit with your CA.` });
                        } else {
                          setFeedback({ kind: 'ok', text: res.message ?? 'Credit note issued.' });
                        }
                      })}>Issue credit note</Button>
                    ) : r.credit_note_id ? (
                      <Button asChild size="sm" variant="outline"><Link href={`/app/credit-notes/${r.credit_note_id}`}>View CN</Link></Button>
                    ) : null}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>

      <Card className="overflow-hidden">
        <CardHeader><CardTitle>Credit notes</CardTitle></CardHeader>
        {creditNotes.length === 0 ? (
          <p className="text-muted-foreground px-6 pb-6 text-sm">No credit notes issued yet.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Credit note no.</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Invoice</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead>Mode</TableHead>
                <TableHead className="text-right">Print</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {creditNotes.map((cn) => (
                <TableRow key={cn.id}>
                  <TableCell className="font-semibold whitespace-nowrap">
                    {cn.credit_note_number}
                    {cn.prior_fy_warning ? <span className="text-status-part-paid ml-2 text-xs">(Check CA time limit)</span> : null}
                  </TableCell>
                  <TableCell className="tabular-nums whitespace-nowrap">{formatDateIN(cn.credit_note_date)}</TableCell>
                  <TableCell className="whitespace-nowrap">{cn.invoice_number}</TableCell>
                  <TableCell className="text-right font-semibold tabular-nums whitespace-nowrap">{formatINR(cn.total_paise)}</TableCell>
                  <TableCell className="text-xs whitespace-nowrap capitalize">{cn.settlement_mode.replace('_', ' ')}</TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    <Button asChild size="sm" variant="outline"><Link href={`/app/credit-notes/${cn.id}`}>View / Print</Link></Button>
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
