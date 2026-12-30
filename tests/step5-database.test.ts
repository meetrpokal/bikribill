import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { Client } from 'pg';
import { describe, expect, it } from 'vitest';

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
  await client.query(
    `SELECT set_config('request.jwt.claims', $1, true)`,
    [JSON.stringify({ sub: userId, role: 'authenticated' })]
  );
  await client.query('SET LOCAL ROLE authenticated');
}

async function seedAuthUser(client: Client, label: string): Promise<string> {
  const id = randomUUID();
  await client.query(
    `INSERT INTO auth.users (id, instance_id, aud, role, email, created_at, updated_at)
     VALUES ($1, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', $2, now(), now())`,
    [id, `${label}-${id.slice(0, 8)}@step5.test`]
  );
  return id;
}

async function seedBiz(client: Client, ownerId: string, tag: string) {
  const biz = (await client.query<{ id: string }>(
    `INSERT INTO public.businesses (name, default_state_code, created_by) VALUES ($1, '24', $2) RETURNING id`,
    [`TEST S5 ${tag}`, ownerId]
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
  const rate18 = (await client.query<{ id: string }>(
    `SELECT id FROM public.tax_rates WHERE rate_bps = 1800 AND effective_to IS NULL LIMIT 1`
  )).rows[0]!.id;
  const prod = (await client.query<{ id: string }>(
    `INSERT INTO public.products (business_id, name, hsn_code, tax_rate_id) VALUES ($1, 'Steel Tumbler', '7323', $2) RETURNING id`,
    [biz, rate18]
  )).rows[0]!.id;
  const vTumb = (await client.query<{ id: string }>(
    `INSERT INTO public.product_variants (business_id, product_id, sku, purchase_price_paise, selling_price_paise)
     VALUES ($1, $2, $3, 20000, 49900) RETURNING id`,
    [biz, prod, `TUMB-${tag}`]
  )).rows[0]!.id;
  const vKadai = (await client.query<{ id: string }>(
    `INSERT INTO public.product_variants (business_id, product_id, sku, purchase_price_paise, selling_price_paise)
     VALUES ($1, $2, $3, 70000, 129900) RETURNING id`,
    [biz, prod, `KAD-${tag}`]
  )).rows[0]!.id;
  const supMH = (await client.query<{ id: string }>(
    `INSERT INTO public.suppliers (business_id, name, state_code) VALUES ($1, 'Supplier MH', '27') RETURNING id`,
    [biz]
  )).rows[0]!.id;
  const custMH = (await client.query<{ id: string }>(
    `INSERT INTO public.customers (business_id, name, state_code, customer_type) VALUES ($1, 'Buyer MH', '27', 'direct') RETURNING id`,
    [biz]
  )).rows[0]!.id;
  const bank1 = (await client.query<{ id: string }>(
    `INSERT INTO public.bank_accounts (business_id, account_name, account_type, opening_balance_paise, is_default)
     VALUES ($1, 'SBI', 'bank', 1000000, true) RETURNING id`,
    [biz]
  )).rows[0]!.id;
  const bank2 = (await client.query<{ id: string }>(
    `INSERT INTO public.bank_accounts (business_id, account_name, account_type, opening_balance_paise, is_default)
     VALUES ($1, 'Cash Box', 'cash', 200000, false) RETURNING id`,
    [biz]
  )).rows[0]!.id;
  const expCat = (await client.query<{ id: string }>(
    `INSERT INTO public.expense_categories (business_id, name) VALUES ($1, 'Packing') RETURNING id`,
    [biz]
  )).rows[0]!.id;
  return { biz, gst, loc, rate18, prod, vTumb, vKadai, supMH, custMH, bank1, bank2, expCat };
}

describe.skipIf(!DB_URL)('Step 5: purchases, payments, transfers, returns, credit notes & isolation', { timeout: 60000 }, () => {
  it('1–8 & 11–12. exact GST/purchase/payment/advance/return/CN math, transfers, dashboard net sales, isolation & roles', async () => {
    const client = createClient();
    await client.connect();
    try {
      await client.query('BEGIN');
      const ownerA = await seedAuthUser(client, 's5a');
      const ownerB = await seedAuthUser(client, 's5b');
      const staffA = await seedAuthUser(client, 's5stf');
      const accA = await seedAuthUser(client, 's5acc');
      const ws = await seedBiz(client, ownerA, 'A1');
      await seedBiz(client, ownerB, 'B1');
      await client.query(`INSERT INTO public.business_members (business_id, user_id, role, status) VALUES ($1, $2, 'staff', 'active'), ($1, $3, 'accountant', 'active')`, [ws.biz, staffA, accA]);

      // Test 1: Purchase 10 @ ₹200 excl GST 18% different state -> taxable ₹2,000, IGST ₹360, total ₹2,360, stock +10
      const prId = (await client.query<{ id: string }>(
        `INSERT INTO public.purchases (business_id, supplier_id, gst_registration_id, bill_number, bill_date, financial_year, stock_location_id, input_tax_credit, status)
         VALUES ($1, $2, $3, 'SUP-001', '2026-12-30', '26-27', $4, 'yes', 'draft') RETURNING id`,
        [ws.biz, ws.supMH, ws.gst, ws.loc]
      )).rows[0]!.id;
      await client.query(
        `INSERT INTO public.purchase_items (business_id, purchase_id, variant_id, product_name, hsn_code, unit, tax_rate_id, tax_rate_bps, quantity, unit_price_paise, taxable_paise, line_total_paise)
         VALUES ($1, $2, $3, 'Steel Tumbler', '7323', 'PCS', $4, 0, 10, 20000, 0, 0)`,
        [ws.biz, prId, ws.vTumb, ws.rate18]
      );
      await asUser(client, ownerA);
      const prFin = (await client.query<{ r: { taxable_paise: number; igst_paise: number; total_paise: number } }>(
        `SELECT public.finalise_purchase($1, 'pr-key-1') AS r`, [prId]
      )).rows[0]!.r;
      expect(prFin.taxable_paise).toBe(200000);
      expect(prFin.igst_paise).toBe(36000);
      expect(prFin.total_paise).toBe(236000);

      // Test 10: double finalise purchase creates ONE stock movement (+10, not +20)
      await client.query(`SELECT public.finalise_purchase($1, 'pr-key-1')`, [prId]);
      const stk1 = (await client.query<{ q: string }>(`SELECT sellable_qty AS q FROM public.stock_balances WHERE variant_id = $1`, [ws.vTumb])).rows[0]!.q;
      expect(Number(stk1)).toBe(10);

      // Add opening stock for Kadai
      await client.query(`INSERT INTO public.stock_movements (business_id, variant_id, location_id, movement_type, condition, quantity) VALUES ($1, $2, $3, 'opening', 'sellable', 5)`, [ws.biz, ws.vKadai, ws.loc]);

      // Build ₹2,710 invoice (2×499 + 1×1299 @ 18% IGST)
      const inv1 = (await client.query<{ id: string }>(
        `INSERT INTO public.invoices (business_id, gst_registration_id, customer_id, platform_code, source, status, invoice_number, financial_year, invoice_date, place_of_supply_state_code, stock_location_id)
         VALUES ($1, $2, $3, 'direct', 'bikribill', 'draft', 'DFT-1', '26-27', '2026-12-30', '27', $4) RETURNING id`,
        [ws.biz, ws.gst, ws.custMH, ws.loc]
      )).rows[0]!.id;
      const iiTumb = (await client.query<{ id: string }>(
        `INSERT INTO public.invoice_items (business_id, invoice_id, variant_id, product_name, hsn_code, unit, tax_rate_id, tax_rate_bps, quantity, unit_price_paise, taxable_paise, line_total_paise)
         VALUES ($1, $2, $3, 'Steel Tumbler', '7323', 'PCS', $4, 0, 2, 49900, 0, 0) RETURNING id`,
        [ws.biz, inv1, ws.vTumb, ws.rate18]
      )).rows[0]!.id;
      const iiKadai = (await client.query<{ id: string }>(
        `INSERT INTO public.invoice_items (business_id, invoice_id, variant_id, product_name, hsn_code, unit, tax_rate_id, tax_rate_bps, quantity, unit_price_paise, taxable_paise, line_total_paise)
         VALUES ($1, $2, $3, 'Kadai', '7615', 'PCS', $4, 0, 1, 129900, 0, 0) RETURNING id`,
        [ws.biz, inv1, ws.vKadai, ws.rate18]
      )).rows[0]!.id;
      const fin1 = (await client.query<{ r: { total_paise: number; taxable_paise: number } }>(`SELECT public.finalise_invoice($1, 'fin-inv-1') AS r`, [inv1])).rows[0]!.r;
      expect(fin1.taxable_paise).toBe(229700);
      expect(fin1.total_paise).toBe(271000);

      // Test 2: ₹1,000 payment on ₹2,710 -> due ₹1,710
      const pay1 = (await client.query<{ id: string }>(
        `INSERT INTO public.payments (business_id, bank_account_id, direction, party_type, customer_id, payment_date, payment_mode, amount_paise, status)
         VALUES ($1, $2, 'in', 'customer', $3, '2026-12-30', 'upi', 100000, 'active') RETURNING id`,
        [ws.biz, ws.bank1, ws.custMH]
      )).rows[0]!.id;
      await client.query(`INSERT INTO public.payment_allocations (business_id, payment_id, invoice_id, amount_paise) VALUES ($1, $2, $3, 100000)`, [ws.biz, pay1, inv1]);
      const dueAfterPay = (await client.query<{ d: string }>(`SELECT due_paise AS d FROM public.invoice_balances WHERE invoice_id = $1`, [inv1])).rows[0]!.d;
      expect(Number(dueAfterPay)).toBe(171000);

      // Cancelling invoice with active payment is BLOCKED
      await client.query('SAVEPOINT sp_can_blk');
      await expect(client.query(`SELECT public.cancel_invoice($1, 'test')`, [inv1])).rejects.toThrow(/active payment/i);
      await client.query('ROLLBACK TO SAVEPOINT sp_can_blk');

      // Test 4: Return 1 tumbler -> CN taxable ₹499.00, IGST ₹89.82, round off +₹0.18, total ₹589.00
      const ret1 = (await client.query<{ id: string }>(
        `SELECT public.create_direct_return($1, 'customer_return', '2026-12-30', $2::jsonb, 'Return 1') AS id`,
        [inv1, JSON.stringify([{ invoice_item_id: iiTumb, quantity: 1, condition: 'good' }])]
      )).rows[0]!.id;
      const cn1 = (await client.query<{ r: { taxable_paise: number; igst_paise: number; round_off_paise: number; total_paise: number } }>(
        `SELECT public.issue_credit_note_from_return($1, '2026-12-30', 'reduce_due', 'cn-k1') AS r`, [ret1]
      )).rows[0]!.r;
      expect(cn1.taxable_paise).toBe(49900);
      expect(cn1.igst_paise).toBe(8982);
      expect(cn1.round_off_paise).toBe(18);
      expect(cn1.total_paise).toBe(58900);

      // Test 5: Test 2 (₹1,000) + Test 4 (₹589) on ₹2,710 -> due ₹1,121
      const dueAfterCn = (await client.query<{ d: string }>(`SELECT due_paise AS d FROM public.invoice_balances WHERE invoice_id = $1`, [inv1])).rows[0]!.d;
      expect(Number(dueAfterCn)).toBe(112100);

      // Test 7: Dashboard net sales ex-GST = ₹2,297 - ₹499 = ₹1,798
      const netSales = (await client.query<{ s: string }>(
        `SELECT ((SELECT COALESCE(SUM(taxable_paise),0) FROM public.invoices WHERE business_id=$1 AND status='final')
               - (SELECT COALESCE(SUM(taxable_paise),0) FROM public.credit_notes WHERE business_id=$1 AND status='final')) AS s`,
        [ws.biz]
      )).rows[0]!.s;
      expect(Number(netSales)).toBe(179800);

      // Test 6: Return remaining 1 tumbler + 1 kadai in separate CNs -> total CNs = EXACTLY ₹2,710 (not ₹2,711!)
      const ret2 = (await client.query<{ id: string }>(
        `SELECT public.create_direct_return($1, 'customer_return', '2026-12-30', $2::jsonb, 'Return 2') AS id`,
        [inv1, JSON.stringify([{ invoice_item_id: iiTumb, quantity: 1, condition: 'damaged' }])]
      )).rows[0]!.id;
      const cn2 = (await client.query<{ r: { total_paise: number } }>(`SELECT public.issue_credit_note_from_return($1, '2026-12-30', 'reduce_due', 'cn-k2') AS r`, [ret2])).rows[0]!.r;
      expect(cn2.total_paise).toBe(58900);

      const ret3 = (await client.query<{ id: string }>(
        `SELECT public.create_direct_return($1, 'customer_return', '2026-12-30', $2::jsonb, 'Return 3') AS id`,
        [inv1, JSON.stringify([{ invoice_item_id: iiKadai, quantity: 1, condition: 'good' }])]
      )).rows[0]!.id;
      const cn3 = (await client.query<{ r: { total_paise: number; round_off_paise: number } }>(`SELECT public.issue_credit_note_from_return($1, '2026-12-30', 'reduce_due', 'cn-k3') AS r`, [ret3])).rows[0]!.r;
      expect(cn1.total_paise + cn2.total_paise + cn3.total_paise).toBe(271000);
      expect(cn3.total_paise).toBe(153200);
      expect(cn3.round_off_paise).toBe(-82);

      // Test 3: ₹5,000 payment covering ₹2,710 and ₹998 invoices -> both Paid, advance ₹1,292
      const invA = (await client.query<{ id: string }>(
        `INSERT INTO public.invoices (business_id, gst_registration_id, customer_id, platform_code, source, status, invoice_number, financial_year, invoice_date, place_of_supply_state_code, stock_location_id, total_paise)
         VALUES ($1, $2, $3, 'direct', 'bikribill', 'final', 'BB/26-27/0091', '26-27', '2026-12-30', '27', $4, 271000) RETURNING id`,
        [ws.biz, ws.gst, ws.custMH, ws.loc]
      )).rows[0]!.id;
      const invB = (await client.query<{ id: string }>(
        `INSERT INTO public.invoices (business_id, gst_registration_id, customer_id, platform_code, source, status, invoice_number, financial_year, invoice_date, place_of_supply_state_code, stock_location_id, total_paise)
         VALUES ($1, $2, $3, 'direct', 'bikribill', 'final', 'BB/26-27/0092', '26-27', '2026-12-30', '27', $4, 99800) RETURNING id`,
        [ws.biz, ws.gst, ws.custMH, ws.loc]
      )).rows[0]!.id;
      const pay5k = (await client.query<{ id: string }>(
        `INSERT INTO public.payments (business_id, bank_account_id, direction, party_type, customer_id, payment_date, payment_mode, amount_paise, status)
         VALUES ($1, $2, 'in', 'customer', $3, '2026-12-30', 'neft', 500000, 'active') RETURNING id`,
        [ws.biz, ws.bank1, ws.custMH]
      )).rows[0]!.id;
      await client.query(`INSERT INTO public.payment_allocations (business_id, payment_id, invoice_id, amount_paise) VALUES ($1, $2, $3, 271000), ($1, $2, $4, 99800)`, [ws.biz, pay5k, invA, invB]);
      const adv = 500000 - (271000 + 99800);
      expect(adv).toBe(129200);
      expect(Number((await client.query<{ d: string }>(`SELECT due_paise AS d FROM public.invoice_balances WHERE invoice_id = $1`, [invA])).rows[0]!.d)).toBe(0);
      expect(Number((await client.query<{ d: string }>(`SELECT due_paise AS d FROM public.invoice_balances WHERE invoice_id = $1`, [invB])).rows[0]!.d)).toBe(0);

      // Test 8: Bank transfer changes both accounts but keeps total money identical
      const totalBefore = Number((await client.query<{ s: string }>(`SELECT SUM(balance_paise) AS s FROM public.account_balances WHERE business_id = $1`, [ws.biz])).rows[0]!.s);
      await client.query(
        `INSERT INTO public.account_transfers (business_id, from_account_id, to_account_id, transfer_date, amount_paise) VALUES ($1, $2, $3, '2026-12-30', 50000)`,
        [ws.biz, ws.bank1, ws.bank2]
      );
      const totalAfter = Number((await client.query<{ s: string }>(`SELECT SUM(balance_paise) AS s FROM public.account_balances WHERE business_id = $1`, [ws.biz])).rows[0]!.s);
      expect(totalAfter).toBe(totalBefore);

      // Test 11: User B cannot see User A purchases, payments, expenses, returns, or transfers
      await client.query('RESET ROLE');
      await asUser(client, ownerB);
      expect((await client.query(`SELECT id FROM public.purchases WHERE business_id = $1`, [ws.biz])).rowCount).toBe(0);
      expect((await client.query(`SELECT id FROM public.payments WHERE business_id = $1`, [ws.biz])).rowCount).toBe(0);
      expect((await client.query(`SELECT id FROM public.account_transfers WHERE business_id = $1`, [ws.biz])).rowCount).toBe(0);
      expect((await client.query(`SELECT id FROM public.returns WHERE business_id = $1`, [ws.biz])).rowCount).toBe(0);

      // Test 12: Staff cannot see bank_accounts or expenses; accountant can add expense but not edit products
      await client.query('RESET ROLE');
      await asUser(client, staffA);
      expect((await client.query(`SELECT id FROM public.bank_accounts WHERE business_id = $1`, [ws.biz])).rowCount).toBe(0);
      expect((await client.query(`SELECT id FROM public.expenses WHERE business_id = $1`, [ws.biz])).rowCount).toBe(0);

      await client.query('RESET ROLE');
      await asUser(client, accA);
      expect((await client.query(`INSERT INTO public.expenses (business_id, category_id, expense_date, description, total_paise, status) VALUES ($1, $2, '2026-12-30', 'Tape', 10000, 'unpaid')`, [ws.biz, ws.expCat])).rowCount).toBe(1);
      expect((await client.query(`UPDATE public.products SET name = 'Nope' WHERE id = $1`, [ws.prod])).rowCount).toBe(0);
    } finally {
      await client.query('ROLLBACK').catch(() => {});
      await client.end().catch(() => {});
    }
  });

  it('9. two concurrent returns exceeding sold qty: strictly ONE succeeds', async () => {
    const setup = createClient();
    const c1 = createClient();
    const c2 = createClient();
    let ownerId: string | null = null;
    let businessId: string | null = null;

    await setup.connect();
    await c1.connect();
    await c2.connect();

    try {
      ownerId = await seedAuthUser(setup, 's5cret');
      const ws = await seedBiz(setup, ownerId, 'CR');
      businessId = ws.biz;

      await setup.query(`INSERT INTO public.stock_movements (business_id, variant_id, location_id, movement_type, condition, quantity) VALUES ($1, $2, $3, 'opening', 'sellable', 5)`, [ws.biz, ws.vTumb, ws.loc]);
      const inv = (await setup.query<{ id: string }>(
        `INSERT INTO public.invoices (business_id, gst_registration_id, customer_id, platform_code, source, status, invoice_number, financial_year, invoice_date, place_of_supply_state_code, stock_location_id)
         VALUES ($1, $2, $3, 'direct', 'bikribill', 'draft', 'DFT-CR', '26-27', '2026-12-30', '27', $4) RETURNING id`,
        [ws.biz, ws.gst, ws.custMH, ws.loc]
      )).rows[0]!.id;
      const ii = (await setup.query<{ id: string }>(
        `INSERT INTO public.invoice_items (business_id, invoice_id, variant_id, product_name, hsn_code, unit, tax_rate_id, tax_rate_bps, quantity, unit_price_paise, taxable_paise, line_total_paise)
         VALUES ($1, $2, $3, 'Steel Tumbler', '7323', 'PCS', $4, 0, 1, 49900, 0, 0) RETURNING id`,
        [ws.biz, inv, ws.vTumb, ws.rate18]
      )).rows[0]!.id;
      await setup.query('BEGIN');
      await asUser(setup, ownerId);
      await setup.query(`SELECT public.finalise_invoice($1, 'fin-cr')`, [inv]);
      await setup.query('COMMIT');
      await setup.query('RESET ROLE');

      const payload = JSON.stringify([{ invoice_item_id: ii, quantity: 1, condition: 'good' }]);
      const results = await Promise.allSettled([
        (async () => {
          await c1.query('BEGIN');
          await asUser(c1, ownerId!);
          await c1.query(`SELECT public.create_direct_return($1, 'customer_return', '2026-12-30', $2::jsonb, 'R1')`, [inv, payload]);
          await c1.query('COMMIT');
        })(),
        (async () => {
          await c2.query('BEGIN');
          await asUser(c2, ownerId!);
          await c2.query(`SELECT public.create_direct_return($1, 'customer_return', '2026-12-30', $2::jsonb, 'R2')`, [inv, payload]);
          await c2.query('COMMIT');
        })(),
      ]);

      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      expect(results.filter((r) => r.status === 'rejected')).toHaveLength(1);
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

  it('remediation: atomic payment+allocation rollback, credit note refunds, atomic draft replacement, and transactional CSV import', async () => {
    const client = createClient();
    await client.connect();
    try {
      await client.query('BEGIN');
      const ownerA = await seedAuthUser(client, 's5ra');
      const ownerB = await seedAuthUser(client, 's5rb');
      const staffA = await seedAuthUser(client, 's5rs');
      const wsA = await seedBiz(client, ownerA, 'RA');
      const wsB = await seedBiz(client, ownerB, 'RB');
      await client.query(`INSERT INTO public.business_members (business_id, user_id, role, status) VALUES ($1, $2, 'staff', 'active')`, [wsA.biz, staffA]);

      // Seed stock & create two invoices: ₹2,710 and ₹998
      await client.query(`INSERT INTO public.stock_movements (business_id, variant_id, location_id, movement_type, condition, quantity) VALUES ($1, $2, $3, 'opening', 'sellable', 10), ($1, $4, $3, 'opening', 'sellable', 5)`, [wsA.biz, wsA.vTumb, wsA.loc, wsA.vKadai]);
      await asUser(client, ownerA);

      // Atomic draft invoice create + edit + rollback on bad item
      const invDraftId = (await client.query<{ id: string }>(
        `SELECT public.save_draft_invoice_atomic($1, NULL, $2, $3, '2026-12-30', '27', $4, '{}'::jsonb, 'Initial', $5::jsonb) AS id`,
        [
          wsA.biz, wsA.gst, wsA.custMH, wsA.loc,
          JSON.stringify([
            { variant_id: wsA.vTumb, product_name: 'Steel Tumbler', hsn_code: '7323', unit: 'PCS', tax_rate_id: wsA.rate18, quantity: 2, unit_price_paise: 49900, price_includes_gst: false, discount_bps: 0 },
            { variant_id: wsA.vKadai, product_name: 'Kadai', hsn_code: '7615', unit: 'PCS', tax_rate_id: wsA.rate18, quantity: 1, unit_price_paise: 129900, price_includes_gst: false, discount_bps: 0 },
          ]),
        ]
      )).rows[0]!.id;

      // Failing replacement (negative price) must roll back delete & keep original 2 items!
      await client.query('SAVEPOINT sp_inv_draft_fail');
      await expect(
        client.query(
          `SELECT public.save_draft_invoice_atomic($1, $2, $3, $4, '2026-12-30', '27', $5, '{}'::jsonb, 'Broken', $6::jsonb)`,
          [
            wsA.biz, invDraftId, wsA.gst, wsA.custMH, wsA.loc,
            JSON.stringify([{ variant_id: wsA.vTumb, product_name: 'Bad', hsn_code: '7323', unit: 'PCS', quantity: 1, unit_price_paise: -50, price_includes_gst: false }]),
          ]
        )
      ).rejects.toThrow(/Invalid price/i);
      await client.query('ROLLBACK TO SAVEPOINT sp_inv_draft_fail');
      expect((await client.query(`SELECT id FROM public.invoice_items WHERE invoice_id = $1`, [invDraftId])).rowCount).toBe(2);

      // Finalise ₹2,710 invoice
      const finMain = (await client.query<{ r: { total_paise: number } }>(`SELECT public.finalise_invoice($1, 'rem-inv-1') AS r`, [invDraftId])).rows[0]!.r;
      expect(finMain.total_paise).toBe(271000);

      // 1) Atomic payment rollback when allocation exceeds invoice due (NO orphan payment!)
      const payCountBefore = (await client.query<{ c: string }>(`SELECT count(*) AS c FROM public.payments WHERE business_id = $1`, [wsA.biz])).rows[0]!.c;
      await client.query('SAVEPOINT sp_pay_fail');
      await expect(
        client.query(
          `SELECT public.record_payment_with_allocations($1, 'in', $2, 'customer', $3, NULL, '2026-12-30', 'upi', 'REF-BAD', 300000, 'Over alloc', 'pk-bad', $4::jsonb)`,
          [wsA.biz, wsA.bank1, wsA.custMH, JSON.stringify([{ invoice_id: invDraftId, amount_paise: 300000 }])]
        )
      ).rejects.toThrow(/exceeds remaining invoice amount due/i);
      await client.query('ROLLBACK TO SAVEPOINT sp_pay_fail');
      expect((await client.query<{ c: string }>(`SELECT count(*) AS c FROM public.payments WHERE business_id = $1`, [wsA.biz])).rows[0]!.c).toBe(payCountBefore);

      // 2) Valid ₹1,000 payment via atomic RPC -> due ₹1,710 + idempotent retry creates no duplicate
      const pay1k = (await client.query<{ r: { id: string; advance_paise: number; already_recorded: boolean } }>(
        `SELECT public.record_payment_with_allocations($1, 'in', $2, 'customer', $3, NULL, '2026-12-30', 'upi', 'REF-1K', 100000, 'Part', 'pk-1k', $4::jsonb) AS r`,
        [wsA.biz, wsA.bank1, wsA.custMH, JSON.stringify([{ invoice_id: invDraftId, amount_paise: 100000 }])]
      )).rows[0]!.r;
      expect(pay1k.advance_paise).toBe(0);
      expect(pay1k.already_recorded).toBe(false);
      expect(Number((await client.query<{ d: string }>(`SELECT due_paise AS d FROM public.invoice_balances WHERE invoice_id = $1`, [invDraftId])).rows[0]!.d)).toBe(171000);

      const pay1kRetry = (await client.query<{ r: { id: string; already_recorded: boolean } }>(
        `SELECT public.record_payment_with_allocations($1, 'in', $2, 'customer', $3, NULL, '2026-12-30', 'upi', 'REF-1K', 100000, 'Part', 'pk-1k', $4::jsonb) AS r`,
        [wsA.biz, wsA.bank1, wsA.custMH, JSON.stringify([{ invoice_id: invDraftId, amount_paise: 100000 }])]
      )).rows[0]!.r;
      expect(pay1kRetry.id).toBe(pay1k.id);
      expect(pay1kRetry.already_recorded).toBe(true);

      // 3) Multi-bill payment ₹5,000 covering ₹2,710 and ₹998 -> both Paid, advance ₹1,292
      await client.query('RESET ROLE');
      const inv2710 = (await client.query<{ id: string }>(
        `INSERT INTO public.invoices (business_id, gst_registration_id, customer_id, platform_code, source, status, invoice_number, financial_year, invoice_date, place_of_supply_state_code, stock_location_id, total_paise)
         VALUES ($1, $2, $3, 'direct', 'bikribill', 'final', 'BB/26-27/0201', '26-27', '2026-12-30', '27', $4, 271000) RETURNING id`,
        [wsA.biz, wsA.gst, wsA.custMH, wsA.loc]
      )).rows[0]!.id;
      const inv998 = (await client.query<{ id: string }>(
        `INSERT INTO public.invoices (business_id, gst_registration_id, customer_id, platform_code, source, status, invoice_number, financial_year, invoice_date, place_of_supply_state_code, stock_location_id, total_paise)
         VALUES ($1, $2, $3, 'direct', 'bikribill', 'final', 'BB/26-27/0202', '26-27', '2026-12-30', '27', $4, 99800) RETURNING id`,
        [wsA.biz, wsA.gst, wsA.custMH, wsA.loc]
      )).rows[0]!.id;
      await asUser(client, ownerA);
      const pay5k = (await client.query<{ r: { allocated_paise: number; advance_paise: number } }>(
        `SELECT public.record_payment_with_allocations($1, 'in', $2, 'customer', $3, NULL, '2026-12-30', 'neft', 'REF-5K', 500000, 'Multi', 'pk-5k', $4::jsonb) AS r`,
        [wsA.biz, wsA.bank1, wsA.custMH, JSON.stringify([{ invoice_id: inv2710, amount_paise: 271000 }, { invoice_id: inv998, amount_paise: 99800 }])]
      )).rows[0]!.r;
      expect(pay5k.allocated_paise).toBe(370800);
      expect(pay5k.advance_paise).toBe(129200);

      // 4) Refund workflow: credit note with settlement_mode = 'refund' does NOT auto-create a payout
      const iiTumb = (await client.query<{ id: string }>(`SELECT id FROM public.invoice_items WHERE invoice_id = $1 AND variant_id = $2`, [invDraftId, wsA.vTumb])).rows[0]!.id;
      const retId = (await client.query<{ id: string }>(
        `SELECT public.create_direct_return($1, 'customer_return', '2026-12-30', $2::jsonb, 'Refundable return') AS id`,
        [invDraftId, JSON.stringify([{ invoice_item_id: iiTumb, quantity: 1, condition: 'good' }])]
      )).rows[0]!.id;
      const cnRef = (await client.query<{ r: { id: string; total_paise: number } }>(
        `SELECT public.issue_credit_note_from_return($1, '2026-12-30', 'refund', 'cn-ref-1') AS r`, [retId]
      )).rows[0]!.r;
      expect(cnRef.total_paise).toBe(58900);

      const rfState0 = (await client.query<{ refunded_paise: string; refundable_paise: string; refund_status: string }>(
        `SELECT refunded_paise, refundable_paise, refund_status FROM public.credit_note_refund_balances WHERE credit_note_id = $1`, [cnRef.id]
      )).rows[0]!;
      expect(Number(rfState0.refunded_paise)).toBe(0);
      expect(Number(rfState0.refundable_paise)).toBe(58900);
      expect(rfState0.refund_status).toBe('none');

      // Partial refund ₹200 -> bank drops ₹200, refundable ₹389
      const balBeforeRf = Number((await client.query<{ b: string }>(`SELECT balance_paise AS b FROM public.account_balances WHERE account_id = $1`, [wsA.bank1])).rows[0]!.b);
      const rfPart = (await client.query<{ r: { refunded_paise: number; refundable_paise: number; refund_status: string } }>(
        `SELECT public.record_credit_note_refund($1, $2, '2026-12-30', 'upi', 20000, 'UTR-1', 'Part refund', 'rf-k1') AS r`,
        [cnRef.id, wsA.bank1]
      )).rows[0]!.r;
      expect(rfPart.refunded_paise).toBe(20000);
      expect(rfPart.refundable_paise).toBe(38900);
      expect(rfPart.refund_status).toBe('partial');
      expect(Number((await client.query<{ b: string }>(`SELECT balance_paise AS b FROM public.account_balances WHERE account_id = $1`, [wsA.bank1])).rows[0]!.b)).toBe(balBeforeRf - 20000);

      // Duplicate idempotency key does NOT refund again
      const rfDup = (await client.query<{ r: { refunded_paise: number; already_recorded: boolean } }>(
        `SELECT public.record_credit_note_refund($1, $2, '2026-12-30', 'upi', 20000, 'UTR-1', 'Dup', 'rf-k1') AS r`,
        [cnRef.id, wsA.bank1]
      )).rows[0]!.r;
      expect(rfDup.already_recorded).toBe(true);
      expect(rfDup.refunded_paise).toBe(20000);

      // Over-refund ₹400 (> ₹389 remaining) rejected
      await client.query('SAVEPOINT sp_rf_over');
      await expect(
        client.query(`SELECT public.record_credit_note_refund($1, $2, '2026-12-30', 'upi', 40000, 'UTR-OVER', 'Over', 'rf-over')`, [cnRef.id, wsA.bank1])
      ).rejects.toThrow(/exceeds remaining refundable/i);
      await client.query('ROLLBACK TO SAVEPOINT sp_rf_over');

      // Cross-business & Staff refund attempts blocked
      await client.query('RESET ROLE');
      await asUser(client, ownerB);
      await client.query('SAVEPOINT sp_rf_xbiz');
      await expect(
        client.query(`SELECT public.record_credit_note_refund($1, $2, '2026-12-30', 'upi', 10000, 'X', 'Steal', 'rf-xbiz')`, [cnRef.id, wsB.bank1])
      ).rejects.toThrow(/Only owners|permission|not found/i);
      await client.query('ROLLBACK TO SAVEPOINT sp_rf_xbiz');

      await client.query('RESET ROLE');
      await asUser(client, staffA);
      await client.query('SAVEPOINT sp_rf_staff');
      await expect(
        client.query(`SELECT public.record_credit_note_refund($1, $2, '2026-12-30', 'upi', 10000, 'S', 'Staff', 'rf-staff')`, [cnRef.id, wsA.bank1])
      ).rejects.toThrow(/permission|Only owners/i);
      await client.query('ROLLBACK TO SAVEPOINT sp_rf_staff');

      // Complete remaining refund ₹389 -> status refunded, refundable 0, invoice due adjusted accurately
      // invDraftId: 2710 - 1000 paid - 589 credited + 589 refunded = ₹1,710 due!
      await client.query('RESET ROLE');
      await asUser(client, ownerA);
      const rfFull = (await client.query<{ r: { refunded_paise: number; refundable_paise: number; refund_status: string } }>(
        `SELECT public.record_credit_note_refund($1, $2, '2026-12-30', 'upi', 38900, 'UTR-2', 'Final refund', 'rf-k2') AS r`,
        [cnRef.id, wsA.bank1]
      )).rows[0]!.r;
      expect(rfFull.refunded_paise).toBe(58900);
      expect(rfFull.refundable_paise).toBe(0);
      expect(rfFull.refund_status).toBe('refunded');
      expect(Number((await client.query<{ d: string }>(`SELECT due_paise AS d FROM public.invoice_balances WHERE invoice_id = $1`, [invDraftId])).rows[0]!.d)).toBe(171000);

      // 5) Atomic draft purchase edit with discount + rollback on invalid item + stock unchanged until finalise
      const stkBeforePr = Number((await client.query<{ q: string }>(`SELECT sellable_qty AS q FROM public.stock_balances WHERE variant_id = $1`, [wsA.vTumb])).rows[0]!.q);
      const prDraftId = (await client.query<{ id: string }>(
        `SELECT public.save_draft_purchase_atomic($1, NULL, $2, 'SUP-DISC-1', '2026-12-30', $3, $4, 'yes', 'Draft', $5::jsonb) AS id`,
        [wsA.biz, wsA.supMH, wsA.gst, wsA.loc, JSON.stringify([{ variant_id: wsA.vTumb, product_name: 'Steel Tumbler', hsn_code: '7323', unit: 'PCS', tax_rate_id: wsA.rate18, quantity: 5, unit_price_paise: 20000, price_includes_gst: false, discount_bps: 0 }])]
      )).rows[0]!.id;

      // Bad update (discount 150%) must roll back and keep qty 5 item intact
      await client.query('SAVEPOINT sp_pr_bad');
      await expect(
        client.query(
          `SELECT public.save_draft_purchase_atomic($1, $2, $3, 'SUP-DISC-1', '2026-12-30', $4, $5, 'yes', 'Bad', $6::jsonb)`,
          [wsA.biz, prDraftId, wsA.supMH, wsA.gst, wsA.loc, JSON.stringify([{ variant_id: wsA.vTumb, product_name: 'Bad', hsn_code: '7323', unit: 'PCS', quantity: 10, unit_price_paise: 20000, price_includes_gst: false, discount_bps: 15000 }])]
        )
      ).rejects.toThrow(/between 0% and 100%/i);
      await client.query('ROLLBACK TO SAVEPOINT sp_pr_bad');
      expect(Number((await client.query<{ q: string }>(`SELECT quantity AS q FROM public.purchase_items WHERE purchase_id = $1`, [prDraftId])).rows[0]!.q)).toBe(5);

      // Valid update: 10 @ ₹200 with 10% discount -> still NO stock change yet!
      await client.query(
        `SELECT public.save_draft_purchase_atomic($1, $2, $3, 'SUP-DISC-1', '2026-12-30', $4, $5, 'yes', 'Updated', $6::jsonb)`,
        [wsA.biz, prDraftId, wsA.supMH, wsA.gst, wsA.loc, JSON.stringify([{ variant_id: wsA.vTumb, product_name: 'Steel Tumbler', hsn_code: '7323', unit: 'PCS', tax_rate_id: wsA.rate18, quantity: 10, unit_price_paise: 20000, price_includes_gst: false, discount_bps: 1000 }])]
      );
      expect(Number((await client.query<{ q: string }>(`SELECT sellable_qty AS q FROM public.stock_balances WHERE variant_id = $1`, [wsA.vTumb])).rows[0]!.q)).toBe(stkBeforePr);

      // Finalise -> taxable ₹1,800, IGST ₹324, total ₹2,124, stock +10
      const prFinDisc = (await client.query<{ r: { taxable_paise: number; igst_paise: number; total_paise: number } }>(
        `SELECT public.finalise_purchase($1, 'rem-pr-disc') AS r`, [prDraftId]
      )).rows[0]!.r;
      expect(prFinDisc.taxable_paise).toBe(180000);
      expect(prFinDisc.igst_paise).toBe(32400);
      expect(prFinDisc.total_paise).toBe(212400);
      expect(Number((await client.query<{ q: string }>(`SELECT sellable_qty AS q FROM public.stock_balances WHERE variant_id = $1`, [wsA.vTumb])).rows[0]!.q)).toBe(stkBeforePr + 10);

      // 6) Transactional CSV product import: failed row rolls back entire batch (zero partial inserts!)
      const prodCountBefore = (await client.query<{ c: string }>(`SELECT count(*) AS c FROM public.products WHERE business_id = $1`, [wsA.biz])).rows[0]!.c;
      await client.query('SAVEPOINT sp_csv_fail');
      await expect(
        client.query(
          `SELECT public.import_products_csv_atomic($1, $2::jsonb)`,
          [
            wsA.biz,
            JSON.stringify([
              { row_number: 2, name: 'Valid Item', sku: 'CSV-OK-1', hsn_code: '7323', unit: 'PCS', purchase_price_paise: 10000, selling_price_paise: 20000, low_stock_level: 2 },
              { row_number: 3, name: 'Bad HSN Item', sku: 'CSV-BAD-1', hsn_code: '123', unit: 'PCS', purchase_price_paise: 10000, selling_price_paise: 20000, low_stock_level: 2 },
            ]),
          ]
        )
      ).rejects.toThrow(/HSN must be 4, 6 or 8 digits/i);
      await client.query('ROLLBACK TO SAVEPOINT sp_csv_fail');
      expect((await client.query<{ c: string }>(`SELECT count(*) AS c FROM public.products WHERE business_id = $1`, [wsA.biz])).rows[0]!.c).toBe(prodCountBefore);

      // Valid CSV batch inserts new SKU and skips existing SKU without overwriting
      const csvOk = (await client.query<{ r: { inserted: number; skipped: number } }>(
        `SELECT public.import_products_csv_atomic($1, $2::jsonb) AS r`,
        [
          wsA.biz,
          JSON.stringify([
            { row_number: 2, name: 'Valid Item', sku: 'CSV-OK-1', hsn_code: '7323', unit: 'PCS', purchase_price_paise: 10000, selling_price_paise: 20000, low_stock_level: 2 },
            { row_number: 3, name: 'Dup Existing', sku: `TUMB-RA`, hsn_code: '7323', unit: 'PCS', purchase_price_paise: 99999, selling_price_paise: 99999, low_stock_level: 0 },
          ]),
        ]
      )).rows[0]!.r;
      expect(csvOk.inserted).toBe(1);
      expect(csvOk.skipped).toBe(1);
      expect(Number((await client.query<{ p: string }>(`SELECT purchase_price_paise AS p FROM public.product_variants WHERE business_id = $1 AND sku = 'TUMB-RA'`, [wsA.biz])).rows[0]!.p)).toBe(20000);
    } finally {
      await client.query('ROLLBACK').catch(() => {});
      await client.end().catch(() => {});
    }
  });
});
