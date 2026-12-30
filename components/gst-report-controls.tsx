'use client';

import { useState, useTransition } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Download, Printer } from 'lucide-react';
import { exportGstReportAction, type GstExportKey } from '@/app/actions/gst-reports';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { GstPeriodFilter } from '@/lib/gst-reports';

const FY_OPTIONS = ['24-25', '25-26', '26-27', '27-28'];

export function GstReportControls({
  filter,
  exportKey,
  businessName,
  gstin,
  periodLabel,
  generatedOn,
}: {
  filter: GstPeriodFilter;
  exportKey: GstExportKey;
  businessName: string;
  gstin: string | null;
  periodLabel: string;
  generatedOn: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [fy, setFy] = useState(filter.financialYear);
  const [mode, setMode] = useState<GstPeriodFilter['mode']>(filter.mode);
  const [quarter, setQuarter] = useState(filter.quarter ?? 'Q3');
  const [month, setMonth] = useState(filter.month ?? '12');
  const [from, setFrom] = useState(filter.startDate ?? '');
  const [to, setTo] = useState(filter.endDate ?? '');
  const [err, setErr] = useState('');
  const [pending, startTransition] = useTransition();

  function applyFilter() {
    const qs = new URLSearchParams();
    qs.set('fy', fy);
    qs.set('mode', mode);
    if (mode === 'quarterly') qs.set('quarter', quarter);
    if (mode === 'monthly') qs.set('month', month);
    if (mode === 'custom' && from && to) {
      qs.set('from', from);
      qs.set('to', to);
    }
    router.push(`${pathname}?${qs.toString()}`);
  }

  function handleExport(format: 'csv' | 'xlsx') {
    setErr('');
    startTransition(async () => {
      const res = await exportGstReportAction(exportKey, format, filter);
      if (!res.ok || !res.content || !res.fileName) {
        setErr(res.error ?? 'Export failed.');
        return;
      }
      let blob: Blob;
      if (format === 'csv') {
        blob = new Blob([res.content], { type: res.mimeType ?? 'text/csv;charset=utf-8;' });
      } else {
        const binary = atob(res.content);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
        blob = new Blob([bytes], { type: res.mimeType ?? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = res.fileName;
      a.click();
      URL.revokeObjectURL(url);
    });
  }

  return (
    <div className="space-y-3">
      <div className="border-status-part-paid-border bg-status-part-paid-bg text-status-part-paid rounded-md border px-4 py-2 text-xs leading-relaxed">
        <strong>Working / Preparation Report Only:</strong> Not filed with the GST portal and not guaranteed portal-ready. Review values, HSN codes, and ITC eligibility with your CA before filing.
      </div>

      <div className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-xs">
        <span><strong className="text-foreground">{businessName}</strong></span>
        <span>GSTIN: <strong className="text-foreground">{gstin || 'Unregistered / Not set'}</strong></span>
        <span>Period: <strong className="text-foreground">{periodLabel}</strong></span>
        <span>Generated: <strong className="text-foreground">{generatedOn}</strong></span>
      </div>

      <div className="no-print border-border bg-card flex flex-col gap-3 rounded-lg border p-3 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex flex-wrap items-end gap-2">
          <div className="space-y-1">
            <Label className="text-xs">FY</Label>
            <select value={fy} onChange={(e) => setFy(e.target.value)} className="border-input bg-background h-9 rounded-md border px-2 text-sm">
              {FY_OPTIONS.map((opt) => <option key={opt} value={opt}>FY {opt}</option>)}
            </select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Period</Label>
            <select value={mode} onChange={(e) => setMode(e.target.value as GstPeriodFilter['mode'])} className="border-input bg-background h-9 rounded-md border px-2 text-sm">
              <option value="fy">Full FY</option>
              <option value="quarterly">Quarterly</option>
              <option value="monthly">Monthly</option>
              <option value="custom">Custom range</option>
            </select>
          </div>
          {mode === 'quarterly' ? (
            <div className="space-y-1">
              <Label className="text-xs">Quarter</Label>
              <select value={quarter} onChange={(e) => setQuarter(e.target.value as 'Q1' | 'Q2' | 'Q3' | 'Q4')} className="border-input bg-background h-9 rounded-md border px-2 text-sm">
                <option value="Q1">Q1 (Apr–Jun)</option>
                <option value="Q2">Q2 (Jul–Sep)</option>
                <option value="Q3">Q3 (Oct–Dec)</option>
                <option value="Q4">Q4 (Jan–Mar)</option>
              </select>
            </div>
          ) : null}
          {mode === 'monthly' ? (
            <div className="space-y-1">
              <Label className="text-xs">Month</Label>
              <select value={month} onChange={(e) => setMonth(e.target.value)} className="border-input bg-background h-9 rounded-md border px-2 text-sm">
                {[['04', 'Apr'], ['05', 'May'], ['06', 'Jun'], ['07', 'Jul'], ['08', 'Aug'], ['09', 'Sep'], ['10', 'Oct'], ['11', 'Nov'], ['12', 'Dec'], ['01', 'Jan'], ['02', 'Feb'], ['03', 'Mar']].map(([m, label]) => (
                  <option key={m} value={m}>{label}</option>
                ))}
              </select>
            </div>
          ) : null}
          {mode === 'custom' ? (
            <>
              <div className="space-y-1">
                <Label className="text-xs">From</Label>
                <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="h-9 w-36" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">To</Label>
                <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="h-9 w-36" />
              </div>
            </>
          ) : null}
          <Button type="button" size="sm" onClick={applyFilter}>Apply</Button>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => handleExport('csv')}>
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>CSV</span>
          </Button>
          <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => handleExport('xlsx')}>
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Excel</span>
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => window.print()}>
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Print</span>
          </Button>
        </div>
      </div>

      {err ? <p role="alert" className="text-status-unpaid text-sm">{err}</p> : null}
    </div>
  );
}
