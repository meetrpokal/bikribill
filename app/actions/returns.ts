'use server';

import { revalidatePath } from 'next/cache';
import { requireActiveWorkspace } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';

export interface ReturnActionResult<T = undefined> {
  ok: boolean;
  message?: string;
  error?: string;
  data?: T;
}

export async function createDirectReturnAction(payload: {
  invoiceId: string;
  returnType: 'customer_return' | 'rto';
  returnDate: string;
  notes?: string;
  items: Array<{ invoice_item_id: string; quantity: number; condition: 'good' | 'damaged'; reason?: string }>;
}): Promise<ReturnActionResult<{ id: string }>> {
  try {
    const workspace = await requireActiveWorkspace('/app/returns');
    if (!['owner', 'admin', 'staff'].includes(workspace.activeBusiness.role)) {
      return { ok: false, error: 'You do not have permission to record returns.' };
    }
    const valid = payload.items.filter((i) => i.quantity > 0);
    if (valid.length === 0) return { ok: false, error: 'Enter at least one return quantity.' };

    const supabase = await createClient();
    const { data, error } = await supabase.rpc('create_direct_return', {
      p_invoice_id: payload.invoiceId,
      p_return_type: payload.returnType,
      p_return_date: payload.returnDate,
      p_items: valid,
      p_notes: payload.notes?.trim() || undefined,
    });
    if (error) return { ok: false, error: error.message };
    revalidatePath('/app/returns');
    revalidatePath('/app/stock');
    revalidatePath(`/app/invoices/${payload.invoiceId}`);
    return { ok: true, message: 'Return saved and stock updated.', data: { id: String(data) } };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Could not save return.' };
  }
}

export async function issueCreditNoteAction(payload: {
  returnId: string;
  creditNoteDate: string;
  settlementMode: 'reduce_due' | 'refund' | 'customer_credit';
  finaliseKey?: string;
}): Promise<ReturnActionResult<{ id: string; creditNoteNumber: string; priorFyWarning: boolean }>> {
  try {
    const workspace = await requireActiveWorkspace('/app/returns');
    if (!['owner', 'admin', 'accountant'].includes(workspace.activeBusiness.role)) {
      return { ok: false, error: 'Only owners, admins, or accountants can issue credit notes.' };
    }
    const supabase = await createClient();
    const { data, error } = await supabase.rpc('issue_credit_note_from_return', {
      p_return_id: payload.returnId,
      p_credit_note_date: payload.creditNoteDate,
      p_settlement_mode: payload.settlementMode,
      p_finalise_key: payload.finaliseKey || undefined,
    });
    if (error) return { ok: false, error: error.message };
    const res = (data ?? {}) as { id?: string; credit_note_number?: string; prior_fy_warning?: boolean };
    revalidatePath('/app/returns');
    revalidatePath('/app/invoices');
    revalidatePath('/app');
    return {
      ok: true,
      message: `Credit note ${res.credit_note_number ?? ''} issued.`,
      data: {
        id: res.id ?? '',
        creditNoteNumber: res.credit_note_number ?? '',
        priorFyWarning: Boolean(res.prior_fy_warning),
      },
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Could not issue credit note.' };
  }
}
