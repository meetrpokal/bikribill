import { StatementsClient, type StatementEntry } from '@/components/statements-client';
import { requireActiveWorkspace } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export default async function StatementsPage() {
  const workspace = await requireActiveWorkspace('/app/statements');
  const businessId = workspace.activeBusiness.id;
  const isStaff = workspace.activeBusiness.role === 'staff';
  const supabase = await createClient();

  const [{ data: customers }, { data: suppliers }, { data: invs }, { data: cns }, { data: prs }, { data: srs }, { data: payments }] =
    await Promise.all([
      supabase.from('customers').select('id, name').eq('business_id', businessId).order('name'),
      isStaff ? Promise.resolve({ data: [] }) : supabase.from('suppliers').select('id, name').eq('business_id', businessId).order('name'),
      supabase.from('invoices').select('customer_id, invoice_date, invoice_number, total_paise').eq('business_id', businessId).eq('status', 'final').not('customer_id', 'is', null),
      supabase.from('credit_notes').select('customer_id, credit_note_date, credit_note_number, total_paise').eq('business_id', businessId).eq('status', 'final').not('customer_id', 'is', null),
      isStaff ? Promise.resolve({ data: [] }) : supabase.from('purchases').select('supplier_id, bill_date, bill_number, total_paise').eq('business_id', businessId).eq('status', 'final'),
      isStaff ? Promise.resolve({ data: [] }) : supabase.from('supplier_returns').select('supplier_id, return_date, total_paise').eq('business_id', businessId).eq('status', 'final'),
      isStaff ? Promise.resolve({ data: [] }) : supabase.from('payments').select('direction, customer_id, supplier_id, credit_note_id, payment_date, payment_mode, amount_paise').eq('business_id', businessId).eq('status', 'active'),
    ]);

  const entries: StatementEntry[] = [
    ...(invs ?? []).map((i) => ({ partyType: 'customer' as const, partyId: i.customer_id!, date: i.invoice_date, label: `Invoice ${i.invoice_number}`, debitPaise: i.total_paise, creditPaise: 0 })),
    ...(cns ?? []).map((c) => ({ partyType: 'customer' as const, partyId: c.customer_id!, date: c.credit_note_date, label: `Credit Note ${c.credit_note_number}`, debitPaise: 0, creditPaise: c.total_paise })),
    ...(prs ?? []).map((p) => ({ partyType: 'supplier' as const, partyId: p.supplier_id, date: p.bill_date, label: `Purchase ${p.bill_number}`, debitPaise: 0, creditPaise: p.total_paise })),
    ...(srs ?? []).map((s) => ({ partyType: 'supplier' as const, partyId: s.supplier_id, date: s.return_date, label: 'Supplier Return', debitPaise: s.total_paise, creditPaise: 0 })),
    ...(payments ?? []).flatMap<StatementEntry>((p) => {
      if (p.direction === 'in' && p.customer_id) {
        return [{ partyType: 'customer' as const, partyId: p.customer_id, date: p.payment_date, label: `Payment (${p.payment_mode.toUpperCase()})`, debitPaise: 0, creditPaise: p.amount_paise }];
      }
      if (p.direction === 'out' && p.customer_id && p.credit_note_id) {
        return [{ partyType: 'customer' as const, partyId: p.customer_id, date: p.payment_date, label: `Refund (${p.payment_mode.toUpperCase()})`, debitPaise: p.amount_paise, creditPaise: 0 }];
      }
      if (p.direction === 'out' && p.supplier_id) {
        return [{ partyType: 'supplier' as const, partyId: p.supplier_id, date: p.payment_date, label: `Payment (${p.payment_mode.toUpperCase()})`, debitPaise: p.amount_paise, creditPaise: 0 }];
      }
      return [];
    }),
  ];

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-foreground text-2xl font-bold tracking-tight">Statements</h1>
        <p className="text-muted-foreground text-sm">Customer and supplier ledgers with opening balance, bills, payments, credits, closing balance, print, and CSV.</p>
      </div>
      <StatementsClient
        customers={(customers ?? []).map((c) => ({ id: c.id, name: c.name ?? 'Unnamed' }))}
        suppliers={suppliers ?? []}
        entries={entries}
      />
    </div>
  );
}
