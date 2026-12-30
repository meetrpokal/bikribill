import { describe, expect, it } from 'vitest';
import {
  buildGstExportFilename,
  buildWorkingReportCsv,
  buildWorkingReportXlsxBuffer,
  paiseToRupeesString,
} from '@/lib/gst-export';
import {
  buildGstr1Report,
  buildGstr3bReport,
  buildMarketplaceReconciliation,
  buildTaxSummary,
  resolveGstDateRange,
  runGstValidation,
  type GstReportInputBundle,
} from '@/lib/gst-reports';
import { computeGstinCheckDigit } from '@/lib/validation';
import readXlsxFile from 'read-excel-file/node';

function makeValidGstin(first14: string): string {
  return `${first14}${computeGstinCheckDigit(first14)}`;
}

const VALID_SELLER_GSTIN = makeValidGstin('24AABCK1234F1Z');
const VALID_BUYER_GSTIN = makeValidGstin('27AABCM5678G1Z');

function makeSampleBundle(): GstReportInputBundle {
  return {
    businessName: 'TEST GST Store',
    sellerGstin: VALID_SELLER_GSTIN,
    sellerStateCode: '24',
    periodLabel: 'FY 26-27 Q3 (Oct–Dec)',
    startDate: '2026-10-01',
    endDate: '2026-12-31',
    generatedOn: '2026-12-30',
    invoices: [
      // B2B inter-state (final)
      {
        id: 'inv-b2b',
        invoice_number: 'BB/26-27/0001',
        invoice_date: '2026-12-10',
        status: 'final',
        source: 'bikribill',
        place_of_supply_state_code: '27',
        customer_name: 'Registered Buyer Co',
        customer_gstin: VALID_BUYER_GSTIN,
        seller_gstin: VALID_SELLER_GSTIN,
        seller_state_code: '24',
        taxable_paise: 100000,
        cgst_paise: 0,
        sgst_paise: 0,
        igst_paise: 18000,
        cess_paise: 0,
        total_paise: 118000,
        has_tax_mismatch: false,
        calculated_tax_paise: null,
        mismatch_note: null,
      },
      // B2C Small intra-state (final, nil-rated item too)
      {
        id: 'inv-b2cs',
        invoice_number: 'BB/26-27/0002',
        invoice_date: '2026-12-12',
        status: 'final',
        source: 'bikribill',
        place_of_supply_state_code: '24',
        customer_name: 'Pvt Ltd Name Without GSTIN', // must NOT be classified B2B by name!
        customer_gstin: null,
        seller_gstin: VALID_SELLER_GSTIN,
        seller_state_code: '24',
        taxable_paise: 200000,
        cgst_paise: 9000,
        sgst_paise: 9000,
        igst_paise: 0,
        cess_paise: 0,
        total_paise: 218000,
        has_tax_mismatch: false,
        calculated_tax_paise: null,
        mismatch_note: null,
      },
      // B2C Large inter-state (> ₹1,00,000)
      {
        id: 'inv-b2cl',
        invoice_number: 'BB/26-27/0003',
        invoice_date: '2026-12-15',
        status: 'final',
        source: 'bikribill',
        place_of_supply_state_code: '27',
        customer_name: 'Bulk Unregistered',
        customer_gstin: null,
        seller_gstin: VALID_SELLER_GSTIN,
        seller_state_code: '24',
        taxable_paise: 12000000,
        cgst_paise: 0,
        sgst_paise: 0,
        igst_paise: 2160000,
        cess_paise: 0,
        total_paise: 14160000,
        has_tax_mismatch: false,
        calculated_tax_paise: null,
        mismatch_note: null,
      },
      // Invalid customer GSTIN (flagged, NOT silently moved to B2C)
      {
        id: 'inv-bad-gstin',
        invoice_number: 'BB/26-27/0004',
        invoice_date: '2026-12-16',
        status: 'final',
        source: 'marketplace',
        place_of_supply_state_code: '24',
        customer_name: 'Oops Buyer',
        customer_gstin: '27INVALID0000Z1',
        seller_gstin: VALID_SELLER_GSTIN,
        seller_state_code: '24',
        taxable_paise: 42203,
        cgst_paise: 1055,
        sgst_paise: 1055,
        igst_paise: 0,
        cess_paise: 0,
        total_paise: 44313,
        has_tax_mismatch: true,
        calculated_tax_paise: 7597,
        mismatch_note: 'Reported tax differs from calculated tax.',
      },
      // Draft & Cancelled (MUST BE EXCLUDED from taxable totals!)
      {
        id: 'inv-draft',
        invoice_number: 'DFT-99',
        invoice_date: '2026-12-20',
        status: 'draft',
        source: 'bikribill',
        place_of_supply_state_code: '24',
        customer_name: 'Draft',
        customer_gstin: null,
        seller_gstin: VALID_SELLER_GSTIN,
        seller_state_code: '24',
        taxable_paise: 500000,
        cgst_paise: 45000,
        sgst_paise: 45000,
        igst_paise: 0,
        cess_paise: 0,
        total_paise: 590000,
        has_tax_mismatch: false,
        calculated_tax_paise: null,
        mismatch_note: null,
      },
      {
        id: 'inv-cancelled',
        invoice_number: 'BB/26-27/0005',
        invoice_date: '2026-12-21',
        status: 'cancelled',
        source: 'bikribill',
        place_of_supply_state_code: '24',
        customer_name: 'Cancelled',
        customer_gstin: null,
        seller_gstin: VALID_SELLER_GSTIN,
        seller_state_code: '24',
        taxable_paise: 500000,
        cgst_paise: 45000,
        sgst_paise: 45000,
        igst_paise: 0,
        cess_paise: 0,
        total_paise: 590000,
        has_tax_mismatch: false,
        calculated_tax_paise: null,
        mismatch_note: null,
      },
      // Duplicate invoice number check
      {
        id: 'inv-dup',
        invoice_number: 'BB/26-27/0001',
        invoice_date: '2026-12-22',
        status: 'final',
        source: 'bikribill',
        place_of_supply_state_code: '24',
        customer_name: 'Dup Test',
        customer_gstin: null,
        seller_gstin: VALID_SELLER_GSTIN,
        seller_state_code: '24',
        taxable_paise: 10000,
        cgst_paise: 250,
        sgst_paise: 250,
        igst_paise: 0,
        cess_paise: 0,
        total_paise: 10500,
        has_tax_mismatch: false,
        calculated_tax_paise: null,
        mismatch_note: null,
      },
    ],
    invoiceItems: [
      { id: 'ii-1', invoice_id: 'inv-b2b', hsn_code: '7323', product_name: 'Steel Tumbler', unit: 'PCS', quantity: 2, tax_rate_bps: 1800, taxable_paise: 100000, cgst_paise: 0, sgst_paise: 0, igst_paise: 18000, cess_paise: 0 },
      { id: 'ii-2', invoice_id: 'inv-b2cs', hsn_code: '7323', product_name: 'Steel Tumbler', unit: 'PCS', quantity: 1, tax_rate_bps: 1800, taxable_paise: 100000, cgst_paise: 9000, sgst_paise: 9000, igst_paise: 0, cess_paise: 0 },
      { id: 'ii-3', invoice_id: 'inv-b2cs', hsn_code: null, product_name: 'Exempt Booklet', unit: 'PCS', quantity: 1, tax_rate_bps: 0, taxable_paise: 100000, cgst_paise: 0, sgst_paise: 0, igst_paise: 0, cess_paise: 0 },
      { id: 'ii-4', invoice_id: 'inv-b2cl', hsn_code: '7615', product_name: 'Bulk Kadai', unit: 'PCS', quantity: 100, tax_rate_bps: 1800, taxable_paise: 12000000, cgst_paise: 0, sgst_paise: 0, igst_paise: 2160000, cess_paise: 0 },
      { id: 'ii-5', invoice_id: 'inv-bad-gstin', hsn_code: '7117', product_name: 'Earrings', unit: 'PCS', quantity: 2, tax_rate_bps: 500, taxable_paise: 42203, cgst_paise: 1055, sgst_paise: 1055, igst_paise: 0, cess_paise: 0 },
      { id: 'ii-6', invoice_id: 'inv-dup', hsn_code: '7117', product_name: 'Chain', unit: 'PCS', quantity: 1, tax_rate_bps: 500, taxable_paise: 10000, cgst_paise: 250, sgst_paise: 250, igst_paise: 0, cess_paise: 0 },
    ],
    creditNotes: [
      {
        id: 'cn-1',
        invoice_id: 'inv-b2b',
        original_invoice_number: 'BB/26-27/0001',
        credit_note_number: 'CN/26-27/0001',
        credit_note_date: '2026-12-25',
        status: 'final',
        customer_gstin: VALID_BUYER_GSTIN,
        reason: 'Partial return',
        taxable_paise: 50000,
        cgst_paise: 0,
        sgst_paise: 0,
        igst_paise: 9000,
        cess_paise: 0,
        total_paise: 59000,
      },
      {
        id: 'cn-cancelled',
        invoice_id: 'inv-b2b',
        original_invoice_number: 'BB/26-27/0001',
        credit_note_number: 'CN/26-27/0002',
        credit_note_date: '2026-12-26',
        status: 'cancelled',
        customer_gstin: VALID_BUYER_GSTIN,
        reason: 'Entered wrong',
        taxable_paise: 50000,
        cgst_paise: 0,
        sgst_paise: 0,
        igst_paise: 9000,
        cess_paise: 0,
        total_paise: 59000,
      },
    ],
    purchases: [
      { id: 'pr-elig', bill_number: 'SUP-1', bill_date: '2026-12-05', status: 'final', supplier_name: 'S1', supplier_gstin: VALID_BUYER_GSTIN, input_tax_credit: 'yes', taxable_paise: 200000, cgst_paise: 0, sgst_paise: 0, igst_paise: 36000, cess_paise: 0, total_paise: 236000 },
      { id: 'pr-no', bill_number: 'SUP-2', bill_date: '2026-12-06', status: 'final', supplier_name: 'S2', supplier_gstin: VALID_BUYER_GSTIN, input_tax_credit: 'no', taxable_paise: 100000, cgst_paise: 9000, sgst_paise: 9000, igst_paise: 0, cess_paise: 0, total_paise: 118000 },
      { id: 'pr-ca', bill_number: 'SUP-3', bill_date: '2026-12-07', status: 'final', supplier_name: 'S3', supplier_gstin: VALID_BUYER_GSTIN, input_tax_credit: 'ask_ca', taxable_paise: 100000, cgst_paise: 9000, sgst_paise: 9000, igst_paise: 0, cess_paise: 0, total_paise: 118000 },
    ],
    supplierReturns: [
      { id: 'sr-1', purchase_id: 'pr-elig', original_bill_number: 'SUP-1', supplier_gstin: VALID_BUYER_GSTIN, purchase_itc: 'yes', return_date: '2026-12-09', reason: 'Defective', status: 'final', taxable_paise: 50000, cgst_paise: 0, sgst_paise: 0, igst_paise: 9000, total_paise: 59000 },
    ],
    returns: [
      { id: 'ret-1', invoice_id: 'inv-bad-gstin', credit_note_id: null, return_date: '2026-12-22', status: 'received', platform_return_id: 'RET-1' },
    ],
    settlements: [
      { id: 'set-1', settlement_ref: 'SET-1', payout_date: '2026-12-24', status: 'reconciled', gross_sales_paise: 49800, returns_paise: 24900, commission_paise: 3500, shipping_paise: 2500, other_fees_paise: 0, tds_paise: 100, tcs_paise: 200, net_payout_paise: 18600, expected_net_payout_paise: 18600, reconciliation_diff_paise: 0, has_reconciliation_mismatch: false },
    ],
    importMeta: {
      unmatched_settlement_lines: 1,
      duplicate_import_rows: 2,
    },
  };
}

describe('Step 7: GST reports, GSTR-1/3B, B2B/B2C, HSN, reconciliation, validation & exports', () => {
  it('resolves FY, quarterly, monthly, and custom Indian GST periods accurately', () => {
    expect(resolveGstDateRange({ financialYear: '26-27', mode: 'fy' })).toMatchObject({ startDate: '2026-04-01', endDate: '2027-03-31' });
    expect(resolveGstDateRange({ financialYear: '26-27', mode: 'quarterly', quarter: 'Q3' })).toMatchObject({ startDate: '2026-10-01', endDate: '2026-12-31' });
    expect(resolveGstDateRange({ financialYear: '26-27', mode: 'monthly', month: '02' })).toMatchObject({ startDate: '2027-02-01', endDate: '2027-02-28' });
    expect(resolveGstDateRange({ financialYear: '26-27', mode: 'custom', startDate: '2026-12-01', endDate: '2026-12-15' })).toMatchObject({ startDate: '2026-12-01', endDate: '2026-12-15' });
  });

  it('builds GSTR-1 accurately: B2B/B2CL/B2CS, intra/inter-state, excludes draft/cancelled, flags invalid GSTIN', () => {
    const g1 = buildGstr1Report(makeSampleBundle());
    expect(g1.b2b).toHaveLength(1);
    expect(g1.b2bInvalid).toHaveLength(1); // Invalid GSTIN flagged, NOT pushed into B2C
    expect(g1.b2cl).toHaveLength(1);
    expect(g1.b2cs).toHaveLength(2); // includes "Pvt Ltd Name Without GSTIN" — NOT guessed as B2B!
    expect(g1.excludedDraftCount).toBe(1);
    expect(g1.excludedCancelledCount).toBe(1);
    expect(g1.creditNotesFinal).toHaveLength(1);
    expect(g1.creditNotesOther).toHaveLength(1); // cancelled CN separated
    expect(g1.debitNotesSupplierReturns).toHaveLength(1);

    // Total outward IGST = 18000 + 2160000 - 9000 (CN) = 2169000
    expect(g1.totals.netOutward.igstPaise).toBe(2169000);
    // HSN grouping merges 7323 @ 18% (qty 2 + 1 = 3, taxable 200000) and keeps MISSING HSN separate
    const hsn7323 = g1.hsnSummary.find((h) => h.hsnCode === '7323' && h.taxRateBps === 1800)!;
    expect(hsn7323.quantity).toBe(3);
    expect(hsn7323.taxablePaise).toBe(200000);
    expect(g1.hsnSummary.some((h) => h.isMissingHsn && h.hsnCode === 'MISSING')).toBe(true);
  });

  it('builds GSTR-3B strictly separating eligible/ineligible/unconfirmed ITC & supplier return reversals', () => {
    const g3b = buildGstr3bReport(makeSampleBundle());
    expect(g3b.outwardNilOrExempt.taxablePaise).toBe(100000);
    expect(g3b.itcEligible.igstPaise).toBe(36000);
    expect(g3b.itcIneligible.cgstPaise).toBe(9000);
    expect(g3b.itcUnconfirmedAskCa.cgstPaise).toBe(9000);
    expect(g3b.unconfirmedPurchaseCount).toBe(1);
    expect(g3b.itcReversals.igstPaise).toBe(9000);
    // Net available IGST ITC = 36000 - 9000 = 27000
    expect(g3b.netItcAvailable.igstPaise).toBe(27000);
    // Net IGST liability = 2169000 - 27000 = 2142000
    expect(g3b.netTaxLiability.igstPaise).toBe(2142000);
  });

  it('builds Tax Summary & Marketplace GST Reconciliation keeping TCS/TDS strictly separate from GST', () => {
    const bundle = makeSampleBundle();
    const sum = buildTaxSummary(bundle);
    expect(sum.totalTaxablePurchasesPaise).toBe(400000);
    expect(sum.monthly).toHaveLength(1);
    expect(sum.stateSplit[0]!.taxablePaise).toBeGreaterThan(0);
    expect(sum.stateSplit[1]!.taxablePaise).toBeGreaterThan(0);

    const rec = buildMarketplaceReconciliation(bundle);
    expect(rec.marketplaceInvoiceCount).toBe(1);
    expect(rec.mismatchedInvoices).toHaveLength(1);
    expect(rec.returnsWithoutCn).toHaveLength(1);
    expect(rec.reportedGstPaise).toBe(2110);
    expect(rec.calculatedGstPaise).toBe(7597);
    expect(rec.totalTcsPaise).toBe(200);
    expect(rec.totalTdsPaise).toBe(100);
    expect(rec.unmatchedSettlementLines).toBe(1);
    expect(rec.duplicateImportRows).toBe(2);
  });

  it('flags duplicates, missing HSN, invalid GSTIN, tax mismatches, unconfirmed ITC & unmatched lines', () => {
    const val = runGstValidation(makeSampleBundle());
    const codes = new Set(val.issues.map((i) => i.code));
    expect(codes.has('DUPLICATE_INVOICE_NO')).toBe(true);
    expect(codes.has('INVALID_CUSTOMER_GSTIN')).toBe(true);
    expect(codes.has('MISSING_HSN')).toBe(true);
    expect(codes.has('TAX_MISMATCH')).toBe(true);
    expect(codes.has('PURCHASE_ITC_UNCONFIRMED')).toBe(true);
    expect(codes.has('UNMATCHED_SETTLEMENT_LINES')).toBe(true);
    expect(codes.has('EXCLUDED_DRAFT')).toBe(true);
    expect(codes.has('EXCLUDED_CANCELLED')).toBe(true);
    expect(val.errorCount).toBeGreaterThanOrEqual(2);
    expect(val.warningCount).toBeGreaterThanOrEqual(3);
  });

  it('generates formula-injection-safe CSV and XLSX working exports with disclaimer & period filename', async () => {
    expect(buildGstExportFilename('gstr1', '2026-12-01', '2026-12-31', 'xlsx')).toBe(
      'bikribill-gstr1-working-2026-12-01_to_2026-12-31.xlsx'
    );
    expect(paiseToRupeesString(-7950)).toBe('-79.50');

    const csv = buildWorkingReportCsv('GSTR-1', 'Dec 2026', ['Ref', 'Amt'], [['=CMD()', '100.00']]);
    expect(csv).toContain('WORKING / PREPARATION REPORT ONLY');
    expect(csv).toContain("'=CMD()");

    const xlsxBuf = await buildWorkingReportXlsxBuffer('GSTR-1', 'Dec 2026', ['Ref', 'Amt'], [['=CMD()', 100]]);
    const sheets = await readXlsxFile(xlsxBuf);
    const flat = (sheets[0]?.data ?? []).flat().map((v) => String(v ?? ''));
    expect(flat.some((v) => v.includes('WORKING / PREPARATION REPORT ONLY'))).toBe(true);
    expect(flat.some((v) => v === "'=CMD()")).toBe(true);
  });
});
