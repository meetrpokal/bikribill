'use client';

import { useMemo, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Trash2, UserPlus } from 'lucide-react';
import { finaliseInvoiceAction, saveDraftInvoiceAction } from '@/app/actions/invoices';
import { savePartyAction } from '@/app/actions/parties';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { COPY } from '@/lib/copy';
import { parseRupeesToPaise } from '@/lib/csv';
import { calculateDirectInvoiceTotals, formatINR } from '@/lib/money';

export interface InvoiceGstOption {
  id: string;
  gstin: string | null;
  legal_name: string;
  state_code: string;
  is_default: boolean;
}

export interface InvoiceCustomerOption {
  id: string;
  name: string | null;
  state_code: string | null;
  gstin: string | null;
}

export interface InvoiceLocationOption {
  id: string;
  name: string;
}

export interface InvoiceVariantOption {
  id: string;
  sku: string;
  product_name: string;
  variant_label: string | null;
  hsn_code: string | null;
  unit: string;
  tax_rate_id: string | null;
  selling_price_paise: number;
  selling_price_includes_gst: boolean;
}

export interface InvoiceTaxRateOption {
  id: string;
  label: string;
  rate_bps: number;
  effective_from: string;
  effective_to: string | null;
}

interface LineDraft {
  variantId: string;
  productName: string;
  variantLabel: string;
  hsnCode: string;
  unit: string;
  taxRateId: string;
  quantity: string;
  priceRupees: string;
  priceIncludesGst: boolean;
  discountPercent: string;
}

export interface InitialDraftData {
  id: string;
  gstRegistrationId: string;
  customerId: string;
  walkInName: string;
  walkInPhone: string;
  invoiceDate: string;
  placeOfSupplyStateCode: string;
  stockLocationId: string;
  notes: string;
  items: LineDraft[];
}

interface DirectInvoiceFormProps {
  gstRegs: InvoiceGstOption[];
  initialCustomers: InvoiceCustomerOption[];
  states: Array<{ code: string; name: string }>;
  locations: InvoiceLocationOption[];
  variants: InvoiceVariantOption[];
  taxRates: InvoiceTaxRateOption[];
  initialDraft?: InitialDraftData;
  todayIso: string;
}

const EMPTY_LINE: LineDraft = {
  variantId: '',
  productName: '',
  variantLabel: '',
  hsnCode: '',
  unit: 'PCS',
  taxRateId: '',
  quantity: '1',
  priceRupees: '0.00',
  priceIncludesGst: false,
  discountPercent: '0',
};

export function DirectInvoiceForm({
  gstRegs,
  initialCustomers,
  states,
  locations,
  variants,
  taxRates,
  initialDraft,
  todayIso,
}: DirectInvoiceFormProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [customers, setCustomers] = useState(initialCustomers);
  const [showNewCustomer, setShowNewCustomer] = useState(false);

  const defaultGst = gstRegs.find((g) => g.is_default) ?? gstRegs[0];
  const [draftId, setDraftId] = useState<string | undefined>(initialDraft?.id);
  const [gstRegId, setGstRegId] = useState(initialDraft?.gstRegistrationId || defaultGst?.id || '');
  const [customerId, setCustomerId] = useState(initialDraft?.customerId || '');
  const [walkInName, setWalkInName] = useState(initialDraft?.walkInName || '');
  const [walkInPhone, setWalkInPhone] = useState(initialDraft?.walkInPhone || '');
  const [invoiceDate, setInvoiceDate] = useState(initialDraft?.invoiceDate || todayIso);
  const [posStateCode, setPosStateCode] = useState(
    initialDraft?.placeOfSupplyStateCode || defaultGst?.state_code || '24'
  );
  const [locationId, setLocationId] = useState(initialDraft?.stockLocationId || locations[0]?.id || '');
  const [notes, setNotes] = useState(initialDraft?.notes || '');
  const [lines, setLines] = useState<LineDraft[]>(
    initialDraft && initialDraft.items.length > 0 ? initialDraft.items : [{ ...EMPTY_LINE }]
  );

  const finaliseKeyRef = useRef('');

  const selectedGst = gstRegs.find((g) => g.id === gstRegId) ?? defaultGst;
  const hasGstin = Boolean(selectedGst?.gstin && selectedGst.gstin.trim());
  const isSameState = selectedGst ? selectedGst.state_code === posStateCode : true;
  const taxRateMap = useMemo(() => new Map(taxRates.map((tr) => [tr.id, tr])), [taxRates]);

  const validTaxRatesForDate = useMemo(
    () =>
      taxRates.filter(
        (tr) =>
          tr.effective_from <= invoiceDate &&
          (tr.effective_to === null || tr.effective_to >= invoiceDate)
      ),
    [taxRates, invoiceDate]
  );

  // Live preview computed with exact integer-paise math (authoritative calc still runs in Postgres on Finalise!).
  const previewTotals = useMemo(() => {
    const inputs = lines.map((l) => {
      const qtyMilli = Math.max(0, Math.round(Number(l.quantity || '0') * 1000));
      const pricePaise = parseRupeesToPaise(l.priceRupees) ?? 0;
      const rate = l.taxRateId ? (taxRateMap.get(l.taxRateId)?.rate_bps ?? 0) : 0;
      const discBps = Math.max(0, Math.min(10000, Math.round(Number(l.discountPercent || '0') * 100)));
      return {
        quantityMilli: qtyMilli,
        unitPricePaise: pricePaise,
        taxRateBps: rate,
        priceIncludesGst: l.priceIncludesGst,
        discountBps: discBps,
        isSameState,
        hasGstin,
      };
    });
    return calculateDirectInvoiceTotals(inputs);
  }, [lines, taxRateMap, isSameState, hasGstin]);

  function handleSelectVariant(idx: number, variantId: string) {
    const v = variants.find((x) => x.id === variantId);
    if (!v) {
      setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, variantId: '' } : l)));
      return;
    }
    setLines((prev) =>
      prev.map((l, i) =>
        i === idx
          ? {
              ...l,
              variantId: v.id,
              productName: v.product_name,
              variantLabel: v.variant_label ?? '',
              hsnCode: v.hsn_code ?? '',
              unit: v.unit,
              taxRateId: v.tax_rate_id ?? '',
              priceRupees: (v.selling_price_paise / 100).toFixed(2),
              priceIncludesGst: v.selling_price_includes_gst,
            }
          : l
      )
    );
  }

  function handleSelectCustomer(newId: string) {
    setCustomerId(newId);
    const c = customers.find((x) => x.id === newId);
    if (c?.state_code) {
      setPosStateCode(c.state_code);
    }
  }

  function buildPayload() {
    const items = [];
    for (const l of lines) {
      const pricePaise = parseRupeesToPaise(l.priceRupees);
      if (pricePaise === null) {
        return { error: `Invalid price for "${l.productName || 'item'}".` };
      }
      items.push({
        variantId: l.variantId || undefined,
        productName: l.productName,
        variantLabel: l.variantLabel,
        hsnCode: l.hsnCode,
        unit: l.unit,
        taxRateId: l.taxRateId || undefined,
        quantity: Number(l.quantity || '0'),
        unitPricePaise: pricePaise,
        priceIncludesGst: l.priceIncludesGst,
        discountBps: Math.max(0, Math.min(10000, Math.round(Number(l.discountPercent || '0') * 100))),
      });
    }
    return {
      payload: {
        id: draftId,
        gstRegistrationId: gstRegId || undefined,
        customerId: customerId || null,
        walkInName,
        walkInPhone,
        invoiceDate,
        placeOfSupplyStateCode: posStateCode,
        stockLocationId: locationId,
        notes,
        items,
      },
    };
  }

  function handleSaveDraft() {
    setFeedback(null);
    const built = buildPayload();
    if ('error' in built && built.error) {
      setFeedback({ kind: 'err', text: built.error });
      return;
    }
    startTransition(async () => {
      const res = await saveDraftInvoiceAction(built.payload!);
      if (!res.ok || !res.data) {
        setFeedback({ kind: 'err', text: res.error ?? 'Could not save draft.' });
        return;
      }
      setDraftId(res.data.id);
      setFeedback({ kind: 'ok', text: 'Draft saved.' });
      router.replace(`/app/invoices/${res.data.id}`);
    });
  }

  function handleFinalise() {
    setFeedback(null);
    const built = buildPayload();
    if ('error' in built && built.error) {
      setFeedback({ kind: 'err', text: built.error });
      return;
    }
    if (!finaliseKeyRef.current) {
      finaliseKeyRef.current =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `fin-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    }
    startTransition(async () => {
      const draftRes = await saveDraftInvoiceAction(built.payload!);
      if (!draftRes.ok || !draftRes.data) {
        setFeedback({ kind: 'err', text: draftRes.error ?? 'Could not save draft before finalising.' });
        return;
      }
      setDraftId(draftRes.data.id);
      const finRes = await finaliseInvoiceAction(draftRes.data.id, finaliseKeyRef.current);
      if (!finRes.ok || !finRes.data) {
        setFeedback({ kind: 'err', text: finRes.error ?? 'Could not finalise invoice.' });
        return;
      }
      router.push(`/app/invoices/${finRes.data.id}`);
      router.refresh();
    });
  }

  return (
    <div className="space-y-5">
      {!hasGstin ? (
        <div className="border-status-part-paid-border bg-status-part-paid-bg text-status-part-paid rounded-md border px-4 py-2.5 text-sm">
          {COPY.catalog.directInvoices.noGstinNote}
        </div>
      ) : null}

      {feedback ? (
        <div
          role={feedback.kind === 'err' ? 'alert' : 'status'}
          className={
            feedback.kind === 'ok'
              ? 'border-status-paid-border bg-status-paid-bg text-status-paid rounded-md border px-4 py-2.5 text-sm'
              : 'border-status-unpaid-border bg-status-unpaid-bg text-status-unpaid rounded-md border px-4 py-2.5 text-sm'
          }
        >
          {feedback.text}
        </div>
      ) : null}

      {/* Header fields */}
      <Card>
        <CardHeader>
          <CardTitle>{previewTotals.documentTitle}</CardTitle>
          <CardDescription>
            Totals shown are a live preview. Final totals, tax, invoice number and stock are calculated safely on the server when you click Finalise.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="inv-gst">Seller GSTIN / Registration</Label>
            <select id="inv-gst" value={gstRegId} onChange={(e) => setGstRegId(e.target.value)} className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm">
              {gstRegs.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.gstin ? `${g.gstin} (${g.state_code})` : `No GSTIN — ${g.legal_name} (${g.state_code})`}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="inv-date">Invoice date</Label>
            <Input id="inv-date" type="date" value={invoiceDate} onChange={(e) => setInvoiceDate(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="inv-loc">Stock location</Label>
            <select id="inv-loc" value={locationId} onChange={(e) => setLocationId(e.target.value)} className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm">
              {locations.map((l) => (
                <option key={l.id} value={l.id}>{l.name}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="inv-cust">Customer</Label>
              <button
                type="button"
                onClick={() => setShowNewCustomer((v) => !v)}
                className="text-brand inline-flex items-center gap-1 text-xs font-medium hover:underline"
              >
                <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add customer</span>
              </button>
            </div>
            <select id="inv-cust" value={customerId} onChange={(e) => handleSelectCustomer(e.target.value)} className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm">
              <option value="">{COPY.catalog.directInvoices.walkInCustomer}</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>{c.name ?? 'Unnamed customer'}{c.gstin ? ` (${c.gstin})` : ''}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="inv-pos">Place of supply</Label>
            <select id="inv-pos" value={posStateCode} onChange={(e) => setPosStateCode(e.target.value)} className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm">
              {states.map((s) => (
                <option key={s.code} value={s.code}>{s.code} — {s.name}</option>
              ))}
            </select>
          </div>
          {!customerId ? (
            <div className="space-y-1.5">
              <Label htmlFor="inv-walkin">Walk-in buyer name</Label>
              <Input id="inv-walkin" value={walkInName} onChange={(e) => setWalkInName(e.target.value)} placeholder="Walk-in Customer" />
            </div>
          ) : null}
          {!customerId ? (
            <div className="space-y-1.5">
              <Label htmlFor="inv-walkin-ph">Walk-in phone (optional)</Label>
              <Input id="inv-walkin-ph" value={walkInPhone} onChange={(e) => setWalkInPhone(e.target.value)} />
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* Inline Add Customer */}
      {showNewCustomer ? (
        <Card>
          <CardHeader>
            <CardTitle>Quick add customer</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              action={(fd) => {
                startTransition(async () => {
                  const res = await savePartyAction('customer', fd);
                  if (!res.ok || !res.created) {
                    setFeedback({ kind: 'err', text: res.error ?? 'Could not add customer.' });
                    return;
                  }
                  setCustomers((prev) => [res.created!, ...prev]);
                  setCustomerId(res.created.id);
                  if (res.created.state_code) setPosStateCode(res.created.state_code);
                  setShowNewCustomer(false);
                  setFeedback({ kind: 'ok', text: res.warning ?? 'Customer added and selected.' });
                });
              }}
              className="grid gap-3 sm:grid-cols-3"
            >
              <Input name="name" required placeholder="Customer name" />
              <Input name="phone" placeholder="Phone (optional)" />
              <select name="stateCode" defaultValue={posStateCode} className="border-input bg-background h-9 rounded-md border px-3 text-sm">
                {states.map((s) => (
                  <option key={s.code} value={s.code}>{s.code} — {s.name}</option>
                ))}
              </select>
              <Input name="gstin" maxLength={15} placeholder="GSTIN (optional)" className="font-mono uppercase" />
              <div className="flex gap-2 sm:col-span-2">
                <Button type="submit" size="sm" disabled={pending}>Save customer</Button>
                <Button type="button" variant="outline" size="sm" onClick={() => setShowNewCustomer(false)}>Cancel</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {/* Line items */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <CardTitle>Items</CardTitle>
          <Button type="button" variant="outline" size="sm" onClick={() => setLines((prev) => [...prev, { ...EMPTY_LINE }])}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Add item</span>
          </Button>
        </CardHeader>
        <CardContent className="space-y-3">
          {lines.map((line, idx) => (
            <div key={idx} className="border-border bg-page grid gap-2.5 rounded-md border p-3 sm:grid-cols-2 lg:grid-cols-6">
              <div className="space-y-1 lg:col-span-2">
                <Label>Pick product variant</Label>
                <select
                  value={line.variantId}
                  onChange={(e) => handleSelectVariant(idx, e.target.value)}
                  className="border-input bg-card h-9 w-full rounded-md border px-3 text-sm"
                >
                  <option value="">Custom item / select variant</option>
                  {variants.map((v) => (
                    <option key={v.id} value={v.id}>{v.sku} — {v.product_name}</option>
                  ))}
                </select>
                <Input
                  value={line.productName}
                  onChange={(e) => setLines((prev) => prev.map((x, i) => (i === idx ? { ...x, productName: e.target.value } : x)))}
                  placeholder="Item name"
                  required
                  className="bg-card mt-1.5"
                />
              </div>
              <div className="space-y-1">
                <Label>Qty</Label>
                <Input
                  type="number"
                  step="0.001"
                  min="0.001"
                  value={line.quantity}
                  onChange={(e) => setLines((prev) => prev.map((x, i) => (i === idx ? { ...x, quantity: e.target.value } : x)))}
                  className="bg-card"
                />
              </div>
              <div className="space-y-1">
                <Label>Rate ₹</Label>
                <Input
                  value={line.priceRupees}
                  onChange={(e) => setLines((prev) => prev.map((x, i) => (i === idx ? { ...x, priceRupees: e.target.value } : x)))}
                  className="bg-card"
                />
                <label className="text-muted-foreground flex items-center gap-1 text-xs">
                  <input
                    type="checkbox"
                    checked={line.priceIncludesGst}
                    onChange={(e) => setLines((prev) => prev.map((x, i) => (i === idx ? { ...x, priceIncludesGst: e.target.checked } : x)))}
                  />
                  <span>Incl. GST</span>
                </label>
              </div>
              <div className="space-y-1">
                <Label>Disc %</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  max="100"
                  value={line.discountPercent}
                  onChange={(e) => setLines((prev) => prev.map((x, i) => (i === idx ? { ...x, discountPercent: e.target.value } : x)))}
                  className="bg-card"
                />
              </div>
              <div className="space-y-1">
                <Label>GST rate</Label>
                <div className="flex gap-1.5">
                  <select
                    disabled={!hasGstin}
                    value={line.taxRateId}
                    onChange={(e) => setLines((prev) => prev.map((x, i) => (i === idx ? { ...x, taxRateId: e.target.value } : x)))}
                    className="border-input bg-card h-9 w-full rounded-md border px-2 text-sm disabled:opacity-60"
                  >
                    <option value="">{hasGstin ? 'Select' : '0%'}</option>
                    {validTaxRatesForDate.map((tr) => (
                      <option key={tr.id} value={tr.id}>{tr.label}</option>
                    ))}
                  </select>
                  {lines.length > 1 ? (
                    <Button type="button" variant="outline" size="icon" onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))} aria-label="Remove item">
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  ) : null}
                </div>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Notes + Summary */}
      <div className="grid gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardContent className="space-y-1.5 p-5">
            <Label htmlFor="inv-notes">Notes (optional)</Label>
            <Input id="inv-notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Delivery or packing notes" />
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardContent className="space-y-1.5 p-5 text-sm tabular-nums">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Discount</span>
              <span>{formatINR(previewTotals.discountPaise)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Taxable value</span>
              <span>{formatINR(previewTotals.taxablePaise)}</span>
            </div>
            {hasGstin && isSameState ? (
              <>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">CGST</span>
                  <span>{formatINR(previewTotals.cgstPaise)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">SGST</span>
                  <span>{formatINR(previewTotals.sgstPaise)}</span>
                </div>
              </>
            ) : null}
            {hasGstin && !isSameState ? (
              <div className="flex justify-between">
                <span className="text-muted-foreground">IGST</span>
                <span>{formatINR(previewTotals.igstPaise)}</span>
              </div>
            ) : null}
            <div className="flex justify-between">
              <span className="text-muted-foreground">Round off</span>
              <span>{formatINR(previewTotals.roundOffPaise)}</span>
            </div>
            <div className="border-border flex justify-between border-t pt-2 text-base font-bold">
              <span>Total</span>
              <span>{formatINR(previewTotals.grandTotalPaise)}</span>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" disabled={pending} onClick={handleSaveDraft}>
          {COPY.catalog.directInvoices.saveDraftButton}
        </Button>
        <Button type="button" disabled={pending} onClick={handleFinalise}>
          {COPY.catalog.directInvoices.finaliseButton}
        </Button>
      </div>
    </div>
  );
}
