'use client';

import { useState, useTransition } from 'react';
import { addExpenseAction, addExpenseCategoryAction } from '@/app/actions/payments';
import { Badge } from '@/components/ui/badge';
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
import { parseRupeesToPaise } from '@/lib/csv';
import { formatDateIN } from '@/lib/date';
import { formatINR } from '@/lib/money';
import { cn } from '@/lib/utils';

interface ExpensesClientProps {
  canAddCategory: boolean;
  categories: Array<{ id: string; name: string }>;
  accounts: Array<{ id: string; account_name: string }>;
  suppliers: Array<{ id: string; name: string }>;
  expenses: Array<{ id: string; expense_date: string; category_id: string; description: string; total_paise: number; status: string; payment_method: string | null }>;
  todayIso: string;
}

export function ExpensesClient({ canAddCategory, categories, accounts, suppliers, expenses, todayIso }: ExpensesClientProps) {
  const [newCat, setNewCat] = useState('');
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const catMap = new Map(categories.map((c) => [c.id, c.name]));

  return (
    <div className="space-y-5">
      {feedback ? (
        <div role={feedback.kind === 'err' ? 'alert' : 'status'} className={cn('rounded-md border px-4 py-2.5 text-sm', feedback.kind === 'ok' ? 'border-status-paid-border bg-status-paid-bg text-status-paid' : 'border-status-unpaid-border bg-status-unpaid-bg text-status-unpaid')}>
          {feedback.text}
        </div>
      ) : null}

      {canAddCategory ? (
        <Card>
          <CardContent className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center">
            <Input value={newCat} onChange={(e) => setNewCat(e.target.value)} placeholder="New category (e.g. Packaging, Rent, Ads)" className="max-w-xs" />
            <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => startTransition(async () => {
              const res = await addExpenseCategoryAction(newCat);
              setFeedback({ kind: res.ok ? 'ok' : 'err', text: res.message ?? res.error ?? '' });
              if (res.ok) setNewCat('');
            })}>Add category</Button>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader><CardTitle>Add expense</CardTitle></CardHeader>
        <CardContent>
          <form
            action={(fd) => {
              const taxable = parseRupeesToPaise(String(fd.get('amountRupees') ?? '0')) ?? 0;
              const gst = parseRupeesToPaise(String(fd.get('gstRupees') ?? '0')) ?? 0;
              fd.set('taxablePaise', String(taxable));
              fd.set('gstPaise', String(gst));
              startTransition(async () => {
                const res = await addExpenseAction(fd);
                setFeedback({ kind: res.ok ? 'ok' : 'err', text: res.message ?? res.error ?? '' });
              });
            }}
            className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
          >
            <div className="space-y-1">
              <Label>Category *</Label>
              <select name="categoryId" required className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm">
                <option value="">Select category</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div className="space-y-1">
              <Label>Date *</Label>
              <Input name="expenseDate" type="date" defaultValue={todayIso} required />
            </div>
            <div className="space-y-1">
              <Label>Amount ₹ *</Label>
              <Input name="amountRupees" placeholder="500.00" required />
            </div>
            <div className="space-y-1">
              <Label>GST ₹ (optional)</Label>
              <Input name="gstRupees" placeholder="0.00" defaultValue="0" />
            </div>
            <div className="space-y-1">
              <Label>Paid from account (optional)</Label>
              <select name="bankAccountId" className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm">
                <option value="">Unpaid / later</option>
                {accounts.map((a) => <option key={a.id} value={a.id}>{a.account_name}</option>)}
              </select>
            </div>
            <div className="space-y-1">
              <Label>Supplier (optional)</Label>
              <select name="supplierId" className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm">
                <option value="">None</option>
                {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label>Description *</Label>
              <Input name="description" required placeholder="Corrugated packing boxes" />
            </div>
            <div className="flex items-end">
              <Button type="submit" disabled={pending || categories.length === 0}>Save expense</Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card className="overflow-hidden">
        {expenses.length === 0 ? (
          <p className="text-muted-foreground p-8 text-center text-sm">No expenses recorded yet.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Description</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {expenses.map((e) => (
                <TableRow key={e.id}>
                  <TableCell className="tabular-nums whitespace-nowrap">{formatDateIN(e.expense_date)}</TableCell>
                  <TableCell className="whitespace-nowrap">{catMap.get(e.category_id) ?? '—'}</TableCell>
                  <TableCell>{e.description}</TableCell>
                  <TableCell className="text-right font-semibold tabular-nums whitespace-nowrap">{formatINR(e.total_paise)}</TableCell>
                  <TableCell><Badge variant={e.status === 'paid' ? 'paid' : 'part_paid'}>{e.status}</Badge></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </div>
  );
}
