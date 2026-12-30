import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { DataManagementClient } from '@/components/data-management-client';
import { requireActiveWorkspace } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export default async function DataManagementSettingsPage() {
  const workspace = await requireActiveWorkspace('/app/settings/data');
  const role = workspace.activeBusiness.role;
  if (role !== 'owner' && role !== 'admin') {
    return (
      <div className="space-y-2">
        <h1 className="text-foreground text-2xl font-bold">Data Export &amp; Deletion</h1>
        <p className="text-muted-foreground text-sm">Only business owners or admins can view data export and deletion requests.</p>
      </div>
    );
  }

  const supabase = await createClient();
  const { data: requests } = await supabase
    .from('data_requests')
    .select('id, request_type, status, reason, created_at')
    .eq('business_id', workspace.activeBusiness.id)
    .order('created_at', { ascending: false })
    .limit(50);

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <Link href="/app/settings" className="text-brand inline-flex items-center gap-1.5 text-sm font-medium hover:underline">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Settings</span>
        </Link>
        <h1 className="text-foreground text-2xl font-bold tracking-tight">Data Export &amp; Account Deletion</h1>
        <p className="text-muted-foreground text-sm">Download a complete business archive or submit a reviewed account deletion request.</p>
      </div>

      <DataManagementClient isOwner={role === 'owner'} requests={requests ?? []} />
    </div>
  );
}
