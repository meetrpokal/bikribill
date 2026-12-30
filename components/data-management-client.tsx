'use client';

import { useState, useTransition } from 'react';
import { Download } from 'lucide-react';
import {
  exportBusinessDataAction,
  submitAccountDeletionRequestAction,
} from '@/app/actions/data-requests';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatDateIN } from '@/lib/date';
import { cn } from '@/lib/utils';

interface DataRequestRow {
  id: string;
  request_type: string;
  status: string;
  reason: string | null;
  created_at: string;
}

export function DataManagementClient({
  isOwner,
  requests,
}: {
  isOwner: boolean;
  requests: DataRequestRow[];
}) {
  const [reason, setReason] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  function handleExport() {
    setFeedback(null);
    startTransition(async () => {
      const res = await exportBusinessDataAction();
      if (!res.ok || !res.content || !res.fileName) {
        setFeedback({ kind: 'err', text: res.error ?? 'Export failed.' });
        return;
      }
      const blob = new Blob([res.content], { type: 'application/json;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = res.fileName;
      a.click();
      URL.revokeObjectURL(url);
      setFeedback({ kind: 'ok', text: 'Business data archive exported successfully.' });
    });
  }

  function handleDeletionRequest() {
    setFeedback(null);
    startTransition(async () => {
      const res = await submitAccountDeletionRequestAction(reason, confirmed);
      if (!res.ok) {
        setFeedback({ kind: 'err', text: res.error ?? 'Could not submit request.' });
        return;
      }
      setFeedback({ kind: 'ok', text: res.message ?? 'Deletion request submitted.' });
      setReason('');
      setConfirmed(false);
    });
  }

  return (
    <div className="space-y-5">
      {feedback ? (
        <div role={feedback.kind === 'err' ? 'alert' : 'status'} className={cn('rounded-md border px-4 py-2.5 text-sm', feedback.kind === 'ok' ? 'border-status-paid-border bg-status-paid-bg text-status-paid' : 'border-status-unpaid-border bg-status-unpaid-bg text-status-unpaid')}>
          {feedback.text}
        </div>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Export business data</CardTitle>
          <CardDescription>
            Download a JSON archive of your own business&apos;s products, customers, suppliers, invoices, credit notes, purchases, returns, payments, expenses, stock movements, import batches, and settlements.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isOwner ? (
            <Button type="button" disabled={pending} onClick={handleExport}>
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>{pending ? 'Preparing export…' : 'Download full JSON export'}</span>
            </Button>
          ) : (
            <p className="text-muted-foreground text-sm">Only the business owner can download a full business data archive.</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Request account deletion</CardTitle>
          <CardDescription>
            This submits a review request only. Finalized invoices, ledgers, stock movements, and audit logs are NOT automatically deleted due to statutory financial and GST record-retention obligations.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {isOwner ? (
            <>
              <div className="space-y-1">
                <Label htmlFor="del-reason">Reason (optional)</Label>
                <Input id="del-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Closing business / switching tools" />
              </div>
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} className="mt-1" />
                <span>I understand that submitting this request does not immediately delete invoices, ledgers, stock movements, or audit records, and manual review is required before any irreversible action.</span>
              </label>
              <Button type="button" variant="outline" disabled={pending || !confirmed} onClick={handleDeletionRequest}>
                Submit deletion request
              </Button>
            </>
          ) : (
            <p className="text-muted-foreground text-sm">Only the business owner can submit an account deletion request.</p>
          )}
        </CardContent>
      </Card>

      <Card className="overflow-hidden">
        <CardHeader><CardTitle>Request history</CardTitle></CardHeader>
        {requests.length === 0 ? (
          <p className="text-muted-foreground px-6 pb-6 text-sm">No data export or deletion requests recorded yet.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Reason</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {requests.map((req) => (
                <TableRow key={req.id}>
                  <TableCell className="tabular-nums whitespace-nowrap">{formatDateIN(req.created_at.slice(0, 10))}</TableCell>
                  <TableCell className="capitalize whitespace-nowrap">{req.request_type.replace('_', ' ')}</TableCell>
                  <TableCell>
                    <Badge variant={req.status === 'completed' ? 'paid' : req.status === 'cancelled' ? 'unpaid' : 'part_paid'}>
                      {req.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-muted-foreground text-xs">{req.reason || '—'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </div>
  );
}
