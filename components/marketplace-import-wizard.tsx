'use client';

import { useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { Download, Upload } from 'lucide-react';
import {
  buildImportPreviewAction,
  confirmMarketplaceImportAction,
  parseAndStageUploadAction,
  type ParsedUploadData,
  type PreviewSummary,
} from '@/app/actions/imports';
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
import { CANONICAL_FIELDS, type ImportReportType } from '@/lib/marketplace-fields';
import { formatINR } from '@/lib/money';
import { cn } from '@/lib/utils';

interface MarketplaceImportWizardProps {
  sellingAccounts: Array<{ id: string; account_name: string }>;
  stockLocations: Array<{ id: string; name: string }>;
  gstRegs: Array<{ id: string; gstin: string | null; legal_name: string }>;
  variants: Array<{ id: string; sku: string; productName: string }>;
}

function downloadCsvFile(name: string, content: string) {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export function MarketplaceImportWizard({
  sellingAccounts,
  stockLocations,
  gstRegs,
  variants,
}: MarketplaceImportWizardProps) {
  const [step, setStep] = useState<'upload' | 'map' | 'preview' | 'done'>('upload');
  const [sellingAccountId, setSellingAccountId] = useState(sellingAccounts[0]?.id ?? '');
  const [stockLocationId, setStockLocationId] = useState(stockLocations[0]?.id ?? '');
  const [gstRegistrationId, setGstRegistrationId] = useState(gstRegs[0]?.id ?? '');
  const [requestedType, setRequestedType] = useState<'auto' | ImportReportType>('auto');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [staged, setStaged] = useState<ParsedUploadData | null>(null);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [saveMappingForFuture, setSaveMappingForFuture] = useState(true);
  const [manualSkuMap, setManualSkuMap] = useState<Record<string, string>>({});
  const [preview, setPreview] = useState<PreviewSummary | null>(null);
  const [result, setResult] = useState<Record<string, unknown> | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const idempKeyRef = useRef('');

  if (sellingAccounts.length === 0) {
    return (
      <Card>
        <CardContent className="p-6 text-sm">
          <p className="text-foreground font-semibold">Add a Meesho selling account first</p>
          <p className="text-muted-foreground mt-1">
            Go to <Link href="/app/settings" className="text-brand font-medium hover:underline">Settings</Link> and add a selling account under platform Meesho before importing reports.
          </p>
        </CardContent>
      </Card>
    );
  }

  function handleUpload() {
    if (!selectedFile) {
      setFeedback({ kind: 'err', text: 'Please select a CSV or XLSX file.' });
      return;
    }
    setFeedback(null);
    const fd = new FormData();
    fd.set('platformCode', 'meesho');
    fd.set('reportType', requestedType);
    fd.set('file', selectedFile);

    startTransition(async () => {
      const res = await parseAndStageUploadAction(fd);
      if (!res.ok || !res.data) {
        setFeedback({ kind: 'err', text: res.error ?? 'Could not parse file.' });
        return;
      }
      setStaged(res.data);
      setMapping(res.data.mapping);
      setManualSkuMap({});
      setPreview(null);
      idempKeyRef.current = crypto.randomUUID();
      setStep('map');
    });
  }

  function handleBuildPreview(nextSkuMap?: Record<string, string>) {
    if (!staged) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await buildImportPreviewAction({
        reportType: staged.reportType,
        sellingAccountId,
        headers: staged.headers,
        rows: staged.rows,
        mapping,
        manualSkuMap: nextSkuMap ?? manualSkuMap,
      });
      if (!res.ok || !res.data) {
        setFeedback({ kind: 'err', text: res.error ?? 'Could not build preview.' });
        return;
      }
      setPreview(res.data);
      setStep('preview');
    });
  }

  function handleConfirm() {
    if (!staged) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await confirmMarketplaceImportAction({
        reportType: staged.reportType,
        sellingAccountId,
        stockLocationId,
        gstRegistrationId: gstRegistrationId || undefined,
        fileName: staged.fileName,
        fileHash: staged.fileHash,
        headers: staged.headers,
        rows: staged.rows,
        mapping,
        manualSkuMap,
        saveMappingForFuture,
        idempotencyKey: idempKeyRef.current || crypto.randomUUID(),
      });
      if (!res.ok || !res.data) {
        setFeedback({ kind: 'err', text: res.error ?? 'Import failed.' });
        return;
      }
      setResult(res.data);
      setFeedback({ kind: 'ok', text: res.message ?? 'Import complete.' });
      setStep('done');
    });
  }

  const activeFields = staged ? CANONICAL_FIELDS[staged.reportType] : [];
  const missingReq = activeFields.filter((f) => f.required && !mapping[f.key]);
  const usedHeaders = new Set(Object.values(mapping).filter(Boolean));
  const unmappedHeaders = staged ? staged.headers.filter((h) => h.trim() && !usedHeaders.has(h)) : [];

  return (
    <div className="space-y-5">
      {/* Step indicator */}
      <div className="flex flex-wrap gap-2 text-xs font-medium">
        {(['upload', 'map', 'preview', 'done'] as const).map((s, idx) => (
          <Badge key={s} variant={step === s ? 'paid' : 'part_paid'}>
            {idx + 1}. {s === 'upload' ? 'Upload' : s === 'map' ? 'Column Mapping' : s === 'preview' ? 'Preview & Validate' : 'Results'}
          </Badge>
        ))}
      </div>

      {feedback ? (
        <div role={feedback.kind === 'err' ? 'alert' : 'status'} className={cn('rounded-md border px-4 py-2.5 text-sm', feedback.kind === 'ok' ? 'border-status-paid-border bg-status-paid-bg text-status-paid' : 'border-status-unpaid-border bg-status-unpaid-bg text-status-unpaid')}>
          {feedback.text}
        </div>
      ) : null}

      {step === 'upload' ? (
        <Card>
          <CardHeader>
            <CardTitle>Step 1: Select report file</CardTitle>
            <CardDescription>Supports CSV and XLSX files up to 10 MB (5,000 rows). Headers are auto-detected and always shown for confirmation.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1">
                <Label>Marketplace</Label>
                <Input value="Meesho" disabled />
              </div>
              <div className="space-y-1">
                <Label htmlFor="imp-type">Report type</Label>
                <select id="imp-type" value={requestedType} onChange={(e) => setRequestedType(e.target.value as 'auto' | ImportReportType)} className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm">
                  <option value="auto">Auto-detect from headers</option>
                  <option value="sales">Sales Report</option>
                  <option value="returns">Returns Report</option>
                  <option value="settlements">Payment / Settlement Report</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="imp-acct">Selling account</Label>
                <select id="imp-acct" value={sellingAccountId} onChange={(e) => setSellingAccountId(e.target.value)} className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm">
                  {sellingAccounts.map((a) => <option key={a.id} value={a.id}>{a.account_name}</option>)}
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="imp-loc">Stock location</Label>
                <select id="imp-loc" value={stockLocationId} onChange={(e) => setStockLocationId(e.target.value)} className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm">
                  {stockLocations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                </select>
              </div>
            </div>

            {gstRegs.length > 0 ? (
              <div className="max-w-sm space-y-1">
                <Label htmlFor="imp-gst">GST registration (for imported sales & credit notes)</Label>
                <select id="imp-gst" value={gstRegistrationId} onChange={(e) => setGstRegistrationId(e.target.value)} className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm">
                  {gstRegs.map((g) => <option key={g.id} value={g.id}>{g.gstin || g.legal_name}</option>)}
                </select>
              </div>
            ) : null}

            <div className="space-y-1">
              <Label htmlFor="imp-file">Report file (.csv or .xlsx)</Label>
              <Input
                id="imp-file"
                type="file"
                accept=".csv,.xlsx"
                onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
              />
            </div>

            <Button type="button" disabled={pending || !selectedFile} onClick={handleUpload}>
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span>{pending ? 'Parsing file…' : 'Parse & map columns'}</span>
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {step === 'map' && staged ? (
        <Card>
          <CardHeader>
            <CardTitle>Step 2: Confirm column mapping — {staged.fileName}</CardTitle>
            <CardDescription>
              Detected report type: <strong className="uppercase">{staged.reportType}</strong> · {staged.rows.length} data row(s)
              {staged.savedMapFound ? ' · Saved mapping applied' : ''}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {staged.alreadyImportedBatchId ? (
              <div className="border-status-part-paid-border bg-status-part-paid-bg text-status-part-paid rounded-md border px-4 py-2 text-sm">
                This exact file hash was already imported. Confirming will safely skip creating duplicates.
              </div>
            ) : null}

            {missingReq.length > 0 ? (
              <div className="border-status-unpaid-border bg-status-unpaid-bg text-status-unpaid rounded-md border px-4 py-2 text-sm">
                Missing required fields: {missingReq.map((f) => f.label).join(', ')}
              </div>
            ) : null}

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {activeFields.map((field) => (
                <div key={field.key} className="space-y-1">
                  <Label className="text-xs">
                    {field.label} {field.required ? <span className="text-status-unpaid">*</span> : null}
                  </Label>
                  <select
                    value={mapping[field.key] ?? ''}
                    onChange={(e) => setMapping((prev) => ({ ...prev, [field.key]: e.target.value }))}
                    className="border-input bg-background h-9 w-full rounded-md border px-2 text-sm"
                  >
                    <option value="">— Not mapped —</option>
                    {staged.headers.map((h) => <option key={h} value={h}>{h}</option>)}
                  </select>
                </div>
              ))}
            </div>

            {unmappedHeaders.length > 0 ? (
              <p className="text-muted-foreground text-xs">
                Unmapped source columns (ignored unless selected above): {unmappedHeaders.join(', ')}
              </p>
            ) : null}

            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={saveMappingForFuture} onChange={(e) => setSaveMappingForFuture(e.target.checked)} />
              <span>Save this mapping for future Meesho {staged.reportType} imports</span>
            </label>

            <div className="flex flex-wrap gap-2">
              <Button type="button" disabled={pending || missingReq.length > 0} onClick={() => handleBuildPreview()}>
                {pending ? 'Checking rows…' : 'Preview & validate'}
              </Button>
              <Button type="button" variant="outline" onClick={() => setStep('upload')}>Back</Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {step === 'preview' && staged && preview ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Card><CardContent className="p-4"><p className="text-muted-foreground text-xs">Total / Valid / Cancelled</p><p className="mt-1 text-lg font-bold tabular-nums">{preview.totalRows} / {preview.validRows} / {preview.cancelledRows}</p></CardContent></Card>
            <Card><CardContent className="p-4"><p className="text-muted-foreground text-xs">Duplicates / Invalid / Manual</p><p className="mt-1 text-lg font-bold tabular-nums">{preview.duplicateRows} / {preview.invalidRows} / {preview.manualReviewRows}</p></CardContent></Card>
            {staged.reportType !== 'settlements' ? (
              <Card><CardContent className="p-4"><p className="text-muted-foreground text-xs">Expected stock impact</p><p className="mt-1 text-sm font-semibold tabular-nums">Sellable {preview.expectedStockSellableDelta >= 0 ? '+' : ''}{preview.expectedStockSellableDelta} · Damaged +{preview.expectedStockDamagedDelta}</p></CardContent></Card>
            ) : (
              <Card><CardContent className="p-4"><p className="text-muted-foreground text-xs">Expected net payout</p><p className={cn('mt-1 text-lg font-bold tabular-nums', preview.expectedNetPayoutPaise < 0 && 'text-status-unpaid')}>{formatINR(preview.expectedNetPayoutPaise)}</p></CardContent></Card>
            )}
            <Card><CardContent className="p-4"><p className="text-muted-foreground text-xs">Existing matched</p><p className="mt-1 text-sm font-semibold tabular-nums">{staged.reportType === 'returns' ? `${preview.existingReturnsCount} return(s)` : `${preview.existingOrdersCount} order item(s)`}</p></CardContent></Card>
          </div>

          {preview.unmappedSkus.length > 0 ? (
            <Card>
              <CardHeader>
                <CardTitle>Map unknown SKUs</CardTitle>
                <CardDescription>Choose the matching BikriBill variant so these rows can be imported cleanly (or leave blank to send them to manual review).</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {preview.unmappedSkus.map((sku) => (
                  <div key={sku} className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <span className="text-sm font-semibold">{sku}</span>
                    <select
                      value={manualSkuMap[sku] ?? ''}
                      onChange={(e) => setManualSkuMap((prev) => ({ ...prev, [sku]: e.target.value }))}
                      className="border-input bg-background h-9 rounded-md border px-2 text-sm sm:w-72"
                    >
                      <option value="">— Send to manual review —</option>
                      {variants.map((v) => <option key={v.id} value={v.id}>{v.sku} — {v.productName}</option>)}
                    </select>
                  </div>
                ))}
                <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => handleBuildPreview(manualSkuMap)}>
                  Refresh preview with SKU mappings
                </Button>
              </CardContent>
            </Card>
          ) : null}

          <Card className="overflow-hidden">
            <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <CardTitle>Row preview</CardTitle>
              {preview.errorCsv ? (
                <Button type="button" size="sm" variant="outline" onClick={() => downloadCsvFile(`errors-${staged.fileName.replace(/\.[^.]+$/, '')}.csv`, preview.errorCsv)}>
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>Download error CSV</span>
                </Button>
              ) : null}
            </CardHeader>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Row</TableHead>
                  <TableHead>Reference</TableHead>
                  <TableHead>SKU / Order</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Note</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {preview.previewRows.slice(0, 100).map((r) => (
                  <TableRow key={String(r.rowNumber)}>
                    <TableCell className="tabular-nums">{String(r.rowNumber)}</TableCell>
                    <TableCell className="font-medium whitespace-nowrap">{String(r.subOrderId ?? r.returnId ?? r.settlementId ?? '—')}</TableCell>
                    <TableCell className="whitespace-nowrap">{String(r.sku ?? r.orderId ?? '—')}</TableCell>
                    <TableCell className="whitespace-nowrap">
                      <Badge variant={r.status === 'ready' ? 'paid' : r.status === 'error' ? 'unpaid' : 'part_paid'}>
                        {String(r.status).replace('_', ' ')}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground text-xs">{String(r.note ?? '')}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>

          <div className="flex flex-wrap gap-2">
            <Button type="button" disabled={pending} onClick={handleConfirm}>
              {pending ? 'Importing atomically…' : 'Confirm & run atomic import'}
            </Button>
            <Button type="button" variant="outline" disabled={pending} onClick={() => setStep('map')}>Back to mapping</Button>
          </div>
        </div>
      ) : null}

      {step === 'done' && result ? (
        <Card>
          <CardHeader>
            <CardTitle>Import complete</CardTitle>
            <CardDescription>Batch ID: {String(result.batch_id ?? '')}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-4 text-sm">
              <div className="border-border rounded-md border p-3"><p className="text-muted-foreground text-xs">Status</p><p className="font-semibold capitalize">{String(result.status ?? '')}</p></div>
              <div className="border-border rounded-md border p-3"><p className="text-muted-foreground text-xs">Inserted</p><p className="font-semibold tabular-nums">{String(result.inserted_rows ?? 0)}</p></div>
              <div className="border-border rounded-md border p-3"><p className="text-muted-foreground text-xs">Duplicates</p><p className="font-semibold tabular-nums">{String(result.duplicate_rows ?? 0)}</p></div>
              <div className="border-border rounded-md border p-3"><p className="text-muted-foreground text-xs">Errors / Manual</p><p className="font-semibold tabular-nums">{String(result.error_rows ?? 0)} / {String(result.manual_review_rows ?? 0)}</p></div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button asChild><Link href="/app/imports/history">View import history</Link></Button>
              <Button asChild variant="outline"><Link href="/app/imports/reconciliation">Settlement reconciliation</Link></Button>
              <Button asChild variant="outline"><Link href="/app/stock">Check stock</Link></Button>
              <Button type="button" variant="ghost" onClick={() => { setStep('upload'); setSelectedFile(null); setStaged(null); setPreview(null); setResult(null); }}>
                Import another file
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
