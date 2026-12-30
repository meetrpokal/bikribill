import { ExpensesClient } from '@/components/expenses-client';
import { requireActiveWorkspace } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export default async function ExpensesPage() {
  const workspace = await requireActiveWorkspace('/app/expenses');
  const role = workspace.activeBusiness.role;
  if (role === 'staff') {
    return (
      <div className="space-y-2">
        <h1 className="text-foreground text-2xl font-bold">Expenses</h1>
        <p className="text-muted-foreground text-sm">You do not have access to business expenses.</p>
      </div>
    );
  }
  const businessId = workspace.activeBusiness.id;
  const supabase = await createClient();

  const [{ data: categories }, { data: accounts }, { data: suppliers }, { data: expenses }] = await Promise.all([
    supabase.from('expense_categories').select('id, name').eq('business_id', businessId).order('name'),
    supabase.from('bank_accounts').select('id, account_name').eq('business_id', businessId).eq('is_active', true),
    supabase.from('suppliers').select('id, name').eq('business_id', businessId).eq('is_active', true),
    supabase.from('expenses').select('id, expense_date, category_id, description, total_paise, status, payment_method').eq('business_id', businessId).order('expense_date', { ascending: false }),
  ]);

  const todayIso = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-foreground text-2xl font-bold tracking-tight">Expenses</h1>
        <p className="text-muted-foreground text-sm">Track packing boxes, shipping labels, ads, rent, and everyday costs.</p>
      </div>
      <ExpensesClient
        canAddCategory={role === 'owner' || role === 'admin'}
        categories={categories ?? []}
        accounts={accounts ?? []}
        suppliers={suppliers ?? []}
        expenses={expenses ?? []}
        todayIso={todayIso}
      />
    </div>
  );
}
