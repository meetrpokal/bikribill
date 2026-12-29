import { describe, expect, it } from 'vitest';
import {
  amountInWordsINR,
  calculateInvoiceTotals,
  calculateRoundOff,
  calculateTaxLine,
  formatINR,
  formatINRShort,
  formatSignedINR,
  formatTaxRatePercent,
} from '@/lib/money';
import { FEATURED_SAMPLE_INVOICE, SAMPLE_INVOICES } from '@/lib/sample-data';

describe('formatINR', () => {
  it('formats zero and small paise values', () => {
    expect(formatINR(0)).toBe('₹0.00');
    expect(formatINR(5)).toBe('₹0.05');
    expect(formatINR(99)).toBe('₹0.99');
    expect(formatINR(100)).toBe('₹1.00');
  });

  it('uses Indian digit grouping (lakhs and crores)', () => {
    expect(formatINR(49900)).toBe('₹499.00');
    expect(formatINR(229700)).toBe('₹2,297.00');
    expect(formatINR(12500000)).toBe('₹1,25,000.00');
    expect(formatINR(1234567890)).toBe('₹1,23,45,678.90');
  });

  it('formats negative paise cleanly', () => {
    expect(formatINR(-46)).toBe('-₹0.46');
    expect(formatINR(-12500000)).toBe('-₹1,25,000.00');
  });

  it('formats signed adjustments for round-off', () => {
    expect(formatSignedINR(-46)).toBe('-₹0.46');
    expect(formatSignedINR(35)).toBe('+₹0.35');
    expect(formatSignedINR(0)).toBe('₹0.00');
  });

  it('rejects floating-point numbers', () => {
    expect(() => formatINR(12.5)).toThrow();
  });

  it('formats compact chart axis labels', () => {
    expect(formatINRShort(4500000)).toBe('₹45k');
    expect(formatINRShort(12500000)).toBe('₹1.3L');
    expect(formatINRShort(10000000)).toBe('₹1L');
  });
});

describe('formatTaxRatePercent', () => {
  it('formats basis points to readable percent strings', () => {
    expect(formatTaxRatePercent(1800)).toBe('18%');
    expect(formatTaxRatePercent(900)).toBe('9%');
    expect(formatTaxRatePercent(250)).toBe('2.5%');
  });
});

describe('calculateTaxLine', () => {
  it('calculates IGST for inter-state sale', () => {
    const result = calculateTaxLine({
      quantity: 2,
      unitPricePaise: 49900,
      taxRateBps: 1800,
      isSameState: false,
    });
    expect(result.taxablePaise).toBe(99800);
    expect(result.cgstPaise).toBe(0);
    expect(result.sgstPaise).toBe(0);
    expect(result.igstPaise).toBe(17964);
    expect(result.taxTotalPaise).toBe(17964);
    expect(result.lineTotalPaise).toBe(117764);
  });

  it('splits into equal CGST and SGST for same-state sale', () => {
    const result = calculateTaxLine({
      quantity: 1,
      unitPricePaise: 129900,
      taxRateBps: 1800,
      isSameState: true,
    });
    expect(result.taxablePaise).toBe(129900);
    expect(result.cgstPaise).toBe(11691);
    expect(result.sgstPaise).toBe(11691);
    expect(result.igstPaise).toBe(0);
    expect(result.taxTotalPaise).toBe(23382);
    expect(result.lineTotalPaise).toBe(153282);
  });

  it('handles half-paisa rounding cleanly without floats', () => {
    // 10005 * 1800 / 10000 = 1800.9 -> 1801
    const inter = calculateTaxLine({
      quantity: 1,
      unitPricePaise: 10005,
      taxRateBps: 1800,
      isSameState: false,
    });
    expect(inter.igstPaise).toBe(1801);
  });
});

describe('calculateRoundOff', () => {
  it('rounds down when paise < 50', () => {
    expect(calculateRoundOff(271046)).toEqual({
      roundOffPaise: -46,
      grandTotalPaise: 271000,
    });
  });

  it('rounds up when paise >= 50', () => {
    expect(calculateRoundOff(271050)).toEqual({
      roundOffPaise: 50,
      grandTotalPaise: 271100,
    });
    expect(calculateRoundOff(271075)).toEqual({
      roundOffPaise: 25,
      grandTotalPaise: 271100,
    });
  });

  it('leaves exact rupee totals unchanged', () => {
    expect(calculateRoundOff(500000)).toEqual({
      roundOffPaise: 0,
      grandTotalPaise: 500000,
    });
  });
});

describe('calculateInvoiceTotals (featured Gujarat -> Maharashtra sample)', () => {
  it('matches the required sample invoice totals exactly', () => {
    const totals = calculateInvoiceTotals(
      [
        {
          id: '1',
          name: 'Steel Tumbler 750 ml',
          variant: 'Black',
          hsn: '7323',
          quantity: 2,
          unitPricePaise: 49900,
          taxRateId: 'tax_sample_18',
          taxRateBps: 1800,
        },
        {
          id: '2',
          name: 'Non-stick Kadai 24 cm',
          variant: 'Standard',
          hsn: '7615',
          quantity: 1,
          unitPricePaise: 129900,
          taxRateId: 'tax_sample_18',
          taxRateBps: 1800,
        },
      ],
      false
    );

    expect(totals.taxablePaise).toBe(229700);
    expect(totals.igstPaise).toBe(41346);
    expect(totals.cgstPaise).toBe(0);
    expect(totals.sgstPaise).toBe(0);
    expect(totals.subtotalBeforeRoundOffPaise).toBe(271046);
    expect(totals.roundOffPaise).toBe(-46);
    expect(totals.grandTotalPaise).toBe(271000);
  });

  it('verifies sample dataset includes 12 invoices and featured sample matches', () => {
    expect(SAMPLE_INVOICES).toHaveLength(12);
    expect(FEATURED_SAMPLE_INVOICE.totals.taxablePaise).toBe(229700);
    expect(FEATURED_SAMPLE_INVOICE.totals.igstPaise).toBe(41346);
    expect(FEATURED_SAMPLE_INVOICE.totals.roundOffPaise).toBe(-46);
    expect(FEATURED_SAMPLE_INVOICE.totals.grandTotalPaise).toBe(271000);
  });
});

describe('amountInWordsINR', () => {
  it('converts sample grand total accurately', () => {
    expect(amountInWordsINR(271000)).toBe('Rupees Two Thousand Seven Hundred Ten Only');
  });

  it('converts zero, paise and Indian lakh/crore amounts', () => {
    expect(amountInWordsINR(0)).toBe('Rupees Zero Only');
    expect(amountInWordsINR(12550)).toBe('Rupees One Hundred Twenty Five and Fifty Paise Only');
    expect(amountInWordsINR(46)).toBe('Forty Six Paise Only');
    expect(amountInWordsINR(12500000)).toBe('Rupees One Lakh Twenty Five Thousand Only');
    expect(amountInWordsINR(2050300000)).toBe('Rupees Two Crore Five Lakh Three Thousand Only');
    expect(amountInWordsINR(2050030000)).toBe('Rupees Two Crore Five Lakh Three Hundred Only');
  });

  it('handles negative amounts', () => {
    expect(amountInWordsINR(-46)).toBe('Minus Forty Six Paise Only');
  });
});
