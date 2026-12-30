import { ProductsClient } from '@/components/products-client';
import { requireActiveWorkspace } from '@/lib/auth';
import { COPY } from '@/lib/copy';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export default async function ProductsPage() {
  const workspace = await requireActiveWorkspace('/app/products');
  const businessId = workspace.activeBusiness.id;
  const canEdit = ['owner', 'admin', 'staff'].includes(workspace.activeBusiness.role);

  const supabase = await createClient();
  const [{ data: products }, { data: variants }, { data: listings }, { data: taxRates }, { data: accounts }] =
    await Promise.all([
      supabase
        .from('products')
        .select('id, name, category, brand, hsn_code, unit, tax_rate_id, description, is_active')
        .eq('business_id', businessId)
        .order('created_at', { ascending: false }),
      supabase
        .from('product_variants')
        .select('id, product_id, sku, variant_label, colour, size, capacity, barcode, purchase_price_paise, purchase_price_includes_gst, selling_price_paise, selling_price_includes_gst, low_stock_level')
        .eq('business_id', businessId),
      supabase
        .from('platform_listings')
        .select('variant_id, selling_account_id, platform_sku, listing_id')
        .eq('business_id', businessId),
      supabase
        .from('tax_rates')
        .select('id, label, rate_bps')
        .is('effective_to', null)
        .order('rate_bps', { ascending: true }),
      supabase
        .from('selling_accounts')
        .select('id, account_name, platform_code')
        .eq('business_id', businessId)
        .eq('is_active', true),
    ]);

  const listingMap = new Map<string, Array<{ selling_account_id: string; platform_sku: string; listing_id: string | null }>>();
  for (const l of listings ?? []) {
    const arr = listingMap.get(l.variant_id) ?? [];
    arr.push(l);
    listingMap.set(l.variant_id, arr);
  }

  const varMap = new Map<string, typeof variants>();
  for (const v of variants ?? []) {
    const arr = varMap.get(v.product_id) ?? [];
    arr.push(v);
    varMap.set(v.product_id, arr);
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-foreground text-2xl font-bold tracking-tight">{COPY.catalog.products.title}</h1>
        <p className="text-muted-foreground text-sm">{COPY.catalog.products.subtitle}</p>
      </div>
      <ProductsClient
        canEdit={canEdit}
        products={(products ?? []).map((p) => ({
          ...p,
          variants: (varMap.get(p.id) ?? []).map((v) => ({
            ...v,
            low_stock_level: Number(v.low_stock_level),
            listings: listingMap.get(v.id) ?? [],
          })),
        }))}
        taxRates={taxRates ?? []}
        accounts={accounts ?? []}
      />
    </div>
  );
}
