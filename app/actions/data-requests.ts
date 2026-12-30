'use server';

import { revalidatePath } from 'next/cache';
import { requireActiveWorkspace } from '@/lib/auth';
import { logSafeEvent } from '@/lib/logger';
import { createClient } from '@/lib/supabase/server';

export async function exportBusinessDataAction(): Promise<{
  ok: boolean;
  error?: string;
  fileName?: string;
  content?: string;
}> {
  try {
    const workspace = await requireActiveWorkspace('/app/settings/data');
    if (workspace.activeBusiness.role !== 'owner') {
      return { ok: false, error: 'Only business owners can export the complete business data archive.' };
    }

    const businessId = workspace.activeBusiness.id;
    const supabase = await createClient();

    const [
      { data: business },
      { data: gstRegistrations },
      { data: products },
      { data: productVariants },
      { data: customers },
      { data: suppliers },
      { data: invoices },
      { data: invoiceItems },
      { data: creditNotes },
      { data: purchases },
      { data: purchaseItems },
      { data: returns },
      { data: payments },
      { data: expenses },
      { data: stockMovements },
      { data: importBatches },
      { data: settlements },
    ] = await Promise.all([
      supabase.from('businesses').select('id, name, legal_name, default_state_code, phone, email, created_at').eq('id', businessId).single(),
      supabase.from('gst_registrations').select('*').eq('business_id', businessId),
      supabase.from('products').select('*').eq('business_id', businessId),
      supabase.from('product_variants').select('*').eq('business_id', businessId),
      supabase.from('customers').select('*').eq('business_id', businessId),
      supabase.from('suppliers').select('*').eq('business_id', businessId),
      supabase.from('invoices').select('*').eq('business_id', businessId),
      supabase.from('invoice_items').select('*').eq('business_id', businessId),
      supabase.from('credit_notes').select('*').eq('business_id', businessId),
      supabase.from('purchases').select('*').eq('business_id', businessId),
      supabase.from('purchase_items').select('*').eq('business_id', businessId),
      supabase.from('returns').select('*').eq('business_id', businessId),
      supabase.from('payments').select('*').eq('business_id', businessId),
      supabase.from('expenses').select('*').eq('business_id', businessId),
      supabase.from('stock_movements').select('*').eq('business_id', businessId),
      supabase.from('import_batches').select('id, platform_code, report_type, file_name, status, total_rows, inserted_rows, duplicate_rows, error_rows, created_at').eq('business_id', businessId),
      supabase.from('settlements').select('*').eq('business_id', businessId),
    ]);

    await supabase.from('data_requests').insert({
      business_id: businessId,
      requested_by: workspace.user.id,
      request_type: 'data_export',
      status: 'completed',
      confirmed_retention_notice: true,
      reviewed_at: new Date().toISOString(),
      reviewed_by: workspace.user.id,
    });

    const payload = {
      exportedAt: new Date().toISOString(),
      note: 'BikriBill business data export (scoped strictly to this business_id). Keep securely — contains business and tax records.',
      business,
      gstRegistrations: gstRegistrations ?? [],
      products: products ?? [],
      productVariants: productVariants ?? [],
      customers: customers ?? [],
      suppliers: suppliers ?? [],
      invoices: invoices ?? [],
      invoiceItems: invoiceItems ?? [],
      creditNotes: creditNotes ?? [],
      purchases: purchases ?? [],
      purchaseItems: purchaseItems ?? [],
      returns: returns ?? [],
      payments: payments ?? [],
      expenses: expenses ?? [],
      stockMovements: stockMovements ?? [],
      importBatches: importBatches ?? [],
      settlements: settlements ?? [],
    };

    logSafeEvent('info', 'business_data_exported', { businessId, role: workspace.activeBusiness.role });
    revalidatePath('/app/settings/data');

    const dateTag = new Date().toISOString().slice(0, 10);
    return {
      ok: true,
      fileName: `bikribill-data-export-${dateTag}.json`,
      content: JSON.stringify(payload, null, 2),
    };
  } catch (err) {
    logSafeEvent('error', 'business_data_export_failed', { err });
    return { ok: false, error: 'Could not generate data export. Please try again.' };
  }
}

export async function submitAccountDeletionRequestAction(
  reason: string,
  confirmedRetention: boolean
): Promise<{ ok: boolean; error?: string; message?: string }> {
  try {
    const workspace = await requireActiveWorkspace('/app/settings/data');
    if (workspace.activeBusiness.role !== 'owner') {
      return { ok: false, error: 'Only business owners can submit an account deletion request.' };
    }
    if (!confirmedRetention) {
      return { ok: false, error: 'Please confirm that you understand statutory record-retention rules.' };
    }

    const cleanReason = reason.trim();
    const supabase = await createClient();
    const { error } = await supabase.from('data_requests').insert({
      business_id: workspace.activeBusiness.id,
      requested_by: workspace.user.id,
      request_type: 'account_deletion',
      status: 'pending',
      reason: cleanReason || 'Owner requested review for account deletion',
      confirmed_retention_notice: true,
    });

    if (error) {
      logSafeEvent('error', 'account_deletion_request_failed', { err: error.message });
      return { ok: false, error: 'Could not record deletion request. Please try again.' };
    }

    logSafeEvent('info', 'account_deletion_requested', { businessId: workspace.activeBusiness.id });
    revalidatePath('/app/settings/data');
    return {
      ok: true,
      message: 'Account deletion request recorded for review. No invoices, ledgers, or stock records have been deleted.',
    };
  } catch (err) {
    logSafeEvent('error', 'account_deletion_request_exception', { err });
    return { ok: false, error: 'Could not submit request. Please try again.' };
  }
}
