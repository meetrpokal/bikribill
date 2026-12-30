'use server';

import { revalidatePath } from 'next/cache';
import { requireActiveWorkspace } from '@/lib/auth';
import { MAX_CSV_IMPORT_ROWS, parseCsv, parseRupeesToPaise, serializeCsv } from '@/lib/csv';
import { createClient } from '@/lib/supabase/server';

export interface ActionResult<T = undefined> {
  ok: boolean;
  message?: string;
  error?: string;
  data?: T;
}

async function requireOpsRole() {
  const workspace = await requireActiveWorkspace('/app/products');
  const role = workspace.activeBusiness.role;
  if (!['owner', 'admin', 'staff'].includes(role)) {
    throw new Error('You do not have permission to edit products.');
  }
  return { businessId: workspace.activeBusiness.id, userId: workspace.user.id };
}

export interface ProductVariantInput {
  id?: string;
  sku: string;
  variantLabel?: string;
  colour?: string;
  size?: string;
  capacity?: string;
  barcode?: string;
  purchasePricePaise: number;
  purchasePriceIncludesGst: boolean;
  sellingPricePaise: number;
  sellingPriceIncludesGst: boolean;
  lowStockLevel: number;
  platformListings?: Array<{ sellingAccountId: string; platformSku: string; listingId?: string }>;
}

export interface SaveProductPayload {
  id?: string;
  name: string;
  category?: string;
  brand?: string;
  hsnCode?: string;
  unit: string;
  taxRateId?: string;
  description?: string;
  variants: ProductVariantInput[];
}

export async function saveProductAction(payload: SaveProductPayload): Promise<ActionResult<{ id: string }>> {
  try {
    const { businessId, userId } = await requireOpsRole();
    const name = payload.name.trim();
    const hsnCode = (payload.hsnCode ?? '').trim();
    const unit = (payload.unit || 'PCS').trim().toUpperCase();
    const taxRateId = (payload.taxRateId ?? '').trim() || null;

    if (!name) return { ok: false, error: 'Product name is required.' };
    if (hsnCode && !/^[0-9]{4}([0-9]{2}([0-9]{2})?)?$/.test(hsnCode)) {
      return { ok: false, error: 'HSN code must be 4, 6, or 8 digits.' };
    }
    if (!payload.variants || payload.variants.length === 0) {
      return { ok: false, error: 'Add at least one variant with a SKU.' };
    }

    const skusSeen = new Set<string>();
    for (const v of payload.variants) {
      const sku = v.sku.trim().toUpperCase();
      if (!sku) return { ok: false, error: 'Every variant must have a SKU.' };
      if (skusSeen.has(sku)) return { ok: false, error: `Duplicate SKU "${sku}" in form.` };
      skusSeen.add(sku);
      if (!Number.isInteger(v.purchasePricePaise) || v.purchasePricePaise < 0) {
        return { ok: false, error: `Invalid purchase price for SKU "${sku}".` };
      }
      if (!Number.isInteger(v.sellingPricePaise) || v.sellingPricePaise < 0) {
        return { ok: false, error: `Invalid selling price for SKU "${sku}".` };
      }
      if (Number.isNaN(v.lowStockLevel) || v.lowStockLevel < 0) {
        return { ok: false, error: `Invalid low-stock level for SKU "${sku}".` };
      }
    }

    const supabase = await createClient();
    let productId = payload.id;

    if (productId) {
      const { error: updErr } = await supabase
        .from('products')
        .update({
          name,
          category: payload.category?.trim() || null,
          brand: payload.brand?.trim() || null,
          hsn_code: hsnCode || null,
          unit,
          tax_rate_id: taxRateId,
          description: payload.description?.trim() || null,
        })
        .eq('id', productId)
        .eq('business_id', businessId);
      if (updErr) return { ok: false, error: updErr.message };
    } else {
      const { data: created, error: insErr } = await supabase
        .from('products')
        .insert({
          business_id: businessId,
          name,
          category: payload.category?.trim() || null,
          brand: payload.brand?.trim() || null,
          hsn_code: hsnCode || null,
          unit,
          tax_rate_id: taxRateId,
          description: payload.description?.trim() || null,
          is_active: true,
          created_by: userId,
        })
        .select('id')
        .single();
      if (insErr || !created) return { ok: false, error: insErr?.message || 'Could not create product.' };
      productId = created.id;
    }

    for (const v of payload.variants) {
      const sku = v.sku.trim().toUpperCase();
      let variantId = v.id;

      if (variantId) {
        const { error: vUpdErr } = await supabase
          .from('product_variants')
          .update({
            sku,
            variant_label: v.variantLabel?.trim() || null,
            colour: v.colour?.trim() || null,
            size: v.size?.trim() || null,
            capacity: v.capacity?.trim() || null,
            barcode: v.barcode?.trim() || null,
            purchase_price_paise: v.purchasePricePaise,
            purchase_price_includes_gst: v.purchasePriceIncludesGst,
            selling_price_paise: v.sellingPricePaise,
            selling_price_includes_gst: v.sellingPriceIncludesGst,
            low_stock_level: v.lowStockLevel,
          })
          .eq('id', variantId)
          .eq('business_id', businessId)
          .eq('product_id', productId);
        if (vUpdErr) {
          return {
            ok: false,
            error: vUpdErr.code === '23505' ? `SKU "${sku}" already exists in this business.` : vUpdErr.message,
          };
        }
      } else {
        const { data: createdVar, error: vInsErr } = await supabase
          .from('product_variants')
          .insert({
            business_id: businessId,
            product_id: productId,
            sku,
            variant_label: v.variantLabel?.trim() || null,
            colour: v.colour?.trim() || null,
            size: v.size?.trim() || null,
            capacity: v.capacity?.trim() || null,
            barcode: v.barcode?.trim() || null,
            purchase_price_paise: v.purchasePricePaise,
            purchase_price_includes_gst: v.purchasePriceIncludesGst,
            selling_price_paise: v.sellingPricePaise,
            selling_price_includes_gst: v.sellingPriceIncludesGst,
            low_stock_level: v.lowStockLevel,
            is_active: true,
            created_by: userId,
          })
          .select('id')
          .single();
        if (vInsErr || !createdVar) {
          return {
            ok: false,
            error: vInsErr?.code === '23505' ? `SKU "${sku}" already exists in this business.` : (vInsErr?.message || 'Could not save variant.'),
          };
        }
        variantId = createdVar.id;
      }

      if (v.platformListings) {
        for (const pl of v.platformListings) {
          const pSku = pl.platformSku.trim();
          if (!pl.sellingAccountId || !pSku) continue;
          await supabase.from('platform_listings').upsert(
            {
              business_id: businessId,
              selling_account_id: pl.sellingAccountId,
              variant_id: variantId,
              platform_sku: pSku,
              listing_id: pl.listingId?.trim() || null,
              is_active: true,
              created_by: userId,
            },
            { onConflict: 'business_id,selling_account_id,platform_sku' }
          );
        }
      }
    }

    revalidatePath('/app/products');
    revalidatePath('/app/stock');
    revalidatePath('/app/invoices');
    return { ok: true, message: payload.id ? 'Product updated.' : 'Product added.', data: { id: productId } };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Could not save product.' };
  }
}

export async function toggleProductActiveAction(productId: string, nextActive: boolean): Promise<ActionResult> {
  try {
    const { businessId } = await requireOpsRole();
    const supabase = await createClient();
    const { error } = await supabase
      .from('products')
      .update({ is_active: nextActive })
      .eq('id', productId)
      .eq('business_id', businessId);
    if (error) return { ok: false, error: error.message };
    revalidatePath('/app/products');
    return { ok: true, message: nextActive ? 'Product activated.' : 'Product marked inactive.' };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Could not update product.' };
  }
}

export async function linkPlatformListingAction(formData: FormData): Promise<ActionResult> {
  try {
    const { businessId, userId } = await requireOpsRole();
    const variantId = String(formData.get('variantId') ?? '').trim();
    const sellingAccountId = String(formData.get('sellingAccountId') ?? '').trim();
    const platformSku = String(formData.get('platformSku') ?? '').trim();
    const listingId = String(formData.get('listingId') ?? '').trim();

    if (!variantId || !sellingAccountId || !platformSku) {
      return { ok: false, error: 'Variant, selling account and platform SKU are required.' };
    }

    const supabase = await createClient();
    const { error } = await supabase.from('platform_listings').upsert(
      {
        business_id: businessId,
        selling_account_id: sellingAccountId,
        variant_id: variantId,
        platform_sku: platformSku,
        listing_id: listingId || null,
        is_active: true,
        created_by: userId,
      },
      { onConflict: 'business_id,selling_account_id,platform_sku' }
    );
    if (error) return { ok: false, error: error.message };
    revalidatePath('/app/products');
    return { ok: true, message: 'Platform SKU linked.' };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Could not link SKU.' };
  }
}

export interface CsvPreviewRow {
  rowNumber: number;
  name: string;
  sku: string;
  category: string;
  brand: string;
  hsnCode: string;
  unit: string;
  gstPercent: string;
  colour: string;
  size: string;
  capacity: string;
  barcode: string;
  purchasePricePaise: number;
  purchaseIncludesGst: boolean;
  sellingPricePaise: number;
  sellingIncludesGst: boolean;
  lowStockLevel: number;
  taxRateId: string | null;
  status: 'ready' | 'duplicate' | 'error';
  error?: string;
}

export async function previewProductCsvAction(csvText: string): Promise<ActionResult<CsvPreviewRow[]>> {
  try {
    const { businessId } = await requireOpsRole();
    const { headers, rows } = parseCsv(csvText);

    if (headers.length === 0 || rows.length === 0) {
      return { ok: false, error: 'CSV file is empty or missing data rows.' };
    }
    if (rows.length > MAX_CSV_IMPORT_ROWS) {
      return { ok: false, error: `CSV limit is ${MAX_CSV_IMPORT_ROWS} rows per import.` };
    }

    const col = (name: string) => headers.indexOf(name.toLowerCase());
    const reqCols = ['name', 'sku'];
    for (const rc of reqCols) {
      if (col(rc) === -1) {
        return { ok: false, error: `Missing required CSV column "${rc}". Download the template to see headers.` };
      }
    }

    const supabase = await createClient();
    const [{ data: existingVars }, { data: taxRates }] = await Promise.all([
      supabase.from('product_variants').select('sku').eq('business_id', businessId),
      supabase.from('tax_rates').select('id, rate_bps, effective_to').is('effective_to', null),
    ]);

    const existingSkus = new Set((existingVars ?? []).map((v) => v.sku.toUpperCase()));
    const seenInFile = new Set<string>();
    const rateByPercent = new Map<string, string>();
    for (const tr of taxRates ?? []) {
      rateByPercent.set(String(tr.rate_bps / 100), tr.id);
    }

    const preview: CsvPreviewRow[] = rows.map((cells, idx) => {
      const get = (k: string) => {
        const i = col(k);
        return i >= 0 ? (cells[i] ?? '').trim() : '';
      };

      const name = get('name');
      const sku = get('sku').toUpperCase();
      const hsnCode = get('hsn_code');
      const gstPercent = get('gst_percent');
      const purchasePaise = parseRupeesToPaise(get('purchase_price'));
      const sellingPaise = parseRupeesToPaise(get('selling_price'));
      const lowStockRaw = get('low_stock_level');
      const lowStockLevel = lowStockRaw ? Number(lowStockRaw) : 0;

      const base: CsvPreviewRow = {
        rowNumber: idx + 2,
        name,
        sku,
        category: get('category'),
        brand: get('brand'),
        hsnCode,
        unit: (get('unit') || 'PCS').toUpperCase(),
        gstPercent,
        colour: get('colour'),
        size: get('size'),
        capacity: get('capacity'),
        barcode: get('barcode'),
        purchasePricePaise: purchasePaise ?? 0,
        purchaseIncludesGst: ['yes', 'true', '1'].includes(get('purchase_includes_gst').toLowerCase()),
        sellingPricePaise: sellingPaise ?? 0,
        sellingIncludesGst: ['yes', 'true', '1'].includes(get('selling_includes_gst').toLowerCase()),
        lowStockLevel: Number.isFinite(lowStockLevel) ? lowStockLevel : 0,
        taxRateId: null,
        status: 'ready',
      };

      if (!name) return { ...base, status: 'error', error: 'Name is required.' };
      if (!sku) return { ...base, status: 'error', error: 'SKU is required.' };
      if (hsnCode && !/^[0-9]{4}([0-9]{2}([0-9]{2})?)?$/.test(hsnCode)) {
        return { ...base, status: 'error', error: 'HSN must be 4, 6 or 8 digits.' };
      }
      if (gstPercent !== '') {
        const matchedId = rateByPercent.get(gstPercent.replace('%', '').trim());
        if (!matchedId) {
          return { ...base, status: 'error', error: `No active GST rate for "${gstPercent}%".` };
        }
        base.taxRateId = matchedId;
      }
      if (purchasePaise === null) return { ...base, status: 'error', error: 'Invalid purchase_price.' };
      if (sellingPaise === null) return { ...base, status: 'error', error: 'Invalid selling_price.' };
      if (!Number.isFinite(lowStockLevel) || lowStockLevel < 0) {
        return { ...base, status: 'error', error: 'Invalid low_stock_level.' };
      }
      if (existingSkus.has(sku)) {
        return { ...base, status: 'duplicate', error: `SKU "${sku}" already exists (will be skipped).` };
      }
      if (seenInFile.has(sku)) {
        return { ...base, status: 'duplicate', error: `Duplicate SKU "${sku}" inside CSV (will be skipped).` };
      }
      seenInFile.add(sku);
      return base;
    });

    return { ok: true, data: preview };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Could not parse CSV.' };
  }
}

export async function confirmProductCsvImportAction(
  rows: CsvPreviewRow[]
): Promise<ActionResult<{ inserted: number; skipped: number }>> {
  try {
    const { businessId, userId } = await requireOpsRole();
    const readyRows = rows.filter((r) => r.status === 'ready');
    if (readyRows.length === 0) {
      return { ok: false, error: 'No valid new rows to import.' };
    }
    if (readyRows.length > MAX_CSV_IMPORT_ROWS) {
      return { ok: false, error: `Maximum ${MAX_CSV_IMPORT_ROWS} rows per import.` };
    }

    const supabase = await createClient();
    const { data: existingVars } = await supabase
      .from('product_variants')
      .select('sku')
      .eq('business_id', businessId);
    const existingSkus = new Set((existingVars ?? []).map((v) => v.sku.toUpperCase()));

    let inserted = 0;
    let skipped = 0;

    for (const row of readyRows) {
      const sku = row.sku.trim().toUpperCase();
      if (existingSkus.has(sku)) {
        skipped++;
        continue;
      }

      const { data: prod, error: pErr } = await supabase
        .from('products')
        .insert({
          business_id: businessId,
          name: row.name,
          category: row.category || null,
          brand: row.brand || null,
          hsn_code: row.hsnCode || null,
          unit: row.unit || 'PCS',
          tax_rate_id: row.taxRateId || null,
          is_active: true,
          created_by: userId,
        })
        .select('id')
        .single();

      if (pErr || !prod) {
        skipped++;
        continue;
      }

      const { error: vErr } = await supabase.from('product_variants').insert({
        business_id: businessId,
        product_id: prod.id,
        sku,
        colour: row.colour || null,
        size: row.size || null,
        capacity: row.capacity || null,
        barcode: row.barcode || null,
        purchase_price_paise: row.purchasePricePaise,
        purchase_price_includes_gst: row.purchaseIncludesGst,
        selling_price_paise: row.sellingPricePaise,
        selling_price_includes_gst: row.sellingIncludesGst,
        low_stock_level: row.lowStockLevel,
        is_active: true,
        created_by: userId,
      });

      if (vErr) {
        skipped++;
        continue;
      }

      existingSkus.add(sku);
      inserted++;
    }

    revalidatePath('/app/products');
    revalidatePath('/app/stock');
    return {
      ok: true,
      message: `Imported ${inserted} product(s). Skipped ${skipped} duplicate/existing row(s).`,
      data: { inserted, skipped },
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Import failed.' };
  }
}

export async function exportProductsCsvAction(): Promise<ActionResult<string>> {
  try {
    const workspace = await requireActiveWorkspace('/app/products');
    const supabase = await createClient();

    const [{ data: products }, { data: variants }, { data: taxRates }] = await Promise.all([
      supabase
        .from('products')
        .select('id, name, category, brand, hsn_code, unit, tax_rate_id')
        .eq('business_id', workspace.activeBusiness.id)
        .order('name', { ascending: true }),
      supabase
        .from('product_variants')
        .select('product_id, sku, colour, size, capacity, barcode, purchase_price_paise, purchase_price_includes_gst, selling_price_paise, selling_price_includes_gst, low_stock_level')
        .eq('business_id', workspace.activeBusiness.id),
      supabase.from('tax_rates').select('id, rate_bps'),
    ]);

    const prodMap = new Map((products ?? []).map((p) => [p.id, p]));
    const rateMap = new Map((taxRates ?? []).map((r) => [r.id, String(r.rate_bps / 100)]));

    const headers = [
      'name',
      'sku',
      'category',
      'brand',
      'hsn_code',
      'unit',
      'gst_percent',
      'colour',
      'size',
      'capacity',
      'barcode',
      'purchase_price',
      'purchase_includes_gst',
      'selling_price',
      'selling_includes_gst',
      'low_stock_level',
    ];

    const rows = (variants ?? []).map((v) => {
      const p = prodMap.get(v.product_id);
      return [
        p?.name ?? '',
        v.sku,
        p?.category ?? '',
        p?.brand ?? '',
        p?.hsn_code ?? '',
        p?.unit ?? 'PCS',
        p?.tax_rate_id ? (rateMap.get(p.tax_rate_id) ?? '') : '',
        v.colour ?? '',
        v.size ?? '',
        v.capacity ?? '',
        v.barcode ?? '',
        (v.purchase_price_paise / 100).toFixed(2),
        v.purchase_price_includes_gst ? 'yes' : 'no',
        (v.selling_price_paise / 100).toFixed(2),
        v.selling_price_includes_gst ? 'yes' : 'no',
        String(v.low_stock_level),
      ];
    });

    return { ok: true, data: serializeCsv(headers, rows) };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Export failed.' };
  }
}
