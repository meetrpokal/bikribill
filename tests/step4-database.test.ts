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
    [id, `${label}-${id.slice(0, 8)}@step4.test`]
  );
  return id;
}

async function seedWorkspace(
  client: Client,
  ownerId: string,
  tag: string,
  hasGstin = true
) {
  const bizRes = await client.query<{ id: string }>(
    `INSERT INTO public.businesses (name, default_state_code, created_by)
     VALUES ($1, '24', $2) RETURNING id`,
    [`TEST S4 ${tag}`, ownerId]
  );
  const businessId = bizRes.rows[0]!.id;

  await client.query(
    `INSERT INTO public.business_members (business_id, user_id, role, status)
     VALUES ($1, $2, 'owner', 'active')`,
    [businessId, ownerId]
  );

  const gstRes = await client.query<{ id: string }>(
    `INSERT INTO public.gst_registrations (business_id, gstin, legal_name, state_code, city, pincode, is_default)
     VALUES ($1, $2, $3, '24', 'Ahmedabad', '380001', true) RETURNING id`,
    [businessId, hasGstin ? '24ABCDE1234F1Z5' : null, `Legal ${tag}`]
  );
  const gstRegId = gstRes.rows[0]!.id;

  const locRes = await client.query<{ id: string }>(
    `INSERT INTO public.stock_locations (business_id, name, location_type, state_code)
     VALUES ($1, 'Main Godown', 'godown', '24') RETURNING id`,
    [businessId]
  );
  const locationId = locRes.rows[0]!.id;

  const rateRes = await client.query<{ id: string }>(
    `SELECT id FROM public.tax_rates WHERE rate_bps = 1800 AND effective_to IS NULL LIMIT 1`
  );
  const taxRateId = rateRes.rows[0]!.id;

  const prodRes = await client.query<{ id: string }>(
    `INSERT INTO public.products (business_id, name, hsn_code, tax_rate_id)
     VALUES ($1, 'Steel Tumbler 750ml', '7323', $2) RETURNING id`,
    [businessId, taxRateId]
  );
  const productId = prodRes.rows[0]!.id;

  const varRes = await client.query<{ id: string }>(
    `INSERT INTO public.product_variants (business_id, product_id, sku, selling_price_paise)
     VALUES ($1, $2, $3, 49900) RETURNING id`,
    [businessId, productId, `SKU-${tag}`]
  );
  const variantId = varRes.rows[0]!.id;

  const custRes = await client.query<{ id: string }>(
    `INSERT INTO public.customers (business_id, name, state_code, pincode, customer_type)
     VALUES ($1, 'Buyer MH', '27', '411045', 'direct') RETURNING id`,
    [businessId]
  );
  const customerId = custRes.rows[0]!.id;

  await client.query(
    `INSERT INTO public.bank_accounts (business_id, account_name, bank_name, account_number, ifsc_code, is_default)
     VALUES ($1, $2, 'SBI', '000011112222', 'SBIN0001234', true)`,
    [businessId, `TEST Bank ${tag}`]
  );

  return { businessId, gstRegId, locationId, taxRateId, productId, variantId, customerId };
}

async function createDraft(
  client: Client,
  ws: Awaited<ReturnType<typeof seedWorkspace>>,
  qty: number,
  tag: string
): Promise<string> {
  const invRes = await client.query<{ id: string }>(
    `INSERT INTO public.invoices (
       business_id, gst_registration_id, customer_id, platform_code, source, status,
       invoice_number, financial_year, invoice_date, place_of_supply_state_code, stock_location_id
     ) VALUES ($1, $2, $3, 'direct', 'bikribill', 'draft', $4, '26-27', '2026-12-30', '27', $5)
     RETURNING id`,
    [ws.businessId, ws.gstRegId, ws.customerId, `DFT-${tag}`, ws.locationId]
  );
  const invoiceId = invRes.rows[0]!.id;

  await client.query(
    `INSERT INTO public.invoice_items (
       business_id, invoice_id, variant_id, product_name, hsn_code, unit, tax_rate_id,
       tax_rate_bps, quantity, unit_price_paise, taxable_paise, line_total_paise
     ) VALUES ($1, $2, $3, 'Steel Tumbler 750ml', '7323', 'PCS', $4, 0, $5, 49900, 0, 0)`,
    [ws.businessId, invoiceId, ws.variantId, ws.taxRateId, qty]
  );
  return invoiceId;
}

describe.skipIf(!DB_URL)('Step 4: atomic invoicing, concurrency, snapshots & role rules', { timeout: 60000 }, () => {
  it('5, 8, 9, 10, 11. unregistered no-tax, cancel restores stock, product edits do not alter old invoices, isolation & staff rules', async () => {
    const client = createClient();
    await client.connect();
    try {
      await client.query('BEGIN');

      const ownerA = await seedAuthUser(client, 's4a');
      const ownerB = await seedAuthUser(client, 's4b');
      const staffA = await seedAuthUser(client, 's4stf');
      const wsA = await seedWorkspace(client, ownerA, 'A01', true);
      const wsB = await seedWorkspace(client, ownerB, 'B01', false);

      await client.query(
        `INSERT INTO public.business_members (business_id, user_id, role, status)
         VALUES ($1, $2, 'staff', 'active')`,
        [wsA.businessId, staffA]
      );

      // Opening stock 5 for A, 5 for B
      await client.query(
        `INSERT INTO public.stock_movements (business_id, variant_id, location_id, movement_type, condition, quantity) VALUES
         ($1, $2, $3, 'opening', 'sellable', 5),
         ($4, $5, $6, 'opening', 'sellable', 5)`,
        [wsA.businessId, wsA.variantId, wsA.locationId, wsB.businessId, wsB.variantId, wsB.locationId]
      );

      // 5. Business without GSTIN charges NO tax and gets document_title 'Invoice'
      const draftB = await createDraft(client, wsB, 1, 'B1');
      await asUser(client, ownerB);
      const finB = await client.query<{ res: { document_title: string; igst_paise: number; cgst_paise: number; sgst_paise: number; total_paise: number } }>(
        `SELECT public.finalise_invoice($1, 'key-b1') AS res`,
        [draftB]
      );
      expect(finB.rows[0]!.res.document_title).toBe('Invoice');
      expect(finB.rows[0]!.res.igst_paise).toBe(0);
      expect(finB.rows[0]!.res.cgst_paise).toBe(0);
      expect(finB.rows[0]!.res.sgst_paise).toBe(0);
      expect(finB.rows[0]!.res.total_paise).toBe(49900);

      // 11. Staff in A CAN create & finalise an invoice, CANNOT see bank_accounts, and CANNOT cancel!
      await client.query('RESET ROLE');
      const draftA = await createDraft(client, wsA, 2, 'A1');
      await asUser(client, staffA);
      expect((await client.query('SELECT id FROM public.bank_accounts WHERE business_id = $1', [wsA.businessId])).rowCount).toBe(0);
      const finA = await client.query<{ res: { invoice_number: string; document_title: string; total_paise: number } }>(
        `SELECT public.finalise_invoice($1, 'key-a1') AS res`,
        [draftA]
      );
      const invNo = finA.rows[0]!.res.invoice_number;
      expect(finA.rows[0]!.res.document_title).toBe('Tax Invoice');

      // Stock dropped from 5 to 3
      const balAfter = await client.query<{ sellable_qty: string }>(
        `SELECT sellable_qty FROM public.stock_balances WHERE variant_id = $1`,
        [wsA.variantId]
      );
      expect(Number(balAfter.rows[0]!.sellable_qty)).toBe(3);

      // Staff cannot cancel final invoice
      await client.query('SAVEPOINT sp_stf_cancel');
      await expect(
        client.query(`SELECT public.cancel_invoice($1, 'staff try')`, [draftA])
      ).rejects.toThrow(/only owners or admins/i);
      await client.query('ROLLBACK TO SAVEPOINT sp_stf_cancel');

      // 10. User B cannot see User A's products, customers, stock, or invoices
      await client.query('RESET ROLE');
      await asUser(client, ownerB);
      expect((await client.query('SELECT id FROM public.products WHERE business_id = $1', [wsA.businessId])).rowCount).toBe(0);
      expect((await client.query('SELECT id FROM public.customers WHERE business_id = $1', [wsA.businessId])).rowCount).toBe(0);
      expect((await client.query('SELECT variant_id FROM public.stock_balances WHERE business_id = $1', [wsA.businessId])).rowCount).toBe(0);
      expect((await client.query('SELECT id FROM public.invoices WHERE business_id = $1', [wsA.businessId])).rowCount).toBe(0);

      // 9. Changing product name/price later does NOT alter old invoice snapshot
      await client.query('RESET ROLE');
      await asUser(client, ownerA);
      await client.query(`UPDATE public.products SET name = 'Renamed Tumbler', hsn_code = '9999' WHERE id = $1`, [wsA.productId]);
      const oldItem = await client.query<{ product_name: string; hsn_code: string }>(
        `SELECT product_name, hsn_code FROM public.invoice_items WHERE invoice_id = $1`,
        [draftA]
      );
      expect(oldItem.rows[0]!.product_name).toBe('Steel Tumbler 750ml');
      expect(oldItem.rows[0]!.hsn_code).toBe('7323');

      // 8. Owner cancels invoice -> keeps number and restores stock from 3 back to 5
      await client.query(`SELECT public.cancel_invoice($1, 'Customer cancelled')`, [draftA]);
      const invAfter = await client.query<{ status: string; invoice_number: string }>(
        `SELECT status, invoice_number FROM public.invoices WHERE id = $1`,
        [draftA]
      );
      expect(invAfter.rows[0]!.status).toBe('cancelled');
      expect(invAfter.rows[0]!.invoice_number).toBe(invNo);

      const balRestored = await client.query<{ sellable_qty: string }>(
        `SELECT sellable_qty FROM public.stock_balances WHERE variant_id = $1`,
        [wsA.variantId]
      );
      expect(Number(balRestored.rows[0]!.sellable_qty)).toBe(5);
    } finally {
      await client.query('ROLLBACK').catch(() => {});
      await client.end().catch(() => {});
    }
  });

  it('6. finalising the same invoice twice concurrently creates one invoice number and one stock reduction', async () => {
    const setup = createClient();
    const c1 = createClient();
    const c2 = createClient();
    let ownerId: string | null = null;
    let businessId: string | null = null;

    await setup.connect();
    await c1.connect();
    await c2.connect();

    try {
      ownerId = await seedAuthUser(setup, 's4dbl');
      const ws = await seedWorkspace(setup, ownerId, 'DBL', true);
      businessId = ws.businessId;

      await setup.query(
        `INSERT INTO public.stock_movements (business_id, variant_id, location_id, movement_type, condition, quantity)
         VALUES ($1, $2, $3, 'opening', 'sellable', 5)`,
        [ws.businessId, ws.variantId, ws.locationId]
      );
      const draftId = await createDraft(setup, ws, 2, 'DBL1');

      const [r1, r2] = await Promise.all([
        (async () => {
          await c1.query('BEGIN');
          await asUser(c1, ownerId!);
          const r = await c1.query<{ res: { invoice_number: string } }>(`SELECT public.finalise_invoice($1, 'same-key') AS res`, [draftId]);
          await c1.query('COMMIT');
          return r.rows[0]!.res.invoice_number;
        })(),
        (async () => {
          await c2.query('BEGIN');
          await asUser(c2, ownerId!);
          const r = await c2.query<{ res: { invoice_number: string } }>(`SELECT public.finalise_invoice($1, 'same-key') AS res`, [draftId]);
          await c2.query('COMMIT');
          return r.rows[0]!.res.invoice_number;
        })(),
      ]);

      expect(r1).toBe(r2);
      const bal = await setup.query<{ sellable_qty: string }>(
        `SELECT sellable_qty FROM public.stock_balances WHERE variant_id = $1`,
        [ws.variantId]
      );
      expect(Number(bal.rows[0]!.sellable_qty)).toBe(3); // reduced ONCE (5 - 2 = 3)
    } finally {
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

  it('7. two people selling the last item together: strictly ONE succeeds', async () => {
    const setup = createClient();
    const c1 = createClient();
    const c2 = createClient();
    let ownerId: string | null = null;
    let businessId: string | null = null;

    await setup.connect();
    await c1.connect();
    await c2.connect();

    try {
      ownerId = await seedAuthUser(setup, 's4last');
      const ws = await seedWorkspace(setup, ownerId, 'LST', true);
      businessId = ws.businessId;

      await setup.query(
        `INSERT INTO public.stock_movements (business_id, variant_id, location_id, movement_type, condition, quantity)
         VALUES ($1, $2, $3, 'opening', 'sellable', 1)`,
        [ws.businessId, ws.variantId, ws.locationId]
      );
      const d1 = await createDraft(setup, ws, 1, 'L1');
      const d2 = await createDraft(setup, ws, 1, 'L2');

      const results = await Promise.allSettled([
        (async () => {
          await c1.query('BEGIN');
          await asUser(c1, ownerId!);
          await c1.query(`SELECT public.finalise_invoice($1, 'last-1')`, [d1]);
          await c1.query('COMMIT');
        })(),
        (async () => {
          await c2.query('BEGIN');
          await asUser(c2, ownerId!);
          await c2.query(`SELECT public.finalise_invoice($1, 'last-2')`, [d2]);
          await c2.query('COMMIT');
        })(),
      ]);

      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      expect(results.filter((r) => r.status === 'rejected')).toHaveLength(1);

      const bal = await setup.query<{ sellable_qty: string }>(
        `SELECT sellable_qty FROM public.stock_balances WHERE variant_id = $1`,
        [ws.variantId]
      );
      expect(Number(bal.rows[0]!.sellable_qty)).toBe(0);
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
