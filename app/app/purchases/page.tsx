import { PurchasesClient } from '@/components/purchases-client';
import { requireActiveWorkspace } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export default async function PurchasesPage() {
  const workspace = await requireActiveWorkspace('/app/purchases');
  const businessId = workspace.activeBusiness.id;
  const role = workspace.activeBusiness.role;
  if (role === 'staff') {
    return (
      <div className="space-y-2">
        <h1 className="text-foreground text-2xl font-bold">Purchases</h1>
        <p className="text-muted-foreground text-sm">You do not have access to supplier purchases.</p>
      </div>
    );
  }
  const canEdit = role === 'owner' || role === 'admin';
  const supabase = await createClient();

  const [{ data: purchases }, { data: items }, { data: balances }, { data: suppliers }, { data: locations }, { data: gstRegs }, { data: products }, { data: variants }, { data: taxRates }] =
    await Promise.all([
      supabase.from('purchases').select('id, supplier_id, bill_number, bill_date, financial_year, gst_registration_id, stock_location_id, input_tax_credit, notes, status, total_paise').eq('business_id', businessId).order('bill_date', { ascending: false }),
      supabase.from('purchase_items').select('id, purchase_id, variant_id, product_name, hsn_code, unit, tax_rate_id, quantity, unit_price_paise, price_includes_gst, discount_bps').eq('business_id', businessId),
      supabase.from('purchase_balances').select('purchase_id, paid_paise, returned_paise, due_paise').eq('business_id', businessId),
      supabase.from('suppliers').select('id, name').eq('business_id', businessId).eq('is_active', true).order('name'),
      supabase.from('stock_locations').select('id, name').eq('business_id', businessId).eq('is_active', true),
      supabase.from('gst_registrations').select('id, gstin, legal_name').eq('business_id', businessId).eq('is_active', true),
      supabase.from('products').select('id, name, hsn_code, unit, tax_rate_id').eq('business_id', businessId).eq('is_active', true),
      supabase.from('product_variants').select('id, product_id, sku, purchase_price_paise, purchase_price_includes_gst').eq('business_id', businessId).eq('is_active', true),
      supabase.from('tax_rates').select('id, label').is('effective_to', null).order('rate_bps'),
    ]);

  const balMap = new Map((balances ?? []).map((b) => [b.purchase_id, b]));
  const itemMap = new Map<
    string,
    Array<{
      id: string;
      variant_id: string | null;
      product_name: string;
      hsn_code: string | null;
      unit: string;
      tax_rate_id: string | null;
      quantity: number;
      unit_price_paise: number;
      price_includes_gst: boolean;
      discount_bps: number;
    }>
  >();
  for (const it of items ?? []) {
    const arr = itemMap.get(it.purchase_id) ?? [];
    arr.push({
      id: it.id,
      variant_id: it.variant_id,
      product_name: it.product_name,
      hsn_code: it.hsn_code,
      unit: it.unit,
      tax_rate_id: it.tax_rate_id,
      quantity: Number(it.quantity),
      unit_price_paise: it.unit_price_paise,
      price_includes_gst: it.price_includes_gst,
      discount_bps: it.discount_bps,
    });
    itemMap.set(it.purchase_id, arr);
  }
  const prodMap = new Map((products ?? []).map((p) => [p.id, p]));
  const todayIso = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-foreground text-2xl font-bold tracking-tight">Purchases</h1>
        <p className="text-muted-foreground text-sm">Supplier purchase bills, stock additions, ITC notes, and supplier returns.</p>
      </div>
      <PurchasesClient
        canEdit={canEdit}
        purchases={(purchases ?? []).map((p) => {
          const b = balMap.get(p.id);
          return {
            ...p,
            status: p.status as 'draft' | 'final' | 'cancelled',
            paid_paise: b?.paid_paise ?? 0,
            returned_paise: b?.returned_paise ?? 0,
            due_paise: b?.due_paise ?? p.total_paise,
            items: itemMap.get(p.id) ?? [],
          };
        })}
        suppliers={suppliers ?? []}
        locations={locations ?? []}
        gstRegs={gstRegs ?? []}
        variants={(variants ?? []).flatMap((v) => {
          const p = prodMap.get(v.product_id);
          if (!p) return [];
          return [{ id: v.id, sku: v.sku, product_name: p.name, hsn_code: p.hsn_code, unit: p.unit, tax_rate_id: p.tax_rate_id, purchase_price_paise: v.purchase_price_paise, purchase_price_includes_gst: v.purchase_price_includes_gst }];
        })}
        taxRates={taxRates ?? []}
        todayIso={todayIso}
      />
    </div>
  );
}
