import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { Client } from 'pg';
import { describe, expect, it } from 'vitest';
import {
  autoMapHeaders,
  normalizeReturnRows,
  normalizeSalesRows,
  normalizeSettlementRows,
  parseReportFile,
} from '@/lib/marketplace-import';

const SAMPLE_DIR = path.resolve(process.cwd(), 'docs/sample-report/meesho');

function loadDbUrl(): string | null {
  if (process.env.SUPABASE_DB_URL) return process.env.SUPABASE_DB_URL;
  const envPath = path.resolve(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) return null;
  const raw = fs.readFileSync(envPath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const match = line.match(/^\s*SUPABASE_DB_URL\s*=\s*(.*)\s*$/);
    if (match && match[1]) return match[1].trim();
  }
  return null;
}

const DB_URL = loadDbUrl();

function createClient(): Client {
  if (!DB_URL) throw new Error('SUPABASE_DB_URL is missing');
  return new Client({
    connectionString: DB_URL,
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 30000,
  });
}

async function asUser(client: Client, userId: string): Promise<void> {
  await client.query(`SELECT set_config('request.jwt.claim.sub', $1, true)`, [userId]);
  await client.query(`SELECT set_config('request.jwt.claim.role', 'authenticated', true)`, []);
  await client.query(`SELECT set_config('request.jwt.claims', $1, true)`, [
    JSON.stringify({ sub: userId, role: 'authenticated' }),
  ]);
  await client.query('SET LOCAL ROLE authenticated');
}

async function seedAuthUser(client: Client, label: string): Promise<string> {
  const id = randomUUID();
  await client.query(
    `INSERT INTO auth.users (id, instance_id, aud, role, email, created_at, updated_at)
     VALUES ($1, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', $2, now(), now())`,
    [id, `${label}-${id.slice(0, 8)}@step6.test`]
  );
  return id;
}

async function seedWorkspace(client: Client, ownerId: string, tag: string) {
  const biz = (await client.query<{ id: string }>(
    `INSERT INTO public.businesses (name, default_state_code, created_by) VALUES ($1, '24', $2) RETURNING id`,
    [`TEST S6 ${tag}`, ownerId]
  )).rows[0]!.id;
  await client.query(`INSERT INTO public.business_members (business_id, user_id, role, status) VALUES ($1, $2, 'owner', 'active')`, [biz, ownerId]);
  const gst = (await client.query<{ id: string }>(
    `INSERT INTO public.gst_registrations (business_id, gstin, legal_name, state_code, city, pincode, is_default)
     VALUES ($1, '24ABCDE1234F1Z5', $2, '24', 'Ahmedabad', '380001', true) RETURNING id`,
    [biz, `Legal ${tag}`]
  )).rows[0]!.id;
  const loc = (await client.query<{ id: string }>(
    `INSERT INTO public.stock_locations (business_id, name, location_type, state_code) VALUES ($1, 'Main Godown', 'godown', '24') RETURNING id`,
    [biz]
  )).rows[0]!.id;
  const msh = (await client.query<{ id: string }>(
    `INSERT INTO public.selling_accounts (business_id, platform_code, account_name) VALUES ($1, 'meesho', 'Meesho Test Store') RETURNING id`,
    [biz]
  )).rows[0]!.id;
  const rate5 = (await client.query<{ id: string }>(
    `SELECT id FROM public.tax_rates WHERE rate_bps = 500 AND effective_to IS NULL LIMIT 1`
  )).rows[0]!.id;
  const p1 = (await client.query<{ id: string }>(
    `INSERT INTO public.products (business_id, name, hsn_code, tax_rate_id) VALUES ($1, 'Pearl Drop Earrings', '7117', $2) RETURNING id`,
    [biz, rate5]
  )).rows[0]!.id;
  const p2 = (await client.query<{ id: string }>(
    `INSERT INTO public.products (business_id, name, hsn_code, tax_rate_id) VALUES ($1, 'Gold Plated Chain', '7117', $2) RETURNING id`,
    [biz, rate5]
  )).rows[0]!.id;
  const vEr = (await client.query<{ id: string }>(
    `INSERT INTO public.product_variants (business_id, product_id, sku, purchase_price_paise, selling_price_paise)
     VALUES ($1, $2, 'AJ-ER-001', 10000, 24900) RETURNING id`,
    [biz, p1]
  )).rows[0]!.id;
  const vCh = (await client.query<{ id: string }>(
    `INSERT INTO public.product_variants (business_id, product_id, sku, purchase_price_paise, selling_price_paise)
     VALUES ($1, $2, 'AJ-CH-002', 25000, 59900) RETURNING id`,
    [biz, p2]
  )).rows[0]!.id;
  await client.query(
    `INSERT INTO public.stock_movements (business_id, variant_id, location_id, movement_type, condition, quantity)
     VALUES ($1, $2, $3, 'opening', 'sellable', 10), ($1, $4, $3, 'opening', 'sellable', 10)`,
    [biz, vEr, loc, vCh]
  );
  return { biz, gst, loc, msh, vEr, vCh };
}

describe.skipIf(!DB_URL)('Step 6: Meesho marketplace imports, dedup, reversal & security', { timeout: 60000 }, () => {
  it('imports all 3 synthetic Meesho files end-to-end with stock, GST preservation, negative payout, isolation & reversal checks', async () => {
    const client = createClient();
    await client.connect();
    try {
      await client.query('BEGIN');
      const ownerA = await seedAuthUser(client, 's6a');
      const ownerB = await seedAuthUser(client, 's6b');
      const staffA = await seedAuthUser(client, 's6stf');
      const accA = await seedAuthUser(client, 's6acc');
      const ws = await seedWorkspace(client, ownerA, 'A');
      await seedWorkspace(client, ownerB, 'B');
      await client.query(
        `INSERT INTO public.business_members (business_id, user_id, role, status) VALUES ($1, $2, 'staff', 'active'), ($1, $3, 'accountant', 'active')`,
        [ws.biz, staffA, accA]
      );

      // Parse all 3 sample CSV files
      const salesBuf = fs.readFileSync(path.join(SAMPLE_DIR, 'sales_report_sample.csv'));
      const salesParsed = await parseReportFile('sales_report_sample.csv', salesBuf);
      const salesMap = autoMapHeaders('sales', salesParsed.headers).mapping;
      const salesNorm = normalizeSalesRows(salesParsed.headers, salesParsed.rows, salesMap);
      const salesHash = createHash('sha256').update(salesBuf).digest('hex');

      const retBuf = fs.readFileSync(path.join(SAMPLE_DIR, 'returns_report_sample.csv'));
      const retParsed = await parseReportFile('returns_report_sample.csv', retBuf);
      const retMap = autoMapHeaders('returns', retParsed.headers).mapping;
      const retNorm = normalizeReturnRows(retParsed.headers, retParsed.rows, retMap);
      const retHash = createHash('sha256').update(retBuf).digest('hex');

      const payBuf = fs.readFileSync(path.join(SAMPLE_DIR, 'payment_report_sample.csv'));
      const payParsed = await parseReportFile('payment_report_sample.csv', payBuf);
      const payMap = autoMapHeaders('settlements', payParsed.headers).mapping;
      const payNorm = normalizeSettlementRows(payParsed.headers, payParsed.rows, payMap);
      const payHash = createHash('sha256').update(payBuf).digest('hex');

      // Staff cannot import
      await asUser(client, staffA);
      await client.query('SAVEPOINT sp_stf_imp');
      await expect(
        client.query(`SELECT public.import_meesho_sales_batch($1, $2, $3, $4, 'sales.csv', $5, NULL, '{}'::jsonb, 'k-stf', $6::jsonb)`, [ws.biz, ws.msh, ws.loc, ws.gst, salesHash, JSON.stringify(salesNorm)])
      ).rejects.toThrow(/Only owners/i);
      await client.query('ROLLBACK TO SAVEPOINT sp_stf_imp');

      // 1) Import Sales (as owner)
      await client.query('RESET ROLE');
      await asUser(client, ownerA);
      const sRes = (await client.query<{ r: { batch_id: string; inserted_rows: number; skipped_rows: number; status: string } }>(
        `SELECT public.import_meesho_sales_batch($1, $2, $3, $4, 'sales_report_sample.csv', $5, NULL, $6::jsonb, 's6-sales-1', $7::jsonb) AS r`,
        [ws.biz, ws.msh, ws.loc, ws.gst, salesHash, JSON.stringify(salesMap), JSON.stringify(salesNorm)]
      )).rows[0]!.r;
      expect(sRes.status).toBe('completed');
      expect(sRes.inserted_rows).toBe(3); // 2 delivered + 1 cancelled recorded
      expect(sRes.skipped_rows).toBe(1); // 1 cancelled did NOT deduct stock

      // Stock: AJ-ER-001 (10 - 2 = 8, cancelled qty 1 ignored!), AJ-CH-002 (10 - 1 = 9)
      const erQty1 = Number((await client.query<{ q: string }>(`SELECT sellable_qty AS q FROM public.stock_balances WHERE variant_id = $1`, [ws.vEr])).rows[0]!.q);
      const chQty1 = Number((await client.query<{ q: string }>(`SELECT sellable_qty AS q FROM public.stock_balances WHERE variant_id = $1`, [ws.vCh])).rows[0]!.q);
      expect(erQty1).toBe(8);
      expect(chQty1).toBe(9);

      // Reported GST amounts preserved verbatim and mismatch flagged on MSH-TEST-1001-1
      const inv1 = (await client.query<{ taxable_paise: string; cgst_paise: string; sgst_paise: string; has_tax_mismatch: boolean }>(
        `SELECT taxable_paise, cgst_paise, sgst_paise, has_tax_mismatch FROM public.invoices WHERE business_id = $1 AND invoice_number = 'MSH-MSH-TEST-1001-1'`,
        [ws.biz]
      )).rows[0]!;
      expect(Number(inv1.taxable_paise)).toBe(42203);
      expect(Number(inv1.cgst_paise) + Number(inv1.sgst_paise)).toBe(2110);
      expect(inv1.has_tax_mismatch).toBe(true);

      // Duplicate sales upload creates zero duplicates & no extra stock changes
      const sDup = (await client.query<{ r: { already_imported: boolean } }>(
        `SELECT public.import_meesho_sales_batch($1, $2, $3, $4, 'sales_report_sample.csv', $5, NULL, $6::jsonb, 's6-sales-2', $7::jsonb) AS r`,
        [ws.biz, ws.msh, ws.loc, ws.gst, salesHash, JSON.stringify(salesMap), JSON.stringify(salesNorm)]
      )).rows[0]!.r;
      expect(sDup.already_imported).toBe(true);
      expect(Number((await client.query<{ q: string }>(`SELECT sellable_qty AS q FROM public.stock_balances WHERE variant_id = $1`, [ws.vEr])).rows[0]!.q)).toBe(8);

      // 2) Import Returns (Good + Damaged)
      const rRes = (await client.query<{ r: { batch_id: string; inserted_rows: number; good_return_qty: number; damaged_return_qty: number } }>(
        `SELECT public.import_meesho_returns_batch($1, $2, $3, 'returns_report_sample.csv', $4, NULL, $5::jsonb, 's6-ret-1', $6::jsonb) AS r`,
        [ws.biz, ws.msh, ws.loc, retHash, JSON.stringify(retMap), JSON.stringify(retNorm)]
      )).rows[0]!.r;
      expect(rRes.inserted_rows).toBe(2);
      expect(Number(rRes.good_return_qty)).toBe(1);
      expect(Number(rRes.damaged_return_qty)).toBe(1);

      // Good return added to AJ-ER-001 sellable (8 -> 9); Damaged return added to AJ-CH-002 damaged ONLY (sellable stays 9, damaged = 1!)
      const erBal = (await client.query<{ s: string; d: string }>(`SELECT sellable_qty AS s, damaged_qty AS d FROM public.stock_balances WHERE variant_id = $1`, [ws.vEr])).rows[0]!;
      const chBal = (await client.query<{ s: string; d: string }>(`SELECT sellable_qty AS s, damaged_qty AS d FROM public.stock_balances WHERE variant_id = $1`, [ws.vCh])).rows[0]!;
      expect(Number(erBal.s)).toBe(9);
      expect(Number(erBal.d)).toBe(0);
      expect(Number(chBal.s)).toBe(9);
      expect(Number(chBal.d)).toBe(1);

      // Duplicate returns upload skipped
      const rDup = (await client.query<{ r: { already_imported: boolean } }>(
        `SELECT public.import_meesho_returns_batch($1, $2, $3, 'returns_report_sample.csv', $4, NULL, $5::jsonb, 's6-ret-2', $6::jsonb) AS r`,
        [ws.biz, ws.msh, ws.loc, retHash, JSON.stringify(retMap), JSON.stringify(retNorm)]
      )).rows[0]!.r;
      expect(rDup.already_imported).toBe(true);

      // 3) Import Settlements (positive + negative net payout, ZERO customer payments created!)
      const pRes = (await client.query<{ r: { batch_id: string; inserted_rows: number; net_payout_paise: number; unmatched_rows: number } }>(
        `SELECT public.import_meesho_settlements_batch($1, $2, 'payment_report_sample.csv', $3, NULL, $4::jsonb, 's6-pay-1', $5::jsonb) AS r`,
        [ws.biz, ws.msh, payHash, JSON.stringify(payMap), JSON.stringify(payNorm)]
      )).rows[0]!.r;
      expect(pRes.inserted_rows).toBe(2);
      expect(pRes.net_payout_paise).toBe(10700); // 18600 + (-7900)
      expect(pRes.unmatched_rows).toBe(0);

      const negSet = (await client.query<{ net_payout_paise: string; has_reconciliation_mismatch: boolean }>(
        `SELECT net_payout_paise, has_reconciliation_mismatch FROM public.settlements WHERE business_id = $1 AND settlement_ref = 'SET-TEST-3002'`,
        [ws.biz]
      )).rows[0]!;
      expect(Number(negSet.net_payout_paise)).toBe(-7900);
      expect(negSet.has_reconciliation_mismatch).toBe(false);

      // Strictly NO customer payments created by settlement import!
      expect((await client.query(`SELECT id FROM public.payments WHERE business_id = $1`, [ws.biz])).rowCount).toBe(0);

      // Duplicate settlements upload skipped
      const pDup = (await client.query<{ r: { already_imported: boolean } }>(
        `SELECT public.import_meesho_settlements_batch($1, $2, 'payment_report_sample.csv', $3, NULL, $4::jsonb, 's6-pay-2', $5::jsonb) AS r`,
        [ws.biz, ws.msh, payHash, JSON.stringify(payMap), JSON.stringify(payNorm)]
      )).rows[0]!.r;
      expect(pDup.already_imported).toBe(true);

      // User B isolation check
      await client.query('RESET ROLE');
      await asUser(client, ownerB);
      expect((await client.query(`SELECT id FROM public.import_batches WHERE business_id = $1`, [ws.biz])).rowCount).toBe(0);
      expect((await client.query(`SELECT id FROM public.settlements WHERE business_id = $1`, [ws.biz])).rowCount).toBe(0);

      // Accountant CANNOT reverse import batch
      await client.query('RESET ROLE');
      await asUser(client, accA);
      await client.query('SAVEPOINT sp_acc_rev');
      await expect(client.query(`SELECT public.reverse_import_batch($1, 'Nope')`, [rRes.batch_id])).rejects.toThrow(/Only owners or admins/i);
      await client.query('ROLLBACK TO SAVEPOINT sp_acc_rev');

      // Owner cannot reverse SALES before reversing RETURNS
      await client.query('RESET ROLE');
      await asUser(client, ownerA);
      await client.query('SAVEPOINT sp_sales_rev_blk');
      await expect(client.query(`SELECT public.reverse_import_batch($1, 'Try early')`, [sRes.batch_id])).rejects.toThrow(/active returns/i);
      await client.query('ROLLBACK TO SAVEPOINT sp_sales_rev_blk');

      // Reverse RETURNS -> cancels returns & CNs, adds opposite stock movements
      await client.query(`SELECT public.reverse_import_batch($1, 'Wrong returns file')`, [rRes.batch_id]);
      expect(Number((await client.query<{ q: string }>(`SELECT sellable_qty AS q FROM public.stock_balances WHERE variant_id = $1`, [ws.vEr])).rows[0]!.q)).toBe(8);
      expect(Number((await client.query<{ q: string }>(`SELECT damaged_qty AS q FROM public.stock_balances WHERE variant_id = $1`, [ws.vCh])).rows[0]!.q)).toBe(0);

      // Now reverse SALES -> cancels invoices & restores opening stock (10, 10)
      await client.query(`SELECT public.reverse_import_batch($1, 'Wrong sales file')`, [sRes.batch_id]);
      expect(Number((await client.query<{ q: string }>(`SELECT sellable_qty AS q FROM public.stock_balances WHERE variant_id = $1`, [ws.vEr])).rows[0]!.q)).toBe(10);
      expect(Number((await client.query<{ q: string }>(`SELECT sellable_qty AS q FROM public.stock_balances WHERE variant_id = $1`, [ws.vCh])).rows[0]!.q)).toBe(10);

      // Duplicate reversal blocked
      await client.query('SAVEPOINT sp_rev_dup');
      await expect(client.query(`SELECT public.reverse_import_batch($1, 'Again')`, [sRes.batch_id])).rejects.toThrow(/already been reversed/i);
      await client.query('ROLLBACK TO SAVEPOINT sp_rev_dup');
    } finally {
      await client.query('ROLLBACK').catch(() => {});
      await client.end().catch(() => {});
    }
  });

  it('concurrent duplicate Meesho sales uploads serialize safely without double stock deduction', async () => {
    const setup = createClient();
    const c1 = createClient();
    const c2 = createClient();
    let ownerId: string | null = null;
    let businessId: string | null = null;
    await setup.connect();
    await c1.connect();
    await c2.connect();

    try {
      ownerId = await seedAuthUser(setup, 's6conc');
      const ws = await seedWorkspace(setup, ownerId, 'CONC');
      businessId = ws.biz;

      const salesBuf = fs.readFileSync(path.join(SAMPLE_DIR, 'sales_report_sample.csv'));
      const salesParsed = await parseReportFile('sales_report_sample.csv', salesBuf);
      const salesMap = autoMapHeaders('sales', salesParsed.headers).mapping;
      const salesNorm = normalizeSalesRows(salesParsed.headers, salesParsed.rows, salesMap);
      const salesHash = createHash('sha256').update(salesBuf).digest('hex');

      const results = await Promise.all([
        (async () => {
          await c1.query('BEGIN');
          await asUser(c1, ownerId!);
          const r = (await c1.query<{ r: { already_imported: boolean } }>(
            `SELECT public.import_meesho_sales_batch($1, $2, $3, $4, 'sales.csv', $5, NULL, '{}'::jsonb, 'ck-1', $6::jsonb) AS r`,
            [ws.biz, ws.msh, ws.loc, ws.gst, salesHash, JSON.stringify(salesNorm)]
          )).rows[0]!.r;
          await c1.query('COMMIT');
          return r;
        })(),
        (async () => {
          await c2.query('BEGIN');
          await asUser(c2, ownerId!);
          const r = (await c2.query<{ r: { already_imported: boolean } }>(
            `SELECT public.import_meesho_sales_batch($1, $2, $3, $4, 'sales.csv', $5, NULL, '{}'::jsonb, 'ck-2', $6::jsonb) AS r`,
            [ws.biz, ws.msh, ws.loc, ws.gst, salesHash, JSON.stringify(salesNorm)]
          )).rows[0]!.r;
          await c2.query('COMMIT');
          return r;
        })(),
      ]);

      expect(results.filter((r) => r.already_imported === false)).toHaveLength(1);
      expect(results.filter((r) => r.already_imported === true)).toHaveLength(1);
      const qty = Number((await setup.query<{ q: string }>(`SELECT sellable_qty AS q FROM public.stock_balances WHERE variant_id = $1`, [ws.vEr])).rows[0]!.q);
      expect(qty).toBe(8);
    } finally {
      await c1.query('ROLLBACK').catch(() => {});
      await c2.query('ROLLBACK').catch(() => {});
      await c1.end().catch(() => {});
      await c2.end().catch(() => {});
      if (businessId) {
        await setup.query('DELETE FROM public.stock_movements WHERE business_id = $1', [businessId]).catch(() => {});
        await setup.query('DELETE FROM public.businesses WHERE id = $1', [businessId]).catch(() => {});
        await setup.query('DELETE FROM public.audit_logs WHERE business_id = $1', [businessId]).catch(() => {});
      }
      if (ownerId) {
        await setup.query('DELETE FROM auth.users WHERE id = $1', [ownerId]).catch(() => {});
      }
      await setup.end().catch(() => {});
    }
  });
});
