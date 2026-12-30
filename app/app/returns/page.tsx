import { ReturnsClient } from '@/components/returns-client';
import { requireActiveWorkspace } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export default async function ReturnsPage() {
  const workspace = await requireActiveWorkspace('/app/returns');
  const businessId = workspace.activeBusiness.id;
  const role = workspace.activeBusiness.role;
  const canIssueCreditNote = ['owner', 'admin', 'accountant'].includes(role);
  const supabase = await createClient();

  const [{ data: invs }, { data: invItems }, { data: rets }, { data: retItems }, { data: cns }, { data: cnRefunds }, { data: accounts }] = await Promise.all([
    supabase.from('invoices').select('id, invoice_number, invoice_date').eq('business_id', businessId).eq('status', 'final').order('invoice_date', { ascending: false }),
    supabase.from('invoice_items').select('id, invoice_id, product_name, quantity').eq('business_id', businessId),
    supabase.from('returns').select('id, invoice_id, return_date, return_type, status, credit_note_id').eq('business_id', businessId).order('return_date', { ascending: false }),
    supabase.from('return_items').select('invoice_item_id, quantity').eq('business_id', businessId),
    supabase.from('credit_notes').select('id, invoice_id, credit_note_number, credit_note_date, total_paise, settlement_mode, prior_fy_warning').eq('business_id', businessId).order('credit_note_date', { ascending: false }),
    supabase.from('credit_note_refund_balances').select('credit_note_id, refunded_paise, refundable_paise, refund_status').eq('business_id', businessId),
    canIssueCreditNote
      ? supabase.from('bank_accounts').select('id, account_name, account_type').eq('business_id', businessId).eq('is_active', true).order('is_default', { ascending: false })
      : Promise.resolve({ data: [] }),
  ]);

  const invMap = new Map((invs ?? []).map((i) => [i.id, i.invoice_number]));
  const refundMap = new Map((cnRefunds ?? []).map((r) => [r.credit_note_id ?? '', r]));
  const returnedSum = new Map<string, number>();
  for (const ri of retItems ?? []) {
    if (!ri.invoice_item_id) continue;
    returnedSum.set(ri.invoice_item_id, (returnedSum.get(ri.invoice_item_id) ?? 0) + Number(ri.quantity));
  }
  const itemsByInv = new Map<string, Array<{ id: string; product_name: string; quantity: number; returned_qty: number }>>();
  for (const it of invItems ?? []) {
    const arr = itemsByInv.get(it.invoice_id) ?? [];
    arr.push({ id: it.id, product_name: it.product_name, quantity: Number(it.quantity), returned_qty: returnedSum.get(it.id) ?? 0 });
    itemsByInv.set(it.invoice_id, arr);
  }
  const todayIso = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-foreground text-2xl font-bold tracking-tight">Returns & Credit Notes</h1>
        <p className="text-muted-foreground text-sm">Record customer returns or RTOs, track good vs damaged stock, issue GST credit notes, and record cash/bank refunds separately.</p>
      </div>
      <ReturnsClient
        canCreateReturn={['owner', 'admin', 'staff'].includes(role)}
        canIssueCreditNote={canIssueCreditNote}
        accounts={(accounts ?? []).map((a) => ({ id: a.id, account_name: a.account_name, account_type: a.account_type }))}
        invoices={(invs ?? []).map((i) => ({ id: i.id, invoice_number: i.invoice_number, invoice_date: i.invoice_date, items: itemsByInv.get(i.id) ?? [] }))}
        returns={(rets ?? []).map((r) => ({
          id: r.id,
          invoice_number: r.invoice_id ? (invMap.get(r.invoice_id) ?? '—') : '—',
          return_date: r.return_date,
          return_type: r.return_type,
          status: r.status,
          credit_note_id: r.credit_note_id,
        }))}
        creditNotes={(cns ?? []).map((cn) => {
          const rf = refundMap.get(cn.id);
          return {
            id: cn.id,
            credit_note_number: cn.credit_note_number,
            credit_note_date: cn.credit_note_date,
            invoice_number: cn.invoice_id ? (invMap.get(cn.invoice_id) ?? '—') : '—',
            total_paise: cn.total_paise,
            settlement_mode: cn.settlement_mode,
            prior_fy_warning: cn.prior_fy_warning,
            refunded_paise: rf?.refunded_paise ?? 0,
            refundable_paise: rf?.refundable_paise ?? (cn.settlement_mode === 'refund' ? cn.total_paise : 0),
            refund_status: (rf?.refund_status ?? 'not_applicable') as 'none' | 'partial' | 'refunded' | 'not_applicable',
          };
        })}
        todayIso={todayIso}
      />
    </div>
  );
}
