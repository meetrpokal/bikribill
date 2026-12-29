import { describe, expect, it } from 'vitest';
import {
  computeGstinCheckDigit,
  formatInvoiceNumberPreview,
  getFinancialYearCode,
  safeReturnPath,
  validateGstin,
  validateInvoicePrefix,
  validatePassword,
  validatePincode,
} from '@/lib/validation';

describe('validateGstin', () => {
  it('accepts a valid GSTIN with matching state code and check digit', () => {
    const base14 = '24AABCK1234F1Z';
    const check = computeGstinCheckDigit(base14);
    const gstin = `${base14}${check}`;

    const result = validateGstin(gstin, '24');
    expect(result.valid).toBe(true);
    expect(result.normalized).toBe(gstin);
    expect(result.stateCode).toBe('24');
  });

  it('rejects a GSTIN with wrong check digit', () => {
    const base14 = '24AABCK1234F1Z';
    const check = computeGstinCheckDigit(base14);
    const wrongCheck = check === '0' ? '1' : '0';
    const result = validateGstin(`${base14}${wrongCheck}`, '24');
    expect(result.valid).toBe(false);
    expect(result.error).toMatch(/check digit/i);
  });

  it('rejects a GSTIN whose state code does not match selected state', () => {
    const base14 = '27AABCK1234F1Z';
    const gstin = `${base14}${computeGstinCheckDigit(base14)}`;
    const result = validateGstin(gstin, '24');
    expect(result.valid).toBe(false);
    expect(result.error).toMatch(/state code/i);
  });

  it('rejects malformed GSTIN strings', () => {
    expect(validateGstin('24ABC').valid).toBe(false);
    expect(validateGstin('24aabck1234f1z').valid).toBe(false);
  });
});

describe('invoice prefix and length', () => {
  it('formats standard preview within 16 characters', () => {
    const preview = formatInvoiceNumberPreview('BB', '26-27', 1, 4, '/');
    expect(preview).toBe('BB/26-27/0001');
    expect(preview.length).toBe(13);
    expect(preview.length).toBeLessThanOrEqual(16);
  });

  it('validates allowed prefixes and enforces max 16 chars', () => {
    expect(validateInvoicePrefix('bb', '26-27')).toEqual({
      valid: true,
      normalized: 'BB',
      preview: 'BB/26-27/0001',
    });
    expect(validateInvoicePrefix('AB123', '26-27').valid).toBe(true); // 5+1+5+1+4 = 16
    expect(validateInvoicePrefix('AB1234', '26-27').valid).toBe(false); // 17 chars > 16
    expect(validateInvoicePrefix('BB-1', '26-27').valid).toBe(false);
    expect(validateInvoicePrefix('', '26-27').valid).toBe(false);
  });
});

describe('safeReturnPath', () => {
  it('allows safe internal paths', () => {
    expect(safeReturnPath('/app')).toBe('/app');
    expect(safeReturnPath('/app/invoices?q=AMZ')).toBe('/app/invoices?q=AMZ');
    expect(safeReturnPath('/onboarding')).toBe('/onboarding');
  });

  it('blocks external URLs, protocol-relative URLs, backslashes and control chars', () => {
    expect(safeReturnPath('https://evil.com')).toBe('/app');
    expect(safeReturnPath('http://evil.com/app')).toBe('/app');
    expect(safeReturnPath('//evil.com')).toBe('/app');
    expect(safeReturnPath('/\\evil.com')).toBe('/app');
    expect(safeReturnPath('javascript:alert(1)')).toBe('/app');
    expect(safeReturnPath('/app\nEvil')).toBe('/app');
    expect(safeReturnPath(null)).toBe('/app');
    expect(safeReturnPath(undefined, '/login')).toBe('/login');
  });
});

describe('getFinancialYearCode', () => {
  it('uses April to March Indian financial year in Asia/Kolkata', () => {
    // 2026-12-29 -> FY 26-27
    expect(getFinancialYearCode(new Date('2026-12-29T10:00:00+05:30'))).toBe('26-27');
    // 2027-03-31 23:30 IST -> still FY 26-27
    expect(getFinancialYearCode(new Date('2027-03-31T23:30:00+05:30'))).toBe('26-27');
    // 2027-04-01 00:30 IST (2027-03-31T19:00Z) -> FY 27-28!
    expect(getFinancialYearCode(new Date('2027-03-31T19:00:00Z'))).toBe('27-28');
  });
});

describe('password and pincode helpers', () => {
  it('enforces minimum password length of 10', () => {
    expect(validatePassword('short999').valid).toBe(false);
    expect(validatePassword('tenchar123').valid).toBe(true);
  });

  it('validates optional 6-digit pincode', () => {
    expect(validatePincode('')).toBe(true);
    expect(validatePincode('380001')).toBe(true);
    expect(validatePincode('38001')).toBe(false);
  });
});
