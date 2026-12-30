import readXlsxFile from 'read-excel-file/node';
import { parseCsv, serializeCsv } from '@/lib/csv';
import { CANONICAL_FIELDS, type CanonicalFieldDef, type ImportReportType } from '@/lib/marketplace-fields';

export { CANONICAL_FIELDS, type CanonicalFieldDef, type ImportReportType };

export function normalizeHeader(header: string): string {
  return header
    .trim()
    .toLowerCase()
    .replace(/^\uFEFF/, '')
    .replace(/[^a-z0-9%]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

/**
 * Signed integer-paise parser: handles positive, zero, negative (e.g. "-79.0", "-79.00", "₹1,234.50").
 * Never uses floating-point arithmetic for paise conversion.
 */
export function parseSignedRupeesToPaise(raw: string): number | null {
  const cleaned = raw.replace(/[₹,\s]/g, '').trim();
  if (cleaned === '') return 0;
  const match = cleaned.match(/^(-)?(\d+)(?:\.(\d+))?$/);
  if (!match) return null;
  const neg = match[1] === '-';
  const rupees = BigInt(match[2] ?? '0');
  const fracRaw = (match[3] ?? '').padEnd(3, '0');
  const firstTwo = BigInt(fracRaw.slice(0, 2));
  const third = Number(fracRaw[2] ?? '0');
  let paise = rupees * BigInt(100) + firstTwo + (third >= 5 ? BigInt(1) : BigInt(0));
  if (neg) paise = -paise;
  return Number(paise);
}

/**
 * Parses common Indian & ISO date strings to YYYY-MM-DD, or returns null if invalid.
 */
export function parseReportDateToIso(raw: string): string | null {
  const s = raw.trim();
  if (!s) return null;

  // ISO YYYY-MM-DD (optionally with time)
  const isoMatch = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    if (isValidCalendarDate(Number(y), Number(m), Number(d))) {
      return `${y}-${m}-${d}`;
    }
    return null;
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmyMatch) {
    const d = Number(dmyMatch[1]);
    const m = Number(dmyMatch[2]);
    const y = Number(dmyMatch[3]);
    if (isValidCalendarDate(y, m, d)) {
      return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }
  return null;
}

function isValidCalendarDate(y: number, m: number, d: number): boolean {
  if (y < 2000 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function parsePercentToBps(raw: string): number {
  const cleaned = raw.replace(/[%\s]/g, '').trim();
  if (!cleaned) return 0;
  const m = cleaned.match(/^(\d+)(?:\.(\d+))?$/);
  if (!m) return 0;
  const whole = Number(m[1]) * 100;
  const frac = (m[2] ?? '').padEnd(2, '0').slice(0, 2);
  return whole + Number(frac);
}

export interface ParsedSpreadsheet {
  headers: string[];
  rows: Array<{ rowNumber: number; values: string[] }>;
}

/**
 * Parses either a CSV text buffer or an XLSX workbook buffer into headers + string rows.
 */
export async function parseReportFile(
  fileName: string,
  buffer: Uint8Array
): Promise<ParsedSpreadsheet> {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.xlsx')) {
    const sheets = await readXlsxFile(Buffer.from(buffer));
    const rawRows = sheets[0]?.data ?? [];
    if (rawRows.length === 0) return { headers: [], rows: [] };
    const headers = (rawRows[0] ?? []).map((cell) => cellToString(cell));
    const rows = rawRows
      .slice(1)
      .map((cells, idx) => ({
        rowNumber: idx + 2,
        values: headers.map((_, colIdx) => cellToString(cells[colIdx])),
      }))
      .filter((r) => r.values.some((v) => v.trim() !== ''));
    return { headers, rows };
  }

  if (lower.endsWith('.csv') || lower.endsWith('.txt')) {
    const text = new TextDecoder('utf-8').decode(buffer);
    const { headers, rows } = parseCsv(text);
    return {
      headers,
      rows: rows.map((values, idx) => ({
        rowNumber: idx + 2,
        values: headers.map((_, colIdx) => (values[colIdx] ?? '').trim()),
      })),
    };
  }

  throw new Error('Only CSV (.csv) and Excel (.xlsx) files are supported.');
}

function cellToString(cell: unknown): string {
  if (cell === null || cell === undefined) return '';
  if (cell instanceof Date) {
    return `${cell.getUTCFullYear()}-${String(cell.getUTCMonth() + 1).padStart(2, '0')}-${String(cell.getUTCDate()).padStart(2, '0')}`;
  }
  return String(cell).trim();
}

/**
 * Detects report type purely from header names (never guesses on ambiguous ties).
 */
export function detectReportType(headers: string[]): ImportReportType | null {
  const normSet = new Set(headers.map(normalizeHeader));
  const scores: Record<ImportReportType, number> = { sales: 0, returns: 0, settlements: 0 };

  if (normSet.has('return_id') || normSet.has('item_condition') || normSet.has('return_date') || normSet.has('refund_amount')) {
    scores.returns += 3;
  }
  if (normSet.has('settlement_id') || normSet.has('net_payout') || normSet.has('payout_reference') || normSet.has('platform_fee')) {
    scores.settlements += 3;
  }
  if (normSet.has('taxable_value') || normSet.has('gst_amount') || normSet.has('order_status') || normSet.has('dispatch_date')) {
    scores.sales += 3;
  }

  for (const type of ['sales', 'returns', 'settlements'] as const) {
    for (const field of CANONICAL_FIELDS[type]) {
      if (field.aliases.some((a) => normSet.has(a))) scores[type] += 1;
    }
  }

  const ranked = (Object.entries(scores) as Array<[ImportReportType, number]>).sort((a, b) => b[1] - a[1]);
  const top = ranked[0];
  const second = ranked[1];
  if (!top || top[1] < 4) return null;
  if (second && top[1] === second[1]) return null;
  return top[0];
}

/**
 * Builds an exact-alias initial column mapping (saved map overrides auto-detection).
 * Never maps uncertain headers silently.
 */
export function autoMapHeaders(
  reportType: ImportReportType,
  headers: string[],
  savedMap?: Record<string, string>
): {
  mapping: Record<string, string>;
  missingRequired: CanonicalFieldDef[];
  unmappedHeaders: string[];
} {
  const byNorm = new Map<string, string>();
  for (const h of headers) {
    const n = normalizeHeader(h);
    if (n && !byNorm.has(n)) byNorm.set(n, h);
  }

  const mapping: Record<string, string> = {};
  const usedHeaders = new Set<string>();

  for (const field of CANONICAL_FIELDS[reportType]) {
    // 1. Apply user's saved mapping if that exact header exists in the uploaded file.
    const savedHeader = savedMap?.[field.key];
    if (savedHeader) {
      const exactMatch = byNorm.get(normalizeHeader(savedHeader));
      if (exactMatch && !usedHeaders.has(exactMatch)) {
        mapping[field.key] = exactMatch;
        usedHeaders.add(exactMatch);
        continue;
      }
    }
    // 2. Match exact normalized header or known alias.
    for (const alias of field.aliases) {
      const match = byNorm.get(alias);
      if (match && !usedHeaders.has(match)) {
        mapping[field.key] = match;
        usedHeaders.add(match);
        break;
      }
    }
  }

  const missingRequired = CANONICAL_FIELDS[reportType].filter((f) => f.required && !mapping[f.key]);
  const unmappedHeaders = headers.filter((h) => h.trim() !== '' && !usedHeaders.has(h));
  return { mapping, missingRequired, unmappedHeaders };
}

export interface PreviewRowError {
  rowNumber: number;
  raw: Record<string, string>;
  reason: string;
  suggestion: string;
}

export function buildErrorCsv(errors: PreviewRowError[], headers: string[]): string {
  const outHeaders = ['row_number', 'error_reason', 'suggested_correction', ...headers];
  const outRows = errors.map((err) => [
    String(err.rowNumber),
    err.reason,
    err.suggestion,
    ...headers.map((h) => err.raw[h] ?? ''),
  ]);
  return serializeCsv(outHeaders, outRows);
}

export interface NormalizedSalesRow {
  row_number: number;
  raw_data: Record<string, string>;
  order_id: string;
  sub_order_id: string;
  order_date: string | null;
  dispatch_date: string | null;
  sku: string;
  product_name: string;
  quantity: number;
  unit_price_paise: number;
  discount_paise: number;
  taxable_value_paise: number;
  gst_rate_bps: number;
  gst_amount_paise: number;
  customer_state: string;
  order_status: string;
  tracking_id: string;
  variant_id?: string;
}

export interface NormalizedReturnRow {
  row_number: number;
  raw_data: Record<string, string>;
  return_id: string;
  order_id: string;
  sub_order_id: string;
  return_date: string | null;
  sku: string;
  quantity: number;
  refund_amount_paise: number;
  return_reason: string;
  item_condition: string;
  return_status: string;
}

export interface NormalizedSettlementRow {
  row_number: number;
  raw_data: Record<string, string>;
  settlement_id: string;
  order_id: string;
  sub_order_id: string;
  settlement_date: string | null;
  gross_amount_paise: number;
  platform_fee_paise: number;
  shipping_fee_paise: number;
  other_fee_paise: number;
  tds_amount_paise: number;
  tcs_amount_paise: number;
  refund_adjustment_paise: number;
  net_payout_paise: number;
  payout_reference: string;
}

function rowToRawObject(headers: string[], values: string[]): Record<string, string> {
  const obj: Record<string, string> = {};
  for (let i = 0; i < headers.length; i++) {
    const h = headers[i];
    if (h !== undefined) obj[h] = values[i] ?? '';
  }
  return obj;
}

function getMappedVal(raw: Record<string, string>, mapping: Record<string, string>, key: string): string {
  const h = mapping[key];
  return h ? (raw[h] ?? '').trim() : '';
}

export function normalizeSalesRows(
  headers: string[],
  rows: Array<{ rowNumber: number; values: string[] }>,
  mapping: Record<string, string>
): NormalizedSalesRow[] {
  return rows.map((r) => {
    const raw = rowToRawObject(headers, r.values);
    const qtyNum = Number(getMappedVal(raw, mapping, 'quantity') || '0');
    return {
      row_number: r.rowNumber,
      raw_data: raw,
      order_id: getMappedVal(raw, mapping, 'order_id'),
      sub_order_id: getMappedVal(raw, mapping, 'sub_order_id'),
      order_date: parseReportDateToIso(getMappedVal(raw, mapping, 'order_date')),
      dispatch_date: parseReportDateToIso(getMappedVal(raw, mapping, 'dispatch_date')),
      sku: getMappedVal(raw, mapping, 'sku'),
      product_name: getMappedVal(raw, mapping, 'product_name'),
      quantity: Number.isFinite(qtyNum) ? qtyNum : 0,
      unit_price_paise: parseSignedRupeesToPaise(getMappedVal(raw, mapping, 'unit_price')) ?? -1,
      discount_paise: parseSignedRupeesToPaise(getMappedVal(raw, mapping, 'discount')) ?? 0,
      taxable_value_paise: parseSignedRupeesToPaise(getMappedVal(raw, mapping, 'taxable_value')) ?? -1,
      gst_rate_bps: parsePercentToBps(getMappedVal(raw, mapping, 'gst_rate_percent')),
      gst_amount_paise: parseSignedRupeesToPaise(getMappedVal(raw, mapping, 'gst_amount')) ?? -1,
      customer_state: getMappedVal(raw, mapping, 'customer_state'),
      order_status: getMappedVal(raw, mapping, 'order_status'),
      tracking_id: getMappedVal(raw, mapping, 'tracking_id'),
    };
  });
}

export function normalizeReturnRows(
  headers: string[],
  rows: Array<{ rowNumber: number; values: string[] }>,
  mapping: Record<string, string>
): NormalizedReturnRow[] {
  return rows.map((r) => {
    const raw = rowToRawObject(headers, r.values);
    const qtyNum = Number(getMappedVal(raw, mapping, 'quantity') || '0');
    return {
      row_number: r.rowNumber,
      raw_data: raw,
      return_id: getMappedVal(raw, mapping, 'return_id'),
      order_id: getMappedVal(raw, mapping, 'order_id'),
      sub_order_id: getMappedVal(raw, mapping, 'sub_order_id'),
      return_date: parseReportDateToIso(getMappedVal(raw, mapping, 'return_date')),
      sku: getMappedVal(raw, mapping, 'sku'),
      quantity: Number.isFinite(qtyNum) ? qtyNum : 0,
      refund_amount_paise: parseSignedRupeesToPaise(getMappedVal(raw, mapping, 'refund_amount')) ?? 0,
      return_reason: getMappedVal(raw, mapping, 'return_reason'),
      item_condition: getMappedVal(raw, mapping, 'item_condition'),
      return_status: getMappedVal(raw, mapping, 'return_status'),
    };
  });
}

export function normalizeSettlementRows(
  headers: string[],
  rows: Array<{ rowNumber: number; values: string[] }>,
  mapping: Record<string, string>
): NormalizedSettlementRow[] {
  return rows.map((r) => {
    const raw = rowToRawObject(headers, r.values);
    return {
      row_number: r.rowNumber,
      raw_data: raw,
      settlement_id: getMappedVal(raw, mapping, 'settlement_id'),
      order_id: getMappedVal(raw, mapping, 'order_id'),
      sub_order_id: getMappedVal(raw, mapping, 'sub_order_id'),
      settlement_date: parseReportDateToIso(getMappedVal(raw, mapping, 'settlement_date')),
      gross_amount_paise: parseSignedRupeesToPaise(getMappedVal(raw, mapping, 'gross_amount')) ?? 0,
      platform_fee_paise: parseSignedRupeesToPaise(getMappedVal(raw, mapping, 'platform_fee')) ?? 0,
      shipping_fee_paise: parseSignedRupeesToPaise(getMappedVal(raw, mapping, 'shipping_fee')) ?? 0,
      other_fee_paise: parseSignedRupeesToPaise(getMappedVal(raw, mapping, 'other_fee')) ?? 0,
      tds_amount_paise: parseSignedRupeesToPaise(getMappedVal(raw, mapping, 'tds_amount')) ?? 0,
      tcs_amount_paise: parseSignedRupeesToPaise(getMappedVal(raw, mapping, 'tcs_amount')) ?? 0,
      refund_adjustment_paise: parseSignedRupeesToPaise(getMappedVal(raw, mapping, 'refund_adjustment')) ?? 0,
      net_payout_paise: parseSignedRupeesToPaise(getMappedVal(raw, mapping, 'net_payout')) ?? 0,
      payout_reference: getMappedVal(raw, mapping, 'payout_reference'),
    };
  });
}
