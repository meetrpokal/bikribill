'use server';

import { revalidatePath } from 'next/cache';
import { requireActiveWorkspace } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { validateGstin, validatePincode } from '@/lib/validation';

export interface PartyActionResult {
  ok: boolean;
  message?: string;
  warning?: string;
  error?: string;
  created?: { id: string; name: string; state_code: string | null; gstin: string | null };
}

export async function savePartyAction(
  kind: 'customer' | 'supplier',
  formData: FormData
): Promise<PartyActionResult> {
  try {
    const workspace = await requireActiveWorkspace(kind === 'customer' ? '/app/customers' : '/app/suppliers');
    const role = workspace.activeBusiness.role;
    const allowed = kind === 'customer' ? ['owner', 'admin', 'staff'] : ['owner', 'admin'];
    if (!allowed.includes(role)) {
      return { ok: false, error: `You do not have permission to edit ${kind}s.` };
    }

    const businessId = workspace.activeBusiness.id;
    const userId = workspace.user.id;
    const id = String(formData.get('id') ?? '').trim();
    const name = String(formData.get('name') ?? '').trim();
    const phone = String(formData.get('phone') ?? '').trim();
    const email = String(formData.get('email') ?? '').trim();
    const addressLine1 = String(formData.get('addressLine1') ?? '').trim();
    const addressLine2 = String(formData.get('addressLine2') ?? '').trim();
    const city = String(formData.get('city') ?? '').trim();
    const stateCode = String(formData.get('stateCode') ?? '').trim();
    const pincode = String(formData.get('pincode') ?? '').trim();
    const rawGstin = String(formData.get('gstin') ?? '').trim();

    if (!name) return { ok: false, error: 'Name is required.' };
    if (stateCode && !/^[0-9]{2}$/.test(stateCode)) return { ok: false, error: 'Invalid state code.' };
    if (!validatePincode(pincode)) return { ok: false, error: 'Pincode must be 6 digits.' };

    let gstin: string | null = null;
    if (rawGstin) {
      const check = validateGstin(rawGstin, stateCode || undefined);
      if (!check.valid) return { ok: false, error: check.error };
      gstin = check.normalized;
    }

    const supabase = await createClient();
    const table = kind === 'customer' ? 'customers' : 'suppliers';

    // Soft duplicate check on phone or GSTIN (warns user, still allows saving).
    let warning: string | undefined;
    if (phone || gstin) {
      const filters: string[] = [];
      if (phone) filters.push(`phone.eq.${phone}`);
      if (gstin) filters.push(`gstin.eq.${gstin}`);
      const q = supabase
        .from(table)
        .select('id')
        .eq('business_id', businessId)
        .or(filters.join(','));
      const { data: dupes } = id ? await q.neq('id', id).limit(1) : await q.limit(1);
      if (dupes && dupes.length > 0) {
        warning = `Saved. Note: another ${kind} already shares this phone number or GSTIN.`;
      }
    }

    if (id) {
      const { error } = await supabase
        .from(table)
        .update({
          name,
          phone: phone || null,
          email: email || null,
          address_line1: addressLine1 || null,
          address_line2: addressLine2 || null,
          city: city || null,
          state_code: stateCode || null,
          pincode: pincode || null,
          gstin,
        })
        .eq('id', id)
        .eq('business_id', businessId);
      if (error) return { ok: false, error: error.message };
      revalidatePath(kind === 'customer' ? '/app/customers' : '/app/suppliers');
      return { ok: true, message: `${kind === 'customer' ? 'Customer' : 'Supplier'} updated.`, warning };
    }

    let created: { id: string; name: string | null; state_code: string | null; gstin: string | null } | null = null;
    let error: { message: string } | null = null;

    if (kind === 'customer') {
      const res = await supabase
        .from('customers')
        .insert({
          business_id: businessId,
          name,
          phone: phone || null,
          email: email || null,
          address_line1: addressLine1 || null,
          address_line2: addressLine2 || null,
          city: city || null,
          state_code: stateCode || null,
          pincode: pincode || null,
          gstin,
          customer_type: gstin ? 'b2b' : 'direct',
          is_active: true,
          created_by: userId,
        })
        .select('id, name, state_code, gstin')
        .single();
      created = res.data;
      error = res.error;
    } else {
      const res = await supabase
        .from('suppliers')
        .insert({
          business_id: businessId,
          name,
          phone: phone || null,
          email: email || null,
          address_line1: addressLine1 || null,
          address_line2: addressLine2 || null,
          city: city || null,
          state_code: stateCode || null,
          pincode: pincode || null,
          gstin,
          is_active: true,
          created_by: userId,
        })
        .select('id, name, state_code, gstin')
        .single();
      created = res.data;
      error = res.error;
    }

    if (error || !created) return { ok: false, error: error?.message || `Could not add ${kind}.` };
    revalidatePath(kind === 'customer' ? '/app/customers' : '/app/suppliers');
    revalidatePath('/app/invoices');
    return {
      ok: true,
      message: `${kind === 'customer' ? 'Customer' : 'Supplier'} added.`,
      warning,
      created: {
        id: created.id,
        name: created.name ?? name,
        state_code: created.state_code,
        gstin: created.gstin,
      },
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Save failed.' };
  }
}

export async function togglePartyActiveAction(
  kind: 'customer' | 'supplier',
  id: string,
  nextActive: boolean
): Promise<PartyActionResult> {
  try {
    const workspace = await requireActiveWorkspace(kind === 'customer' ? '/app/customers' : '/app/suppliers');
    const allowed = kind === 'customer' ? ['owner', 'admin', 'staff'] : ['owner', 'admin'];
    if (!allowed.includes(workspace.activeBusiness.role)) {
      return { ok: false, error: 'Not allowed.' };
    }
    const supabase = await createClient();
    const { error } = await supabase
      .from(kind === 'customer' ? 'customers' : 'suppliers')
      .update({ is_active: nextActive })
      .eq('id', id)
      .eq('business_id', workspace.activeBusiness.id);
    if (error) return { ok: false, error: error.message };
    revalidatePath(kind === 'customer' ? '/app/customers' : '/app/suppliers');
    return { ok: true, message: nextActive ? 'Marked active.' : 'Marked inactive.' };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Update failed.' };
  }
}
