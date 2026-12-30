'use server';

import { revalidatePath } from 'next/cache';
import { requireActiveWorkspace } from '@/lib/auth';
import {
  bpsToPercentString,
  buildGstExportFilename,
  buildWorkingReportCsv,
  buildWorkingReportXlsxBuffer,
  paiseToRupeesString,
} from '@/lib/gst-export';
import { loadGstWorkspaceAndBundle } from '@/lib/gst-report-loader';
import {
  buildGstr1Report,
  buildGstr3bReport,
  buildMarketplaceReconciliation,
  buildTaxSummary,
  runGstValidation,
  type GstPeriodFilter,
} from '@/lib/gst-reports';
import { createClient } from '@/lib/supabase/server';

export type GstExportKey =
  | 'gstr1'
  | 'gstr3b'
  | 'b2b'
  | 'b2c'
  | 'credit-notes'
  | 'debit-notes'
  | 'hsn'
  | 'tax-summary'
  | 'reconciliation'
  | 'validation';

export async function exportGstReportAction(
  reportKey: GstExportKey,
  format: 'csv' | 'xlsx',
  filter: GstPeriodFilter
): Promise<{
  ok: boolean;
  error?: string;
  fileName?: string;
  mimeType?: string;
  content?: string; // UTF-8 string for CSV, base64 for XLSX
}> {
  try {
    const loaded = await loadGstWorkspaceAndBundle(filter, '/app/gst-reports');
    if (!loaded.allowed || !loaded.bundle) {
      return { ok: false, error: 'Only owners, admins, or accountants can export GST reports.' };
    }
    const b = loaded.bundle;
    let title = '';
    let headers: string[] = [];
    let rows: Array<Array<string | number>> = [];

    if (reportKey === 'gstr1') {
      const r = buildGstr1Report(b);
      title = `GSTR-1 Working Summary — ${b.businessName} (${b.sellerGstin || 'Unregistered'})`;
      headers = ['Section', 'Invoice / Note No.', 'Date', 'Recipient GSTIN', 'Place of Supply', 'Taxable (INR)', 'CGST (INR)', 'SGST (INR)', 'IGST (INR)', 'Cess (INR)', 'Total (INR)'];
      rows = [
        ...r.b2b.map((i) => ['B2B', i.invoice_number, i.invoice_date, i.customer_gstin ?? '', i.place_of_supply_state_code ?? '', paiseToRupeesString(i.taxable_paise), paiseToRupeesString(i.cgst_paise), paiseToRupeesString(i.sgst_paise), paiseToRupeesString(i.igst_paise), paiseToRupeesString(i.cess_paise), paiseToRupeesString(i.total_paise)]),
        ...r.b2cl.map((i) => ['B2CL', i.invoice_number, i.invoice_date, '', i.place_of_supply_state_code ?? '', paiseToRupeesString(i.taxable_paise), paiseToRupeesString(i.cgst_paise), paiseToRupeesString(i.sgst_paise), paiseToRupeesString(i.igst_paise), paiseToRupeesString(i.cess_paise), paiseToRupeesString(i.total_paise)]),
        ...r.b2cs.map((i) => ['B2CS', i.invoice_number, i.invoice_date, '', i.place_of_supply_state_code ?? '', paiseToRupeesString(i.taxable_paise), paiseToRupeesString(i.cgst_paise), paiseToRupeesString(i.sgst_paise), paiseToRupeesString(i.igst_paise), paiseToRupeesString(i.cess_paise), paiseToRupeesString(i.total_paise)]),
        ...r.creditNotesFinal.map((cn) => ['CDNR/CN', cn.credit_note_number, cn.credit_note_date, cn.customer_gstin ?? '', '', paiseToRupeesString(-cn.taxable_paise), paiseToRupeesString(-cn.cgst_paise), paiseToRupeesString(-cn.sgst_paise), paiseToRupeesString(-cn.igst_paise), paiseToRupeesString(-cn.cess_paise), paiseToRupeesString(-cn.total_paise)]),
      ];
    } else if (reportKey === 'gstr3b') {
      const r = buildGstr3bReport(b);
      title = `GSTR-3B Working Summary — ${b.businessName} (${b.sellerGstin || 'Unregistered'})`;
      headers = ['Line Item', 'Taxable (INR)', 'IGST (INR)', 'CGST (INR)', 'SGST (INR)', 'Cess (INR)'];
      rows = [
        ['Outward taxable supplies (net of CN)', paiseToRupeesString(r.outwardTaxable.taxablePaise), paiseToRupeesString(r.outwardTaxable.igstPaise), paiseToRupeesString(r.outwardTaxable.cgstPaise), paiseToRupeesString(r.outwardTaxable.sgstPaise), paiseToRupeesString(r.outwardTaxable.cessPaise)],
        ['Nil-rated / Exempt outward supplies', paiseToRupeesString(r.outwardNilOrExempt.taxablePaise), '0.00', '0.00', '0.00', '0.00'],
        ['Eligible ITC (confirmed yes)', paiseToRupeesString(r.itcEligible.taxablePaise), paiseToRupeesString(r.itcEligible.igstPaise), paiseToRupeesString(r.itcEligible.cgstPaise), paiseToRupeesString(r.itcEligible.sgstPaise), paiseToRupeesString(r.itcEligible.cessPaise)],
        ['Ineligible ITC (no)', paiseToRupeesString(r.itcIneligible.taxablePaise), paiseToRupeesString(r.itcIneligible.igstPaise), paiseToRupeesString(r.itcIneligible.cgstPaise), paiseToRupeesString(r.itcIneligible.sgstPaise), paiseToRupeesString(r.itcIneligible.cessPaise)],
        ['Unconfirmed ITC (Ask CA — excluded)', paiseToRupeesString(r.itcUnconfirmedAskCa.taxablePaise), paiseToRupeesString(r.itcUnconfirmedAskCa.igstPaise), paiseToRupeesString(r.itcUnconfirmedAskCa.cgstPaise), paiseToRupeesString(r.itcUnconfirmedAskCa.sgstPaise), paiseToRupeesString(r.itcUnconfirmedAskCa.cessPaise)],
        ['ITC Reversals (supplier returns)', paiseToRupeesString(r.itcReversals.taxablePaise), paiseToRupeesString(r.itcReversals.igstPaise), paiseToRupeesString(r.itcReversals.cgstPaise), paiseToRupeesString(r.itcReversals.sgstPaise), paiseToRupeesString(r.itcReversals.cessPaise)],
        ['Estimated Net Tax Liability', '', paiseToRupeesString(r.netTaxLiability.igstPaise), paiseToRupeesString(r.netTaxLiability.cgstPaise), paiseToRupeesString(r.netTaxLiability.sgstPaise), paiseToRupeesString(r.netTaxLiability.cessPaise)],
      ];
    } else if (reportKey === 'b2b') {
      const r = buildGstr1Report(b);
      title = `B2B Sales Working Report — ${b.businessName}`;
      headers = ['Invoice No.', 'Date', 'Recipient GSTIN', 'Recipient Name', 'Place of Supply', 'Rate', 'Taxable (INR)', 'CGST (INR)', 'SGST (INR)', 'IGST (INR)', 'Total (INR)', 'Validation'];
      rows = [...r.b2b, ...r.b2bInvalid].map((i) => [
        i.invoice_number, i.invoice_date, i.customer_gstin ?? '', i.customer_name, i.place_of_supply_state_code ?? '', bpsToPercentString(i.effectiveRateBps), paiseToRupeesString(i.taxable_paise), paiseToRupeesString(i.cgst_paise), paiseToRupeesString(i.sgst_paise), paiseToRupeesString(i.igst_paise), paiseToRupeesString(i.total_paise), i.bucket === 'B2B_INVALID_GSTIN' ? 'INVALID GSTIN' : 'OK',
      ]);
    } else if (reportKey === 'b2c') {
      const r = buildGstr1Report(b);
      title = `B2C Sales Working Report — ${b.businessName}`;
      headers = ['Category', 'Invoice No.', 'Date', 'Place of Supply', 'Rate', 'Taxable (INR)', 'Tax (INR)', 'Total (INR)'];
      rows = [
        ...r.b2cl.map((i) => ['B2CL', i.invoice_number, i.invoice_date, i.place_of_supply_state_code ?? '', bpsToPercentString(i.effectiveRateBps), paiseToRupeesString(i.taxable_paise), paiseToRupeesString(i.cgst_paise + i.sgst_paise + i.igst_paise), paiseToRupeesString(i.total_paise)]),
        ...r.b2cs.map((i) => ['B2CS', i.invoice_number, i.invoice_date, i.place_of_supply_state_code ?? '', bpsToPercentString(i.effectiveRateBps), paiseToRupeesString(i.taxable_paise), paiseToRupeesString(i.cgst_paise + i.sgst_paise + i.igst_paise), paiseToRupeesString(i.total_paise)]),
      ];
    } else if (reportKey === 'credit-notes') {
      title = `Credit Notes Working Report — ${b.businessName}`;
      headers = ['Credit Note No.', 'Date', 'Original Invoice', 'Customer GSTIN', 'Reason', 'Taxable (INR)', 'CGST (INR)', 'SGST (INR)', 'IGST (INR)', 'Total (INR)', 'Status'];
      rows = b.creditNotes.map((cn) => [
        cn.credit_note_number, cn.credit_note_date, cn.original_invoice_number ?? '', cn.customer_gstin ?? '', cn.reason ?? '', paiseToRupeesString(cn.taxable_paise), paiseToRupeesString(cn.cgst_paise), paiseToRupeesString(cn.sgst_paise), paiseToRupeesString(cn.igst_paise), paiseToRupeesString(cn.total_paise), cn.status,
      ]);
    } else if (reportKey === 'debit-notes') {
      title = `Debit Notes / Supplier Returns Working Report — ${b.businessName}`;
      headers = ['Original Purchase Bill', 'Return Date', 'Supplier GSTIN', 'Reason', 'Taxable (INR)', 'CGST (INR)', 'SGST (INR)', 'IGST (INR)', 'Total (INR)', 'Status'];
      rows = b.supplierReturns.map((sr) => [
        sr.original_bill_number ?? '', sr.return_date, sr.supplier_gstin ?? '', sr.reason ?? '', paiseToRupeesString(sr.taxable_paise), paiseToRupeesString(sr.cgst_paise), paiseToRupeesString(sr.sgst_paise), paiseToRupeesString(sr.igst_paise), paiseToRupeesString(sr.total_paise), sr.status,
      ]);
    } else if (reportKey === 'hsn') {
      const r = buildGstr1Report(b);
      title = `HSN-wise Summary — ${b.businessName}`;
      headers = ['HSN Code', 'Description', 'UQC', 'Quantity', 'GST Rate', 'Taxable (INR)', 'CGST (INR)', 'SGST (INR)', 'IGST (INR)', 'Cess (INR)'];
      rows = r.hsnSummary.map((h) => [
        h.hsnCode, h.description, h.uqc, h.quantity, bpsToPercentString(h.taxRateBps), paiseToRupeesString(h.taxablePaise), paiseToRupeesString(h.cgstPaise), paiseToRupeesString(h.sgstPaise), paiseToRupeesString(h.igstPaise), paiseToRupeesString(h.cessPaise),
      ]);
    } else if (reportKey === 'tax-summary') {
      const s = buildTaxSummary(b);
      title = `GST Tax Summary — ${b.businessName}`;
      headers = ['Month', 'Taxable Sales (INR)', 'GST Collected (INR)', 'Confirmed Input Tax (INR)', 'Est. Net Liability (INR)'];
      rows = s.monthly.map((m) => [
        m.month, paiseToRupeesString(m.taxableSalesPaise), paiseToRupeesString(m.gstCollectedPaise), paiseToRupeesString(m.inputTaxPaise), paiseToRupeesString(m.netLiabilityPaise),
      ]);
    } else if (reportKey === 'reconciliation') {
      const rec = buildMarketplaceReconciliation(b);
      title = `Marketplace GST Reconciliation — ${b.businessName}`;
      headers = ['Invoice No.', 'Date', 'Reported Taxable (INR)', 'Reported GST (INR)', 'Calculated GST (INR)', 'Note'];
      rows = rec.mismatchedInvoices.map((i) => [
        i.invoice_number, i.invoice_date, paiseToRupeesString(i.taxable_paise), paiseToRupeesString(i.cgst_paise + i.sgst_paise + i.igst_paise), paiseToRupeesString(i.calculated_tax_paise ?? 0), i.mismatch_note ?? 'Mismatch flagged',
      ]);
    } else {
      const val = runGstValidation(b);
      title = `GST Validation Report — ${b.businessName}`;
      headers = ['Severity', 'Code', 'Entity Type', 'Reference', 'Message'];
      rows = val.issues.map((it) => [it.severity.toUpperCase(), it.code, it.entityType, it.reference, it.message]);
    }

    const fileName = buildGstExportFilename(reportKey, b.startDate, b.endDate, format);
    if (format === 'csv') {
      return {
        ok: true,
        fileName,
        mimeType: 'text/csv;charset=utf-8;',
        content: buildWorkingReportCsv(title, b.periodLabel, headers, rows),
      };
    }

    const buf = await buildWorkingReportXlsxBuffer(title, b.periodLabel, headers, rows);
    return {
      ok: true,
      fileName,
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      content: buf.toString('base64'),
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Export failed.' };
  }
}

export async function updatePurchaseItcAction(
  purchaseId: string,
  itcStatus: 'yes' | 'no' | 'ask_ca'
): Promise<{ ok: boolean; error?: string }> {
  try {
    const workspace = await requireActiveWorkspace('/app/gst-reports/gstr-3b');
    if (!['owner', 'admin'].includes(workspace.activeBusiness.role)) {
      return { ok: false, error: 'Only owners or admins can update ITC eligibility.' };
    }
    if (!['yes', 'no', 'ask_ca'].includes(itcStatus)) {
      return { ok: false, error: 'Invalid ITC eligibility value.' };
    }

    const supabase = await createClient();
    const { error } = await supabase
      .from('purchases')
      .update({ input_tax_credit: itcStatus })
      .eq('id', purchaseId)
      .eq('business_id', workspace.activeBusiness.id);

    if (error) return { ok: false, error: error.message };
    revalidatePath('/app/gst-reports');
    revalidatePath('/app/gst-reports/gstr-3b');
    revalidatePath('/app/gst-reports/tax-summary');
    revalidatePath('/app/gst-reports/validation');
    revalidatePath('/app/purchases');
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Could not update ITC status.' };
  }
}
