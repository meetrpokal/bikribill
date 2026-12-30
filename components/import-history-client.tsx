'use client';

import { useState, useTransition } from 'react';
import { Download, RotateCcw } from 'lucide-react';
import { downloadBatchErrorCsvAction, reverseImportBatchAction } from '@/app/actions/imports';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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
import { cn } from '@/lib/utils';

interface BatchRow {
  id: string;
  platform_code: string;
  report_type: string;
  file_name: string;
  status: string;
  total_rows: number;
  inserted_rows: number;
  duplicate_rows: number;
  error_rows: number;
  manual_review_rows: number;
  skipped_rows: number;
  importedByName: string;
  created_at: string;
  reversal_reason: string | null;
  summary: Record<string, number>;
}

export function ImportHistoryClient({
  canReverse,
  batches,
}: {
  canReverse: boolean;
  batches: BatchRow[];
}) {
  const [reverseTarget, setReverseTarget] = useState<BatchRow | null>(null);
  const [reason, setReason] = useState('');
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  function downloadErrors(batch: BatchRow) {
    setFeedback(null);
    startTransition(async () => {
      const res = await downloadBatchErrorCsvAction(batch.id);
      if (!res.ok || !res.data) {
        setFeedback({ kind: 'err', text: res.error ?? 'No error rows found.' });
        return;
      }
      const blob = new Blob([res.data], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `batch-errors-${batch.file_name.replace(/\.[^.]+$/, '')}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    });
  }

  function confirmReverse() {
    if (!reverseTarget) return;
    if (!reason.trim()) {
      setFeedback({ kind: 'err', text: 'Please enter a reason for reversal.' });
      return;
    }
    setFeedback(null);
    startTransition(async () => {
      const res = await reverseImportBatchAction(reverseTarget.id, reason);
      setFeedback({ kind: res.ok ? 'ok' : 'err', text: res.message ?? res.error ?? '' });
      if (res.ok) {
        setReverseTarget(null);
        setReason('');
      }
    });
  }

  return (
    <div className="space-y-4">
      {feedback ? (
        <div role={feedback.kind === 'err' ? 'alert' : 'status'} className={cn('rounded-md border px-4 py-2.5 text-sm', feedback.kind === 'ok' ? 'border-status-paid-border bg-status-paid-bg text-status-paid' : 'border-status-unpaid-border bg-status-unpaid-bg text-status-unpaid')}>
          {feedback.text}
        </div>
      ) : null}

      <Card className="overflow-hidden">
        {batches.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-foreground text-base font-semibold">No import batches yet</p>
            <p className="text-muted-foreground mt-1 text-sm">Upload a Meesho report to see its history and audit counts here.</p>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>File</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Imported by</TableHead>
                <TableHead className="text-right">Rows (T/Ok/Skip/Fail)</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {batches.map((b) => (
                <TableRow key={b.id}>
                  <TableCell className="font-medium max-w-[200px] truncate">{b.file_name}</TableCell>
                  <TableCell className="capitalize whitespace-nowrap">{b.platform_code} {b.report_type}</TableCell>
                  <TableCell className="tabular-nums whitespace-nowrap">{formatDateIN(b.created_at.slice(0, 10))}</TableCell>
                  <TableCell className="whitespace-nowrap">{b.importedByName}</TableCell>
                  <TableCell className="text-right tabular-nums whitespace-nowrap text-xs">
                    {b.total_rows} / {b.inserted_rows} / {b.duplicate_rows + b.skipped_rows} / {b.error_rows + b.manual_review_rows}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <Badge variant={b.status === 'completed' ? 'paid' : b.status === 'reversed' || b.status === 'failed' ? 'unpaid' : 'part_paid'}>
                      {b.status.replace('_', ' ')}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    <div className="inline-flex gap-1.5">
                      {(b.error_rows > 0 || b.manual_review_rows > 0 || b.duplicate_rows > 0) ? (
                        <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => downloadErrors(b)}>
                          <Download className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Errors</span>
                        </Button>
                      ) : null}
                      {canReverse && b.status !== 'reversed' ? (
                        <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => { setReverseTarget(b); setReason(''); }}>
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Reverse</span>
                        </Button>
                      ) : null}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>

      <Dialog open={Boolean(reverseTarget)} onOpenChange={(open) => { if (!open) setReverseTarget(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reverse import batch?</DialogTitle>
            <DialogDescription>
              {reverseTarget ? (
                <>
                  File: <strong>{reverseTarget.file_name}</strong> ({reverseTarget.report_type}). Historical ledger and stock movement rows are never deleted — BikriBill creates compensating movements and marks imported records cancelled/reversed.
                  {reverseTarget.summary.stock_deducted_qty ? ` Expected stock restoration: +${reverseTarget.summary.stock_deducted_qty} sellable.` : ''}
                  {reverseTarget.summary.good_return_qty ? ` Good return reversal: -${reverseTarget.summary.good_return_qty} sellable.` : ''}
                  {reverseTarget.summary.damaged_return_qty ? ` Damaged return reversal: -${reverseTarget.summary.damaged_return_qty} damaged.` : ''}
                </>
              ) : null}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="rev-reason">Reason for reversal *</Label>
            <Input id="rev-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Uploaded wrong report file" />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={() => setReverseTarget(null)}>Cancel</Button>
            <Button type="button" disabled={pending || !reason.trim()} onClick={confirmReverse}>
              {pending ? 'Reversing…' : 'Confirm reversal'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
