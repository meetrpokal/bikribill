import { describe, expect, it } from 'vitest';
import { escapeCsvCell, parseCsv, parseRupeesToPaise, serializeCsv } from '@/lib/csv';
import {
  calculateDirectInvoiceLine,
  calculateDirectInvoiceTotals,
  getInvoiceDocumentTitle,
} from '@/lib/money';

describe('Step 4 GST & pricing calculations (unit)', () => {
  it('1. inter-state excluding GST: 2×₹499 + 1×₹1,299 at 18% = taxable ₹2,297.00, IGST ₹413.46, total ₹2,710.00', () => {
    const totals = calculateDirectInvoiceTotals([
      {
        quantityMilli: 2000,
        unitPricePaise: 49900,
        taxRateBps: 1800,
        priceIncludesGst: false,
        isSameState: false,
        hasGstin: true,
      },
      {
        quantityMilli: 1000,
        unitPricePaise: 129900,
        taxRateBps: 1800,
        priceIncludesGst: false,
        isSameState: false,
        hasGstin: true,
      },
    ]);

    expect(totals.taxablePaise).toBe(229700);
    expect(totals.cgstPaise).toBe(0);
    expect(totals.sgstPaise).toBe(0);
    expect(totals.igstPaise).toBe(41346);
    expect(totals.roundOffPaise).toBe(-46);
    expect(totals.grandTotalPaise).toBe(271000);
    expect(totals.documentTitle).toBe('Tax Invoice');
  });

  it('2. same-state excluding GST: 2×₹499 + 1×₹1,299 at 18% = CGST ₹206.73, SGST ₹206.73, total ₹2,710.00', () => {
    const totals = calculateDirectInvoiceTotals([
      {
        quantityMilli: 2000,
        unitPricePaise: 49900,
        taxRateBps: 1800,
        priceIncludesGst: false,
        isSameState: true,
        hasGstin: true,
      },
      {
        quantityMilli: 1000,
        unitPricePaise: 129900,
        taxRateBps: 1800,
        priceIncludesGst: false,
        isSameState: true,
        hasGstin: true,
      },
    ]);

    expect(totals.taxablePaise).toBe(229700);
    expect(totals.cgstPaise).toBe(20673);
    expect(totals.sgstPaise).toBe(20673);
    expect(totals.igstPaise).toBe(0);
    expect(totals.roundOffPaise).toBe(-46);
    expect(totals.grandTotalPaise).toBe(271000);
  });

  it('3. price including GST: 2×₹499 at 18% = taxable ₹845.76, tax ₹152.24, total ₹998.00', () => {
    const line = calculateDirectInvoiceLine({
      quantityMilli: 2000,
      unitPricePaise: 49900,
      taxRateBps: 1800,
      priceIncludesGst: true,
      isSameState: false,
      hasGstin: true,
    });

    expect(line.taxablePaise).toBe(84576);
    expect(line.taxTotalPaise).toBe(15224);
    expect(line.igstPaise).toBe(15224);
    expect(line.lineTotalPaise).toBe(99800);
  });

  it('4. discount before tax: ₹1,000 with 10% discount at 5% = taxable ₹900.00, tax ₹45.00, total ₹945.00', () => {
    const line = calculateDirectInvoiceLine({
      quantityMilli: 1000,
      unitPricePaise: 100000,
      taxRateBps: 500,
      priceIncludesGst: false,
      discountBps: 1000,
      isSameState: false,
      hasGstin: true,
    });

    expect(line.discountPaise).toBe(10000);
    expect(line.taxablePaise).toBe(90000);
    expect(line.taxTotalPaise).toBe(4500);
    expect(line.lineTotalPaise).toBe(94500);
  });

  it('5. business without GSTIN charges zero tax and titles document "Invoice"; 0% GST titles "Bill of Supply"', () => {
    const totals = calculateDirectInvoiceTotals([
      {
        quantityMilli: 1000,
        unitPricePaise: 100000,
        taxRateBps: 1800,
        priceIncludesGst: false,
        isSameState: false,
        hasGstin: false,
      },
    ]);

    expect(totals.taxablePaise).toBe(100000);
    expect(totals.taxTotalPaise).toBe(0);
    expect(totals.grandTotalPaise).toBe(100000);
    expect(totals.documentTitle).toBe('Invoice');
    expect(getInvoiceDocumentTitle(true, [0, 0])).toBe('Bill of Supply');
    expect(getInvoiceDocumentTitle(true, [0, 500])).toBe('Tax Invoice');
  });

  it('12. CSV parser handles good/bad/quoted rows and export prevents spreadsheet formula injection', () => {
    const csv = [
      'name,sku,hsn_code,gst_percent,selling_price',
      '"Steel Tumbler, Black",TUMB-01,7323,18,499.00',
      'Bad HSN,BAD-01,123,18,100.00',
      'Duplicate,TUMB-01,7323,18,499.00',
    ].join('\n');

    const parsed = parseCsv(csv);
    expect(parsed.headers).toEqual(['name', 'sku', 'hsn_code', 'gst_percent', 'selling_price']);
    expect(parsed.rows).toHaveLength(3);
    expect(parsed.rows[0]![0]).toBe('Steel Tumbler, Black');
    expect(parseRupeesToPaise('499.00')).toBe(49900);
    expect(parseRupeesToPaise('1,299.5')).toBe(129950);
    expect(parseRupeesToPaise('abc')).toBeNull();

    // Formula injection neutralization on export
    expect(escapeCsvCell('=CMD|calc')).toBe("'=CMD|calc");
    expect(escapeCsvCell('+1+1')).toBe("'+1+1");
    expect(escapeCsvCell('-100')).toBe("'-100");
    expect(escapeCsvCell('@SUM(A1)')).toBe("'@SUM(A1)");
    const exported = serializeCsv(['name'], [['=SUM(1,2)']]);
    expect(exported).toContain(`"'=SUM(1,2)"`);
  });
});
