import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { DirectInvoiceForm } from '@/components/direct-invoice-form';
import { requireActiveWorkspace } from '@/lib/auth';
import { COPY } from '@/lib/copy';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export default async function NewInvoicePage() {
  const workspace = await requireActiveWorkspace('/app/invoices/new');
  const businessId = workspace.activeBusiness.id;
  const supabase = await createClient();

  const [
    { data: gstRegs },
    { data: customers },
    { data: states },
    { data: locations },
    { data: products },
    { data: variants },
    { data: taxRates },
  ] = await Promise.all([
    supabase
      .from('gst_registrations')
      .select('id, gstin, legal_name, state_code, is_default')
      .eq('business_id', businessId)
      .eq('is_active', true)
      .order('is_default', { ascending: false }),
    supabase
      .from('customers')
      .select('id, name, state_code, gstin')
      .eq('business_id', businessId)
      .eq('is_active', true)
      .order('name', { ascending: true }),
    supabase.from('states').select('code, name').eq('is_active', true).order('code', { ascending: true }),
    supabase
      .from('stock_locations')
      .select('id, name')
      .eq('business_id', businessId)
      .eq('is_active', true)
      .order('created_at', { ascending: true }),
    supabase.from('products').select('id, name, hsn_code, unit, tax_rate_id').eq('business_id', businessId).eq('is_active', true),
    supabase
      .from('product_variants')
      .select('id, product_id, sku, variant_label, selling_price_paise, selling_price_includes_gst')
      .eq('business_id', businessId)
      .eq('is_active', true),
    supabase.from('tax_rates').select('id, label, rate_bps, effective_from, effective_to').order('rate_bps', { ascending: true }),
  ]);

  const prodMap = new Map((products ?? []).map((p) => [p.id, p]));
  const todayIso = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <Link href="/app/invoices" className="text-brand inline-flex items-center gap-1.5 text-sm font-medium hover:underline">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>{COPY.common.backToInvoices}</span>
        </Link>
        <h1 className="text-foreground text-2xl font-bold tracking-tight">
          {COPY.catalog.directInvoices.newButton}
        </h1>
      </div>

      <DirectInvoiceForm
        gstRegs={gstRegs ?? []}
        initialCustomers={customers ?? []}
        states={states ?? []}
        locations={locations ?? []}
        variants={(variants ?? []).flatMap((v) => {
          const p = prodMap.get(v.product_id);
          if (!p) return [];
          return [
            {
              id: v.id,
              sku: v.sku,
              product_name: p.name,
              variant_label: v.variant_label,
              hsn_code: p.hsn_code,
              unit: p.unit,
              tax_rate_id: p.tax_rate_id,
              selling_price_paise: v.selling_price_paise,
              selling_price_includes_gst: Boolean((v as { selling_price_includes_gst?: boolean }).selling_price_includes_gst),
            },
          ];
        })}
        taxRates={taxRates ?? []}
        todayIso={todayIso}
      />
    </div>
  );
}
