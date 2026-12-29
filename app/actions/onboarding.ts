'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { ACTIVE_BUSINESS_COOKIE } from '@/lib/auth';
import { COPY } from '@/lib/copy';
import { createClient } from '@/lib/supabase/server';
import {
  getFinancialYearCode,
  validateGstin,
  validateInvoicePrefix,
  validatePincode,
} from '@/lib/validation';

export interface SetupBusinessResult {
  error?: string;
}

export interface SellingAccountInput {
  platformCode: string;
  accountName: string;
}

export interface SetupBusinessPayload {
  businessName: string;
  legalName: string;
  phone: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  stateCode: string;
  pincode: string;
  hasGstin: boolean;
  gstin: string;
  enrolmentNo: string;
  sellingAccounts: SellingAccountInput[];
  invoicePrefix: string;
  idempotencyKey: string;
}

export async function setupBusinessAction(
  payload: SetupBusinessPayload
): Promise<SetupBusinessResult> {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  if (!claimsData?.claims?.sub) {
    redirect('/login?next=/onboarding');
  }

  const businessName = payload.businessName.trim();
  const legalName = payload.legalName.trim();
  const phone = payload.phone.trim();
  const addressLine1 = payload.addressLine1.trim();
  const addressLine2 = payload.addressLine2.trim();
  const city = payload.city.trim();
  const stateCode = payload.stateCode.trim();
  const pincode = payload.pincode.trim();
  const hasGstin = Boolean(payload.hasGstin);
  const enrolmentNo = payload.enrolmentNo.trim();
  const idempotencyKey = payload.idempotencyKey.trim();

  if (!businessName) {
    return { error: COPY.onboarding.validation.businessNameRequired };
  }
  if (!stateCode || !/^[0-9]{2}$/.test(stateCode)) {
    return { error: COPY.onboarding.validation.stateRequired };
  }
  if (!validatePincode(pincode)) {
    return { error: COPY.onboarding.validation.pincodeInvalid };
  }

  let normalizedGstin = '';
  if (hasGstin) {
    const gstCheck = validateGstin(payload.gstin, stateCode);
    if (!gstCheck.valid) {
      return { error: gstCheck.error };
    }
    normalizedGstin = gstCheck.normalized;
  }

  const cleanAccounts = payload.sellingAccounts
    .map((a) => ({
      platform_code: a.platformCode.trim().toLowerCase(),
      account_name: a.accountName.trim(),
    }))
    .filter((a) => a.platform_code);

  if (cleanAccounts.length === 0) {
    return { error: COPY.onboarding.validation.channelRequired };
  }
  if (cleanAccounts.some((a) => a.account_name.length === 0)) {
    return { error: COPY.onboarding.validation.accountNameRequired };
  }

  const fyCode = getFinancialYearCode();
  const prefixCheck = validateInvoicePrefix(payload.invoicePrefix, fyCode);
  if (!prefixCheck.valid) {
    return { error: prefixCheck.error };
  }

  const { data: businessId, error } = await supabase.rpc('setup_business', {
    p_name: businessName,
    p_legal_name: legalName,
    p_phone: phone,
    p_address_line1: addressLine1,
    p_address_line2: addressLine2,
    p_city: city,
    p_state_code: stateCode,
    p_pincode: pincode,
    p_has_gstin: hasGstin,
    p_gstin: normalizedGstin,
    p_enrolment_no: enrolmentNo,
    p_selling_accounts: cleanAccounts,
    p_invoice_prefix: prefixCheck.normalized,
    p_idempotency_key: idempotencyKey || undefined,
  });

  if (error || !businessId) {
    return { error: error?.message || 'Could not save your business setup. Please try again.' };
  }

  const cookieStore = await cookies();
  cookieStore.set(ACTIVE_BUSINESS_COOKIE, businessId, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: process.env.NODE_ENV === 'production',
  });

  redirect('/app');
}
