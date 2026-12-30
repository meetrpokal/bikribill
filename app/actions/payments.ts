'use server';

import { revalidatePath } from 'next/cache';
import { requireActiveWorkspace } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';

export interface MoneyActionResult {
  ok: boolean;
  message?: string;
  error?: string;
}

async function requireMoneyWriter() {
  const workspace = await requireActiveWorkspace('/app/payments');
  if (!['owner', 'admin', 'accountant'].includes(workspace.activeBusiness.role)) {
    throw new Error('You do not have permission to record payments or expenses.');
  }
  return {
    businessId: workspace.activeBusiness.id,
    userId: workspace.user.id,
    role: workspace.activeBusiness.role,
  };
}

export async function addMoneyAccountAction(formData: FormData): Promise<MoneyActionResult> {
  try {
    const { businessId, userId, role } = await requireMoneyWriter();
    if (role !== 'owner' && role !== 'admin') {
      return { ok: false, error: 'Only owners or admins can add accounts.' };
    }
    const accountName = String(formData.get('accountName') ?? '').trim();
    const accountType = String(formData.get('accountType') ?? 'bank').trim();
    const openingPaise = Number(formData.get('openingBalancePaise') ?? '0');
    const bankName = String(formData.get('bankName') ?? '').trim();
    const upiId = String(formData.get('upiId') ?? '').trim();

    if (!accountName) return { ok: false, error: 'Account name is required.' };
    if (!['bank', 'cash', 'upi', 'wallet'].includes(accountType)) {
      return { ok: false, error: 'Invalid account type.' };
    }
    if (!Number.isInteger(openingPaise)) return { ok: false, error: 'Invalid opening balance.' };

    const supabase = await createClient();
    const { error } = await supabase.from('bank_accounts').insert({
      business_id: businessId,
      account_name: accountName,
      account_type: accountType,
      bank_name: bankName || null,
      upi_id: upiId || null,
      opening_balance_paise: openingPaise,
      is_active: true,
      created_by: userId,
    });
    if (error) return { ok: false, error: error.message };
    revalidatePath('/app/payments');
    revalidatePath('/app/settings');
    return { ok: true, message: 'Account added.' };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Could not add account.' };
  }
}

export async function recordPaymentAction(payload: {
  direction: 'in' | 'out';
  bankAccountId: string;
  partyType: 'customer' | 'supplier' | 'other';
  customerId?: string;
  supplierId?: string;
  paymentDate: string;
  paymentMode: 'cash' | 'upi' | 'neft' | 'rtgs' | 'imps' | 'card' | 'cheque' | 'other';
  referenceNo?: string;
  amountPaise: number;
  notes?: string;
  idempotencyKey?: string;
  allocations: Array<{ invoiceId?: string; purchaseId?: string; amountPaise: number }>;
}): Promise<MoneyActionResult> {
  try {
    const { businessId, userId } = await requireMoneyWriter();
    if (!Number.isInteger(payload.amountPaise) || payload.amountPaise <= 0) {
      return { ok: false, error: 'Payment amount must be greater than zero.' };
    }
    const cleanAllocs = payload.allocations.filter((a) => a.amountPaise > 0);
    const totalAlloc = cleanAllocs.reduce((s, a) => s + a.amountPaise, 0);
    if (totalAlloc > payload.amountPaise) {
      return { ok: false, error: 'Total allocated amount cannot exceed the payment amount.' };
    }

    const supabase = await createClient();
    const { data: created, error } = await supabase
      .from('payments')
      .insert({
        business_id: businessId,
        bank_account_id: payload.bankAccountId || null,
        direction: payload.direction,
        party_type: payload.partyType,
        customer_id: payload.customerId || null,
        supplier_id: payload.supplierId || null,
        payment_date: payload.paymentDate,
        payment_mode: payload.paymentMode,
        reference_no: payload.referenceNo?.trim() || null,
        amount_paise: payload.amountPaise,
        notes: payload.notes?.trim() || null,
        status: 'active',
        idempotency_key: payload.idempotencyKey || null,
        created_by: userId,
      })
      .select('id')
      .single();

    if (error || !created) {
      return { ok: false, error: error?.message || 'Could not record payment.' };
    }

    if (cleanAllocs.length > 0) {
      const { error: aErr } = await supabase.from('payment_allocations').insert(
        cleanAllocs.map((a) => ({
          business_id: businessId,
          payment_id: created.id,
          invoice_id: a.invoiceId || null,
          purchase_id: a.purchaseId || null,
          amount_paise: a.amountPaise,
          created_by: userId,
        }))
      );
      if (aErr) {
        return { ok: false, error: aErr.message };
      }
    }

    revalidatePath('/app/payments');
    revalidatePath('/app/invoices');
    revalidatePath('/app/purchases');
    revalidatePath('/app');
    return {
      ok: true,
      message:
        totalAlloc < payload.amountPaise
          ? 'Payment recorded (remaining amount kept as advance).'
          : 'Payment recorded.',
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Could not save payment.' };
  }
}

export async function cancelPaymentAction(paymentId: string, reason: string): Promise<MoneyActionResult> {
  try {
    const { businessId, userId, role } = await requireMoneyWriter();
    if (role !== 'owner' && role !== 'admin') {
      return { ok: false, error: 'Only owners or admins can cancel a payment.' };
    }
    if (!reason.trim()) return { ok: false, error: 'Please enter a reason for cancelling.' };

    const supabase = await createClient();
    const { error } = await supabase
      .from('payments')
      .update({
        status: 'cancelled',
        cancelled_at: new Date().toISOString(),
        cancelled_by: userId,
        cancel_reason: reason.trim(),
      })
      .eq('id', paymentId)
      .eq('business_id', businessId);

    if (error) return { ok: false, error: error.message };
    revalidatePath('/app/payments');
    revalidatePath('/app/invoices');
    revalidatePath('/app/purchases');
    revalidatePath('/app');
    return { ok: true, message: 'Payment cancelled.' };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Could not cancel payment.' };
  }
}

export async function createAccountTransferAction(formData: FormData): Promise<MoneyActionResult> {
  try {
    const { businessId, userId } = await requireMoneyWriter();
    const fromAccountId = String(formData.get('fromAccountId') ?? '').trim();
    const toAccountId = String(formData.get('toAccountId') ?? '').trim();
    const transferDate = String(formData.get('transferDate') ?? '').trim();
    const amountPaise = Number(formData.get('amountPaise') ?? '0');
    const referenceNo = String(formData.get('referenceNo') ?? '').trim();
    const notes = String(formData.get('notes') ?? '').trim();

    if (!fromAccountId || !toAccountId || fromAccountId === toAccountId) {
      return { ok: false, error: 'Choose two different accounts.' };
    }
    if (!Number.isInteger(amountPaise) || amountPaise <= 0) {
      return { ok: false, error: 'Amount must be greater than zero.' };
    }

    const supabase = await createClient();
    const { error } = await supabase.from('account_transfers').insert({
      business_id: businessId,
      from_account_id: fromAccountId,
      to_account_id: toAccountId,
      transfer_date: transferDate,
      amount_paise: amountPaise,
      reference_no: referenceNo || null,
      notes: notes || null,
      status: 'active',
      created_by: userId,
    });

    if (error) return { ok: false, error: error.message };
    revalidatePath('/app/payments');
    return { ok: true, message: 'Account transfer saved.' };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Could not save transfer.' };
  }
}

export async function addExpenseCategoryAction(name: string): Promise<MoneyActionResult> {
  try {
    const { businessId, userId, role } = await requireMoneyWriter();
    if (role !== 'owner' && role !== 'admin') {
      return { ok: false, error: 'Only owners or admins can add expense categories.' };
    }
    if (!name.trim()) return { ok: false, error: 'Category name is required.' };
    const supabase = await createClient();
    const { error } = await supabase.from('expense_categories').insert({
      business_id: businessId,
      name: name.trim(),
      is_active: true,
      created_by: userId,
    });
    if (error) return { ok: false, error: error.message };
    revalidatePath('/app/expenses');
    return { ok: true, message: 'Category added.' };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Could not add category.' };
  }
}

export async function addExpenseAction(formData: FormData): Promise<MoneyActionResult> {
  try {
    const { businessId, userId } = await requireMoneyWriter();
    const categoryId = String(formData.get('categoryId') ?? '').trim();
    const supplierId = String(formData.get('supplierId') ?? '').trim();
    const bankAccountId = String(formData.get('bankAccountId') ?? '').trim();
    const expenseDate = String(formData.get('expenseDate') ?? '').trim();
    const description = String(formData.get('description') ?? '').trim();
    const paymentMethod = String(formData.get('paymentMethod') ?? 'cash').trim();
    const taxablePaise = Number(formData.get('taxablePaise') ?? '0');
    const gstPaise = Number(formData.get('gstPaise') ?? '0');
    const totalPaise = taxablePaise + gstPaise;
    const notes = String(formData.get('notes') ?? '').trim();

    if (!categoryId || !description || !expenseDate) {
      return { ok: false, error: 'Category, date and description are required.' };
    }
    if (!Number.isInteger(totalPaise) || totalPaise <= 0) {
      return { ok: false, error: 'Amount must be greater than zero.' };
    }

    const supabase = await createClient();
    const { error } = await supabase.from('expenses').insert({
      business_id: businessId,
      category_id: categoryId,
      supplier_id: supplierId || null,
      bank_account_id: bankAccountId || null,
      expense_date: expenseDate,
      description,
      payment_method: paymentMethod,
      taxable_paise: taxablePaise,
      igst_paise: gstPaise,
      total_paise: totalPaise,
      status: bankAccountId ? 'paid' : 'unpaid',
      notes: notes || null,
      created_by: userId,
    });
    if (error) return { ok: false, error: error.message };
    revalidatePath('/app/expenses');
    revalidatePath('/app/payments');
    revalidatePath('/app');
    return { ok: true, message: 'Expense recorded.' };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Could not save expense.' };
  }
}
