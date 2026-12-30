'use client';

import { useRef, useState, useTransition } from 'react';
import {
  addMoneyAccountAction,
  cancelPaymentAction,
  createAccountTransferAction,
  recordPaymentAction,
} from '@/app/actions/payments';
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
import { parseRupeesToPaise } from '@/lib/csv';
import { formatDateIN } from '@/lib/date';
import { formatINR } from '@/lib/money';
import { cn } from '@/lib/utils';

interface PaymentsClientProps {
  canCancel: boolean;
  canAddAccount: boolean;
  accounts: Array<{ account_id: string; account_name: string; account_type: string; balance_paise: number; opening_balance_paise: number }>;
  payments: Array<{ id: string; payment_date: string; direction: string; payment_mode: string; reference_no: string | null; amount_paise: number; allocated_paise: number; status: string; cancel_reason: string | null }>;
  transfers: Array<{ id: string; transfer_date: string; from_name: string; to_name: string; amount_paise: number; status: string }>;
  openInvoices: Array<{ id: string; invoice_number: string; due_paise: number }>;
  openPurchases: Array<{ id: string; bill_number: string; due_paise: number }>;
  customers: Array<{ id: string; name: string }>;
  suppliers: Array<{ id: string; name: string }>;
  todayIso: string;
}

export function PaymentsClient({
  canCancel,
  canAddAccount,
  accounts,
  payments,
  transfers,
  openInvoices,
  openPurchases,
  customers,
  suppliers,
  todayIso,
}: PaymentsClientProps) {
  const [mode, setMode] = useState<'none' | 'in' | 'out' | 'transfer' | 'account'>('none');
  const [cancelId, setCancelId] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  // Payment state
  const [bankId, setBankId] = useState(accounts[0]?.account_id ?? '');
  const [partyId, setPartyId] = useState('');
  const [payDate, setPayDate] = useState(todayIso);
  const [payMethod, setPayMethod] = useState<'upi' | 'cash' | 'neft' | 'card' | 'cheque'>('upi');
  const [amountRupees, setAmountRupees] = useState('');
  const [refNo, setRefNo] = useState('');
  const [notes, setNotes] = useState('');
  const [allocMap, setAllocMap] = useState<Record<string, string>>({});
  const paymentKeyRef = useRef('');

  const totalBalance = accounts.reduce((s, a) => s + a.balance_paise, 0);

  function submitPayment(direction: 'in' | 'out') {
    const amountPaise = parseRupeesToPaise(amountRupees);
    if (!amountPaise || amountPaise <= 0) {
      setFeedback({ kind: 'err', text: 'Enter a valid amount greater than zero.' });
      return;
    }
    const allocations = Object.entries(allocMap)
      .map(([billId, val]) => ({
        invoiceId: direction === 'in' ? billId : undefined,
        purchaseId: direction === 'out' ? billId : undefined,
        amountPaise: parseRupeesToPaise(val) ?? 0,
      }))
      .filter((a) => a.amountPaise > 0);

    if (!paymentKeyRef.current) {
      paymentKeyRef.current = typeof crypto !== 'undefined' ? crypto.randomUUID() : `pay-${Date.now()}`;
    }

    startTransition(async () => {
      const res = await recordPaymentAction({
        direction,
        bankAccountId: bankId,
        partyType: direction === 'in' ? 'customer' : 'supplier',
        customerId: direction === 'in' ? partyId || undefined : undefined,
        supplierId: direction === 'out' ? partyId || undefined : undefined,
        paymentDate: payDate,
        paymentMode: payMethod,
        referenceNo: refNo,
        amountPaise,
        notes,
        idempotencyKey: paymentKeyRef.current,
        allocations,
      });
      setFeedback({ kind: res.ok ? 'ok' : 'err', text: res.message ?? res.error ?? '' });
      if (res.ok) {
        paymentKeyRef.current = '';
        setMode('none');
        setAmountRupees('');
        setRefNo('');
        setAllocMap({});
      }
    });
  }

  return (
    <div className="space-y-5">
      {/* Account Balances (calculated strictly from entries) */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-muted-foreground text-xs">Total money across accounts</p>
            <p className="text-foreground mt-1 text-xl font-bold tabular-nums">{formatINR(totalBalance)}</p>
          </CardContent>
        </Card>
        {accounts.map((a) => (
          <Card key={a.account_id}>
            <CardContent className="p-4">
              <p className="text-muted-foreground text-xs capitalize">{a.account_type} · {a.account_name}</p>
              <p className="text-foreground mt-1 text-lg font-bold tabular-nums">{formatINR(a.balance_paise)}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" onClick={() => setMode('in')}>Money received</Button>
        <Button type="button" size="sm" variant="outline" onClick={() => setMode('out')}>Money paid</Button>
        <Button type="button" size="sm" variant="outline" onClick={() => setMode('transfer')}>Transfer between accounts</Button>
        {canAddAccount ? <Button type="button" size="sm" variant="outline" onClick={() => setMode('account')}>Add account</Button> : null}
      </div>

      {feedback ? (
        <div role={feedback.kind === 'err' ? 'alert' : 'status'} className={cn('rounded-md border px-4 py-2.5 text-sm', feedback.kind === 'ok' ? 'border-status-paid-border bg-status-paid-bg text-status-paid' : 'border-status-unpaid-border bg-status-unpaid-bg text-status-unpaid')}>
          {feedback.text}
        </div>
      ) : null}

      {(mode === 'in' || mode === 'out') ? (
        <Card>
          <CardHeader>
            <CardTitle>{mode === 'in' ? 'Record money received' : 'Record money paid'}</CardTitle>
            <CardDescription>Extra unallocated money stays as an advance. Never enter full card numbers or PINs.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div className="space-y-1">
                <Label>Account</Label>
                <select value={bankId} onChange={(e) => setBankId(e.target.value)} className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm">
                  {accounts.map((a) => <option key={a.account_id} value={a.account_id}>{a.account_name}</option>)}
                </select>
              </div>
              <div className="space-y-1">
                <Label>{mode === 'in' ? 'Customer (optional)' : 'Supplier (optional)'}</Label>
                <select value={partyId} onChange={(e) => setPartyId(e.target.value)} className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm">
                  <option value="">Select</option>
                  {(mode === 'in' ? customers : suppliers).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
              <div className="space-y-1">
                <Label>Date</Label>
                <Input type="date" value={payDate} onChange={(e) => setPayDate(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label>Method</Label>
                <select value={payMethod} onChange={(e) => setPayMethod(e.target.value as 'upi' | 'cash' | 'neft' | 'card' | 'cheque')} className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm">
                  <option value="upi">UPI</option>
                  <option value="neft">Bank transfer</option>
                  <option value="cash">Cash</option>
                  <option value="card">Card</option>
                  <option value="cheque">Cheque</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label>Amount ₹ *</Label>
                <Input value={amountRupees} onChange={(e) => setAmountRupees(e.target.value)} placeholder="1000.00" />
              </div>
              <div className="space-y-1">
                <Label>Reference (optional)</Label>
                <Input value={refNo} onChange={(e) => setRefNo(e.target.value)} placeholder="UTR / cheque no." />
              </div>
            </div>

            <div className="space-y-2 border-t pt-3">
              <p className="text-sm font-semibold">Allocate to open bills (optional)</p>
              {(mode === 'in' ? openInvoices : openPurchases).map((b) => {
                const label = 'invoice_number' in b ? b.invoice_number : b.bill_number;
                return (
                  <div key={b.id} className="flex items-center justify-between gap-2 text-sm">
                    <span>{label} — due {formatINR(b.due_paise)}</span>
                    <Input className="w-32" placeholder="₹ amount" value={allocMap[b.id] ?? ''} onChange={(e) => setAllocMap((p) => ({ ...p, [b.id]: e.target.value }))} />
                  </div>
                );
              })}
            </div>

            <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes (optional)" />
            <div className="flex gap-2">
              <Button type="button" disabled={pending} onClick={() => submitPayment(mode)}>Save payment</Button>
              <Button type="button" variant="outline" onClick={() => setMode('none')}>Cancel</Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {mode === 'transfer' ? (
        <Card>
          <CardHeader>
            <CardTitle>Transfer between own accounts</CardTitle>
            <CardDescription>Transfers never count as income or expense.</CardDescription>
          </CardHeader>
          <CardContent>
            <form
              action={(fd) => {
                const amt = parseRupeesToPaise(String(fd.get('amountRupees') ?? ''));
                if (!amt || amt <= 0) { setFeedback({ kind: 'err', text: 'Enter valid transfer amount.' }); return; }
                fd.set('amountPaise', String(amt));
                startTransition(async () => {
                  const res = await createAccountTransferAction(fd);
                  setFeedback({ kind: res.ok ? 'ok' : 'err', text: res.message ?? res.error ?? '' });
                  if (res.ok) setMode('none');
                });
              }}
              className="grid gap-3 sm:grid-cols-2"
            >
              <select name="fromAccountId" required className="border-input bg-background h-9 rounded-md border px-3 text-sm">
                {accounts.map((a) => <option key={a.account_id} value={a.account_id}>From: {a.account_name}</option>)}
              </select>
              <select name="toAccountId" required className="border-input bg-background h-9 rounded-md border px-3 text-sm">
                {accounts.map((a) => <option key={a.account_id} value={a.account_id}>To: {a.account_name}</option>)}
              </select>
              <Input name="transferDate" type="date" defaultValue={todayIso} required />
              <Input name="amountRupees" placeholder="Amount ₹" required />
              <Input name="notes" placeholder="Notes (optional)" className="sm:col-span-2" />
              <div className="flex gap-2 sm:col-span-2">
                <Button type="submit" disabled={pending}>Save transfer</Button>
                <Button type="button" variant="outline" onClick={() => setMode('none')}>Cancel</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {mode === 'account' && canAddAccount ? (
        <Card>
          <CardHeader><CardTitle>Add bank / cash / wallet account</CardTitle></CardHeader>
          <CardContent>
            <form
              action={(fd) => {
                const paise = parseRupeesToPaise(String(fd.get('openingRupees') ?? '0')) ?? 0;
                fd.set('openingBalancePaise', String(paise));
                startTransition(async () => {
                  const res = await addMoneyAccountAction(fd);
                  setFeedback({ kind: res.ok ? 'ok' : 'err', text: res.message ?? res.error ?? '' });
                  if (res.ok) setMode('none');
                });
              }}
              className="grid gap-3 sm:grid-cols-2"
            >
              <Input name="accountName" required placeholder="Account name (e.g. Cash Box)" />
              <select name="accountType" className="border-input bg-background h-9 rounded-md border px-3 text-sm">
                <option value="bank">Bank</option>
                <option value="cash">Cash</option>
                <option value="upi">UPI</option>
                <option value="wallet">Wallet</option>
              </select>
              <Input name="openingRupees" placeholder="Opening balance ₹" defaultValue="0" />
              <Input name="bankName" placeholder="Bank name (optional)" />
              <div className="flex gap-2 sm:col-span-2">
                <Button type="submit" disabled={pending}>Save account</Button>
                <Button type="button" variant="outline" onClick={() => setMode('none')}>Cancel</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {cancelId ? (
        <Card>
          <CardContent className="space-y-3 p-4">
            <Label>Reason for cancelling payment</Label>
            <Input value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} />
            <div className="flex gap-2">
              <Button type="button" disabled={pending} onClick={() => startTransition(async () => {
                const res = await cancelPaymentAction(cancelId, cancelReason);
                setFeedback({ kind: res.ok ? 'ok' : 'err', text: res.message ?? res.error ?? '' });
                if (res.ok) { setCancelId(null); setCancelReason(''); }
              })}>Confirm cancel</Button>
              <Button type="button" variant="outline" onClick={() => setCancelId(null)}>Close</Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <Card className="overflow-hidden">
        <CardHeader><CardTitle>Payments</CardTitle></CardHeader>
        {payments.length === 0 ? (
          <p className="text-muted-foreground px-6 pb-6 text-sm">No payments recorded yet.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Method</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead className="text-right">Advance</TableHead>
                <TableHead>Status</TableHead>
                {canCancel ? <TableHead className="text-right">Action</TableHead> : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {payments.map((p) => {
                const advance = Math.max(0, p.amount_paise - p.allocated_paise);
                return (
                  <TableRow key={p.id}>
                    <TableCell className="tabular-nums whitespace-nowrap">{formatDateIN(p.payment_date)}</TableCell>
                    <TableCell className="whitespace-nowrap">{p.direction === 'in' ? 'Received' : 'Paid'}</TableCell>
                    <TableCell className="uppercase text-xs whitespace-nowrap">{p.payment_mode}</TableCell>
                    <TableCell className="text-right font-semibold tabular-nums whitespace-nowrap">{formatINR(p.amount_paise)}</TableCell>
                    <TableCell className="text-right tabular-nums whitespace-nowrap">{formatINR(advance)}</TableCell>
                    <TableCell><Badge variant={p.status === 'active' ? 'paid' : 'unpaid'}>{p.status}</Badge></TableCell>
                    {canCancel ? (
                      <TableCell className="text-right">
                        {p.status === 'active' ? (
                          <Button type="button" size="sm" variant="outline" onClick={() => setCancelId(p.id)}>Cancel</Button>
                        ) : null}
                      </TableCell>
                    ) : null}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </Card>

      {transfers.length > 0 ? (
        <Card className="overflow-hidden">
          <CardHeader><CardTitle>Account transfers</CardTitle></CardHeader>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>From</TableHead>
                <TableHead>To</TableHead>
                <TableHead className="text-right">Amount</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {transfers.map((t) => (
                <TableRow key={t.id}>
                  <TableCell className="tabular-nums">{formatDateIN(t.transfer_date)}</TableCell>
                  <TableCell>{t.from_name}</TableCell>
                  <TableCell>{t.to_name}</TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">{formatINR(t.amount_paise)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      ) : null}
    </div>
  );
}
