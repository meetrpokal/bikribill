'use client';

import { useMemo, useRef, useState, useTransition } from 'react';
import { Plus, Search, Trash2 } from 'lucide-react';
import {
  cancelPurchaseAction,
  createSupplierReturnAction,
  finalisePurchaseAction,
  saveDraftPurchaseAction,
} from '@/app/actions/purchases';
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

export interface PurchaseRow {
  id: string;
  supplier_id: string;
  bill_number: string;
  bill_date: string;
  financial_year: string;
  input_tax_credit: string;
  status: 'draft' | 'final' | 'cancelled';
  total_paise: number;
  paid_paise: number;
  returned_paise: number;
  due_paise: number;
  items: Array<{ id: string; variant_id: string | null; product_name: string; quantity: number }>;
}

interface PurchasesClientProps {
  canEdit: boolean;
  purchases: PurchaseRow[];
  suppliers: Array<{ id: string; name: string }>;
  locations: Array<{ id: string; name: string }>;
  gstRegs: Array<{ id: string; gstin: string | null; legal_name: string }>;
  variants: Array<{ id: string; sku: string; product_name: string; hsn_code: string | null; unit: string; tax_rate_id: string | null; purchase_price_paise: number; purchase_price_includes_gst: boolean }>;
  taxRates: Array<{ id: string; label: string }>;
  todayIso: string;
}

export function PurchasesClient({
  canEdit,
  purchases,
  suppliers,
  locations,
  gstRegs,
  variants,
  taxRates,
  todayIso,
}: PurchasesClientProps) {
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [cancelTarget, setCancelTarget] = useState<string | null>(null);
  const [returnTarget, setReturnTarget] = useState<PurchaseRow | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [returnReason, setReturnReason] = useState('');
  const [returnQtys, setReturnQtys] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const keyRef = useRef('');

  // Form state
  const [supplierId, setSupplierId] = useState(suppliers[0]?.id ?? '');
  const [billNumber, setBillNumber] = useState('');
  const [billDate, setBillDate] = useState(todayIso);
  const [gstRegId, setGstRegId] = useState(gstRegs[0]?.id ?? '');
  const [locationId, setLocationId] = useState(locations[0]?.id ?? '');
  const [itc, setItc] = useState<'yes' | 'no' | 'ask_ca'>('ask_ca');
  const [lines, setLines] = useState<Array<{ variantId: string; productName: string; hsnCode: string; unit: string; taxRateId: string; quantity: string; priceRupees: string; includesGst: boolean; discountPct: string }>>([
    { variantId: '', productName: '', hsnCode: '', unit: 'PCS', taxRateId: '', quantity: '1', priceRupees: '0.00', includesGst: false, discountPct: '0' },
  ]);

  const supMap = useMemo(() => new Map(suppliers.map((s) => [s.id, s.name])), [suppliers]);
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return purchases;
    return purchases.filter(
      (p) =>
        p.bill_number.toLowerCase().includes(q) ||
        (supMap.get(p.supplier_id) ?? '').toLowerCase().includes(q)
    );
  }, [purchases, search, supMap]);

  function paymentBadge(p: PurchaseRow) {
    if (p.status !== 'final') return null;
    if (p.due_paise === 0) return <Badge variant="paid">Paid</Badge>;
    if (p.paid_paise > 0 || p.returned_paise > 0) return <Badge variant="part_paid">Part paid</Badge>;
    return <Badge variant="unpaid">Unpaid</Badge>;
  }

  function handleSave(finaliseAfter: boolean) {
    setFeedback(null);
    const items: Array<{
      variantId?: string;
      productName: string;
      hsnCode: string;
      unit: string;
      taxRateId?: string;
      quantity: number;
      unitPricePaise: number;
      priceIncludesGst: boolean;
      discountBps: number;
    }> = [];
    for (const l of lines) {
      const pricePaise = parseRupeesToPaise(l.priceRupees);
      if (pricePaise === null) {
        setFeedback({ kind: 'err', text: 'Invalid item price.' });
        return;
      }
      items.push({
        variantId: l.variantId || undefined,
        productName: l.productName,
        hsnCode: l.hsnCode,
        unit: l.unit,
        taxRateId: l.taxRateId || undefined,
        quantity: Number(l.quantity || '0'),
        unitPricePaise: pricePaise,
        priceIncludesGst: l.includesGst,
        discountBps: Math.round(Number(l.discountPct || '0') * 100),
      });
    }

    if (finaliseAfter && !keyRef.current) {
      keyRef.current = typeof crypto !== 'undefined' ? crypto.randomUUID() : `pr-${Date.now()}`;
    }

    startTransition(async () => {
      const draftRes = await saveDraftPurchaseAction({
        supplierId,
        billNumber,
        billDate,
        gstRegistrationId: gstRegId || undefined,
        stockLocationId: locationId,
        inputTaxCredit: itc,
        items,
      });
      if (!draftRes.ok || !draftRes.data) {
        setFeedback({ kind: 'err', text: draftRes.error ?? 'Could not save purchase.' });
        return;
      }
      if (finaliseAfter) {
        const finRes = await finalisePurchaseAction(draftRes.data.id, keyRef.current);
        if (!finRes.ok) {
          setFeedback({ kind: 'err', text: finRes.error ?? 'Draft saved, but finalise failed.' });
          return;
        }
        keyRef.current = '';
        setFeedback({ kind: 'ok', text: finRes.message ?? 'Purchase finalised.' });
      } else {
        setFeedback({ kind: 'ok', text: 'Purchase draft saved.' });
      }
      setShowForm(false);
      setBillNumber('');
    });
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-xs">
          <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2" aria-hidden="true" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search bill no. or supplier" className="pl-8" />
        </div>
        {canEdit ? (
          <Button type="button" size="sm" onClick={() => setShowForm((v) => !v)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>New purchase bill</span>
          </Button>
        ) : null}
      </div>

      {feedback ? (
        <div role={feedback.kind === 'err' ? 'alert' : 'status'} className={cn('rounded-md border px-4 py-2.5 text-sm', feedback.kind === 'ok' ? 'border-status-paid-border bg-status-paid-bg text-status-paid' : 'border-status-unpaid-border bg-status-unpaid-bg text-status-unpaid')}>
          {feedback.text}
        </div>
      ) : null}

      {showForm && canEdit ? (
        <Card>
          <CardHeader>
            <CardTitle>New supplier purchase bill</CardTitle>
            <CardDescription>Finalising adds stock and computes GST on the server in one transaction.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div className="space-y-1">
                <Label>Supplier *</Label>
                <select value={supplierId} onChange={(e) => setSupplierId(e.target.value)} className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm">
                  <option value="">Select supplier</option>
                  {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
              <div className="space-y-1">
                <Label>Supplier bill number *</Label>
                <Input value={billNumber} onChange={(e) => setBillNumber(e.target.value)} placeholder="SUP-2026-01" />
              </div>
              <div className="space-y-1">
                <Label>Bill date</Label>
                <Input type="date" value={billDate} onChange={(e) => setBillDate(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label>Our GSTIN</Label>
                <select value={gstRegId} onChange={(e) => setGstRegId(e.target.value)} className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm">
                  {gstRegs.map((g) => <option key={g.id} value={g.id}>{g.gstin || g.legal_name}</option>)}
                </select>
              </div>
              <div className="space-y-1">
                <Label>Stock location</Label>
                <select value={locationId} onChange={(e) => setLocationId(e.target.value)} className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm">
                  {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                </select>
              </div>
              <div className="space-y-1">
                <Label>Input tax credit (ITC)</Label>
                <select value={itc} onChange={(e) => setItc(e.target.value as 'yes' | 'no' | 'ask_ca')} className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm">
                  <option value="yes">Yes</option>
                  <option value="no">No</option>
                  <option value="ask_ca">Ask CA</option>
                </select>
              </div>
            </div>

            <div className="space-y-2 border-t pt-3">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold">Items</p>
                <Button type="button" variant="outline" size="sm" onClick={() => setLines((p) => [...p, { variantId: '', productName: '', hsnCode: '', unit: 'PCS', taxRateId: '', quantity: '1', priceRupees: '0.00', includesGst: false, discountPct: '0' }])}>
                  Add item
                </Button>
              </div>
              {lines.map((l, idx) => (
                <div key={idx} className="border-border bg-page grid gap-2 rounded-md border p-3 sm:grid-cols-2 lg:grid-cols-5">
                  <div className="lg:col-span-2 space-y-1">
                    <select
                      value={l.variantId}
                      onChange={(e) => {
                        const v = variants.find((x) => x.id === e.target.value);
                        setLines((p) => p.map((x, i) => (i === idx && v ? { ...x, variantId: v.id, productName: v.product_name, hsnCode: v.hsn_code ?? '', unit: v.unit, taxRateId: v.tax_rate_id ?? '', priceRupees: (v.purchase_price_paise / 100).toFixed(2), includesGst: v.purchase_price_includes_gst } : x)));
                      }}
                      className="border-input bg-card h-9 w-full rounded-md border px-2 text-sm"
                    >
                      <option value="">Select variant</option>
                      {variants.map((v) => <option key={v.id} value={v.id}>{v.sku} — {v.product_name}</option>)}
                    </select>
                    <Input value={l.productName} onChange={(e) => setLines((p) => p.map((x, i) => (i === idx ? { ...x, productName: e.target.value } : x)))} placeholder="Item name" className="bg-card" />
                  </div>
                  <Input type="number" step="0.001" min="0.001" value={l.quantity} onChange={(e) => setLines((p) => p.map((x, i) => (i === idx ? { ...x, quantity: e.target.value } : x)))} placeholder="Qty" className="bg-card" />
                  <div className="space-y-1">
                    <Input value={l.priceRupees} onChange={(e) => setLines((p) => p.map((x, i) => (i === idx ? { ...x, priceRupees: e.target.value } : x)))} placeholder="Rate ₹" className="bg-card" />
                    <label className="text-muted-foreground flex items-center gap-1 text-xs">
                      <input type="checkbox" checked={l.includesGst} onChange={(e) => setLines((p) => p.map((x, i) => (i === idx ? { ...x, includesGst: e.target.checked } : x)))} />
                      <span>Incl. GST</span>
                    </label>
                  </div>
                  <div className="flex gap-1.5">
                    <select value={l.taxRateId} onChange={(e) => setLines((p) => p.map((x, i) => (i === idx ? { ...x, taxRateId: e.target.value } : x)))} className="border-input bg-card h-9 w-full rounded-md border px-2 text-sm">
                      <option value="">No GST</option>
                      {taxRates.map((tr) => <option key={tr.id} value={tr.id}>{tr.label}</option>)}
                    </select>
                    {lines.length > 1 ? (
                      <Button type="button" variant="outline" size="icon" onClick={() => setLines((p) => p.filter((_, i) => i !== idx))}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" disabled={pending} onClick={() => handleSave(false)}>Save draft</Button>
              <Button type="button" disabled={pending} onClick={() => handleSave(true)}>Finalise purchase</Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {cancelTarget ? (
        <Card>
          <CardContent className="space-y-3 p-4">
            <Label>Reason for cancelling purchase bill</Label>
            <Input value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} placeholder="Entered wrong bill" />
            <div className="flex gap-2">
              <Button type="button" disabled={pending} onClick={() => startTransition(async () => {
                const res = await cancelPurchaseAction(cancelTarget, cancelReason);
                setFeedback({ kind: res.ok ? 'ok' : 'err', text: res.message ?? res.error ?? '' });
                if (res.ok) { setCancelTarget(null); setCancelReason(''); }
              })}>Confirm cancel</Button>
              <Button type="button" variant="outline" onClick={() => setCancelTarget(null)}>Close</Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {returnTarget ? (
        <Card>
          <CardHeader>
            <CardTitle>Supplier return — {returnTarget.bill_number}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {returnTarget.items.map((it) => (
              <div key={it.id} className="flex items-center justify-between gap-3 text-sm">
                <span>{it.product_name} (bought {it.quantity})</span>
                <Input type="number" step="0.001" min="0" max={String(it.quantity)} value={returnQtys[it.id] ?? '0'} onChange={(e) => setReturnQtys((p) => ({ ...p, [it.id]: e.target.value }))} className="w-28" />
              </div>
            ))}
            <Input value={returnReason} onChange={(e) => setReturnReason(e.target.value)} placeholder="Return reason" />
            <div className="flex gap-2">
              <Button type="button" disabled={pending} onClick={() => startTransition(async () => {
                const res = await createSupplierReturnAction(
                  returnTarget.id,
                  todayIso,
                  returnReason,
                  returnTarget.items.map((it) => ({ purchase_item_id: it.id, quantity: Number(returnQtys[it.id] ?? '0') }))
                );
                setFeedback({ kind: res.ok ? 'ok' : 'err', text: res.message ?? res.error ?? '' });
                if (res.ok) { setReturnTarget(null); setReturnQtys({}); setReturnReason(''); }
              })}>Save return</Button>
              <Button type="button" variant="outline" onClick={() => setReturnTarget(null)}>Close</Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <Card className="overflow-hidden">
        {filtered.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-foreground text-base font-semibold">No purchase bills yet</p>
            <p className="text-muted-foreground mt-1 text-sm">Add a supplier purchase bill to increase stock and track payables.</p>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Bill no.</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Supplier</TableHead>
                <TableHead>ITC</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead className="text-right">Due</TableHead>
                <TableHead>Status</TableHead>
                {canEdit ? <TableHead className="text-right">Actions</TableHead> : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="font-semibold whitespace-nowrap">{p.bill_number}</TableCell>
                  <TableCell className="text-muted-foreground whitespace-nowrap tabular-nums">{formatDateIN(p.bill_date)}</TableCell>
                  <TableCell className="whitespace-nowrap">{supMap.get(p.supplier_id) ?? '—'}</TableCell>
                  <TableCell className="text-xs whitespace-nowrap capitalize">{p.input_tax_credit.replace('_', ' ')}</TableCell>
                  <TableCell className="text-right font-semibold tabular-nums whitespace-nowrap">{formatINR(p.total_paise)}</TableCell>
                  <TableCell className="text-right tabular-nums whitespace-nowrap">{formatINR(p.due_paise)}</TableCell>
                  <TableCell className="whitespace-nowrap">
                    {p.status === 'cancelled' ? <Badge variant="unpaid">Cancelled</Badge> : p.status === 'draft' ? <Badge variant="part_paid">Draft</Badge> : paymentBadge(p)}
                  </TableCell>
                  {canEdit ? (
                    <TableCell className="text-right whitespace-nowrap">
                      <div className="inline-flex gap-1.5">
                        {p.status === 'draft' ? (
                          <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => startTransition(async () => {
                            const res = await finalisePurchaseAction(p.id, `fin-${p.id}`);
                            setFeedback({ kind: res.ok ? 'ok' : 'err', text: res.message ?? res.error ?? '' });
                          })}>Finalise</Button>
                        ) : null}
                        {p.status === 'final' ? (
                          <>
                            <Button type="button" size="sm" variant="outline" onClick={() => setReturnTarget(p)}>Return</Button>
                            <Button type="button" size="sm" variant="outline" onClick={() => setCancelTarget(p.id)}>Cancel</Button>
                          </>
                        ) : null}
                      </div>
                    </TableCell>
                  ) : null}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </div>
  );
}
