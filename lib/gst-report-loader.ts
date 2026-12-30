import { requireActiveWorkspace } from '@/lib/auth';
import {
  resolveGstDateRange,
  type GstPeriodFilter,
  type GstReportInputBundle,
} from '@/lib/gst-reports';
import { createClient } from '@/lib/supabase/server';
import { getFinancialYearCode } from '@/lib/validation';

export function parseGstFilterFromSearchParams(
  params: Record<string, string | string[] | undefined>
): GstPeriodFilter {
  const defaultFy = getFinancialYearCode(new Date());
  const fyRaw = typeof params.fy === 'string' ? params.fy : defaultFy;
  const financialYear = /^\d{2}-\d{2}$/.test(fyRaw) ? fyRaw : defaultFy;
  const modeRaw = typeof params.mode === 'string' ? params.mode : 'fy';
  const mode: GstPeriodFilter['mode'] =
    modeRaw === 'quarterly' || modeRaw === 'monthly' || modeRaw === 'custom' ? modeRaw : 'fy';
  const quarterRaw = typeof params.quarter === 'string' ? params.quarter : undefined;
  const quarter =
    quarterRaw === 'Q1' || quarterRaw === 'Q2' || quarterRaw === 'Q3' || quarterRaw === 'Q4'
      ? quarterRaw
      : undefined;
  const month = typeof params.month === 'string' ? params.month : undefined;
  const startDate = typeof params.from === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(params.from) ? params.from : undefined;
  const endDate = typeof params.to === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(params.to) ? params.to : undefined;

  return { financialYear, mode, quarter, month, startDate, endDate };
}

export async function loadGstWorkspaceAndBundle(
  filter: GstPeriodFilter,
  returnPath = '/app/gst-reports'
): Promise<{
  allowed: boolean;
  role: string;
  businessId: string;
  businessName: string;
  bundle: GstReportInputBundle | null;
}> {
  const workspace = await requireActiveWorkspace(returnPath);
  const role = workspace.activeBusiness.role;
  const businessId = workspace.activeBusiness.id;
  const businessName = workspace.activeBusiness.name;

  if (!['owner', 'admin', 'accountant'].includes(role)) {
    return { allowed: false, role, businessId, businessName, bundle: null };
  }

  const { startDate, endDate, label } = resolveGstDateRange(filter);
  const supabase = await createClient();

  const [
    { data: biz },
    { data: gstRegs },
    { data: customers },
    { data: suppliers },
    { data: invoices },
    { data: invItems },
    { data: creditNotes },
    { data: purchases },
    { data: supplierReturns },
    { data: returns },
    { data: settlements },
    { count: unmatchedLinesCount },
    { count: dupImportRowsCount },
  ] = await Promise.all([
    supabase.from('businesses').select('default_state_code').eq('id', businessId).single(),
    supabase.from('gst_registrations').select('gstin, state_code, is_default').eq('business_id', businessId).eq('is_active', true),
    supabase.from('customers').select('id, name, gstin').eq('business_id', businessId),
    supabase.from('suppliers').select('id, name, gstin').eq('business_id', businessId),
    supabase
      .from('invoices')
      .select('id, invoice_number, invoice_date, status, source, place_of_supply_state_code, customer_id, seller_snapshot, buyer_snapshot, taxable_paise, cgst_paise, sgst_paise, igst_paise, cess_paise, total_paise, has_tax_mismatch, calculated_tax_paise, mismatch_note')
      .eq('business_id', businessId)
      .gte('invoice_date', startDate)
      .lte('invoice_date', endDate)
      .order('invoice_date', { ascending: true }),
    supabase
      .from('invoice_items')
      .select('id, invoice_id, hsn_code, product_name, unit, quantity, tax_rate_bps, taxable_paise, cgst_paise, sgst_paise, igst_paise, cess_paise')
      .eq('business_id', businessId),
    supabase
      .from('credit_notes')
      .select('id, invoice_id, customer_id, buyer_snapshot, credit_note_number, credit_note_date, status, reason, taxable_paise, cgst_paise, sgst_paise, igst_paise, cess_paise, total_paise')
      .eq('business_id', businessId)
      .gte('credit_note_date', startDate)
      .lte('credit_note_date', endDate)
      .order('credit_note_date', { ascending: true }),
    supabase
      .from('purchases')
      .select('id, supplier_id, bill_number, bill_date, status, input_tax_credit, taxable_paise, cgst_paise, sgst_paise, igst_paise, total_paise')
      .eq('business_id', businessId)
      .gte('bill_date', startDate)
      .lte('bill_date', endDate)
      .order('bill_date', { ascending: true }),
    supabase
      .from('supplier_returns')
      .select('id, purchase_id, supplier_id, return_date, reason, status, taxable_paise, cgst_paise, sgst_paise, igst_paise, total_paise')
      .eq('business_id', businessId)
      .gte('return_date', startDate)
      .lte('return_date', endDate)
      .order('return_date', { ascending: true }),
    supabase
      .from('returns')
      .select('id, invoice_id, credit_note_id, return_date, status, platform_return_id')
      .eq('business_id', businessId)
      .gte('return_date', startDate)
      .lte('return_date', endDate),
    supabase
      .from('settlements')
      .select('id, settlement_ref, payout_date, status, gross_sales_paise, returns_paise, commission_paise, shipping_paise, other_fees_paise, tds_paise, tcs_paise, net_payout_paise, expected_net_payout_paise, reconciliation_diff_paise, has_reconciliation_mismatch')
      .eq('business_id', businessId)
      .gte('period_start', startDate)
      .lte('period_end', endDate)
      .order('payout_date', { ascending: true }),
    supabase
      .from('settlement_lines')
      .select('id', { count: 'exact', head: true })
      .eq('business_id', businessId)
      .eq('is_matched', false),
    supabase
      .from('import_rows')
      .select('id', { count: 'exact', head: true })
      .eq('business_id', businessId)
      .eq('status', 'duplicate'),
  ]);

  const defaultGst = (gstRegs ?? []).find((g) => g.is_default) ?? (gstRegs ?? [])[0];
  const custMap = new Map((customers ?? []).map((c) => [c.id, c]));
  const supMap = new Map((suppliers ?? []).map((s) => [s.id, s]));
  const invNoMap = new Map((invoices ?? []).map((i) => [i.id, i.invoice_number]));
  const prMap = new Map((purchases ?? []).map((p) => [p.id, p]));

  const invoiceIdSet = new Set((invoices ?? []).map((i) => i.id));
  const todayIst = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

  const bundle: GstReportInputBundle = {
    businessName,
    sellerGstin: defaultGst?.gstin ?? null,
    sellerStateCode: defaultGst?.state_code ?? biz?.default_state_code ?? '',
    periodLabel: label,
    startDate,
    endDate,
    generatedOn: todayIst,
    invoices: (invoices ?? []).map((i) => {
      const sellerSnap = (i.seller_snapshot ?? {}) as Record<string, string | null | undefined>;
      const buyerSnap = (i.buyer_snapshot ?? {}) as Record<string, string | null | undefined>;
      const cust = i.customer_id ? custMap.get(i.customer_id) : undefined;
      return {
        id: i.id,
        invoice_number: i.invoice_number,
        invoice_date: i.invoice_date,
        status: i.status,
        source: i.source,
        place_of_supply_state_code: i.place_of_supply_state_code,
        customer_name: (buyerSnap.name ?? cust?.name ?? 'Walk-in Customer').trim() || 'Walk-in Customer',
        customer_gstin: (buyerSnap.gstin ?? cust?.gstin ?? null) || null,
        seller_gstin: (sellerSnap.gstin ?? defaultGst?.gstin ?? null) || null,
        seller_state_code: (sellerSnap.state_code ?? defaultGst?.state_code ?? biz?.default_state_code ?? null) || null,
        taxable_paise: i.taxable_paise,
        cgst_paise: i.cgst_paise,
        sgst_paise: i.sgst_paise,
        igst_paise: i.igst_paise,
        cess_paise: i.cess_paise,
        total_paise: i.total_paise,
        has_tax_mismatch: i.has_tax_mismatch,
        calculated_tax_paise: i.calculated_tax_paise,
        mismatch_note: i.mismatch_note,
      };
    }),
    invoiceItems: (invItems ?? [])
      .filter((it) => invoiceIdSet.has(it.invoice_id))
      .map((it) => ({
        id: it.id,
        invoice_id: it.invoice_id,
        hsn_code: it.hsn_code,
        product_name: it.product_name,
        unit: it.unit,
        quantity: Number(it.quantity),
        tax_rate_bps: it.tax_rate_bps,
        taxable_paise: it.taxable_paise,
        cgst_paise: it.cgst_paise,
        sgst_paise: it.sgst_paise,
        igst_paise: it.igst_paise,
        cess_paise: it.cess_paise,
      })),
    creditNotes: (creditNotes ?? []).map((cn) => {
      const buyerSnap = (cn.buyer_snapshot ?? {}) as Record<string, string | null | undefined>;
      const cust = cn.customer_id ? custMap.get(cn.customer_id) : undefined;
      return {
        id: cn.id,
        invoice_id: cn.invoice_id,
        original_invoice_number: cn.invoice_id ? (invNoMap.get(cn.invoice_id) ?? null) : null,
        credit_note_number: cn.credit_note_number,
        credit_note_date: cn.credit_note_date,
        status: cn.status,
        customer_gstin: (buyerSnap.gstin ?? cust?.gstin ?? null) || null,
        reason: cn.reason,
        taxable_paise: cn.taxable_paise,
        cgst_paise: cn.cgst_paise,
        sgst_paise: cn.sgst_paise,
        igst_paise: cn.igst_paise,
        cess_paise: cn.cess_paise,
        total_paise: cn.total_paise,
      };
    }),
    purchases: (purchases ?? []).map((p) => {
      const sup = supMap.get(p.supplier_id);
      return {
        id: p.id,
        bill_number: p.bill_number,
        bill_date: p.bill_date,
        status: p.status,
        supplier_name: sup?.name ?? 'Supplier',
        supplier_gstin: sup?.gstin ?? null,
        input_tax_credit: (p.input_tax_credit === 'yes' || p.input_tax_credit === 'no' ? p.input_tax_credit : 'ask_ca'),
        taxable_paise: p.taxable_paise,
        cgst_paise: p.cgst_paise,
        sgst_paise: p.sgst_paise,
        igst_paise: p.igst_paise,
        cess_paise: 0,
        total_paise: p.total_paise,
      };
    }),
    supplierReturns: (supplierReturns ?? []).map((sr) => {
      const pr = prMap.get(sr.purchase_id);
      const sup = supMap.get(sr.supplier_id);
      return {
        id: sr.id,
        purchase_id: sr.purchase_id,
        original_bill_number: pr?.bill_number ?? null,
        supplier_gstin: sup?.gstin ?? null,
        purchase_itc: pr?.input_tax_credit === 'yes' || pr?.input_tax_credit === 'no' ? pr.input_tax_credit : 'ask_ca',
        return_date: sr.return_date,
        reason: sr.reason,
        status: sr.status,
        taxable_paise: sr.taxable_paise,
        cgst_paise: sr.cgst_paise,
        sgst_paise: sr.sgst_paise,
        igst_paise: sr.igst_paise,
        total_paise: sr.total_paise,
      };
    }),
    returns: (returns ?? []).map((r) => ({
      id: r.id,
      invoice_id: r.invoice_id,
      credit_note_id: r.credit_note_id,
      return_date: r.return_date,
      status: r.status,
      platform_return_id: r.platform_return_id,
    })),
    settlements: (settlements ?? []).map((s) => ({
      id: s.id,
      settlement_ref: s.settlement_ref,
      payout_date: s.payout_date,
      status: s.status,
      gross_sales_paise: s.gross_sales_paise,
      returns_paise: s.returns_paise,
      commission_paise: s.commission_paise,
      shipping_paise: s.shipping_paise,
      other_fees_paise: s.other_fees_paise,
      tds_paise: s.tds_paise,
      tcs_paise: s.tcs_paise,
      net_payout_paise: s.net_payout_paise,
      expected_net_payout_paise: s.expected_net_payout_paise,
      reconciliation_diff_paise: s.reconciliation_diff_paise,
      has_reconciliation_mismatch: s.has_reconciliation_mismatch,
    })),
    importMeta: {
      unmatched_settlement_lines: unmatchedLinesCount ?? 0,
      duplicate_import_rows: dupImportRowsCount ?? 0,
    },
  };

  return { allowed: true, role, businessId, businessName, bundle };
}
