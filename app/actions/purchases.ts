'use server';

import { revalidatePath } from 'next/cache';
import { requireActiveWorkspace } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';

export interface PurchaseResult<T = undefined> {
  ok: boolean;
  message?: string;
  error?: string;
  data?: T;
}

export interface PurchaseItemInput {
  variantId?: string;
  productName: string;
  hsnCode?: string;
  unit: string;
  taxRateId?: string;
  quantity: number;
  unitPricePaise: number;
  priceIncludesGst: boolean;
  discountBps?: number;
}

export interface SavePurchasePayload {
  id?: string;
  supplierId: string;
  billNumber: string;
  billDate: string;
  gstRegistrationId?: string;
  stockLocationId: string;
  inputTaxCredit: 'yes' | 'no' | 'ask_ca';
  notes?: string;
  items: PurchaseItemInput[];
}

async function requirePurchaseRole() {
  const workspace = await requireActiveWorkspace('/app/purchases');
  if (!['owner', 'admin'].includes(workspace.activeBusiness.role)) {
    throw new Error('Only owners or admins can manage purchases.');
  }
  return { businessId: workspace.activeBusiness.id, userId: workspace.user.id };
}

export async function saveDraftPurchaseAction(
  payload: SavePurchasePayload
): Promise<PurchaseResult<{ id: string }>> {
  try {
    const { businessId } = await requirePurchaseRole();
    const billNumber = payload.billNumber.trim();
    if (!payload.supplierId) return { ok: false, error: 'Please select a supplier.' };
    if (!billNumber) return { ok: false, error: 'Supplier bill number is required.' };
    if (!payload.billDate || !/^\d{4}-\d{2}-\d{2}$/.test(payload.billDate)) {
      return { ok: false, error: 'Valid bill date is required.' };
    }
    if (!payload.stockLocationId) return { ok: false, error: 'Please select a stock location.' };
    if (!['yes', 'no', 'ask_ca'].includes(payload.inputTaxCredit)) {
      return { ok: false, error: 'Invalid input tax credit option.' };
    }
    if (!payload.items || payload.items.length === 0) return { ok: false, error: 'Add at least one item.' };

    for (const it of payload.items) {
      if (!it.productName.trim()) return { ok: false, error: 'Every item needs a product name.' };
      if (!Number.isFinite(it.quantity) || it.quantity <= 0) {
        return { ok: false, error: `Invalid quantity for "${it.productName}".` };
      }
      if (!Number.isInteger(it.unitPricePaise) || it.unitPricePaise < 0) {
        return { ok: false, error: `Invalid price for "${it.productName}".` };
      }
      const discBps = it.discountBps ?? 0;
      if (!Number.isFinite(discBps) || discBps < 0 || discBps > 10000) {
        return { ok: false, error: `Discount for "${it.productName}" must be between 0% and 100%.` };
      }
    }

    const supabase = await createClient();
    const { data: purchaseId, error } = await supabase.rpc('save_draft_purchase_atomic', {
      p_business_id: businessId,
      p_purchase_id: payload.id || undefined,
      p_supplier_id: payload.supplierId,
      p_bill_number: billNumber,
      p_bill_date: payload.billDate,
      p_gst_registration_id: payload.gstRegistrationId || undefined,
      p_stock_location_id: payload.stockLocationId,
      p_input_tax_credit: payload.inputTaxCredit,
      p_notes: payload.notes?.trim() || undefined,
      p_items: payload.items.map((it) => ({
        variant_id: it.variantId || null,
        product_name: it.productName.trim(),
        hsn_code: it.hsnCode?.trim() || null,
        unit: it.unit || 'PCS',
        tax_rate_id: it.taxRateId || null,
        quantity: it.quantity,
        unit_price_paise: it.unitPricePaise,
        price_includes_gst: Boolean(it.priceIncludesGst),
        discount_bps: Math.round(it.discountBps ?? 0),
      })),
    });

    if (error || !purchaseId) {
      return {
        ok: false,
        error:
          error?.code === '23505'
            ? 'This supplier bill number already exists in this financial year.'
            : error?.message || 'Could not save purchase draft.',
      };
    }

    revalidatePath('/app/purchases');
    return { ok: true, message: payload.id ? 'Purchase draft updated.' : 'Purchase draft saved.', data: { id: String(purchaseId) } };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Could not save purchase.' };
  }
}

export async function finalisePurchaseAction(
  purchaseId: string,
  finaliseKey: string
): Promise<PurchaseResult<{ id: string; totalPaise: number }>> {
  try {
    await requirePurchaseRole();
    const supabase = await createClient();
    const { data, error } = await supabase.rpc('finalise_purchase', {
      p_purchase_id: purchaseId,
      p_finalise_key: finaliseKey || undefined,
    });
    if (error) return { ok: false, error: error.message };
    const res = (data ?? {}) as { id?: string; total_paise?: number };
    revalidatePath('/app/purchases');
    revalidatePath('/app/stock');
    revalidatePath('/app');
    return {
      ok: true,
      message: 'Purchase finalised and stock added.',
      data: { id: res.id ?? purchaseId, totalPaise: res.total_paise ?? 0 },
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Could not finalise purchase.' };
  }
}

export async function cancelPurchaseAction(purchaseId: string, reason: string): Promise<PurchaseResult> {
  try {
    await requirePurchaseRole();
    if (!reason.trim()) return { ok: false, error: 'Reason is required.' };
    const supabase = await createClient();
    const { error } = await supabase.rpc('cancel_purchase', {
      p_purchase_id: purchaseId,
      p_reason: reason.trim(),
    });
    if (error) return { ok: false, error: error.message };
    revalidatePath('/app/purchases');
    revalidatePath('/app/stock');
    revalidatePath('/app');
    return { ok: true, message: 'Purchase cancelled and stock reversed.' };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Could not cancel purchase.' };
  }
}

export async function createSupplierReturnAction(
  purchaseId: string,
  returnDate: string,
  reason: string,
  items: Array<{ purchase_item_id: string; quantity: number }>
): Promise<PurchaseResult> {
  try {
    await requirePurchaseRole();
    const valid = items.filter((i) => i.quantity > 0);
    if (valid.length === 0) return { ok: false, error: 'Enter at least one return quantity.' };
    const supabase = await createClient();
    const { error } = await supabase.rpc('create_supplier_return', {
      p_purchase_id: purchaseId,
      p_return_date: returnDate,
      p_reason: reason.trim(),
      p_items: valid,
    });
    if (error) return { ok: false, error: error.message };
    revalidatePath('/app/purchases');
    revalidatePath('/app/stock');
    revalidatePath('/app');
    return { ok: true, message: 'Supplier return saved and stock reduced.' };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Could not record supplier return.' };
  }
}
