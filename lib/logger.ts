/**
 * PII-safe structured error & event logger for BikriBill.
 * Strips emails, phone numbers, GSTINs, tokens, passwords, and sensitive keys
 * before writing structured JSON logs to stdout/stderr.
 *
 * Ready to forward sanitized events to an external monitoring provider (e.g. Sentry)
 * after approval — zero paid services installed.
 */

const SENSITIVE_KEY_RE =
  /(email|phone|mobile|address|gstin|pan|password|token|secret|cookie|authorization|bank|account_number|upi|ifsc|card|cvv|supabase_db_url|service_role)/i;

function scrubString(value: string): string {
  return value
    .replace(/postgres(?:ql)?:\/\/\S+/gi, '[redacted-db-url]')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [redacted]')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[redacted-email]')
    .replace(/\b[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]\b/gi, '[redacted-gstin]')
    .replace(/\b(?:\+?91[-\s]?)?[6-9][0-9]{9}\b/g, '[redacted-phone]')
    .slice(0, 500);
}

export function sanitizeLogMeta(meta?: Record<string, unknown>): Record<string, unknown> {
  if (!meta) return {};
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(meta)) {
    if (SENSITIVE_KEY_RE.test(key)) {
      out[key] = '[redacted]';
    } else if (typeof value === 'string') {
      out[key] = scrubString(value);
    } else if (typeof value === 'number' || typeof value === 'boolean' || value === null) {
      out[key] = value;
    } else if (value instanceof Error) {
      out[key] = { name: value.name, message: scrubString(value.message) };
    } else {
      out[key] = '[omitted]';
    }
  }
  return out;
}

export function logSafeEvent(
  level: 'info' | 'warn' | 'error',
  event: string,
  meta?: Record<string, unknown>
): void {
  const payload = JSON.stringify({
    ts: new Date().toISOString(),
    level,
    event,
    ...sanitizeLogMeta(meta),
  });
  if (level === 'error') {
    console.error(payload);
  } else if (level === 'warn') {
    console.warn(payload);
  } else {
    console.info(payload);
  }
}
