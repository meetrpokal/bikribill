'use client';

import { useMemo, useState, useTransition } from 'react';
import { Plus, Search } from 'lucide-react';
import { savePartyAction, togglePartyActiveAction } from '@/app/actions/parties';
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

export interface PartyRow {
  id: string;
  name: string | null;
  phone: string | null;
  email: string | null;
  address_line1: string | null;
  address_line2: string | null;
  city: string | null;
  state_code: string | null;
  pincode: string | null;
  gstin: string | null;
  is_active: boolean;
}

interface PartiesClientProps {
  kind: 'customer' | 'supplier';
  canEdit: boolean;
  rows: PartyRow[];
  states: Array<{ code: string; name: string }>;
}

export function PartiesClient({ kind, canEdit, rows, states }: PartiesClientProps) {
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<PartyRow | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'warn' | 'err'; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const copy = kind === 'customer' ? COPY.catalog.customers : COPY.catalog.suppliers;
  const stateMap = new Map(states.map((s) => [s.code, s.name]));

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        (r.name ?? '').toLowerCase().includes(q) ||
        (r.phone ?? '').toLowerCase().includes(q) ||
        (r.gstin ?? '').toLowerCase().includes(q)
    );
  }, [rows, search]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-xs">
          <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2" aria-hidden="true" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={copy.searchPlaceholder}
            className="pl-8"
          />
        </div>
        {canEdit ? (
          <Button
            type="button"
            size="sm"
            onClick={() => {
              setEditing(null);
              setShowForm(true);
              setFeedback(null);
            }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{copy.addButton}</span>
          </Button>
        ) : null}
      </div>

      {feedback ? (
        <div
          role={feedback.kind === 'err' ? 'alert' : 'status'}
          className={cn(
            'rounded-md border px-4 py-2.5 text-sm',
            feedback.kind === 'ok'
              ? 'border-status-paid-border bg-status-paid-bg text-status-paid'
              : feedback.kind === 'warn'
                ? 'border-status-part-paid-border bg-status-part-paid-bg text-status-part-paid'
                : 'border-status-unpaid-border bg-status-unpaid-bg text-status-unpaid'
          )}
        >
          {feedback.text}
        </div>
      ) : null}

      {showForm && canEdit ? (
        <Card>
          <CardHeader>
            <CardTitle>{editing ? `Edit ${kind}` : copy.addButton}</CardTitle>
            <CardDescription>{COPY.onboarding.fields.gstinFormatNote}</CardDescription>
          </CardHeader>
          <CardContent>
            <form
              key={editing?.id ?? 'new'}
              action={(fd) => {
                startTransition(async () => {
                  const res = await savePartyAction(kind, fd);
                  if (!res.ok) {
                    setFeedback({ kind: 'err', text: res.error ?? 'Save failed.' });
                    return;
                  }
                  setFeedback({
                    kind: res.warning ? 'warn' : 'ok',
                    text: res.warning ?? res.message ?? 'Saved.',
                  });
                  setShowForm(false);
                  setEditing(null);
                });
              }}
              className="grid gap-3 sm:grid-cols-2"
            >
              {editing ? <input type="hidden" name="id" value={editing.id} /> : null}
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="pt-name">Name *</Label>
                <Input id="pt-name" name="name" required defaultValue={editing?.name ?? ''} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pt-phone">Phone</Label>
                <Input id="pt-phone" name="phone" defaultValue={editing?.phone ?? ''} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pt-email">Email</Label>
                <Input id="pt-email" name="email" type="email" defaultValue={editing?.email ?? ''} />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="pt-addr1">Address line 1</Label>
                <Input id="pt-addr1" name="addressLine1" defaultValue={editing?.address_line1 ?? ''} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pt-city">City</Label>
                <Input id="pt-city" name="city" defaultValue={editing?.city ?? ''} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pt-pin">Pincode</Label>
                <Input id="pt-pin" name="pincode" maxLength={6} defaultValue={editing?.pincode ?? ''} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pt-state">State</Label>
                <select id="pt-state" name="stateCode" defaultValue={editing?.state_code ?? '24'} className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm">
                  <option value="">Select state</option>
                  {states.map((s) => (
                    <option key={s.code} value={s.code}>{s.code} — {s.name}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pt-gstin">GSTIN (optional)</Label>
                <Input id="pt-gstin" name="gstin" maxLength={15} defaultValue={editing?.gstin ?? ''} className="font-mono uppercase" />
              </div>
              <div className="flex gap-2 sm:col-span-2">
                <Button type="submit" disabled={pending}>Save</Button>
                <Button type="button" variant="outline" onClick={() => setShowForm(false)}>Cancel</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <Card className="overflow-hidden">
        {filtered.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-foreground text-base font-semibold">{copy.emptyTitle}</p>
            <p className="text-muted-foreground mt-1 text-sm">{copy.emptyBody}</p>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Phone</TableHead>
                <TableHead>State</TableHead>
                <TableHead>GSTIN</TableHead>
                <TableHead>Status</TableHead>
                {canEdit ? <TableHead className="text-right">Actions</TableHead> : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="font-medium whitespace-nowrap">{r.name ?? '—'}</TableCell>
                  <TableCell className="whitespace-nowrap tabular-nums">{r.phone ?? '—'}</TableCell>
                  <TableCell className="whitespace-nowrap">
                    {r.state_code ? `${r.state_code} — ${stateMap.get(r.state_code) ?? ''}` : '—'}
                  </TableCell>
                  <TableCell className="font-mono text-xs whitespace-nowrap">{r.gstin ?? '—'}</TableCell>
                  <TableCell className="whitespace-nowrap">
                    <Badge variant={r.is_active ? 'paid' : 'returned'}>
                      {r.is_active ? 'Active' : 'Inactive'}
                    </Badge>
                  </TableCell>
                  {canEdit ? (
                    <TableCell className="text-right whitespace-nowrap">
                      <div className="inline-flex gap-1.5">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setEditing(r);
                            setShowForm(true);
                          }}
                        >
                          Edit
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={pending}
                          onClick={() =>
                            startTransition(async () => {
                              const res = await togglePartyActiveAction(kind, r.id, !r.is_active);
                              setFeedback({ kind: res.ok ? 'ok' : 'err', text: res.message ?? res.error ?? '' });
                            })
                          }
                        >
                          {r.is_active ? 'Deactivate' : 'Activate'}
                        </Button>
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
