/**
 * Safe CSV parser and formula-injection-proof CSV serializer.
 * Used for product CSV import/export (max 2,000 rows).
 */

export const MAX_CSV_IMPORT_ROWS = 2000;

/**
 * Neutralizes spreadsheet formula injection by prefixing values starting
 * with =, +, -, @, tab, or carriage return with a single quote.
 */
export function escapeCsvCell(raw: string | number | boolean | null | undefined): string {
  if (raw === null || raw === undefined) return '';
  let str = String(raw);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function serializeCsv(
  headers: string[],
  rows: Array<Array<string | number | boolean | null | undefined>>
): string {
  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const row of rows) {
    lines.push(row.map(escapeCsvCell).join(','));
  }
  return `${lines.join('\r\n')}\r\n`;
}

/**
 * Minimal RFC-4180 compliant CSV parser handling quoted fields and escaped quotes.
 */
export function parseCsv(text: string): { headers: string[]; rows: string[][] } {
  const clean = text.replace(/^\uFEFF/, '');
  const records: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r') {
      if (clean[i + 1] === '\n') i++;
      row.push(field.trim());
      if (row.some((cell) => cell !== '')) records.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field.trim());
      if (row.some((cell) => cell !== '')) records.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  row.push(field.trim());
  if (row.some((cell) => cell !== '')) records.push(row);

  if (records.length === 0) return { headers: [], rows: [] };
  const headers = records[0]!.map((h) => h.toLowerCase().trim());
  return { headers, rows: records.slice(1) };
}

/**
 * Parses a rupee string like "499", "499.50", or "1,299.00" into exact integer paise
 * without using floating-point multiplication.
 */
export function parseRupeesToPaise(raw: string): number | null {
  const trimmed = raw.replace(/[₹,\s]/g, '').trim();
  if (!trimmed) return 0;
  const match = trimmed.match(/^(\d+)(?:\.(\d{1,2}))?$/);
  if (!match) return null;
  const rupees = Number(match[1]);
  const paiseStr = (match[2] ?? '').padEnd(2, '0');
  const paise = Number(paiseStr);
  const total = rupees * 100 + paise;
  return Number.isSafeInteger(total) ? total : null;
}
