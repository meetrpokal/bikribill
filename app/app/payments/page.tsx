import { PaymentsClient } from '@/components/payments-client';
import { requireActiveWorkspace } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export default async function PaymentsPage() {
  const workspace = await requireActiveWorkspace('/app/payments');
  const role = workspace.activeBusiness.role;
  if (role === 'staff') {
    return (
      <div className="space-y-2">
        <h1 className="text-foreground text-2xl font-bold">Payments</h1>
        <p className="text-muted-foreground text-sm">You do not have access to bank accounts or payments.</p>
      </div>
    );
  }
  const businessId = workspace.activeBusiness.id;
  const supabase = await createClient();

  const [{ data: accBalances }, { data: payments }, { data: allocs }, { data: transfers }, { data: invs }, { data: invBals }, { data: prs }, { data: prBals }, { data: customers }, { data: suppliers }] =
    await Promise.all([
      supabase.from('account_balances').select('account_id, account_name, account_type, balance_paise, opening_balance_paise').eq('business_id', businessId),
      supabase.from('payments').select('id, payment_date, direction, payment_mode, reference_no, amount_paise, status, cancel_reason').eq('business_id', businessId).order('payment_date', { ascending: false }),
      supabase.from('payment_allocations').select('payment_id, amount_paise').eq('business_id', businessId),
      supabase.from('account_transfers').select('id, transfer_date, from_account_id, to_account_id, amount_paise, status').eq('business_id', businessId).order('transfer_date', { ascending: false }),
      supabase.from('invoices').select('id, invoice_number, status').eq('business_id', businessId).eq('status', 'final'),
      supabase.from('invoice_balances').select('invoice_id, due_paise').eq('business_id', businessId),
      supabase.from('purchases').select('id, bill_number, status').eq('business_id', businessId).eq('status', 'final'),
      supabase.from('purchase_balances').select('purchase_id, due_paise').eq('business_id', businessId),
      supabase.from('customers').select('id, name').eq('business_id', businessId).eq('is_active', true),
      supabase.from('suppliers').select('id, name').eq('business_id', businessId).eq('is_active', true),
    ]);

  const allocSumMap = new Map<string, number>();
  for (const a of allocs ?? []) {
    allocSumMap.set(a.payment_id, (allocSumMap.get(a.payment_id) ?? 0) + a.amount_paise);
  }
  const accMap = new Map((accBalances ?? []).map((a) => [a.account_id ?? '', a.account_name ?? '']));
  const invBalMap = new Map((invBals ?? []).map((b) => [b.invoice_id ?? '', b.due_paise ?? 0]));
  const prBalMap = new Map((prBals ?? []).map((b) => [b.purchase_id ?? '', b.due_paise ?? 0]));
  const todayIso = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-foreground text-2xl font-bold tracking-tight">Payments & Accounts</h1>
        <p className="text-muted-foreground text-sm">Calculated bank/cash/wallet balances, receipts, payouts, advances, and account transfers.</p>
      </div>
      <PaymentsClient
        canCancel={role === 'owner' || role === 'admin'}
        canAddAccount={role === 'owner' || role === 'admin'}
        accounts={(accBalances ?? []).map((a) => ({
          account_id: a.account_id ?? '',
          account_name: a.account_name ?? '',
          account_type: a.account_type ?? 'bank',
          balance_paise: a.balance_paise ?? 0,
          opening_balance_paise: a.opening_balance_paise ?? 0,
        }))}
        payments={(payments ?? []).map((p) => ({
          ...p,
          allocated_paise: allocSumMap.get(p.id) ?? 0,
        }))}
        transfers={(transfers ?? []).map((t) => ({
          id: t.id,
          transfer_date: t.transfer_date,
          from_name: accMap.get(t.from_account_id) ?? '—',
          to_name: accMap.get(t.to_account_id) ?? '—',
          amount_paise: t.amount_paise,
          status: t.status,
        }))}
        openInvoices={(invs ?? [])
          .map((i) => ({ id: i.id, invoice_number: i.invoice_number, due_paise: invBalMap.get(i.id) ?? 0 }))
          .filter((i) => i.due_paise > 0)}
        openPurchases={(prs ?? [])
          .map((p) => ({ id: p.id, bill_number: p.bill_number, due_paise: prBalMap.get(p.id) ?? 0 }))
          .filter((p) => p.due_paise > 0)}
        customers={(customers ?? []).map((c) => ({ id: c.id, name: c.name ?? 'Unnamed' }))}
        suppliers={suppliers ?? []}
        todayIso={todayIso}
      />
    </div>
  );
}
