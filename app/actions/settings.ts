'use server';

import { revalidatePath } from 'next/cache';
import { requireActiveWorkspace, type MemberRole } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import {
  getFinancialYearCode,
  validateGstin,
  validateInvoicePrefix,
  validatePincode,
} from '@/lib/validation';

export interface SettingsActionResult {
  ok: boolean;
  message?: string;
  error?: string;
}

async function requireEditableBusiness(): Promise<{
  businessId: string;
  userId: string;
  role: MemberRole;
}> {
  const workspace = await requireActiveWorkspace('/app/settings');
  if (workspace.activeBusiness.role !== 'owner' && workspace.activeBusiness.role !== 'admin') {
    throw new Error('Only owners and admins can change business settings.');
  }
  return {
    businessId: workspace.activeBusiness.id,
    userId: workspace.user.id,
    role: workspace.activeBusiness.role,
  };
}

export async function updateBusinessDetailsAction(formData: FormData): Promise<SettingsActionResult> {
  try {
    const { businessId } = await requireEditableBusiness();
    const name = String(formData.get('name') ?? '').trim();
    const legalName = String(formData.get('legalName') ?? '').trim();
    const phone = String(formData.get('phone') ?? '').trim();
    const email = String(formData.get('email') ?? '').trim();
    const defaultStateCode = String(formData.get('defaultStateCode') ?? '').trim();
    const enrolmentNo = String(formData.get('enrolmentNo') ?? '').trim();

    if (!name) return { ok: false, error: 'Business name is required.' };
    if (defaultStateCode && !/^[0-9]{2}$/.test(defaultStateCode)) {
      return { ok: false, error: 'Please select a valid state.' };
    }

    const supabase = await createClient();
    const { error } = await supabase
      .from('businesses')
      .update({
        name,
        legal_name: legalName || name,
        phone: phone || null,
        email: email || null,
        default_state_code: defaultStateCode || null,
        enrolment_no: enrolmentNo || null,
      })
      .eq('id', businessId);

    if (error) return { ok: false, error: error.message };
    revalidatePath('/app', 'layout');
    revalidatePath('/app/settings');
    return { ok: true, message: 'Business details saved.' };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Could not save changes.' };
  }
}

export async function addGstRegistrationAction(formData: FormData): Promise<SettingsActionResult> {
  try {
    const { businessId, userId } = await requireEditableBusiness();
    const hasGstin = formData.get('hasGstin') === 'yes';
    const rawGstin = String(formData.get('gstin') ?? '');
    const enrolmentNo = String(formData.get('enrolmentNo') ?? '').trim();
    const legalName = String(formData.get('legalName') ?? '').trim();
    const tradeName = String(formData.get('tradeName') ?? '').trim();
    const stateCode = String(formData.get('stateCode') ?? '').trim();
    const addressLine1 = String(formData.get('addressLine1') ?? '').trim();
    const addressLine2 = String(formData.get('addressLine2') ?? '').trim();
    const city = String(formData.get('city') ?? '').trim();
    const pincode = String(formData.get('pincode') ?? '').trim();

    if (!legalName) return { ok: false, error: 'Legal name is required.' };
    if (!stateCode || !/^[0-9]{2}$/.test(stateCode)) {
      return { ok: false, error: 'Please select a valid state.' };
    }
    if (!validatePincode(pincode)) return { ok: false, error: 'Pincode must be 6 digits.' };

    let normalizedGstin: string | null = null;
    if (hasGstin) {
      const check = validateGstin(rawGstin, stateCode);
      if (!check.valid) return { ok: false, error: check.error };
      normalizedGstin = check.normalized;
    }

    const supabase = await createClient();
    const { error } = await supabase.from('gst_registrations').insert({
      business_id: businessId,
      gstin: normalizedGstin,
      enrolment_no: hasGstin ? null : enrolmentNo || null,
      legal_name: legalName,
      trade_name: tradeName || null,
      state_code: stateCode,
      address_line1: addressLine1,
      address_line2: addressLine2,
      city,
      pincode: pincode || null,
      is_default: false,
      is_active: true,
      created_by: userId,
    });

    if (error) return { ok: false, error: error.message };
    revalidatePath('/app/settings');
    return { ok: true, message: 'GST registration added.' };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Could not add GST registration.' };
  }
}

export async function toggleGstActiveAction(
  id: string,
  nextActive: boolean
): Promise<SettingsActionResult> {
  try {
    const { businessId } = await requireEditableBusiness();
    const supabase = await createClient();
    const { error } = await supabase
      .from('gst_registrations')
      .update({ is_active: nextActive })
      .eq('id', id)
      .eq('business_id', businessId);

    if (error) return { ok: false, error: error.message };
    revalidatePath('/app/settings');
    return { ok: true, message: nextActive ? 'GST registration marked active.' : 'GST registration marked inactive.' };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Could not update status.' };
  }
}

export async function addSellingAccountAction(formData: FormData): Promise<SettingsActionResult> {
  try {
    const { businessId, userId } = await requireEditableBusiness();
    const platformCode = String(formData.get('platformCode') ?? '').trim().toLowerCase();
    const accountName = String(formData.get('accountName') ?? '').trim();
    const sellerCode = String(formData.get('sellerCode') ?? '').trim();
    const gstRegistrationId = String(formData.get('gstRegistrationId') ?? '').trim();

    if (!platformCode) return { ok: false, error: 'Please select a platform.' };
    if (!accountName) return { ok: false, error: 'Seller account name is required.' };

    const supabase = await createClient();
    const { error } = await supabase.from('selling_accounts').insert({
      business_id: businessId,
      platform_code: platformCode,
      account_name: accountName,
      seller_code: sellerCode || null,
      gst_registration_id: gstRegistrationId || null,
      is_active: true,
      created_by: userId,
    });

    if (error) return { ok: false, error: error.message };
    revalidatePath('/app/settings');
    return { ok: true, message: 'Selling account added.' };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Could not add selling account.' };
  }
}

export async function toggleSellingAccountActiveAction(
  id: string,
  nextActive: boolean
): Promise<SettingsActionResult> {
  try {
    const { businessId } = await requireEditableBusiness();
    const supabase = await createClient();
    const { error } = await supabase
      .from('selling_accounts')
      .update({ is_active: nextActive })
      .eq('id', id)
      .eq('business_id', businessId);

    if (error) return { ok: false, error: error.message };
    revalidatePath('/app/settings');
    return { ok: true, message: nextActive ? 'Selling account marked active.' : 'Selling account marked inactive.' };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Could not update status.' };
  }
}

export async function updateInvoicePrefixAction(
  seriesId: string,
  rawPrefix: string
): Promise<SettingsActionResult> {
  try {
    const { businessId } = await requireEditableBusiness();
    const fyCode = getFinancialYearCode();
    const check = validateInvoicePrefix(rawPrefix, fyCode);
    if (!check.valid) return { ok: false, error: check.error };

    const supabase = await createClient();
    const { count } = await supabase
      .from('invoices')
      .select('id', { count: 'exact', head: true })
      .eq('business_id', businessId)
      .eq('invoice_series_id', seriesId);

    if ((count ?? 0) > 0) {
      return {
        ok: false,
        error: 'Invoice prefix cannot be changed because invoices already exist in this series.',
      };
    }

    const { error } = await supabase
      .from('invoice_series')
      .update({ prefix: check.normalized })
      .eq('id', seriesId)
      .eq('business_id', businessId);

    if (error) return { ok: false, error: error.message };
    revalidatePath('/app/settings');
    return { ok: true, message: 'Invoice prefix updated.' };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Could not update prefix.' };
  }
}

export async function addStockLocationAction(formData: FormData): Promise<SettingsActionResult> {
  try {
    const { businessId, userId } = await requireEditableBusiness();
    const name = String(formData.get('name') ?? '').trim();
    const locationType = String(formData.get('locationType') ?? 'godown').trim();
    const stateCode = String(formData.get('stateCode') ?? '').trim();
    const address = String(formData.get('address') ?? '').trim();

    if (!name) return { ok: false, error: 'Location name is required.' };
    if (!['godown', 'marketplace_warehouse', 'other'].includes(locationType)) {
      return { ok: false, error: 'Invalid location type.' };
    }

    const supabase = await createClient();
    const { error } = await supabase.from('stock_locations').insert({
      business_id: businessId,
      name,
      location_type: locationType,
      state_code: stateCode || null,
      address: address || null,
      is_active: true,
      created_by: userId,
    });

    if (error) return { ok: false, error: error.message };
    revalidatePath('/app/settings');
    return { ok: true, message: 'Stock location added.' };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Could not add stock location.' };
  }
}

export async function updateProfileAction(formData: FormData): Promise<SettingsActionResult> {
  try {
    const workspace = await requireActiveWorkspace('/app/settings');
    const fullName = String(formData.get('fullName') ?? '').trim();
    const phone = String(formData.get('phone') ?? '').trim();

    if (fullName.length < 2) {
      return { ok: false, error: 'Please enter your full name.' };
    }

    const supabase = await createClient();
    const { error } = await supabase
      .from('profiles')
      .upsert({
        id: workspace.user.id,
        full_name: fullName,
        email: workspace.user.email || null,
        phone: phone || null,
      });

    if (error) return { ok: false, error: error.message };
    revalidatePath('/app', 'layout');
    revalidatePath('/app/settings');
    return { ok: true, message: 'Profile updated.' };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Could not update profile.' };
  }
}

export async function addBankAccountAction(formData: FormData): Promise<SettingsActionResult> {
  try {
    const { businessId, userId } = await requireEditableBusiness();
    const accountName = String(formData.get('accountName') ?? '').trim();
    const bankName = String(formData.get('bankName') ?? '').trim();
    const accountNumber = String(formData.get('accountNumber') ?? '').trim();
    const ifscCode = String(formData.get('ifscCode') ?? '').trim().toUpperCase();
    const branch = String(formData.get('branch') ?? '').trim();
    const upiId = String(formData.get('upiId') ?? '').trim();
    const isDefault = formData.get('isDefault') === 'on';

    if (!accountName) return { ok: false, error: 'Account name is required.' };

    const supabase = await createClient();
    if (isDefault) {
      await supabase
        .from('bank_accounts')
        .update({ is_default: false })
        .eq('business_id', businessId)
        .eq('is_default', true);
    }

    const { error } = await supabase.from('bank_accounts').insert({
      business_id: businessId,
      account_name: accountName,
      bank_name: bankName || null,
      account_number: accountNumber || null,
      ifsc_code: ifscCode || null,
      branch: branch || null,
      upi_id: upiId || null,
      account_type: 'bank',
      is_default: isDefault,
      is_active: true,
      created_by: userId,
    });

    if (error) return { ok: false, error: error.message };
    revalidatePath('/app/settings');
    return { ok: true, message: 'Bank account saved.' };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Could not save bank account.' };
  }
}

export async function setDefaultBankAccountAction(bankId: string): Promise<SettingsActionResult> {
  try {
    const { businessId } = await requireEditableBusiness();
    const supabase = await createClient();
    await supabase
      .from('bank_accounts')
      .update({ is_default: false })
      .eq('business_id', businessId)
      .eq('is_default', true);
    const { error } = await supabase
      .from('bank_accounts')
      .update({ is_default: true })
      .eq('id', bankId)
      .eq('business_id', businessId);
    if (error) return { ok: false, error: error.message };
    revalidatePath('/app/settings');
    return { ok: true, message: 'Default bank account updated.' };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Could not update default bank account.' };
  }
}
