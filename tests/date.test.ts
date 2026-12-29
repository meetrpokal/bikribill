import { describe, expect, it } from 'vitest';
import { formatDateIN, isDateInRange } from '@/lib/date';

describe('formatDateIN', () => {
  it('formats YYYY-MM-DD strings as DD/MM/YYYY without timezone drift', () => {
    expect(formatDateIN('2026-12-28')).toBe('28/12/2026');
    expect(formatDateIN('2027-01-04')).toBe('04/01/2027');
  });

  it('converts UTC timestamps to Asia/Kolkata calendar date', () => {
    // 2026-12-28T20:30:00Z is 2026-12-29T02:00:00+05:30 in IST
    expect(formatDateIN('2026-12-28T20:30:00.000Z')).toBe('29/12/2026');
  });

  it('throws on invalid dates', () => {
    expect(() => formatDateIN('not-a-date')).toThrow();
  });
});

describe('isDateInRange', () => {
  it('matches inclusive ranges and open-ended active records', () => {
    expect(isDateInRange('2026-12-28', '2017-07-01', null)).toBe(true);
    expect(isDateInRange('2017-06-30', '2017-07-01', null)).toBe(false);
    expect(isDateInRange('2025-03-31', '2024-04-01', '2025-03-31')).toBe(true);
    expect(isDateInRange('2025-04-01', '2024-04-01', '2025-03-31')).toBe(false);
  });
});
