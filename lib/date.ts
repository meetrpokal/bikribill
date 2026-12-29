export const APP_TIME_ZONE = 'Asia/Kolkata';

const istDateFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: APP_TIME_ZONE,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

/**
 * Formats an ISO date ("YYYY-MM-DD") or ISO timestamp / Date as DD/MM/YYYY in Asia/Kolkata.
 */
export function formatDateIN(input: string | Date): string {
  if (typeof input === 'string') {
    const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(input.trim());
    if (dateOnlyMatch) {
      const [, year, month, day] = dateOnlyMatch;
      return `${day}/${month}/${year}`;
    }
  }

  const date = typeof input === 'string' ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) {
    throw new Error(`Invalid date value: ${String(input)}`);
  }

  const parts = istDateFormatter.formatToParts(date);
  const day = parts.find((part) => part.type === 'day')?.value ?? '';
  const month = parts.find((part) => part.type === 'month')?.value ?? '';
  const year = parts.find((part) => part.type === 'year')?.value ?? '';
  return `${day}/${month}/${year}`;
}

/**
 * Checks whether an ISO date (YYYY-MM-DD) falls inside an inclusive [from, to] range.
 * A null end date means the record is still active.
 */
export function isDateInRange(
  dateIso: string,
  effectiveFrom: string,
  effectiveTo: string | null
): boolean {
  if (dateIso < effectiveFrom) return false;
  if (effectiveTo !== null && dateIso > effectiveTo) return false;
  return true;
}
