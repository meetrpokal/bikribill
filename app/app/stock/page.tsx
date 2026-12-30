import { StockClient } from '@/components/stock-client';
import { requireActiveWorkspace } from '@/lib/auth';
import { COPY } from '@/lib/copy';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export default async function StockPage() {
  const workspace = await requireActiveWorkspace('/app/stock');
  const businessId = workspace.activeBusiness.id;
  const canEdit = ['owner', 'admin', 'staff'].includes(workspace.activeBusiness.role);

  const supabase = await createClient();
  const [{ data: products }, { data: variants }, { data: locations }, { data: balances }, { data: movements }] =
    await Promise.all([
      supabase.from('products').select('id, name').eq('business_id', businessId),
      supabase.from('product_variants').select('id, product_id, sku, low_stock_level').eq('business_id', businessId),
      supabase.from('stock_locations').select('id, name').eq('business_id', businessId).order('created_at', { ascending: true }),
      supabase.from('stock_balances').select('variant_id, location_id, sellable_qty, damaged_qty, total_qty').eq('business_id', businessId),
      supabase
        .from('stock_movements')
        .select('id, variant_id, location_id, movement_type, condition, quantity, notes, occurred_at')
        .eq('business_id', businessId)
        .order('occurred_at', { ascending: false })
        .limit(100),
    ]);

  const prodMap = new Map((products ?? []).map((p) => [p.id, p.name]));

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-foreground text-2xl font-bold tracking-tight">{COPY.catalog.stock.title}</h1>
        <p className="text-muted-foreground text-sm">{COPY.catalog.stock.subtitle}</p>
      </div>
      <StockClient
        canEdit={canEdit}
        variants={(variants ?? []).map((v) => ({
          id: v.id,
          sku: v.sku,
          product_name: prodMap.get(v.product_id) ?? '',
          low_stock_level: Number(v.low_stock_level),
        }))}
        locations={locations ?? []}
        balances={(balances ?? []).map((b) => ({
          variant_id: b.variant_id ?? '',
          location_id: b.location_id ?? '',
          sellable_qty: Number(b.sellable_qty ?? 0),
          damaged_qty: Number(b.damaged_qty ?? 0),
          total_qty: Number(b.total_qty ?? 0),
        }))}
        movements={(movements ?? []).map((m) => ({
          ...m,
          quantity: Number(m.quantity),
        }))}
      />
    </div>
  );
}
