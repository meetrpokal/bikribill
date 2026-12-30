import writeXlsxFile, { type Row } from 'write-excel-file/node';
import { serializeCsv } from '@/lib/csv';

export const WORKING_REPORT_DISCLAIMER =
  'WORKING / PREPARATION REPORT ONLY — NOT FILED WITH GST PORTAL. Verify figures with your CA before filing.';

export function sanitizeSpreadsheetText(raw: string | number | boolean | null | undefined): string {
  if (raw === null || raw === undefined) return '';
  const str = String(raw);
  return /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
}

export function paiseToRupeesString(paise: number): string {
  const sign = paise < 0 ? '-' : '';
  const abs = Math.abs(Math.trunc(paise));
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}

export function bpsToPercentString(bps: number | null): string {
  if (bps === null) return 'Mixed';
  return `${(bps / 100).toFixed(2)}%`;
}

export function buildGstExportFilename(reportType: string, startDate: string, endDate: string, ext: 'csv' | 'xlsx'): string {
  const safeType = reportType.toLowerCase().replace(/[^a-z0-9-]+/g, '-');
  return `bikribill-${safeType}-working-${startDate}_to_${endDate}.${ext}`;
}

export function buildWorkingReportCsv(
  title: string,
  periodLabel: string,
  headers: string[],
  rows: Array<Array<string | number | boolean | null | undefined>>
): string {
  const preamble = [
    [title, `Period: ${periodLabel}`],
    [WORKING_REPORT_DISCLAIMER],
    [],
  ];
  return serializeCsv(headers, rows).replace(/^/, preamble.map((p) => p.map(sanitizeSpreadsheetText).join(',')).join('\r\n') + '\r\n');
}

export async function buildWorkingReportXlsxBuffer(
  title: string,
  periodLabel: string,
  headers: string[],
  rows: Array<Array<string | number | boolean | null | undefined>>
): Promise<Buffer> {
  const sheetData: Row[] = [
    [{ value: sanitizeSpreadsheetText(title), fontWeight: 'bold' }, { value: sanitizeSpreadsheetText(`Period: ${periodLabel}`) }],
    [{ value: sanitizeSpreadsheetText(WORKING_REPORT_DISCLAIMER) }],
    [],
    headers.map((h) => ({ value: sanitizeSpreadsheetText(h), fontWeight: 'bold' as const })),
    ...rows.map((r) =>
      r.map((cell) => {
        if (typeof cell === 'number' && Number.isFinite(cell)) return { value: cell };
        return { value: sanitizeSpreadsheetText(cell) };
      })
    ),
  ];

  return writeXlsxFile(sheetData).toBuffer();
}
