import { PartiesClient } from '@/components/parties-client';
import { requireActiveWorkspace } from '@/lib/auth';
import { COPY } from '@/lib/copy';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export default async function SuppliersPage() {
  const workspace = await requireActiveWorkspace('/app/suppliers');
  const canEdit = ['owner', 'admin'].includes(workspace.activeBusiness.role);
  const supabase = await createClient();

  const [{ data: rows }, { data: states }] = await Promise.all([
    supabase
      .from('suppliers')
      .select('id, name, phone, email, address_line1, address_line2, city, state_code, pincode, gstin, is_active')
      .eq('business_id', workspace.activeBusiness.id)
      .order('created_at', { ascending: false }),
    supabase.from('states').select('code, name').eq('is_active', true).order('code', { ascending: true }),
  ]);

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-foreground text-2xl font-bold tracking-tight">{COPY.catalog.suppliers.title}</h1>
        <p className="text-muted-foreground text-sm">{COPY.catalog.suppliers.subtitle}</p>
      </div>
      <PartiesClient kind="supplier" canEdit={canEdit} rows={rows ?? []} states={states ?? []} />
    </div>
  );
}
