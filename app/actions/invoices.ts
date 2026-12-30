'use server';

import { revalidatePath } from 'next/cache';
import { requireActiveWorkspace } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { getFinancialYearCode } from '@/lib/validation';

export interface InvoiceActionResult<T = undefined> {
  ok: boolean;
  message?: string;
  error?: string;
  data?: T;
}

export interface DraftInvoiceLineInput {
  variantId?: string;
  orderItemId?: string;
  productName: string;
  variantLabel?: string;
  hsnCode?: string;
  unit: string;
  taxRateId?: string;
  quantity: number;
  unitPricePaise: number;
  priceIncludesGst: boolean;
  discountBps?: number;
  discountPaise?: number;
}

export interface SaveDraftInvoicePayload {
  id?: string;
  gstRegistrationId?: string;
  customerId?: string | null;
  walkInName?: string;
  walkInPhone?: string;
  invoiceDate: string;
  placeOfSupplyStateCode: string;
  stockLocationId: string;
  notes?: string;
  items: DraftInvoiceLineInput[];
}

async function requireInvoiceOps() {
  const workspace = await requireActiveWorkspace('/app/invoices');
  if (!['owner', 'admin', 'staff'].includes(workspace.activeBusiness.role)) {
    throw new Error('You do not have permission to create or edit invoices.');
  }
  return {
    businessId: workspace.activeBusiness.id,
    userId: workspace.user.id,
    role: workspace.activeBusiness.role,
  };
}

export async function saveDraftInvoiceAction(
  payload: SaveDraftInvoicePayload
): Promise<InvoiceActionResult<{ id: string }>> {
  try {
    const { businessId, userId } = await requireInvoiceOps();
    if (!payload.invoiceDate || !/^\d{4}-\d{2}-\d{2}$/.test(payload.invoiceDate)) {
      return { ok: false, error: 'Please select a valid invoice date.' };
    }
    if (!payload.placeOfSupplyStateCode || !/^[0-9]{2}$/.test(payload.placeOfSupplyStateCode)) {
      return { ok: false, error: 'Please select the place of supply state.' };
    }
    if (!payload.stockLocationId) {
      return { ok: false, error: 'Please select a stock location.' };
    }
    if (!payload.items || payload.items.length === 0) {
      return { ok: false, error: 'Add at least one item.' };
    }

    for (const item of payload.items) {
      if (!item.productName.trim()) return { ok: false, error: 'Every item needs a product name.' };
      if (!Number.isFinite(item.quantity) || item.quantity <= 0) {
        return { ok: false, error: `Invalid quantity for "${item.productName}".` };
      }
      if (!Number.isInteger(item.unitPricePaise) || item.unitPricePaise < 0) {
        return { ok: false, error: `Invalid price for "${item.productName}".` };
      }
    }

    const fyCode = getFinancialYearCode(new Date(`${payload.invoiceDate}T12:00:00+05:30`));
    const supabase = await createClient();

    // Draft placeholder number (always unique per draft, replaced on Finalise atomically).
    const draftNo = `DFT-${Date.now().toString(36).toUpperCase().slice(-8)}`;
    const buyerSnap = payload.customerId
      ? {}
      : {
          name: (payload.walkInName ?? '').trim() || 'Walk-in Customer',
          phone: (payload.walkInPhone ?? '').trim(),
        };

    let invoiceId = payload.id;

    if (invoiceId) {
      const { error: uErr } = await supabase
        .from('invoices')
        .update({
          gst_registration_id: payload.gstRegistrationId || null,
          customer_id: payload.customerId || null,
          invoice_date: payload.invoiceDate,
          financial_year: fyCode,
          place_of_supply_state_code: payload.placeOfSupplyStateCode,
          stock_location_id: payload.stockLocationId,
          buyer_snapshot: buyerSnap,
          notes: payload.notes?.trim() || null,
        })
        .eq('id', invoiceId)
        .eq('business_id', businessId)
        .eq('status', 'draft');
      if (uErr) return { ok: false, error: uErr.message };

      await supabase
        .from('invoice_items')
        .delete()
        .eq('invoice_id', invoiceId)
        .eq('business_id', businessId);
    } else {
      const { data: created, error: cErr } = await supabase
        .from('invoices')
        .insert({
          business_id: businessId,
          gst_registration_id: payload.gstRegistrationId || null,
          customer_id: payload.customerId || null,
          platform_code: 'direct',
          source: 'bikribill',
          status: 'draft',
          invoice_number: draftNo,
          financial_year: fyCode,
          invoice_date: payload.invoiceDate,
          place_of_supply_state_code: payload.placeOfSupplyStateCode,
          stock_location_id: payload.stockLocationId,
          buyer_snapshot: buyerSnap,
          notes: payload.notes?.trim() || null,
          created_by: userId,
        })
        .select('id')
        .single();
      if (cErr || !created) return { ok: false, error: cErr?.message || 'Could not create draft.' };
      invoiceId = created.id;
    }

    // Store raw line inputs on draft; authoritative totals are recomputed on the server inside finalise_invoice().
    const lineRows = payload.items.map((item) => ({
      business_id: businessId,
      invoice_id: invoiceId!,
      variant_id: item.variantId || null,
      order_item_id: item.orderItemId || null,
      product_name: item.productName.trim(),
      variant_label: item.variantLabel?.trim() || null,
      hsn_code: item.hsnCode?.trim() || null,
      unit: item.unit || 'PCS',
      tax_rate_id: item.taxRateId || null,
      tax_rate_bps: 0,
      quantity: item.quantity,
      unit_price_paise: item.unitPricePaise,
      price_includes_gst: Boolean(item.priceIncludesGst),
      discount_bps: Math.max(0, Math.min(10000, Math.round(item.discountBps ?? 0))),
      discount_paise: Math.max(0, Math.round(item.discountPaise ?? 0)),
      taxable_paise: 0,
      cgst_paise: 0,
      sgst_paise: 0,
      igst_paise: 0,
      cess_paise: 0,
      line_total_paise: 0,
    }));

    const { error: liErr } = await supabase.from('invoice_items').insert(lineRows);
    if (liErr) return { ok: false, error: liErr.message };

    revalidatePath('/app/invoices');
    revalidatePath(`/app/invoices/${invoiceId}`);
    return { ok: true, message: 'Draft saved.', data: { id: invoiceId } };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Could not save draft.' };
  }
}

export async function finaliseInvoiceAction(
  invoiceId: string,
  finaliseKey: string
): Promise<InvoiceActionResult<{ id: string; invoiceNumber: string }>> {
  try {
    await requireInvoiceOps();
    const supabase = await createClient();

    const { data, error } = await supabase.rpc('finalise_invoice', {
      p_invoice_id: invoiceId,
      p_finalise_key: finaliseKey || undefined,
    });

    if (error) return { ok: false, error: error.message };
    const result = (data ?? {}) as { id?: string; invoice_number?: string };
    revalidatePath('/app/invoices');
    revalidatePath(`/app/invoices/${invoiceId}`);
    revalidatePath('/app/stock');
    return {
      ok: true,
      message: `Invoice ${result.invoice_number ?? ''} finalised.`,
      data: { id: result.id ?? invoiceId, invoiceNumber: result.invoice_number ?? '' },
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Could not finalise invoice.' };
  }
}

export async function cancelInvoiceAction(
  invoiceId: string,
  reason: string
): Promise<InvoiceActionResult> {
  try {
    const workspace = await requireActiveWorkspace('/app/invoices');
    if (workspace.activeBusiness.role !== 'owner' && workspace.activeBusiness.role !== 'admin') {
      return { ok: false, error: 'Only owners or admins can cancel a final invoice.' };
    }
    const cleanReason = reason.trim();
    if (!cleanReason) {
      return { ok: false, error: 'Please enter a reason for cancelling this invoice.' };
    }

    const supabase = await createClient();
    const { error } = await supabase.rpc('cancel_invoice', {
      p_invoice_id: invoiceId,
      p_reason: cleanReason,
    });

    if (error) return { ok: false, error: error.message };
    revalidatePath('/app/invoices');
    revalidatePath(`/app/invoices/${invoiceId}`);
    revalidatePath('/app/stock');
    return { ok: true, message: 'Invoice cancelled and stock restored.' };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Could not cancel invoice.' };
  }
}
