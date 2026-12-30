import Link from 'next/link';
import { SettingsClient } from '@/components/settings-client';
import { requireActiveWorkspace, type MemberRole } from '@/lib/auth';
import { COPY } from '@/lib/copy';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export default async function SettingsPage() {
  const workspace = await requireActiveWorkspace('/app/settings');
  const businessId = workspace.activeBusiness.id;
  const role = workspace.activeBusiness.role;
  const canEdit = role === 'owner' || role === 'admin';
  const canViewBank = role === 'owner' || role === 'admin' || role === 'accountant';

  const supabase = await createClient();

  const [
    { data: bizRow },
    { data: gstRegs },
    { data: accounts },
    { data: seriesRows },
    { data: locations },
    { data: memberRows },
    { data: profileRow },
    { data: states },
    { data: platforms },
    { data: invoiceSeriesRefs },
    bankRes,
  ] = await Promise.all([
    supabase
      .from('businesses')
      .select('id, name, legal_name, phone, email, default_state_code, enrolment_no')
      .eq('id', businessId)
      .single(),
    supabase
      .from('gst_registrations')
      .select('id, gstin, enrolment_no, legal_name, trade_name, state_code, city, pincode, is_default, is_active')
      .eq('business_id', businessId)
      .order('is_default', { ascending: false }),
    supabase
      .from('selling_accounts')
      .select('id, platform_code, account_name, seller_code, gst_registration_id, is_active')
      .eq('business_id', businessId)
      .order('created_at', { ascending: true }),
    supabase
      .from('invoice_series')
      .select('id, gst_registration_id, financial_year, prefix, separator, next_number, padding')
      .eq('business_id', businessId)
      .order('financial_year', { ascending: false }),
    supabase
      .from('stock_locations')
      .select('id, name, location_type, state_code, address, is_active')
      .eq('business_id', businessId)
      .order('created_at', { ascending: true }),
    supabase
      .from('business_members')
      .select('id, user_id, role, status')
      .eq('business_id', businessId)
      .order('created_at', { ascending: true }),
    supabase
      .from('profiles')
      .select('id, full_name, email, phone')
      .eq('id', workspace.user.id)
      .maybeSingle(),
    supabase.from('states').select('code, name').eq('is_active', true).order('code', { ascending: true }),
    supabase.from('platforms').select('code, name').eq('is_active', true).order('sort_order', { ascending: true }),
    supabase
      .from('invoices')
      .select('invoice_series_id')
      .eq('business_id', businessId)
      .not('invoice_series_id', 'is', null),
    canViewBank
      ? supabase
          .from('bank_accounts')
          .select('id, account_name, bank_name, account_number, ifsc_code, branch, upi_id, is_default, is_active')
          .eq('business_id', businessId)
          .order('is_default', { ascending: false })
      : Promise.resolve({ data: [] }),
  ]);

  const lockedSeriesIds = new Set(
    (invoiceSeriesRefs ?? []).map((r) => r.invoice_series_id).filter(Boolean)
  );

  // Load member profile display info allowed by RLS
  const memberUserIds = (memberRows ?? []).map((m) => m.user_id);
  const { data: memberProfiles } =
    memberUserIds.length > 0
      ? await supabase.from('profiles').select('id, full_name, email').in('id', memberUserIds)
      : { data: [] };

  const profileMap = new Map((memberProfiles ?? []).map((p) => [p.id, p]));

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-foreground text-2xl font-bold tracking-tight">{COPY.settings.title}</h1>
        <p className="text-muted-foreground text-sm">{COPY.settings.subtitle}</p>
      </div>

      <SettingsClient
        role={role}
        canEdit={canEdit}
        business={
          bizRow ?? {
            id: workspace.activeBusiness.id,
            name: workspace.activeBusiness.name,
            legal_name: workspace.activeBusiness.legalName,
            phone: workspace.activeBusiness.phone,
            email: workspace.activeBusiness.email,
            default_state_code: workspace.activeBusiness.defaultStateCode,
            enrolment_no: workspace.activeBusiness.enrolmentNo,
          }
        }
        gstRegs={gstRegs ?? []}
        accounts={accounts ?? []}
        seriesList={(seriesRows ?? []).map((s) => ({
          ...s,
          is_locked: lockedSeriesIds.has(s.id),
        }))}
        locations={locations ?? []}
        members={(memberRows ?? []).map((m) => {
          const mp = profileMap.get(m.user_id);
          return {
            id: m.id,
            user_id: m.user_id,
            role: m.role as MemberRole,
            status: m.status,
            full_name: mp?.full_name ?? null,
            email: mp?.email ?? null,
          };
        })}
        profile={{
          id: workspace.user.id,
          full_name: profileRow?.full_name ?? workspace.user.fullName,
          email: profileRow?.email ?? workspace.user.email,
          phone: profileRow?.phone ?? '',
        }}
        states={states ?? []}
        platforms={platforms ?? []}
        bankAccounts={canViewBank ? (bankRes.data ?? []) : []}
        canViewBank={canViewBank}
      />

      {role === 'owner' || role === 'admin' ? (
        <div className="border-border bg-card flex flex-col gap-2 rounded-lg border p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-foreground text-sm font-semibold">Data Export &amp; Account Deletion</p>
            <p className="text-muted-foreground text-xs">Download your full business JSON archive or submit a reviewed account deletion request.</p>
          </div>
          <Link href="/app/settings/data" className="text-brand text-sm font-medium whitespace-nowrap hover:underline">
            Manage data →
          </Link>
        </div>
      ) : null}
    </div>
  );
}
