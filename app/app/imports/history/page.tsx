import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { ImportHistoryClient } from '@/components/import-history-client';
import { requireActiveWorkspace } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export default async function MarketplaceImportHistoryPage() {
  const workspace = await requireActiveWorkspace('/app/imports/history');
  const role = workspace.activeBusiness.role;
  if (role === 'staff') {
    return (
      <div className="space-y-2">
        <h1 className="text-foreground text-2xl font-bold">Import History</h1>
        <p className="text-muted-foreground text-sm">Only owners, admins, or accountants can view marketplace import history.</p>
      </div>
    );
  }

  const businessId = workspace.activeBusiness.id;
  const supabase = await createClient();

  const [{ data: batches }, { data: profiles }] = await Promise.all([
    supabase
      .from('import_batches')
      .select('id, platform_code, report_type, file_name, status, total_rows, inserted_rows, duplicate_rows, error_rows, manual_review_rows, skipped_rows, uploaded_by, created_at, reversal_reason, summary')
      .eq('business_id', businessId)
      .order('created_at', { ascending: false })
      .limit(100),
    supabase.from('profiles').select('id, full_name, email'),
  ]);

  const profMap = new Map((profiles ?? []).map((p) => [p.id, p.full_name || p.email || 'Member']));

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <Link href="/app/imports" className="text-brand inline-flex items-center gap-1.5 text-sm font-medium hover:underline">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Marketplace Imports</span>
        </Link>
        <h1 className="text-foreground text-2xl font-bold tracking-tight">Import History</h1>
        <p className="text-muted-foreground text-sm">Audit imported files, download row-level error CSVs, or safely reverse an import with compensating entries.</p>
      </div>

      <ImportHistoryClient
        canReverse={role === 'owner' || role === 'admin'}
        batches={(batches ?? []).map((b) => ({
          ...b,
          importedByName: b.uploaded_by ? (profMap.get(b.uploaded_by) ?? 'Member') : 'System',
          summary: (b.summary ?? {}) as Record<string, number>,
        }))}
      />
    </div>
  );
}
