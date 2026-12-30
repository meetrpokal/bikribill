'use server';

import { revalidatePath } from 'next/cache';
import { requireActiveWorkspace } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';

export interface StockActionResult {
  ok: boolean;
  message?: string;
  error?: string;
}

async function requireStockRole() {
  const workspace = await requireActiveWorkspace('/app/stock');
  const role = workspace.activeBusiness.role;
  if (!['owner', 'admin', 'staff'].includes(role)) {
    throw new Error('You do not have permission to update stock.');
  }
  return { businessId: workspace.activeBusiness.id };
}

export async function recordStockAction(formData: FormData): Promise<StockActionResult> {
  try {
    const { businessId } = await requireStockRole();
    const action = String(formData.get('action') ?? '').trim();
    const variantId = String(formData.get('variantId') ?? '').trim();
    const locationId = String(formData.get('locationId') ?? '').trim();
    const quantity = Number(formData.get('quantity') ?? '0');
    const notes = String(formData.get('notes') ?? '').trim();

    if (!variantId || !locationId) {
      return { ok: false, error: 'Please select a variant and stock location.' };
    }
    if (!Number.isFinite(quantity) || quantity <= 0) {
      return { ok: false, error: 'Quantity must be greater than zero.' };
    }
    if (action === 'reduce' && !notes) {
      return { ok: false, error: 'Please enter a reason when reducing stock.' };
    }

    const supabase = await createClient();
    const { error } = await supabase.rpc('record_stock_movement', {
      p_business_id: businessId,
      p_variant_id: variantId,
      p_location_id: locationId,
      p_action: action,
      p_quantity: quantity,
      p_notes: notes || undefined,
    });

    if (error) return { ok: false, error: error.message };
    revalidatePath('/app/stock');
    return { ok: true, message: 'Stock movement saved.' };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Could not update stock.' };
  }
}

export async function transferStockAction(formData: FormData): Promise<StockActionResult> {
  try {
    const { businessId } = await requireStockRole();
    const variantId = String(formData.get('variantId') ?? '').trim();
    const fromLocationId = String(formData.get('fromLocationId') ?? '').trim();
    const toLocationId = String(formData.get('toLocationId') ?? '').trim();
    const quantity = Number(formData.get('quantity') ?? '0');
    const notes = String(formData.get('notes') ?? '').trim();

    if (!variantId || !fromLocationId || !toLocationId) {
      return { ok: false, error: 'Select variant, source location and destination location.' };
    }
    if (fromLocationId === toLocationId) {
      return { ok: false, error: 'Choose two different locations for a transfer.' };
    }
    if (!Number.isFinite(quantity) || quantity <= 0) {
      return { ok: false, error: 'Transfer quantity must be greater than zero.' };
    }

    const supabase = await createClient();
    const { error } = await supabase.rpc('transfer_stock', {
      p_business_id: businessId,
      p_variant_id: variantId,
      p_from_location_id: fromLocationId,
      p_to_location_id: toLocationId,
      p_quantity: quantity,
      p_notes: notes || undefined,
    });

    if (error) return { ok: false, error: error.message };
    revalidatePath('/app/stock');
    return { ok: true, message: 'Stock transfer completed.' };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Could not transfer stock.' };
  }
}
