import Link from 'next/link';
import { Plus } from 'lucide-react';
import { RealInvoicesTable } from '@/components/real-invoices-table';
import { Button } from '@/components/ui/button';
import { requireActiveWorkspace } from '@/lib/auth';
import { COPY } from '@/lib/copy';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

interface InvoicesPageProps {
  searchParams: Promise<{ q?: string }>;
}

export default async function InvoicesPage({ searchParams }: InvoicesPageProps) {
  const params = await searchParams;
  const initialSearch = typeof params.q === 'string' ? params.q : '';
  const workspace = await requireActiveWorkspace('/app/invoices');
  const canCreate = ['owner', 'admin', 'staff'].includes(workspace.activeBusiness.role);

  const supabase = await createClient();
  const [{ data: rows }, { data: customers }, { data: platforms }] = await Promise.all([
    supabase
      .from('invoices')
      .select('id, invoice_number, invoice_date, document_title, customer_id, buyer_snapshot, platform_code, source, status, total_paise')
      .eq('business_id', workspace.activeBusiness.id)
      .order('invoice_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(500),
    supabase.from('customers').select('id, name').eq('business_id', workspace.activeBusiness.id),
    supabase.from('platforms').select('code, name').eq('is_active', true).order('sort_order', { ascending: true }),
  ]);

  const custMap = new Map((customers ?? []).map((c) => [c.id, c.name ?? 'Walk-in Customer']));

  const formatted = (rows ?? []).map((r) => {
    const snap = (r.buyer_snapshot ?? {}) as Record<string, unknown>;
    const buyerName =
      (typeof snap.name === 'string' && snap.name.trim()) ||
      (r.customer_id ? custMap.get(r.customer_id) : undefined) ||
      'Walk-in Customer';
    return {
      id: r.id,
      invoice_number: r.invoice_number,
      invoice_date: r.invoice_date,
      document_title: (r as { document_title?: string }).document_title ?? 'Tax Invoice',
      buyer_name: buyerName,
      platform_code: (r as { platform_code?: string }).platform_code ?? 'direct',
      source: r.source,
      status: r.status as 'draft' | 'final' | 'cancelled',
      total_paise: r.total_paise,
    };
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-foreground text-2xl font-bold tracking-tight">{COPY.invoices.title}</h1>
          <p className="text-muted-foreground text-sm">{COPY.invoices.subtitle}</p>
        </div>

        {canCreate ? (
          <Button asChild className="w-full sm:w-auto">
            <Link href="/app/invoices/new">
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{COPY.catalog.directInvoices.newButton}</span>
            </Link>
          </Button>
        ) : null}
      </div>

      <RealInvoicesTable invoices={formatted} platforms={platforms ?? []} initialSearch={initialSearch} />
    </div>
  );
}
