'use client';

import { useMemo, useState, useTransition } from 'react';
import { Download, Link2, Plus, Search, Upload } from 'lucide-react';
import {
  confirmProductCsvImportAction,
  exportProductsCsvAction,
  linkPlatformListingAction,
  previewProductCsvAction,
  saveProductAction,
  toggleProductActiveAction,
  type CsvPreviewRow,
} from '@/app/actions/products';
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
import { COPY } from '@/lib/copy';
import { parseRupeesToPaise } from '@/lib/csv';
import { formatINR } from '@/lib/money';
import { cn } from '@/lib/utils';

export interface ProductTaxRate {
  id: string;
  label: string;
  rate_bps: number;
}

export interface ProductAccount {
  id: string;
  account_name: string;
  platform_code: string;
}

export interface ProductVariantRow {
  id: string;
  product_id: string;
  sku: string;
  variant_label: string | null;
  colour: string | null;
  size: string | null;
  capacity: string | null;
  barcode: string | null;
  purchase_price_paise: number;
  purchase_price_includes_gst: boolean;
  selling_price_paise: number;
  selling_price_includes_gst: boolean;
  low_stock_level: number;
  listings: Array<{ selling_account_id: string; platform_sku: string; listing_id: string | null }>;
}

export interface ProductRow {
  id: string;
  name: string;
  category: string | null;
  brand: string | null;
  hsn_code: string | null;
  unit: string;
  tax_rate_id: string | null;
  description: string | null;
  is_active: boolean;
  variants: ProductVariantRow[];
}

interface ProductsClientProps {
  canEdit: boolean;
  products: ProductRow[];
  taxRates: ProductTaxRate[];
  accounts: ProductAccount[];
}

interface DraftVariant {
  id?: string;
  sku: string;
  colour: string;
  size: string;
  capacity: string;
  barcode: string;
  purchaseRupees: string;
  purchaseIncludesGst: boolean;
  sellingRupees: string;
  sellingIncludesGst: boolean;
  lowStock: string;
}

const EMPTY_VARIANT: DraftVariant = {
  sku: '',
  colour: '',
  size: '',
  capacity: '',
  barcode: '',
  purchaseRupees: '0',
  purchaseIncludesGst: false,
  sellingRupees: '0',
  sellingIncludesGst: false,
  lowStock: '5',
};

const CSV_TEMPLATE =
  'name,sku,category,brand,hsn_code,unit,gst_percent,colour,size,capacity,barcode,purchase_price,purchase_includes_gst,selling_price,selling_includes_gst,low_stock_level\r\n' +
  'Steel Tumbler,TUMB-BLK-750,Drinkware,Kaveri,7323,PCS,18,Black,,750 ml,,250.00,no,499.00,no,5\r\n';

export function ProductsClient({ canEdit, products, taxRates, accounts }: ProductsClientProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [showForm, setShowForm] = useState(false);
  const [showCsv, setShowCsv] = useState(false);
  const [linkVariantId, setLinkVariantId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  // Product form state
  const [editId, setEditId] = useState<string | undefined>(undefined);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [brand, setBrand] = useState('');
  const [hsnCode, setHsnCode] = useState('');
  const [unit, setUnit] = useState('PCS');
  const [taxRateId, setTaxRateId] = useState('');
  const [variants, setVariants] = useState<DraftVariant[]>([{ ...EMPTY_VARIANT }]);

  // CSV state
  const [csvPreview, setCsvPreview] = useState<CsvPreviewRow[] | null>(null);

  const rateMap = new Map(taxRates.map((r) => [r.id, r]));
  const categories = useMemo(
    () =>
      Array.from(new Set(products.map((p) => p.category).filter((c): c is string => Boolean(c)))).sort(),
    [products]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.brand ?? '').toLowerCase().includes(q) ||
        p.variants.some((v) => v.sku.toLowerCase().includes(q))
      );
    });
  }, [products, search, categoryFilter]);

  function openNewProduct() {
    setEditId(undefined);
    setName('');
    setCategory('');
    setBrand('');
    setHsnCode('');
    setUnit('PCS');
    setTaxRateId('');
    setVariants([{ ...EMPTY_VARIANT }]);
    setShowForm(true);
    setShowCsv(false);
    setFeedback(null);
  }

  function openEditProduct(p: ProductRow) {
    setEditId(p.id);
    setName(p.name);
    setCategory(p.category ?? '');
    setBrand(p.brand ?? '');
    setHsnCode(p.hsn_code ?? '');
    setUnit(p.unit);
    setTaxRateId(p.tax_rate_id ?? '');
    setVariants(
      p.variants.length > 0
        ? p.variants.map((v) => ({
            id: v.id,
            sku: v.sku,
            colour: v.colour ?? '',
            size: v.size ?? '',
            capacity: v.capacity ?? '',
            barcode: v.barcode ?? '',
            purchaseRupees: (v.purchase_price_paise / 100).toFixed(2),
            purchaseIncludesGst: v.purchase_price_includes_gst,
            sellingRupees: (v.selling_price_paise / 100).toFixed(2),
            sellingIncludesGst: v.selling_price_includes_gst,
            lowStock: String(v.low_stock_level),
          }))
        : [{ ...EMPTY_VARIANT }]
    );
    setShowForm(true);
    setShowCsv(false);
    setFeedback(null);
  }

  function handleSaveProduct(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);

    const parsedVariants: Array<{
      id?: string;
      sku: string;
      colour: string;
      size: string;
      capacity: string;
      barcode: string;
      purchasePricePaise: number;
      purchasePriceIncludesGst: boolean;
      sellingPricePaise: number;
      sellingPriceIncludesGst: boolean;
      lowStockLevel: number;
    }> = [];
    for (const v of variants) {
      const pPaise = parseRupeesToPaise(v.purchaseRupees);
      const sPaise = parseRupeesToPaise(v.sellingRupees);
      if (pPaise === null || sPaise === null) {
        setFeedback({ kind: 'err', text: `Invalid price format for SKU "${v.sku}".` });
        return;
      }
      parsedVariants.push({
        id: v.id,
        sku: v.sku,
        colour: v.colour,
        size: v.size,
        capacity: v.capacity,
        barcode: v.barcode,
        purchasePricePaise: pPaise,
        purchasePriceIncludesGst: v.purchaseIncludesGst,
        sellingPricePaise: sPaise,
        sellingPriceIncludesGst: v.sellingIncludesGst,
        lowStockLevel: Number(v.lowStock || '0'),
      });
    }

    startTransition(async () => {
      const res = await saveProductAction({
        id: editId,
        name,
        category,
        brand,
        hsnCode,
        unit,
        taxRateId,
        variants: parsedVariants,
      });
      if (res.ok) {
        setFeedback({ kind: 'ok', text: res.message ?? 'Saved.' });
        setShowForm(false);
      } else {
        setFeedback({ kind: 'err', text: res.error ?? 'Could not save product.' });
      }
    });
  }

  function downloadFile(content: string, filename: string) {
    const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleExportCsv() {
    startTransition(async () => {
      const res = await exportProductsCsvAction();
      if (res.ok && res.data) {
        downloadFile(res.data, 'bikribill-products.csv');
      } else {
        setFeedback({ kind: 'err', text: res.error ?? 'Export failed.' });
      }
    });
  }

  async function handleCsvFile(file: File | undefined) {
    if (!file) return;
    const text = await file.text();
    startTransition(async () => {
      const res = await previewProductCsvAction(text);
      if (res.ok && res.data) {
        setCsvPreview(res.data);
        setFeedback(null);
      } else {
        setFeedback({ kind: 'err', text: res.error ?? 'Invalid CSV file.' });
      }
    });
  }

  function handleConfirmCsv() {
    if (!csvPreview) return;
    startTransition(async () => {
      const res = await confirmProductCsvImportAction(csvPreview);
      if (res.ok) {
        setFeedback({ kind: 'ok', text: res.message ?? 'Import finished.' });
        setCsvPreview(null);
        setShowCsv(false);
      } else {
        setFeedback({ kind: 'err', text: res.error ?? 'Import failed.' });
      }
    });
  }

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-col gap-2 sm:flex-row">
          <div className="relative flex-1 sm:max-w-xs">
            <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2" aria-hidden="true" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={COPY.catalog.products.searchPlaceholder}
              className="pl-8"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by category"
            className="border-input bg-card h-9 rounded-md border px-3 text-sm"
          >
            <option value="all">{COPY.catalog.products.allCategories}</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" onClick={handleExportCsv} disabled={pending}>
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>{COPY.catalog.products.exportCsvButton}</span>
          </Button>
          {canEdit ? (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setShowCsv((v) => !v);
                  setShowForm(false);
                  setCsvPreview(null);
                }}
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                <span>{COPY.catalog.products.importCsvButton}</span>
              </Button>
              <Button type="button" size="sm" onClick={openNewProduct}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>{COPY.catalog.products.addButton}</span>
              </Button>
            </>
          ) : null}
        </div>
      </div>

      {feedback ? (
        <div
          role={feedback.kind === 'err' ? 'alert' : 'status'}
          className={cn(
            'rounded-md border px-4 py-2.5 text-sm',
            feedback.kind === 'ok'
              ? 'border-status-paid-border bg-status-paid-bg text-status-paid'
              : 'border-status-unpaid-border bg-status-unpaid-bg text-status-unpaid'
          )}
        >
          {feedback.text}
        </div>
      ) : null}

      {/* CSV Import Panel */}
      {showCsv && canEdit ? (
        <Card>
          <CardHeader>
            <CardTitle>{COPY.catalog.products.importCsvButton}</CardTitle>
            <CardDescription>
              Up to 2,000 rows. Download the template first, upload your CSV to preview errors, then confirm.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <Button type="button" variant="outline" size="sm" onClick={() => downloadFile(CSV_TEMPLATE, 'bikribill-products-template.csv')}>
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>Download template</span>
              </Button>
              <Input
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => void handleCsvFile(e.target.files?.[0])}
                className="max-w-xs"
              />
            </div>

            {csvPreview ? (
              <div className="space-y-3">
                <p className="text-sm">
                  Ready: <strong>{csvPreview.filter((r) => r.status === 'ready').length}</strong> ·
                  Duplicates: <strong>{csvPreview.filter((r) => r.status === 'duplicate').length}</strong> ·
                  Errors: <strong>{csvPreview.filter((r) => r.status === 'error').length}</strong>
                </p>
                <div className="border-border max-h-72 overflow-auto rounded-md border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Row</TableHead>
                        <TableHead>SKU</TableHead>
                        <TableHead>Name</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Note</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {csvPreview.map((r) => (
                        <TableRow key={r.rowNumber}>
                          <TableCell>{r.rowNumber}</TableCell>
                          <TableCell className="font-mono text-xs">{r.sku}</TableCell>
                          <TableCell>{r.name}</TableCell>
                          <TableCell>
                            <Badge variant={r.status === 'ready' ? 'paid' : r.status === 'duplicate' ? 'part_paid' : 'unpaid'}>
                              {r.status}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs">{r.error ?? 'OK'}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
                <div className="flex gap-2">
                  <Button type="button" onClick={handleConfirmCsv} disabled={pending || !csvPreview.some((r) => r.status === 'ready')}>
                    Confirm import
                  </Button>
                  <Button type="button" variant="outline" onClick={() => setCsvPreview(null)}>
                    Clear preview
                  </Button>
                </div>
              </div>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      {/* Add/Edit Product Form */}
      {showForm && canEdit ? (
        <Card>
          <CardHeader>
            <CardTitle>{editId ? 'Edit product' : 'Add product'}</CardTitle>
            <CardDescription>{COPY.catalog.products.hsnNote}</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveProduct} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="pr-name">Product name</Label>
                  <Input id="pr-name" value={name} onChange={(e) => setName(e.target.value)} required placeholder="Steel Tumbler 750 ml" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="pr-cat">Category</Label>
                  <Input id="pr-cat" value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Drinkware" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="pr-brand">Brand</Label>
                  <Input id="pr-brand" value={brand} onChange={(e) => setBrand(e.target.value)} placeholder="Kaveri" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="pr-hsn">HSN code (4, 6 or 8 digits)</Label>
                  <Input id="pr-hsn" value={hsnCode} onChange={(e) => setHsnCode(e.target.value.replace(/\D/g, '').slice(0, 8))} placeholder="Select HSN" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="pr-unit">Unit</Label>
                  <Input id="pr-unit" value={unit} onChange={(e) => setUnit(e.target.value.toUpperCase())} placeholder="PCS" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="pr-gst">GST rate</Label>
                  <select
                    id="pr-gst"
                    value={taxRateId}
                    onChange={(e) => setTaxRateId(e.target.value)}
                    className="border-input bg-background flex h-9 w-full rounded-md border px-3 text-sm"
                  >
                    <option value="">Select GST rate</option>
                    {taxRates.map((tr) => (
                      <option key={tr.id} value={tr.id}>
                        {tr.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-3 border-t pt-4">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold">Variants</p>
                  <Button type="button" variant="outline" size="sm" onClick={() => setVariants((prev) => [...prev, { ...EMPTY_VARIANT }])}>
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Add variant</span>
                  </Button>
                </div>

                {variants.map((v, idx) => (
                  <div key={idx} className="border-border bg-page grid gap-2.5 rounded-md border p-3 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="space-y-1">
                      <Label>SKU *</Label>
                      <Input value={v.sku} required onChange={(e) => setVariants((prev) => prev.map((x, i) => (i === idx ? { ...x, sku: e.target.value.toUpperCase() } : x)))} placeholder="TUMB-BLK-750" className="bg-card font-mono text-xs" />
                    </div>
                    <div className="space-y-1">
                      <Label>Colour</Label>
                      <Input value={v.colour} onChange={(e) => setVariants((prev) => prev.map((x, i) => (i === idx ? { ...x, colour: e.target.value } : x)))} className="bg-card" />
                    </div>
                    <div className="space-y-1">
                      <Label>Size / Capacity</Label>
                      <Input value={v.capacity} onChange={(e) => setVariants((prev) => prev.map((x, i) => (i === idx ? { ...x, capacity: e.target.value } : x)))} placeholder="750 ml" className="bg-card" />
                    </div>
                    <div className="space-y-1">
                      <Label>Low-stock level</Label>
                      <Input value={v.lowStock} onChange={(e) => setVariants((prev) => prev.map((x, i) => (i === idx ? { ...x, lowStock: e.target.value } : x)))} className="bg-card" />
                    </div>
                    <div className="space-y-1">
                      <Label>Purchase ₹</Label>
                      <Input value={v.purchaseRupees} onChange={(e) => setVariants((prev) => prev.map((x, i) => (i === idx ? { ...x, purchaseRupees: e.target.value } : x)))} className="bg-card" />
                      <label className="text-muted-foreground flex items-center gap-1.5 text-xs">
                        <input type="checkbox" checked={v.purchaseIncludesGst} onChange={(e) => setVariants((prev) => prev.map((x, i) => (i === idx ? { ...x, purchaseIncludesGst: e.target.checked } : x)))} />
                        <span>Includes GST</span>
                      </label>
                    </div>
                    <div className="space-y-1">
                      <Label>Selling ₹</Label>
                      <Input value={v.sellingRupees} onChange={(e) => setVariants((prev) => prev.map((x, i) => (i === idx ? { ...x, sellingRupees: e.target.value } : x)))} className="bg-card" />
                      <label className="text-muted-foreground flex items-center gap-1.5 text-xs">
                        <input type="checkbox" checked={v.sellingIncludesGst} onChange={(e) => setVariants((prev) => prev.map((x, i) => (i === idx ? { ...x, sellingIncludesGst: e.target.checked } : x)))} />
                        <span>Includes GST</span>
                      </label>
                    </div>
                    <div className="space-y-1">
                      <Label>Barcode</Label>
                      <Input value={v.barcode} onChange={(e) => setVariants((prev) => prev.map((x, i) => (i === idx ? { ...x, barcode: e.target.value } : x)))} className="bg-card" />
                    </div>
                    {variants.length > 1 && !v.id ? (
                      <div className="flex items-end">
                        <Button type="button" variant="outline" size="sm" onClick={() => setVariants((prev) => prev.filter((_, i) => i !== idx))}>
                          Remove
                        </Button>
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>

              <div className="flex gap-2">
                <Button type="submit" disabled={pending}>Save product</Button>
                <Button type="button" variant="outline" onClick={() => setShowForm(false)}>Cancel</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {/* Link Platform SKU Form */}
      {linkVariantId && canEdit ? (
        <Card>
          <CardHeader>
            <CardTitle>Link marketplace SKU</CardTitle>
            <CardDescription>Connect this variant to your Amazon, Flipkart, or Meesho SKU.</CardDescription>
          </CardHeader>
          <CardContent>
            <form
              action={(fd) => {
                startTransition(async () => {
                  const res = await linkPlatformListingAction(fd);
                  setFeedback({ kind: res.ok ? 'ok' : 'err', text: res.message ?? res.error ?? '' });
                  if (res.ok) setLinkVariantId(null);
                });
              }}
              className="grid gap-3 sm:grid-cols-3"
            >
              <input type="hidden" name="variantId" value={linkVariantId} />
              <select name="sellingAccountId" required className="border-input bg-background h-9 rounded-md border px-3 text-sm">
                <option value="">Select account</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>{a.account_name} ({a.platform_code})</option>
                ))}
              </select>
              <Input name="platformSku" required placeholder="Platform SKU" />
              <Input name="listingId" placeholder="ASIN / FSN / Listing ID (optional)" />
              <div className="flex gap-2 sm:col-span-3">
                <Button type="submit" size="sm" disabled={pending}>Link SKU</Button>
                <Button type="button" variant="outline" size="sm" onClick={() => setLinkVariantId(null)}>Cancel</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {/* Products Table */}
      <Card className="overflow-hidden">
        {filtered.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-foreground text-base font-semibold">{COPY.catalog.products.emptyTitle}</p>
            <p className="text-muted-foreground mt-1 text-sm">{COPY.catalog.products.emptyBody}</p>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Product</TableHead>
                <TableHead>SKU(s)</TableHead>
                <TableHead>HSN / GST</TableHead>
                <TableHead className="text-right">Selling ₹</TableHead>
                <TableHead>Status</TableHead>
                {canEdit ? <TableHead className="text-right">Actions</TableHead> : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((p) => {
                const firstVar = p.variants[0];
                const rate = p.tax_rate_id ? rateMap.get(p.tax_rate_id) : null;
                return (
                  <TableRow key={p.id}>
                    <TableCell className="whitespace-nowrap">
                      <p className="font-semibold">{p.name}</p>
                      <p className="text-muted-foreground text-xs">{[p.category, p.brand].filter(Boolean).join(' · ') || '—'}</p>
                    </TableCell>
                    <TableCell className="font-mono text-xs whitespace-nowrap">
                      {p.variants.map((v) => v.sku).join(', ') || '—'}
                    </TableCell>
                    <TableCell className="text-xs whitespace-nowrap">
                      {p.hsn_code || '—'} · {rate ? rate.label : 'Not set'}
                    </TableCell>
                    <TableCell className="text-right font-semibold whitespace-nowrap tabular-nums">
                      {firstVar ? formatINR(firstVar.selling_price_paise) : '—'}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <Badge variant={p.is_active ? 'paid' : 'returned'}>
                        {p.is_active ? COPY.catalog.products.activeBadge : COPY.catalog.products.inactiveBadge}
                      </Badge>
                    </TableCell>
                    {canEdit ? (
                      <TableCell className="text-right whitespace-nowrap">
                        <div className="inline-flex gap-1.5">
                          {firstVar && accounts.length > 0 ? (
                            <Button type="button" variant="outline" size="sm" onClick={() => setLinkVariantId(firstVar.id)} title="Link marketplace SKU">
                              <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </Button>
                          ) : null}
                          <Button type="button" variant="outline" size="sm" onClick={() => openEditProduct(p)}>
                            {COPY.catalog.products.editButton}
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={pending}
                            onClick={() =>
                              startTransition(async () => {
                                const res = await toggleProductActiveAction(p.id, !p.is_active);
                                setFeedback({ kind: res.ok ? 'ok' : 'err', text: res.message ?? res.error ?? '' });
                              })
                            }
                          >
                            {p.is_active ? 'Deactivate' : 'Activate'}
                          </Button>
                        </div>
                      </TableCell>
                    ) : null}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </Card>
    </div>
  );
}
