/**
 * Shared validation rules used on both client forms and server actions.
 * Pure TypeScript with zero framework or secret dependencies.
 */

const GSTIN_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const PINCODE_REGEX = /^[0-9]{6}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PREFIX_REGEX = /^[A-Z0-9]{1,6}$/;

export const MIN_PASSWORD_LENGTH = 10;
export const MAX_INVOICE_NUMBER_LENGTH = 16;

export function getFinancialYearCode(date: Date = new Date()): string {
  // Format in Asia/Kolkata so year boundaries around midnight IST match Indian GST rules.
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(date);

  const year = Number(parts.find((p) => p.type === 'year')?.value ?? '0');
  const month = Number(parts.find((p) => p.type === 'month')?.value ?? '0');
  if (!Number.isInteger(year) || !Number.isInteger(month) || year < 2000 || month < 1) {
    throw new Error('Could not determine financial year');
  }

  const startYear = month >= 4 ? year : year - 1;
  const startShort = String(startYear % 100).padStart(2, '0');
  const endShort = String((startYear + 1) % 100).padStart(2, '0');
  return `${startShort}-${endShort}`;
}

export function computeGstinCheckDigit(first14: string): string {
  const input = first14.toUpperCase();
  if (input.length !== 14) {
    throw new Error('GSTIN check digit requires exactly 14 characters');
  }

  let factor = 2;
  let sum = 0;

  for (let i = input.length - 1; i >= 0; i--) {
    const ch = input[i]!;
    const codePoint = GSTIN_CHARS.indexOf(ch);
    if (codePoint === -1) {
      throw new Error(`Invalid character in GSTIN: ${ch}`);
    }
    let addend = factor * codePoint;
    factor = factor === 2 ? 1 : 2;
    addend = Math.floor(addend / 36) + (addend % 36);
    sum += addend;
  }

  const remainder = sum % 36;
  const checkCodePoint = (36 - remainder) % 36;
  return GSTIN_CHARS[checkCodePoint]!;
}

export interface GstinValidationResult {
  valid: boolean;
  normalized: string;
  stateCode?: string;
  error?: string;
}

/**
 * Validates GSTIN format, mod-36 check digit, and optional expected state code.
 * NOTE: This checks format only, NOT whether the GSTIN is currently active on the GST portal.
 */
export function validateGstin(raw: string, expectedStateCode?: string): GstinValidationResult {
  const normalized = raw.trim().toUpperCase();
  if (!GSTIN_REGEX.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: 'GSTIN must be 15 characters in the standard Indian format (e.g. 24AABCK1234F1Z5).',
    };
  }

  const stateCode = normalized.slice(0, 2);
  if (expectedStateCode && stateCode !== expectedStateCode) {
    return {
      valid: false,
      normalized,
      stateCode,
      error: `GSTIN starts with state code ${stateCode}, which does not match the selected state (${expectedStateCode}).`,
    };
  }

  const expectedCheck = computeGstinCheckDigit(normalized.slice(0, 14));
  if (normalized[14] !== expectedCheck) {
    return {
      valid: false,
      normalized,
      stateCode,
      error: 'The GSTIN check digit does not look right. Please check every character carefully.',
    };
  }

  return { valid: true, normalized, stateCode };
}

export function formatInvoiceNumberPreview(
  prefix: string,
  fyCode: string,
  sequence = 1,
  padding = 4,
  separator = '/'
): string {
  const cleanPrefix = prefix.trim().toUpperCase();
  const seqStr = String(sequence).padStart(padding, '0');
  return `${cleanPrefix}${separator}${fyCode}${separator}${seqStr}`;
}

export function validateInvoicePrefix(
  rawPrefix: string,
  fyCode: string
): { valid: boolean; normalized: string; preview: string; error?: string } {
  const normalized = rawPrefix.trim().toUpperCase();
  if (!PREFIX_REGEX.test(normalized)) {
    return {
      valid: false,
      normalized,
      preview: '',
      error: 'Use 1 to 6 letters or numbers only (for example BB or KH).',
    };
  }

  const preview = formatInvoiceNumberPreview(normalized, fyCode, 1, 4, '/');
  if (preview.length > MAX_INVOICE_NUMBER_LENGTH) {
    return {
      valid: false,
      normalized,
      preview,
      error: `Invoice number "${preview}" is longer than ${MAX_INVOICE_NUMBER_LENGTH} characters.`,
    };
  }

  return { valid: true, normalized, preview };
}

/**
 * Accepts only internal relative paths starting with a single "/".
 * Rejects protocol-relative URLs ("//evil.com"), full URLs ("https://..."),
 * backslashes, and control characters.
 */
export function safeReturnPath(next: string | null | undefined, fallback = '/app'): string {
  if (!next || typeof next !== 'string') return fallback;
  const trimmed = next.trim();
  if (!trimmed.startsWith('/')) return fallback;
  if (trimmed.startsWith('//')) return fallback;
  if (trimmed.includes('\\')) return fallback;
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) return fallback;
  // Block any scheme-like prefix (e.g., "/\tjavascript:" or encoded tricks)
  try {
    const parsed = new URL(trimmed, 'https://bikribill.local');
    if (parsed.origin !== 'https://bikribill.local') return fallback;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}

export function validateEmail(raw: string): boolean {
  return EMAIL_REGEX.test(raw.trim().toLowerCase());
}

export function validatePassword(password: string): { valid: boolean; error?: string } {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return {
      valid: false,
      error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters long.`,
    };
  }
  return { valid: true };
}

export function validatePincode(raw: string): boolean {
  const trimmed = raw.trim();
  return trimmed === '' || PINCODE_REGEX.test(trimmed);
}

export function isValidUuid(value: string | null | undefined): value is string {
  if (!value) return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}
