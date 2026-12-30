import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { MarketplaceImportWizard } from '@/components/marketplace-import-wizard';
import { requireActiveWorkspace } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export default async function MarketplaceImportUploadPage() {
  const workspace = await requireActiveWorkspace('/app/imports/upload');
  if (workspace.activeBusiness.role === 'staff') {
    return (
      <div className="space-y-2">
        <h1 className="text-foreground text-2xl font-bold">Upload Marketplace Report</h1>
        <p className="text-muted-foreground text-sm">Only owners, admins, or accountants can upload marketplace reports.</p>
      </div>
    );
  }

  const businessId = workspace.activeBusiness.id;
  const supabase = await createClient();

  const [{ data: sellingAccounts }, { data: locations }, { data: gstRegs }, { data: variants }, { data: products }] =
    await Promise.all([
      supabase.from('selling_accounts').select('id, account_name').eq('business_id', businessId).eq('platform_code', 'meesho').eq('is_active', true),
      supabase.from('stock_locations').select('id, name').eq('business_id', businessId).eq('is_active', true),
      supabase.from('gst_registrations').select('id, gstin, legal_name').eq('business_id', businessId).eq('is_active', true),
      supabase.from('product_variants').select('id, product_id, sku').eq('business_id', businessId).eq('is_active', true).order('sku'),
      supabase.from('products').select('id, name').eq('business_id', businessId),
    ]);

  const prodMap = new Map((products ?? []).map((p) => [p.id, p.name]));

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <Link href="/app/imports" className="text-brand inline-flex items-center gap-1.5 text-sm font-medium hover:underline">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Marketplace Imports</span>
        </Link>
        <h1 className="text-foreground text-2xl font-bold tracking-tight">Upload Meesho Report</h1>
        <p className="text-muted-foreground text-sm">Upload CSV or XLSX, review column mapping, check validation preview, and import atomically.</p>
      </div>

      <MarketplaceImportWizard
        sellingAccounts={sellingAccounts ?? []}
        stockLocations={locations ?? []}
        gstRegs={gstRegs ?? []}
        variants={(variants ?? []).map((v) => ({ id: v.id, sku: v.sku, productName: prodMap.get(v.product_id) ?? '' }))}
      />
    </div>
  );
}
