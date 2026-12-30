'use client';

import { useMemo, useState, useTransition } from 'react';
import { recordStockAction, transferStockAction } from '@/app/actions/stock';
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
import { cn } from '@/lib/utils';

export interface StockVariantOption {
  id: string;
  sku: string;
  product_name: string;
  low_stock_level: number;
}

export interface StockLocationOption {
  id: string;
  name: string;
}

export interface StockBalanceRow {
  variant_id: string;
  location_id: string;
  sellable_qty: number;
  damaged_qty: number;
  total_qty: number;
}

export interface StockMovementRow {
  id: string;
  variant_id: string;
  location_id: string;
  movement_type: string;
  condition: string;
  quantity: number;
  notes: string | null;
  occurred_at: string;
}

interface StockClientProps {
  canEdit: boolean;
  variants: StockVariantOption[];
  locations: StockLocationOption[];
  balances: StockBalanceRow[];
  movements: StockMovementRow[];
}

export function StockClient({ canEdit, variants, locations, balances, movements }: StockClientProps) {
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [locationFilter, setLocationFilter] = useState('all');
  const [mode, setMode] = useState<'none' | 'opening' | 'add' | 'reduce' | 'mark_damaged' | 'transfer'>('none');
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const varMap = useMemo(() => new Map(variants.map((v) => [v.id, v])), [variants]);
  const locMap = new Map(locations.map((l) => [l.id, l]));

  const filteredBalances = useMemo(() => {
    return balances.filter((b) => {
      if (locationFilter !== 'all' && b.location_id !== locationFilter) return false;
      const v = varMap.get(b.variant_id);
      if (lowStockOnly && v && b.sellable_qty > v.low_stock_level) return false;
      return true;
    });
  }, [balances, locationFilter, lowStockOnly, varMap]);

  return (
    <div className="space-y-5">
      {canEdit ? (
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" variant={mode === 'opening' ? 'default' : 'outline'} onClick={() => setMode('opening')}>
            {COPY.catalog.stock.openingButton}
          </Button>
          <Button type="button" size="sm" variant={mode === 'add' ? 'default' : 'outline'} onClick={() => setMode('add')}>
            {COPY.catalog.stock.addButton}
          </Button>
          <Button type="button" size="sm" variant={mode === 'reduce' ? 'default' : 'outline'} onClick={() => setMode('reduce')}>
            {COPY.catalog.stock.reduceButton}
          </Button>
          <Button type="button" size="sm" variant={mode === 'transfer' ? 'default' : 'outline'} onClick={() => setMode('transfer')}>
            {COPY.catalog.stock.transferButton}
          </Button>
          <Button type="button" size="sm" variant={mode === 'mark_damaged' ? 'default' : 'outline'} onClick={() => setMode('mark_damaged')}>
            {COPY.catalog.stock.damagedButton}
          </Button>
        </div>
      ) : null}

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

      {mode !== 'none' && mode !== 'transfer' && canEdit ? (
        <Card>
          <CardHeader>
            <CardTitle className="capitalize">{mode.replace('_', ' ')}</CardTitle>
            <CardDescription>Stock movements are append-only and never overwritten.</CardDescription>
          </CardHeader>
          <CardContent>
            <form
              action={(fd) => {
                startTransition(async () => {
                  const res = await recordStockAction(fd);
                  setFeedback({ kind: res.ok ? 'ok' : 'err', text: res.message ?? res.error ?? '' });
                  if (res.ok) setMode('none');
                });
              }}
              className="grid gap-3 sm:grid-cols-2"
            >
              <input type="hidden" name="action" value={mode} />
              <div className="space-y-1.5">
                <Label htmlFor="sk-var">Variant</Label>
                <select id="sk-var" name="variantId" required className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm">
                  <option value="">Select variant</option>
                  {variants.map((v) => (
                    <option key={v.id} value={v.id}>{v.sku} — {v.product_name}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sk-loc">Location</Label>
                <select id="sk-loc" name="locationId" required className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm">
                  {locations.map((l) => (
                    <option key={l.id} value={l.id}>{l.name}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sk-qty">Quantity</Label>
                <Input id="sk-qty" name="quantity" type="number" step="0.001" min="0.001" required />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sk-note">{mode === 'reduce' ? 'Reason (required)' : 'Note (optional)'}</Label>
                <Input id="sk-note" name="notes" required={mode === 'reduce'} placeholder="Reason / reference" />
              </div>
              <div className="flex gap-2 sm:col-span-2">
                <Button type="submit" disabled={pending}>Save movement</Button>
                <Button type="button" variant="outline" onClick={() => setMode('none')}>Cancel</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {mode === 'transfer' && canEdit ? (
        <Card>
          <CardHeader>
            <CardTitle>{COPY.catalog.stock.transferButton}</CardTitle>
            <CardDescription>Saves both out and in movements in one transaction.</CardDescription>
          </CardHeader>
          <CardContent>
            <form
              action={(fd) => {
                startTransition(async () => {
                  const res = await transferStockAction(fd);
                  setFeedback({ kind: res.ok ? 'ok' : 'err', text: res.message ?? res.error ?? '' });
                  if (res.ok) setMode('none');
                });
              }}
              className="grid gap-3 sm:grid-cols-2"
            >
              <div className="space-y-1.5">
                <Label htmlFor="tr-var">Variant</Label>
                <select id="tr-var" name="variantId" required className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm">
                  <option value="">Select variant</option>
                  {variants.map((v) => (
                    <option key={v.id} value={v.id}>{v.sku} — {v.product_name}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="tr-qty">Quantity</Label>
                <Input id="tr-qty" name="quantity" type="number" step="0.001" min="0.001" required />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="tr-from">From location</Label>
                <select id="tr-from" name="fromLocationId" required className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm">
                  {locations.map((l) => (
                    <option key={l.id} value={l.id}>{l.name}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="tr-to">To location</Label>
                <select id="tr-to" name="toLocationId" required className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm">
                  {locations.map((l) => (
                    <option key={l.id} value={l.id}>{l.name}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="tr-note">Note (optional)</Label>
                <Input id="tr-note" name="notes" />
              </div>
              <div className="flex gap-2 sm:col-span-2">
                <Button type="submit" disabled={pending}>Transfer stock</Button>
                <Button type="button" variant="outline" onClick={() => setMode('none')}>Cancel</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <select
          value={locationFilter}
          onChange={(e) => setLocationFilter(e.target.value)}
          className="border-input bg-card h-9 rounded-md border px-3 text-sm"
        >
          <option value="all">{COPY.catalog.stock.allLocations}</option>
          {locations.map((l) => (
            <option key={l.id} value={l.id}>{l.name}</option>
          ))}
        </select>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={lowStockOnly} onChange={(e) => setLowStockOnly(e.target.checked)} />
          <span>{COPY.catalog.stock.lowStockOnly}</span>
        </label>
      </div>

      {/* Balances Table */}
      <Card className="overflow-hidden">
        {filteredBalances.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-foreground text-base font-semibold">{COPY.catalog.stock.emptyTitle}</p>
            <p className="text-muted-foreground mt-1 text-sm">{COPY.catalog.stock.emptyBody}</p>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Variant</TableHead>
                <TableHead>Location</TableHead>
                <TableHead className="text-right">Sellable</TableHead>
                <TableHead className="text-right">Damaged</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredBalances.map((b) => {
                const v = varMap.get(b.variant_id);
                const loc = locMap.get(b.location_id);
                const isLow = v ? b.sellable_qty <= v.low_stock_level : false;
                return (
                  <TableRow key={`${b.variant_id}-${b.location_id}`}>
                    <TableCell className="whitespace-nowrap">
                      <p className="font-mono text-xs font-semibold">{v?.sku ?? '—'}</p>
                      <p className="text-muted-foreground text-xs">{v?.product_name ?? ''}</p>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">{loc?.name ?? '—'}</TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">{b.sellable_qty}</TableCell>
                    <TableCell className="text-right tabular-nums">{b.damaged_qty}</TableCell>
                    <TableCell className="whitespace-nowrap">
                      <Badge variant={isLow ? 'unpaid' : 'paid'}>
                        {isLow ? 'Low stock' : 'In stock'}
                      </Badge>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </Card>

      {/* Movement History */}
      <Card className="overflow-hidden">
        <CardHeader>
          <CardTitle>{COPY.catalog.stock.historyTitle}</CardTitle>
        </CardHeader>
        {movements.length === 0 ? (
          <p className="text-muted-foreground px-6 pb-6 text-sm">No movements recorded yet.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Type</TableHead>
                <TableHead>Variant</TableHead>
                <TableHead>Location</TableHead>
                <TableHead>Condition</TableHead>
                <TableHead className="text-right">Qty</TableHead>
                <TableHead>Note</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {movements.map((m) => (
                <TableRow key={m.id}>
                  <TableCell className="text-xs whitespace-nowrap capitalize">{m.movement_type.replace('_', ' ')}</TableCell>
                  <TableCell className="font-mono text-xs whitespace-nowrap">{varMap.get(m.variant_id)?.sku ?? '—'}</TableCell>
                  <TableCell className="text-xs whitespace-nowrap">{locMap.get(m.location_id)?.name ?? '—'}</TableCell>
                  <TableCell className="text-xs whitespace-nowrap capitalize">{m.condition}</TableCell>
                  <TableCell className={cn('text-right font-mono text-xs font-semibold tabular-nums', m.quantity < 0 ? 'text-status-unpaid' : 'text-status-paid')}>
                    {m.quantity > 0 ? `+${m.quantity}` : m.quantity}
                  </TableCell>
                  <TableCell className="text-muted-foreground text-xs">{m.notes ?? '—'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </div>
  );
}
