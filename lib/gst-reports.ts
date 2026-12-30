import { validateGstin } from '@/lib/validation';

/**
 * Pure GST working-report calculation & validation engine.
 * - Money is strictly whole paise (integers).
 * - Tax rates are strictly integer basis points (e.g. 1800 = 18%).
 * - Zero hardcoded GST rates; never invents missing HSN codes, GSTINs, or ITC eligibility.
 */

export const B2C_LARGE_THRESHOLD_PAISE = 10000000; // ₹1,00,000.00 (1,00,00,000 paise) inter-state B2CL working threshold

export interface GstPeriodFilter {
  financialYear: string; // e.g. "26-27"
  mode: 'fy' | 'quarterly' | 'monthly' | 'custom';
  quarter?: 'Q1' | 'Q2' | 'Q3' | 'Q4';
  month?: string; // "04".."03" or "YYYY-MM"
  startDate?: string;
  endDate?: string;
}

export interface GstInvoiceInput {
  id: string;
  invoice_number: string;
  invoice_date: string;
  status: string;
  source: string;
  place_of_supply_state_code: string | null;
  customer_name: string;
  customer_gstin: string | null;
  seller_gstin: string | null;
  seller_state_code: string | null;
  taxable_paise: number;
  cgst_paise: number;
  sgst_paise: number;
  igst_paise: number;
  cess_paise: number;
  total_paise: number;
  has_tax_mismatch: boolean;
  calculated_tax_paise: number | null;
  mismatch_note: string | null;
}

export interface GstInvoiceItemInput {
  id: string;
  invoice_id: string;
  hsn_code: string | null;
  product_name: string;
  unit: string;
  quantity: number;
  tax_rate_bps: number;
  taxable_paise: number;
  cgst_paise: number;
  sgst_paise: number;
  igst_paise: number;
  cess_paise: number;
}

export interface GstCreditNoteInput {
  id: string;
  invoice_id: string | null;
  original_invoice_number: string | null;
  credit_note_number: string;
  credit_note_date: string;
  status: string;
  customer_gstin: string | null;
  reason: string | null;
  taxable_paise: number;
  cgst_paise: number;
  sgst_paise: number;
  igst_paise: number;
  cess_paise: number;
  total_paise: number;
}

export interface GstPurchaseInput {
  id: string;
  bill_number: string;
  bill_date: string;
  status: string;
  supplier_name: string;
  supplier_gstin: string | null;
  input_tax_credit: 'yes' | 'no' | 'ask_ca';
  taxable_paise: number;
  cgst_paise: number;
  sgst_paise: number;
  igst_paise: number;
  cess_paise: number;
  total_paise: number;
}

export interface GstSupplierReturnInput {
  id: string;
  purchase_id: string;
  original_bill_number: string | null;
  supplier_gstin: string | null;
  purchase_itc: 'yes' | 'no' | 'ask_ca';
  return_date: string;
  reason: string | null;
  status: string;
  taxable_paise: number;
  cgst_paise: number;
  sgst_paise: number;
  igst_paise: number;
  total_paise: number;
}

export interface GstSettlementInput {
  id: string;
  settlement_ref: string;
  payout_date: string | null;
  status: string;
  gross_sales_paise: number;
  returns_paise: number;
  commission_paise: number;
  shipping_paise: number;
  other_fees_paise: number;
  tds_paise: number;
  tcs_paise: number;
  net_payout_paise: number;
  expected_net_payout_paise: number;
  reconciliation_diff_paise: number;
  has_reconciliation_mismatch: boolean;
}

export interface GstImportMismatchInput {
  unmatched_settlement_lines: number;
  duplicate_import_rows: number;
}

export interface GstReturnInput {
  id: string;
  invoice_id: string | null;
  credit_note_id: string | null;
  return_date: string;
  status: string;
  platform_return_id: string | null;
}

export interface GstReportInputBundle {
  businessName: string;
  sellerGstin: string | null;
  sellerStateCode: string;
  periodLabel: string;
  startDate: string;
  endDate: string;
  generatedOn: string;
  invoices: GstInvoiceInput[];
  invoiceItems: GstInvoiceItemInput[];
  creditNotes: GstCreditNoteInput[];
  purchases: GstPurchaseInput[];
  supplierReturns: GstSupplierReturnInput[];
  returns: GstReturnInput[];
  settlements: GstSettlementInput[];
  importMeta: GstImportMismatchInput;
}

export function resolveGstDateRange(filter: GstPeriodFilter): {
  startDate: string;
  endDate: string;
  label: string;
} {
  if (filter.mode === 'custom' && filter.startDate && filter.endDate) {
    return {
      startDate: filter.startDate,
      endDate: filter.endDate,
      label: `${filter.startDate} to ${filter.endDate}`,
    };
  }

  const m = filter.financialYear.match(/^(\d{2})-(\d{2})$/);
  const startYear = m ? 2000 + Number(m[1]) : 2026;
  const endYear = startYear + 1;

  if (filter.mode === 'quarterly' && filter.quarter) {
    switch (filter.quarter) {
      case 'Q1':
        return { startDate: `${startYear}-04-01`, endDate: `${startYear}-06-30`, label: `FY ${filter.financialYear} Q1 (Apr–Jun)` };
      case 'Q2':
        return { startDate: `${startYear}-07-01`, endDate: `${startYear}-09-30`, label: `FY ${filter.financialYear} Q2 (Jul–Sep)` };
      case 'Q3':
        return { startDate: `${startYear}-10-01`, endDate: `${startYear}-12-31`, label: `FY ${filter.financialYear} Q3 (Oct–Dec)` };
      case 'Q4':
        return { startDate: `${endYear}-01-01`, endDate: `${endYear}-03-31`, label: `FY ${filter.financialYear} Q4 (Jan–Mar)` };
    }
  }

  if (filter.mode === 'monthly' && filter.month) {
    const mm = filter.month.includes('-') ? filter.month.slice(5, 7) : filter.month.padStart(2, '0');
    const year = Number(mm) >= 4 ? startYear : endYear;
    const lastDay = new Date(Date.UTC(year, Number(mm), 0)).getUTCDate();
    return {
      startDate: `${year}-${mm}-01`,
      endDate: `${year}-${mm}-${String(lastDay).padStart(2, '0')}`,
      label: `${year}-${mm}`,
    };
  }

  return {
    startDate: `${startYear}-04-01`,
    endDate: `${endYear}-03-31`,
    label: `FY ${filter.financialYear}`,
  };
}

export type SupplyBucket = 'B2B' | 'B2B_INVALID_GSTIN' | 'B2CL' | 'B2CS';

export interface ClassifiedInvoiceRow extends GstInvoiceInput {
  bucket: SupplyBucket;
  isInterState: boolean;
  effectiveRateBps: number | null;
}

export function classifyInvoiceForGst(
  inv: GstInvoiceInput,
  fallbackSellerState: string,
  itemsForInvoice: GstInvoiceItemInput[]
): ClassifiedInvoiceRow {
  const sellerState = inv.seller_state_code || fallbackSellerState;
  const pos = inv.place_of_supply_state_code || '';
  const isInterState = Boolean(pos && sellerState && pos !== sellerState);

  const uniqueRates = Array.from(new Set(itemsForInvoice.map((it) => it.tax_rate_bps)));
  const effectiveRateBps = uniqueRates.length === 1 ? uniqueRates[0]! : null;

  const rawGstin = (inv.customer_gstin ?? '').trim().toUpperCase();
  let bucket: SupplyBucket;
  if (rawGstin.length > 0) {
    bucket = validateGstin(rawGstin).valid ? 'B2B' : 'B2B_INVALID_GSTIN';
  } else if (isInterState && inv.total_paise > B2C_LARGE_THRESHOLD_PAISE) {
    bucket = 'B2CL';
  } else {
    bucket = 'B2CS';
  }

  return {
    ...inv,
    bucket,
    isInterState,
    effectiveRateBps,
  };
}

export interface TaxTotals {
  taxablePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  cessPaise: number;
  totalPaise: number;
}

function emptyTotals(): TaxTotals {
  return { taxablePaise: 0, cgstPaise: 0, sgstPaise: 0, igstPaise: 0, cessPaise: 0, totalPaise: 0 };
}

function addToTotals(t: TaxTotals, r: { taxable_paise: number; cgst_paise: number; sgst_paise: number; igst_paise: number; cess_paise?: number; total_paise: number }) {
  t.taxablePaise += r.taxable_paise;
  t.cgstPaise += r.cgst_paise;
  t.sgstPaise += r.sgst_paise;
  t.igstPaise += r.igst_paise;
  t.cessPaise += r.cess_paise ?? 0;
  t.totalPaise += r.total_paise;
}

export interface HsnSummaryRow {
  key: string;
  hsnCode: string;
  description: string;
  uqc: string;
  taxRateBps: number;
  quantity: number;
  taxablePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  cessPaise: number;
  isMissingHsn: boolean;
}

export function buildHsnSummary(
  finalInvoices: GstInvoiceInput[],
  items: GstInvoiceItemInput[]
): HsnSummaryRow[] {
  const finalIds = new Set(finalInvoices.map((i) => i.id));
  const map = new Map<string, HsnSummaryRow>();

  for (const it of items) {
    if (!finalIds.has(it.invoice_id)) continue;
    const hsn = (it.hsn_code ?? '').trim();
    const hsnKey = hsn || 'MISSING';
    const key = `${hsnKey}::${it.tax_rate_bps}`;
    const existing = map.get(key);
    if (existing) {
      existing.quantity += it.quantity;
      existing.taxablePaise += it.taxable_paise;
      existing.cgstPaise += it.cgst_paise;
      existing.sgstPaise += it.sgst_paise;
      existing.igstPaise += it.igst_paise;
      existing.cessPaise += it.cess_paise;
    } else {
      map.set(key, {
        key,
        hsnCode: hsnKey,
        description: it.product_name,
        uqc: it.unit || 'PCS',
        taxRateBps: it.tax_rate_bps,
        quantity: it.quantity,
        taxablePaise: it.taxable_paise,
        cgstPaise: it.cgst_paise,
        sgstPaise: it.sgst_paise,
        igstPaise: it.igst_paise,
        cessPaise: it.cess_paise,
        isMissingHsn: hsn.length === 0,
      });
    }
  }

  return Array.from(map.values()).sort((a, b) => a.hsnCode.localeCompare(b.hsnCode) || a.taxRateBps - b.taxRateBps);
}

export interface Gstr1Report {
  b2b: ClassifiedInvoiceRow[];
  b2bInvalid: ClassifiedInvoiceRow[];
  b2cl: ClassifiedInvoiceRow[];
  b2cs: ClassifiedInvoiceRow[];
  creditNotesFinal: GstCreditNoteInput[];
  creditNotesOther: GstCreditNoteInput[];
  debitNotesSupplierReturns: GstSupplierReturnInput[];
  hsnSummary: HsnSummaryRow[];
  totals: {
    b2b: TaxTotals;
    b2cl: TaxTotals;
    b2cs: TaxTotals;
    intraState: TaxTotals;
    interState: TaxTotals;
    creditNotes: TaxTotals;
    debitNotes: TaxTotals;
    netOutward: TaxTotals;
  };
  excludedDraftCount: number;
  excludedCancelledCount: number;
}

export function buildGstr1Report(bundle: GstReportInputBundle): Gstr1Report {
  const itemsByInv = new Map<string, GstInvoiceItemInput[]>();
  for (const it of bundle.invoiceItems) {
    const arr = itemsByInv.get(it.invoice_id) ?? [];
    arr.push(it);
    itemsByInv.set(it.invoice_id, arr);
  }

  const finalInvoices = bundle.invoices.filter((i) => i.status === 'final');
  const excludedDraftCount = bundle.invoices.filter((i) => i.status === 'draft').length;
  const excludedCancelledCount = bundle.invoices.filter((i) => i.status === 'cancelled').length;

  const b2b: ClassifiedInvoiceRow[] = [];
  const b2bInvalid: ClassifiedInvoiceRow[] = [];
  const b2cl: ClassifiedInvoiceRow[] = [];
  const b2cs: ClassifiedInvoiceRow[] = [];

  const totals = {
    b2b: emptyTotals(),
    b2cl: emptyTotals(),
    b2cs: emptyTotals(),
    intraState: emptyTotals(),
    interState: emptyTotals(),
    creditNotes: emptyTotals(),
    debitNotes: emptyTotals(),
    netOutward: emptyTotals(),
  };

  for (const inv of finalInvoices) {
    const cls = classifyInvoiceForGst(inv, bundle.sellerStateCode, itemsByInv.get(inv.id) ?? []);
    if (cls.bucket === 'B2B') {
      b2b.push(cls);
      addToTotals(totals.b2b, inv);
    } else if (cls.bucket === 'B2B_INVALID_GSTIN') {
      b2bInvalid.push(cls);
      addToTotals(totals.b2b, inv);
    } else if (cls.bucket === 'B2CL') {
      b2cl.push(cls);
      addToTotals(totals.b2cl, inv);
    } else {
      b2cs.push(cls);
      addToTotals(totals.b2cs, inv);
    }

    if (cls.isInterState) addToTotals(totals.interState, inv);
    else addToTotals(totals.intraState, inv);

    addToTotals(totals.netOutward, inv);
  }

  const creditNotesFinal = bundle.creditNotes.filter((cn) => cn.status === 'final');
  const creditNotesOther = bundle.creditNotes.filter((cn) => cn.status !== 'final');
  for (const cn of creditNotesFinal) {
    addToTotals(totals.creditNotes, cn);
    totals.netOutward.taxablePaise -= cn.taxable_paise;
    totals.netOutward.cgstPaise -= cn.cgst_paise;
    totals.netOutward.sgstPaise -= cn.sgst_paise;
    totals.netOutward.igstPaise -= cn.igst_paise;
    totals.netOutward.cessPaise -= cn.cess_paise;
    totals.netOutward.totalPaise -= cn.total_paise;
  }

  const debitNotesSupplierReturns = bundle.supplierReturns.filter((sr) => sr.status === 'final');
  for (const sr of debitNotesSupplierReturns) {
    addToTotals(totals.debitNotes, sr);
  }

  return {
    b2b,
    b2bInvalid,
    b2cl,
    b2cs,
    creditNotesFinal,
    creditNotesOther,
    debitNotesSupplierReturns,
    hsnSummary: buildHsnSummary(finalInvoices, bundle.invoiceItems),
    totals,
    excludedDraftCount,
    excludedCancelledCount,
  };
}

export interface Gstr3bReport {
  outwardTaxable: TaxTotals;
  outwardNilOrExempt: { taxablePaise: number };
  outwardZeroRated: TaxTotals;
  outwardNonGst: { taxablePaise: number };
  itcEligible: TaxTotals;
  itcIneligible: TaxTotals;
  itcUnconfirmedAskCa: TaxTotals;
  itcReversals: TaxTotals;
  netItcAvailable: TaxTotals;
  netTaxLiability: {
    cgstPaise: number;
    sgstPaise: number;
    igstPaise: number;
    cessPaise: number;
    totalPaise: number;
  };
  unconfirmedPurchaseCount: number;
}

export function buildGstr3bReport(bundle: GstReportInputBundle): Gstr3bReport {
  const finalInvoices = bundle.invoices.filter((i) => i.status === 'final');
  const finalIds = new Set(finalInvoices.map((i) => i.id));
  const finalCns = bundle.creditNotes.filter((cn) => cn.status === 'final');

  const outwardTaxable = emptyTotals();
  let nilExemptTaxable = 0;

  for (const it of bundle.invoiceItems) {
    if (!finalIds.has(it.invoice_id)) continue;
    if (it.tax_rate_bps === 0 && it.cgst_paise === 0 && it.sgst_paise === 0 && it.igst_paise === 0) {
      nilExemptTaxable += it.taxable_paise;
    } else {
      outwardTaxable.taxablePaise += it.taxable_paise;
      outwardTaxable.cgstPaise += it.cgst_paise;
      outwardTaxable.sgstPaise += it.sgst_paise;
      outwardTaxable.igstPaise += it.igst_paise;
      outwardTaxable.cessPaise += it.cess_paise;
      outwardTaxable.totalPaise += it.taxable_paise + it.cgst_paise + it.sgst_paise + it.igst_paise + it.cess_paise;
    }
  }

  for (const cn of finalCns) {
    outwardTaxable.taxablePaise -= cn.taxable_paise;
    outwardTaxable.cgstPaise -= cn.cgst_paise;
    outwardTaxable.sgstPaise -= cn.sgst_paise;
    outwardTaxable.igstPaise -= cn.igst_paise;
    outwardTaxable.cessPaise -= cn.cess_paise;
    outwardTaxable.totalPaise -= cn.total_paise;
  }

  const itcEligible = emptyTotals();
  const itcIneligible = emptyTotals();
  const itcUnconfirmedAskCa = emptyTotals();
  const itcReversals = emptyTotals();

  const finalPurchases = bundle.purchases.filter((p) => p.status === 'final');
  let unconfirmedPurchaseCount = 0;
  for (const pr of finalPurchases) {
    if (pr.input_tax_credit === 'yes') {
      addToTotals(itcEligible, pr);
    } else if (pr.input_tax_credit === 'no') {
      addToTotals(itcIneligible, pr);
    } else {
      unconfirmedPurchaseCount++;
      addToTotals(itcUnconfirmedAskCa, pr);
    }
  }

  for (const sr of bundle.supplierReturns) {
    if (sr.status !== 'final' || sr.purchase_itc !== 'yes') continue;
    addToTotals(itcReversals, sr);
  }

  const netItcAvailable: TaxTotals = {
    taxablePaise: Math.max(itcEligible.taxablePaise - itcReversals.taxablePaise, 0),
    cgstPaise: Math.max(itcEligible.cgstPaise - itcReversals.cgstPaise, 0),
    sgstPaise: Math.max(itcEligible.sgstPaise - itcReversals.sgstPaise, 0),
    igstPaise: Math.max(itcEligible.igstPaise - itcReversals.igstPaise, 0),
    cessPaise: Math.max(itcEligible.cessPaise - itcReversals.cessPaise, 0),
    totalPaise: Math.max(itcEligible.totalPaise - itcReversals.totalPaise, 0),
  };

  const netCgst = Math.max(outwardTaxable.cgstPaise - netItcAvailable.cgstPaise, 0);
  const netSgst = Math.max(outwardTaxable.sgstPaise - netItcAvailable.sgstPaise, 0);
  const netIgst = Math.max(outwardTaxable.igstPaise - netItcAvailable.igstPaise, 0);
  const netCess = Math.max(outwardTaxable.cessPaise - netItcAvailable.cessPaise, 0);

  return {
    outwardTaxable,
    outwardNilOrExempt: { taxablePaise: nilExemptTaxable },
    outwardZeroRated: emptyTotals(),
    outwardNonGst: { taxablePaise: 0 },
    itcEligible,
    itcIneligible,
    itcUnconfirmedAskCa,
    itcReversals,
    netItcAvailable,
    netTaxLiability: {
      cgstPaise: netCgst,
      sgstPaise: netSgst,
      igstPaise: netIgst,
      cessPaise: netCess,
      totalPaise: netCgst + netSgst + netIgst + netCess,
    },
    unconfirmedPurchaseCount,
  };
}

export interface MonthlyTaxPoint {
  month: string;
  taxableSalesPaise: number;
  gstCollectedPaise: number;
  inputTaxPaise: number;
  netLiabilityPaise: number;
}

export function buildTaxSummary(bundle: GstReportInputBundle) {
  const gstr1 = buildGstr1Report(bundle);
  const gstr3b = buildGstr3bReport(bundle);
  const finalPurchases = bundle.purchases.filter((p) => p.status === 'final');
  const totalTaxablePurchasesPaise = finalPurchases.reduce((s, p) => s + p.taxable_paise, 0);

  const monthMap = new Map<string, MonthlyTaxPoint>();
  const ensure = (ym: string) => {
    let p = monthMap.get(ym);
    if (!p) {
      p = { month: ym, taxableSalesPaise: 0, gstCollectedPaise: 0, inputTaxPaise: 0, netLiabilityPaise: 0 };
      monthMap.set(ym, p);
    }
    return p;
  };

  for (const inv of bundle.invoices) {
    if (inv.status !== 'final') continue;
    const p = ensure(inv.invoice_date.slice(0, 7));
    p.taxableSalesPaise += inv.taxable_paise;
    p.gstCollectedPaise += inv.cgst_paise + inv.sgst_paise + inv.igst_paise + inv.cess_paise;
  }
  for (const cn of bundle.creditNotes) {
    if (cn.status !== 'final') continue;
    const p = ensure(cn.credit_note_date.slice(0, 7));
    p.taxableSalesPaise -= cn.taxable_paise;
    p.gstCollectedPaise -= cn.cgst_paise + cn.sgst_paise + cn.igst_paise + cn.cess_paise;
  }
  for (const pr of finalPurchases) {
    if (pr.input_tax_credit !== 'yes') continue;
    const p = ensure(pr.bill_date.slice(0, 7));
    p.inputTaxPaise += pr.cgst_paise + pr.sgst_paise + pr.igst_paise + pr.cess_paise;
  }

  const monthly = Array.from(monthMap.values())
    .sort((a, b) => a.month.localeCompare(b.month))
    .map((m) => ({
      ...m,
      netLiabilityPaise: Math.max(m.gstCollectedPaise - m.inputTaxPaise, 0),
    }));

  return {
    gstr1,
    gstr3b,
    totalTaxablePurchasesPaise,
    monthly,
    stateSplit: [
      { label: 'Intra-state (CGST + SGST)', taxablePaise: gstr1.totals.intraState.taxablePaise },
      { label: 'Inter-state (IGST)', taxablePaise: gstr1.totals.interState.taxablePaise },
    ],
  };
}

export interface ValidationIssue {
  severity: 'error' | 'warning' | 'info';
  code: string;
  entityType: string;
  reference: string;
  message: string;
}

export function runGstValidation(bundle: GstReportInputBundle): {
  errorCount: number;
  warningCount: number;
  infoCount: number;
  validInvoicesCount: number;
  reviewInvoicesCount: number;
  issues: ValidationIssue[];
} {
  const issues: ValidationIssue[] = [];
  const itemsByInv = new Map<string, GstInvoiceItemInput[]>();
  for (const it of bundle.invoiceItems) {
    const arr = itemsByInv.get(it.invoice_id) ?? [];
    arr.push(it);
    itemsByInv.set(it.invoice_id, arr);
  }

  if (!bundle.sellerGstin || !bundle.sellerGstin.trim()) {
    issues.push({
      severity: 'warning',
      code: 'MISSING_SELLER_GSTIN',
      entityType: 'business',
      reference: bundle.businessName,
      message: 'Business has no active GSTIN. Reports reflect unregistered / non-GST billing.',
    });
  } else if (!validateGstin(bundle.sellerGstin).valid) {
    issues.push({
      severity: 'error',
      code: 'INVALID_SELLER_GSTIN',
      entityType: 'business',
      reference: bundle.sellerGstin,
      message: 'Seller GSTIN format or check digit is invalid.',
    });
  }

  const seenInvNumbers = new Map<string, number>();
  const finalInvIds = new Set<string>();
  let reviewInvoicesCount = 0;

  for (const inv of bundle.invoices) {
    if (inv.status === 'draft') {
      issues.push({
        severity: 'info',
        code: 'EXCLUDED_DRAFT',
        entityType: 'invoice',
        reference: inv.invoice_number,
        message: 'Draft invoice excluded from GST return summaries.',
      });
      continue;
    }
    if (inv.status === 'cancelled') {
      issues.push({
        severity: 'info',
        code: 'EXCLUDED_CANCELLED',
        entityType: 'invoice',
        reference: inv.invoice_number,
        message: 'Cancelled invoice excluded from taxable sales.',
      });
      continue;
    }

    finalInvIds.add(inv.id);
    let hasIssue = false;

    if (!inv.invoice_number?.trim()) {
      hasIssue = true;
      issues.push({ severity: 'error', code: 'MISSING_INVOICE_NO', entityType: 'invoice', reference: inv.id, message: 'Invoice number is missing.' });
    } else {
      const cnt = (seenInvNumbers.get(inv.invoice_number) ?? 0) + 1;
      seenInvNumbers.set(inv.invoice_number, cnt);
      if (cnt > 1) {
        hasIssue = true;
        issues.push({ severity: 'error', code: 'DUPLICATE_INVOICE_NO', entityType: 'invoice', reference: inv.invoice_number, message: 'Duplicate invoice number detected in selected period.' });
      }
    }

    if (!inv.invoice_date) {
      hasIssue = true;
      issues.push({ severity: 'error', code: 'MISSING_INVOICE_DATE', entityType: 'invoice', reference: inv.invoice_number, message: 'Invoice date is missing.' });
    }

    if (!inv.place_of_supply_state_code) {
      hasIssue = true;
      issues.push({ severity: 'error', code: 'MISSING_POS', entityType: 'invoice', reference: inv.invoice_number, message: 'Place of supply state code is missing.' });
    }

    if (inv.customer_gstin && !validateGstin(inv.customer_gstin).valid) {
      hasIssue = true;
      issues.push({ severity: 'error', code: 'INVALID_CUSTOMER_GSTIN', entityType: 'invoice', reference: inv.invoice_number, message: `Invalid recipient GSTIN "${inv.customer_gstin}".` });
    }

    if (inv.has_tax_mismatch) {
      hasIssue = true;
      issues.push({ severity: 'warning', code: 'TAX_MISMATCH', entityType: 'invoice', reference: inv.invoice_number, message: inv.mismatch_note || 'Reported tax differs from calculated tax; original values preserved.' });
    }

    const lineItems = itemsByInv.get(inv.id) ?? [];
    for (const li of lineItems) {
      if (!li.hsn_code || !li.hsn_code.trim()) {
        hasIssue = true;
        issues.push({ severity: 'warning', code: 'MISSING_HSN', entityType: 'invoice_item', reference: inv.invoice_number, message: `Missing HSN code for "${li.product_name}". Update product master for future invoices.` });
      }
      if (li.tax_rate_bps < 0 || li.tax_rate_bps > 10000) {
        hasIssue = true;
        issues.push({ severity: 'error', code: 'INVALID_TAX_RATE', entityType: 'invoice_item', reference: inv.invoice_number, message: `Invalid tax rate (${li.tax_rate_bps} bps) on "${li.product_name}".` });
      }
    }

    if (hasIssue) reviewInvoicesCount++;
  }

  for (const cn of bundle.creditNotes) {
    if (cn.status === 'final' && !cn.invoice_id) {
      issues.push({ severity: 'warning', code: 'CN_MISSING_ORIG_INVOICE', entityType: 'credit_note', reference: cn.credit_note_number, message: 'Credit note has no linked original invoice.' });
    }
    if (cn.customer_gstin && !validateGstin(cn.customer_gstin).valid) {
      issues.push({ severity: 'error', code: 'INVALID_CN_GSTIN', entityType: 'credit_note', reference: cn.credit_note_number, message: `Invalid GSTIN "${cn.customer_gstin}" on credit note.` });
    }
  }

  for (const pr of bundle.purchases) {
    if (pr.status !== 'final') continue;
    if (pr.input_tax_credit === 'ask_ca') {
      issues.push({ severity: 'warning', code: 'PURCHASE_ITC_UNCONFIRMED', entityType: 'purchase', reference: pr.bill_number, message: 'ITC eligibility is marked "Ask CA" — excluded from eligible ITC until confirmed.' });
    }
    if (pr.supplier_gstin && !validateGstin(pr.supplier_gstin).valid) {
      issues.push({ severity: 'error', code: 'INVALID_SUPPLIER_GSTIN', entityType: 'purchase', reference: pr.bill_number, message: `Invalid supplier GSTIN "${pr.supplier_gstin}".` });
    }
  }

  for (const st of bundle.settlements) {
    if (st.status !== 'reversed' && st.has_reconciliation_mismatch) {
      issues.push({ severity: 'warning', code: 'MARKETPLACE_SETTLEMENT_DIFF', entityType: 'settlement', reference: st.settlement_ref, message: `Settlement reconciliation mismatch of ${st.reconciliation_diff_paise} paise.` });
    }
  }

  if (bundle.importMeta.unmatched_settlement_lines > 0) {
    issues.push({ severity: 'warning', code: 'UNMATCHED_SETTLEMENT_LINES', entityType: 'marketplace', reference: 'Settlements', message: `${bundle.importMeta.unmatched_settlement_lines} settlement line(s) are not yet matched to imported sales orders.` });
  }
  if (bundle.importMeta.duplicate_import_rows > 0) {
    issues.push({ severity: 'info', code: 'DUPLICATE_IMPORT_ROWS', entityType: 'marketplace', reference: 'Imports', message: `${bundle.importMeta.duplicate_import_rows} duplicate row(s) were skipped during marketplace imports.` });
  }

  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;
  const infoCount = issues.filter((i) => i.severity === 'info').length;

  return {
    errorCount,
    warningCount,
    infoCount,
    validInvoicesCount: Math.max(finalInvIds.size - reviewInvoicesCount, 0),
    reviewInvoicesCount,
    issues,
  };
}

export function buildMarketplaceReconciliation(bundle: GstReportInputBundle) {
  const mpInvoices = bundle.invoices.filter((i) => i.source === 'marketplace' && i.status === 'final');
  const mismatchedInvoices = mpInvoices.filter((i) => i.has_tax_mismatch);
  const returnsWithoutCn = bundle.returns.filter((r) => r.status !== 'cancelled' && !r.credit_note_id);
  const activeSettlements = bundle.settlements.filter((s) => s.status !== 'reversed');

  const reportedTaxablePaise = mpInvoices.reduce((s, i) => s + i.taxable_paise, 0);
  const reportedGstPaise = mpInvoices.reduce((s, i) => s + i.cgst_paise + i.sgst_paise + i.igst_paise, 0);
  const calculatedGstPaise = mpInvoices.reduce(
    (s, i) => s + (i.calculated_tax_paise ?? (i.cgst_paise + i.sgst_paise + i.igst_paise)),
    0
  );

  // TCS and TDS tracked strictly SEPARATELY from GST liability.
  const totalTcsPaise = activeSettlements.reduce((s, st) => s + st.tcs_paise, 0);
  const totalTdsPaise = activeSettlements.reduce((s, st) => s + st.tds_paise, 0);
  const totalNetPayoutPaise = activeSettlements.reduce((s, st) => s + st.net_payout_paise, 0);
  const totalSettlementRefundsPaise = activeSettlements.reduce((s, st) => s + st.returns_paise, 0);

  return {
    marketplaceInvoiceCount: mpInvoices.length,
    matchedCount: mpInvoices.length - mismatchedInvoices.length,
    mismatchedInvoices,
    returnsWithoutCn,
    reportedTaxablePaise,
    reportedGstPaise,
    calculatedGstPaise,
    gstDiffPaise: reportedGstPaise - calculatedGstPaise,
    totalTcsPaise,
    totalTdsPaise,
    totalNetPayoutPaise,
    totalSettlementRefundsPaise,
    unmatchedSettlementLines: bundle.importMeta.unmatched_settlement_lines,
    duplicateImportRows: bundle.importMeta.duplicate_import_rows,
  };
}
