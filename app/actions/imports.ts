'use server';

import { createHash } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { requireActiveWorkspace } from '@/lib/auth';
import {
  autoMapHeaders,
  buildErrorCsv,
  CANONICAL_FIELDS,
  detectReportType,
  normalizeReturnRows,
  normalizeSalesRows,
  normalizeSettlementRows,
  parseReportFile,
  type ImportReportType,
  type PreviewRowError,
} from '@/lib/marketplace-import';
import { createClient } from '@/lib/supabase/server';
import type { Json } from '@/lib/database.types';

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

export interface ImportActionResult<T = undefined> {
  ok: boolean;
  message?: string;
  error?: string;
  data?: T;
}

async function requireImportRole(allowed: Array<'owner' | 'admin' | 'accountant'> = ['owner', 'admin', 'accountant']) {
  const workspace = await requireActiveWorkspace('/app/imports');
  const role = workspace.activeBusiness.role;
  if (!allowed.includes(role as 'owner' | 'admin' | 'accountant')) {
    throw new Error(
      allowed.includes('accountant')
        ? 'Only owners, admins, or accountants can access marketplace imports.'
        : 'Only owners or admins can reverse marketplace imports.'
    );
  }
  return {
    businessId: workspace.activeBusiness.id,
    userId: workspace.user.id,
    role,
  };
}

export interface ParsedUploadData {
  fileName: string;
  fileHash: string;
  platformCode: string;
  detectedReportType: ImportReportType | null;
  reportType: ImportReportType;
  headers: string[];
  rows: Array<{ rowNumber: number; values: string[] }>;
  mapping: Record<string, string>;
  missingRequired: Array<{ key: string; label: string }>;
  unmappedHeaders: string[];
  savedMapFound: boolean;
  alreadyImportedBatchId: string | null;
}

export async function parseAndStageUploadAction(formData: FormData): Promise<ImportActionResult<ParsedUploadData>> {
  try {
    const { businessId } = await requireImportRole();
    const file = formData.get('file');
    const platformCode = String(formData.get('platformCode') ?? 'meesho').trim().toLowerCase();
    const requestedType = String(formData.get('reportType') ?? 'auto').trim().toLowerCase();

    if (platformCode !== 'meesho') {
      return { ok: false, error: 'Only Meesho imports are supported in this step.' };
    }
    if (!(file instanceof File) || file.size === 0) {
      return { ok: false, error: 'Please select a CSV or XLSX file.' };
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      return { ok: false, error: 'File size exceeds 10 MB limit.' };
    }
    const lowerName = file.name.toLowerCase();
    if (!lowerName.endsWith('.csv') && !lowerName.endsWith('.xlsx')) {
      return { ok: false, error: 'Only .csv and .xlsx files are allowed.' };
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const fileHash = createHash('sha256').update(bytes).digest('hex');

    const parsed = await parseReportFile(file.name, bytes);
    if (parsed.headers.length === 0 || parsed.rows.length === 0) {
      return { ok: false, error: 'File appears empty or has no data rows.' };
    }
    if (parsed.rows.length > 5000) {
      return { ok: false, error: 'Maximum 5,000 rows per import batch.' };
    }

    const detected = detectReportType(parsed.headers);
    const reportType: ImportReportType | null =
      requestedType === 'sales' || requestedType === 'returns' || requestedType === 'settlements'
        ? requestedType
        : detected;

    if (!reportType) {
      return {
        ok: false,
        error: 'Could not auto-detect report type from headers. Please select Sales, Returns, or Payments/Settlements explicitly.',
      };
    }

    const supabase = await createClient();
    const [{ data: savedMapRow }, { data: existingBatch }] = await Promise.all([
      supabase
        .from('import_column_mappings')
        .select('column_map')
        .eq('business_id', businessId)
        .eq('platform_code', platformCode)
        .eq('report_type', reportType)
        .eq('mapping_name', 'default')
        .maybeSingle(),
      supabase
        .from('import_batches')
        .select('id, status')
        .eq('business_id', businessId)
        .eq('platform_code', platformCode)
        .eq('report_type', reportType)
        .eq('file_hash', fileHash)
        .maybeSingle(),
    ]);

    const savedMap = (savedMapRow?.column_map ?? undefined) as Record<string, string> | undefined;
    const mapped = autoMapHeaders(reportType, parsed.headers, savedMap);

    // Store raw report safely in private bucket (<business_id>/meesho/<report_type>/<hash>-<safeName>).
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
    const storagePath = `${businessId}/meesho/${reportType}/${fileHash.slice(0, 12)}-${safeName}`;
    await supabase.storage.from('marketplace-reports').upload(storagePath, bytes, {
      contentType: file.type || (lowerName.endsWith('.xlsx') ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : 'text/csv'),
      upsert: true,
    });

    return {
      ok: true,
      data: {
        fileName: file.name,
        fileHash,
        platformCode,
        detectedReportType: detected,
        reportType,
        headers: parsed.headers,
        rows: parsed.rows,
        mapping: mapped.mapping,
        missingRequired: mapped.missingRequired.map((f) => ({ key: f.key, label: f.label })),
        unmappedHeaders: mapped.unmappedHeaders,
        savedMapFound: Boolean(savedMapRow),
        alreadyImportedBatchId: existingBatch?.id ?? null,
      },
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Could not parse uploaded file.' };
  }
}

export interface PreviewSummary {
  totalRows: number;
  validRows: number;
  invalidRows: number;
  duplicateRows: number;
  manualReviewRows: number;
  cancelledRows: number;
  unmappedSkus: string[];
  existingOrdersCount: number;
  existingReturnsCount: number;
  expectedStockSellableDelta: number;
  expectedStockDamagedDelta: number;
  expectedNetPayoutPaise: number;
  errors: PreviewRowError[];
  errorCsv: string;
  previewRows: Array<Record<string, string | number | boolean | null>>;
}

export async function buildImportPreviewAction(payload: {
  reportType: ImportReportType;
  sellingAccountId: string;
  headers: string[];
  rows: Array<{ rowNumber: number; values: string[] }>;
  mapping: Record<string, string>;
  manualSkuMap: Record<string, string>;
}): Promise<ImportActionResult<PreviewSummary>> {
  try {
    const { businessId } = await requireImportRole();
    const missing = CANONICAL_FIELDS[payload.reportType].filter((f) => f.required && !payload.mapping[f.key]);
    if (missing.length > 0) {
      return { ok: false, error: `Missing required column mappings: ${missing.map((m) => m.label).join(', ')}` };
    }

    const supabase = await createClient();
    const errors: PreviewRowError[] = [];
    const unmappedSet = new Set<string>();
    let validRows = 0;
    let invalidRows = 0;
    let duplicateRows = 0;
    let manualReviewRows = 0;
    let cancelledRows = 0;
    let existingOrdersCount = 0;
    let existingReturnsCount = 0;
    let expectedStockSellableDelta = 0;
    let expectedStockDamagedDelta = 0;
    let expectedNetPayoutPaise = 0;
    const previewRows: Array<Record<string, string | number | boolean | null>> = [];

    if (payload.reportType === 'sales') {
      const [{ data: variants }, { data: listings }, { data: existingOis }] = await Promise.all([
        supabase.from('product_variants').select('id, sku').eq('business_id', businessId),
        supabase
          .from('platform_listings')
          .select('platform_sku, variant_id')
          .eq('business_id', businessId)
          .eq('selling_account_id', payload.sellingAccountId)
          .eq('is_active', true),
        supabase
          .from('order_items')
          .select('platform_order_item_id, orders!inner(selling_account_id, platform_order_id)')
          .eq('business_id', businessId),
      ]);

      const varBySku = new Map((variants ?? []).map((v) => [v.sku.toUpperCase(), v.id]));
      const listBySku = new Map((listings ?? []).map((l) => [l.platform_sku.toUpperCase(), l.variant_id]));
      const existingOrderKeys = new Set<string>();
      for (const oi of existingOis ?? []) {
        const ord = oi.orders as unknown as { selling_account_id: string | null; platform_order_id: string };
        if (ord?.selling_account_id === payload.sellingAccountId && oi.platform_order_item_id) {
          existingOrderKeys.add(`${ord.platform_order_id}::${oi.platform_order_item_id}`);
        }
      }

      const norm = normalizeSalesRows(payload.headers, payload.rows, payload.mapping);
      const seenKeys = new Set<string>();

      for (const r of norm) {
        const key = `${r.order_id}::${r.sub_order_id}`;
        const skuUpper = r.sku.toUpperCase();
        const mappedVarId =
          payload.manualSkuMap[skuUpper] || listBySku.get(skuUpper) || varBySku.get(skuUpper) || null;
        const statusLower = r.order_status.toLowerCase();

        if (!r.order_id || !r.sub_order_id || !r.sku || !r.order_date || r.quantity <= 0 || r.unit_price_paise < 0 || r.taxable_value_paise < 0 || r.gst_amount_paise < 0) {
          invalidRows++;
          const reason = 'Missing or invalid required sales fields (order_id, sub_order_id, sku, order_date, quantity, or amounts).';
          const suggestion = 'Ensure order_date is YYYY-MM-DD, quantity > 0, and numeric amounts are non-negative.';
          errors.push({ rowNumber: r.row_number, raw: r.raw_data, reason, suggestion });
          previewRows.push({ rowNumber: r.row_number, orderId: r.order_id, subOrderId: r.sub_order_id, sku: r.sku, qty: r.quantity, status: 'error', note: reason });
          continue;
        }
        if (existingOrderKeys.has(key) || seenKeys.has(key)) {
          duplicateRows++;
          if (existingOrderKeys.has(key)) existingOrdersCount++;
          previewRows.push({ rowNumber: r.row_number, orderId: r.order_id, subOrderId: r.sub_order_id, sku: r.sku, qty: r.quantity, status: 'duplicate', note: 'Already exists / repeated sub-order.' });
          continue;
        }
        seenKeys.add(key);

        if (['cancelled', 'canceled', 'cancel'].includes(statusLower)) {
          cancelledRows++;
          validRows++;
          previewRows.push({ rowNumber: r.row_number, orderId: r.order_id, subOrderId: r.sub_order_id, sku: r.sku, qty: r.quantity, status: 'cancelled', note: 'No stock deducted.' });
          continue;
        }

        if (!['delivered', 'shipped', 'dispatched', 'confirmed', 'pending', 'completed'].includes(statusLower)) {
          manualReviewRows++;
          const reason = `Unrecognized status "${r.order_status}".`;
          errors.push({ rowNumber: r.row_number, raw: r.raw_data, reason, suggestion: 'Confirm status before importing.' });
          previewRows.push({ rowNumber: r.row_number, orderId: r.order_id, subOrderId: r.sub_order_id, sku: r.sku, qty: r.quantity, status: 'manual_review', note: reason });
          continue;
        }

        if (!mappedVarId) {
          unmappedSet.add(skuUpper);
          manualReviewRows++;
          const reason = `SKU "${r.sku}" is not mapped to any product variant.`;
          errors.push({ rowNumber: r.row_number, raw: r.raw_data, reason, suggestion: 'Select a matching BikriBill SKU in the mapping step.' });
          previewRows.push({ rowNumber: r.row_number, orderId: r.order_id, subOrderId: r.sub_order_id, sku: r.sku, qty: r.quantity, status: 'unmapped_sku', note: reason });
          continue;
        }

        validRows++;
        expectedStockSellableDelta -= r.quantity;
        const reportedTotal = r.taxable_value_paise + r.gst_amount_paise;
        const expectedGrossNet = Math.max(Math.round(r.quantity * r.unit_price_paise) - r.discount_paise, 0);
        const mismatchNote = Math.abs(reportedTotal - expectedGrossNet) > 100 ? 'Tax/total mismatch flagged (reported values preserved).' : 'Ready';
        previewRows.push({ rowNumber: r.row_number, orderId: r.order_id, subOrderId: r.sub_order_id, sku: r.sku, qty: r.quantity, totalPaise: reportedTotal, status: 'ready', note: mismatchNote });
      }
    } else if (payload.reportType === 'returns') {
      const [{ data: existingRets }, { data: existingOis }] = await Promise.all([
        supabase
          .from('returns')
          .select('platform_return_id')
          .eq('business_id', businessId)
          .eq('selling_account_id', payload.sellingAccountId)
          .neq('status', 'cancelled'),
        supabase
          .from('order_items')
          .select('platform_order_item_id, quantity, orders!inner(selling_account_id, platform_order_id)')
          .eq('business_id', businessId),
      ]);
      const retSet = new Set((existingRets ?? []).map((r) => r.platform_return_id ?? ''));
      const orderQtyMap = new Map<string, number>();
      for (const oi of existingOis ?? []) {
        const ord = oi.orders as unknown as { selling_account_id: string | null; platform_order_id: string };
        if (ord?.selling_account_id === payload.sellingAccountId && oi.platform_order_item_id) {
          orderQtyMap.set(`${ord.platform_order_id}::${oi.platform_order_item_id}`, Number(oi.quantity));
        }
      }

      const norm = normalizeReturnRows(payload.headers, payload.rows, payload.mapping);
      const seenRet = new Set<string>();

      for (const r of norm) {
        const condLower = r.item_condition.toLowerCase();
        if (!r.return_id || !r.order_id || !r.sub_order_id || !r.return_date || r.quantity <= 0) {
          invalidRows++;
          const reason = 'Missing/invalid return_id, order_id, sub_order_id, return_date, or quantity.';
          errors.push({ rowNumber: r.row_number, raw: r.raw_data, reason, suggestion: 'Fix missing fields and ensure quantity > 0.' });
          previewRows.push({ rowNumber: r.row_number, returnId: r.return_id, orderId: r.order_id, sku: r.sku, qty: r.quantity, status: 'error', note: reason });
          continue;
        }
        if (retSet.has(r.return_id) || seenRet.has(r.return_id)) {
          duplicateRows++;
          if (retSet.has(r.return_id)) existingReturnsCount++;
          previewRows.push({ rowNumber: r.row_number, returnId: r.return_id, orderId: r.order_id, sku: r.sku, qty: r.quantity, status: 'duplicate', note: 'Return already exists.' });
          continue;
        }
        seenRet.add(r.return_id);

        if (!['good', 'damaged'].includes(condLower)) {
          manualReviewRows++;
          const reason = `Unknown item condition "${r.item_condition}".`;
          errors.push({ rowNumber: r.row_number, raw: r.raw_data, reason, suggestion: 'Set item_condition to Good or Damaged.' });
          previewRows.push({ rowNumber: r.row_number, returnId: r.return_id, orderId: r.order_id, sku: r.sku, qty: r.quantity, status: 'manual_review', note: reason });
          continue;
        }

        const soldQty = orderQtyMap.get(`${r.order_id}::${r.sub_order_id}`);
        if (soldQty === undefined) {
          manualReviewRows++;
          const reason = 'Original order not yet imported.';
          errors.push({ rowNumber: r.row_number, raw: r.raw_data, reason, suggestion: 'Import the Sales Report first.' });
          previewRows.push({ rowNumber: r.row_number, returnId: r.return_id, orderId: r.order_id, sku: r.sku, qty: r.quantity, status: 'manual_review', note: reason });
          continue;
        }
        if (r.quantity > soldQty) {
          invalidRows++;
          const reason = `Returned qty (${r.quantity}) exceeds sold qty (${soldQty}).`;
          errors.push({ rowNumber: r.row_number, raw: r.raw_data, reason, suggestion: 'Check partial return quantities.' });
          previewRows.push({ rowNumber: r.row_number, returnId: r.return_id, orderId: r.order_id, sku: r.sku, qty: r.quantity, status: 'error', note: reason });
          continue;
        }

        validRows++;
        if (condLower === 'good') expectedStockSellableDelta += r.quantity;
        else expectedStockDamagedDelta += r.quantity;
        previewRows.push({ rowNumber: r.row_number, returnId: r.return_id, orderId: r.order_id, sku: r.sku, qty: r.quantity, condition: r.item_condition, totalPaise: r.refund_amount_paise, status: 'ready', note: condLower === 'good' ? 'Adds sellable stock.' : 'Adds damaged stock only.' });
      }
    } else {
      const [{ data: existingSets }, { data: existingOrds }] = await Promise.all([
        supabase
          .from('settlements')
          .select('settlement_ref')
          .eq('business_id', businessId)
          .eq('selling_account_id', payload.sellingAccountId)
          .neq('status', 'reversed'),
        supabase
          .from('orders')
          .select('platform_order_id')
          .eq('business_id', businessId)
          .eq('selling_account_id', payload.sellingAccountId),
      ]);
      const setKeys = new Set((existingSets ?? []).map((s) => s.settlement_ref));
      const ordKeys = new Set((existingOrds ?? []).map((o) => o.platform_order_id));

      const norm = normalizeSettlementRows(payload.headers, payload.rows, payload.mapping);
      const seenSet = new Set<string>();

      for (const r of norm) {
        if (!r.settlement_id || !r.settlement_date) {
          invalidRows++;
          const reason = 'Missing required settlement_id or settlement_date.';
          errors.push({ rowNumber: r.row_number, raw: r.raw_data, reason, suggestion: 'Provide settlement_id and YYYY-MM-DD date.' });
          previewRows.push({ rowNumber: r.row_number, settlementId: r.settlement_id, orderId: r.order_id, status: 'error', note: reason });
          continue;
        }
        if (setKeys.has(r.settlement_id) || seenSet.has(r.settlement_id)) {
          duplicateRows++;
          previewRows.push({ rowNumber: r.row_number, settlementId: r.settlement_id, orderId: r.order_id, status: 'duplicate', note: 'Settlement already exists.' });
          continue;
        }
        seenSet.add(r.settlement_id);

        const expected = r.gross_amount_paise - r.platform_fee_paise - r.shipping_fee_paise - r.other_fee_paise - r.tds_amount_paise - r.tcs_amount_paise - r.refund_adjustment_paise;
        const diff = r.net_payout_paise - expected;
        const matched = Boolean(r.order_id && ordKeys.has(r.order_id));
        validRows++;
        expectedNetPayoutPaise += r.net_payout_paise;
        previewRows.push({
          rowNumber: r.row_number,
          settlementId: r.settlement_id,
          orderId: r.order_id,
          totalPaise: r.net_payout_paise,
          status: 'ready',
          note: diff !== 0 ? `Mismatch flagged (diff ${diff}p).` : matched ? 'Matched to order.' : 'Unmatched order ref (will still import).',
        });
      }
    }

    return {
      ok: true,
      data: {
        totalRows: payload.rows.length,
        validRows,
        invalidRows,
        duplicateRows,
        manualReviewRows,
        cancelledRows,
        unmappedSkus: Array.from(unmappedSet),
        existingOrdersCount,
        existingReturnsCount,
        expectedStockSellableDelta,
        expectedStockDamagedDelta,
        expectedNetPayoutPaise,
        errors,
        errorCsv: errors.length > 0 ? buildErrorCsv(errors, payload.headers) : '',
        previewRows,
      },
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Preview failed.' };
  }
}

export async function confirmMarketplaceImportAction(payload: {
  reportType: ImportReportType;
  sellingAccountId: string;
  stockLocationId: string;
  gstRegistrationId?: string;
  fileName: string;
  fileHash: string;
  headers: string[];
  rows: Array<{ rowNumber: number; values: string[] }>;
  mapping: Record<string, string>;
  manualSkuMap: Record<string, string>;
  saveMappingForFuture: boolean;
  idempotencyKey: string;
}): Promise<ImportActionResult<Record<string, unknown>>> {
  try {
    const { businessId, userId } = await requireImportRole();
    const supabase = await createClient();

    if (payload.saveMappingForFuture) {
      await supabase.from('import_column_mappings').upsert(
        {
          business_id: businessId,
          platform_code: 'meesho',
          report_type: payload.reportType,
          mapping_name: 'default',
          column_map: payload.mapping,
          created_by: userId,
        },
        { onConflict: 'business_id,platform_code,report_type,mapping_name' }
      );
    }

    const safeName = payload.fileName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
    const storagePath = `${businessId}/meesho/${payload.reportType}/${payload.fileHash.slice(0, 12)}-${safeName}`;

    let rpcRes: { data: unknown; error: { message: string } | null };
    if (payload.reportType === 'sales') {
      const norm = normalizeSalesRows(payload.headers, payload.rows, payload.mapping).map((r) => ({
        ...r,
        variant_id: payload.manualSkuMap[r.sku.toUpperCase()] || null,
      }));
      rpcRes = await supabase.rpc('import_meesho_sales_batch', {
        p_business_id: businessId,
        p_selling_account_id: payload.sellingAccountId,
        p_stock_location_id: payload.stockLocationId,
        p_gst_registration_id: payload.gstRegistrationId || undefined,
        p_file_name: payload.fileName,
        p_file_hash: payload.fileHash,
        p_storage_path: storagePath,
        p_column_map: payload.mapping,
        p_idempotency_key: payload.idempotencyKey || undefined,
        p_rows: norm as unknown as Json,
      });
    } else if (payload.reportType === 'returns') {
      const norm = normalizeReturnRows(payload.headers, payload.rows, payload.mapping);
      rpcRes = await supabase.rpc('import_meesho_returns_batch', {
        p_business_id: businessId,
        p_selling_account_id: payload.sellingAccountId,
        p_stock_location_id: payload.stockLocationId,
        p_file_name: payload.fileName,
        p_file_hash: payload.fileHash,
        p_storage_path: storagePath,
        p_column_map: payload.mapping,
        p_idempotency_key: payload.idempotencyKey || undefined,
        p_rows: norm as unknown as Json,
      });
    } else {
      const norm = normalizeSettlementRows(payload.headers, payload.rows, payload.mapping);
      rpcRes = await supabase.rpc('import_meesho_settlements_batch', {
        p_business_id: businessId,
        p_selling_account_id: payload.sellingAccountId,
        p_file_name: payload.fileName,
        p_file_hash: payload.fileHash,
        p_storage_path: storagePath,
        p_column_map: payload.mapping,
        p_idempotency_key: payload.idempotencyKey || undefined,
        p_rows: norm as unknown as Json,
      });
    }

    if (rpcRes.error) {
      return { ok: false, error: rpcRes.error.message };
    }

    const result = (rpcRes.data ?? {}) as Record<string, unknown>;
    revalidatePath('/app/imports');
    revalidatePath('/app/imports/history');
    revalidatePath('/app/imports/reconciliation');
    revalidatePath('/app/invoices');
    revalidatePath('/app/returns');
    revalidatePath('/app/stock');
    revalidatePath('/app');

    return {
      ok: true,
      message: result.already_imported
        ? 'This exact file was already imported. No duplicates were created.'
        : `Import finished (${String(result.status ?? 'completed')}). Inserted ${String(result.inserted_rows ?? 0)} row(s).`,
      data: result,
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Import failed.' };
  }
}

export async function reverseImportBatchAction(batchId: string, reason: string): Promise<ImportActionResult<Record<string, unknown>>> {
  try {
    await requireImportRole(['owner', 'admin']);
    const cleanReason = reason.trim();
    if (!cleanReason) return { ok: false, error: 'Please enter a reason for reversing this import.' };

    const supabase = await createClient();
    const { data, error } = await supabase.rpc('reverse_import_batch', {
      p_batch_id: batchId,
      p_reason: cleanReason,
    });
    if (error) return { ok: false, error: error.message };

    revalidatePath('/app/imports');
    revalidatePath('/app/imports/history');
    revalidatePath('/app/imports/reconciliation');
    revalidatePath('/app/invoices');
    revalidatePath('/app/returns');
    revalidatePath('/app/stock');
    revalidatePath('/app');
    return { ok: true, message: 'Import reversed with compensating records.', data: (data ?? {}) as Record<string, unknown> };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Reversal failed.' };
  }
}

export async function downloadBatchErrorCsvAction(batchId: string): Promise<ImportActionResult<string>> {
  try {
    const { businessId } = await requireImportRole();
    const supabase = await createClient();
    const { data: rows, error } = await supabase
      .from('import_rows')
      .select('row_number, raw_data, error_message, suggested_fix, status')
      .eq('business_id', businessId)
      .eq('import_batch_id', batchId)
      .in('status', ['error', 'manual_review', 'duplicate'])
      .order('row_number', { ascending: true });

    if (error) return { ok: false, error: error.message };
    if (!rows || rows.length === 0) {
      return { ok: false, error: 'No error, duplicate, or manual review rows in this batch.' };
    }

    const headerSet = new Set<string>();
    for (const r of rows) {
      const obj = (r.raw_data ?? {}) as Record<string, unknown>;
      for (const k of Object.keys(obj)) headerSet.add(k);
    }
    const headers = Array.from(headerSet);
    const csv = buildErrorCsv(
      rows.map((r) => {
        const obj = (r.raw_data ?? {}) as Record<string, unknown>;
        const raw: Record<string, string> = {};
        for (const h of headers) raw[h] = obj[h] === null || obj[h] === undefined ? '' : String(obj[h]);
        return {
          rowNumber: r.row_number,
          raw,
          reason: `[${r.status}] ${r.error_message ?? ''}`.trim(),
          suggestion: r.suggested_fix ?? '',
        };
      }),
      headers
    );
    return { ok: true, data: csv };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Could not build error report.' };
  }
}
