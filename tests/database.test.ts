import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { Client } from 'pg';
import { describe, expect, it } from 'vitest';
import { calculateInvoiceTotals } from '@/lib/money';
import { FEATURED_SAMPLE_INVOICE } from '@/lib/sample-data';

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
  if (!DB_URL) {
    throw new Error('SUPABASE_DB_URL is not configured in .env.local');
  }
  return new Client({
    connectionString: DB_URL,
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 15000,
  });
}

async function withRollback<T>(fn: (client: Client) => Promise<T>): Promise<T> {
  const client = createClient();
  await client.connect();
  try {
    await client.query('BEGIN');
    return await fn(client);
  } finally {
    await client.query('ROLLBACK').catch(() => {});
    await client.end().catch(() => {});
  }
}

async function asUser(client: Client, userId: string): Promise<void> {
  await client.query(`SELECT set_config('request.jwt.claim.sub', $1, true)`, [userId]);
  await client.query(`SELECT set_config('request.jwt.claim.role', 'authenticated', true)`);
  await client.query(
    `SELECT set_config('request.jwt.claims', $1, true)`,
    [JSON.stringify({ sub: userId, role: 'authenticated' })]
  );
  await client.query('SET LOCAL ROLE authenticated');
}

async function asAnon(client: Client): Promise<void> {
  await client.query(`SELECT set_config('request.jwt.claim.sub', '', true)`);
  await client.query(`SELECT set_config('request.jwt.claim.role', 'anon', true)`);
  await client.query(
    `SELECT set_config('request.jwt.claims', $1, true)`,
    [JSON.stringify({ role: 'anon' })]
  );
  await client.query('SET LOCAL ROLE anon');
}

async function asAdmin(client: Client): Promise<void> {
  await client.query('RESET ROLE');
}

async function seedAuthUser(client: Client, label: string): Promise<string> {
  const id = randomUUID();
  const email = `${label}-${id.slice(0, 8)}@test.bikribill.local`;
  await client.query(
    `INSERT INTO auth.users (id, instance_id, aud, role, email, created_at, updated_at)
     VALUES ($1, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', $2, now(), now())`,
    [id, email]
  );
  return id;
}

interface SeededBusiness {
  businessId: string;
  gstRegId: string;
  seriesId: string;
  accountId: string;
  productId: string;
  variantId: string;
  locationId: string;
  customerId: string;
  orderId: string;
  orderItemId: string;
  invoiceId: string;
  settlementId: string;
  bankAccountId: string;
}

async function seedBusinessCore(
  client: Client,
  ownerId: string,
  tag: string
): Promise<SeededBusiness> {
  const bizRes = await client.query<{ id: string }>(
    `INSERT INTO public.businesses (name, default_state_code, created_by)
     VALUES ($1, '24', $2) RETURNING id`,
    [`Biz ${tag}`, ownerId]
  );
  const businessId = bizRes.rows[0]!.id;

  await client.query(
    `INSERT INTO public.business_members (business_id, user_id, role, status)
     VALUES ($1, $2, 'owner', 'active')`,
    [businessId, ownerId]
  );

  const gstRes = await client.query<{ id: string }>(
    `INSERT INTO public.gst_registrations (business_id, gstin, legal_name, state_code, city, pincode, is_default)
     VALUES ($1, '24ABCDE1234F1Z5', $2, '24', 'Ahmedabad', '380001', true) RETURNING id`,
    [businessId, `Legal ${tag}`]
  );
  const gstRegId = gstRes.rows[0]!.id;

  const seriesRes = await client.query<{ id: string }>(
    `INSERT INTO public.invoice_series (business_id, gst_registration_id, financial_year, prefix, separator, next_number, padding)
     VALUES ($1, $2, '26-27', 'BB', '/', 1, 4) RETURNING id`,
    [businessId, gstRegId]
  );
  const seriesId = seriesRes.rows[0]!.id;

  const accRes = await client.query<{ id: string }>(
    `INSERT INTO public.selling_accounts (business_id, platform_code, account_name, gst_registration_id)
     VALUES ($1, 'amazon', $2, $3) RETURNING id`,
    [businessId, `AMZ-${tag}`, gstRegId]
  );
  const accountId = accRes.rows[0]!.id;

  const taxRes = await client.query<{ id: string }>(
    `SELECT id FROM public.tax_rates WHERE rate_bps = 1800 AND effective_to IS NULL LIMIT 1`
  );
  const taxRateId = taxRes.rows[0]!.id;

  const prodRes = await client.query<{ id: string }>(
    `INSERT INTO public.products (business_id, name, hsn_code, tax_rate_id)
     VALUES ($1, $2, '7323', $3) RETURNING id`,
    [businessId, `Tumbler ${tag}`, taxRateId]
  );
  const productId = prodRes.rows[0]!.id;

  const varRes = await client.query<{ id: string }>(
    `INSERT INTO public.product_variants (business_id, product_id, sku, purchase_price_paise, selling_price_paise)
     VALUES ($1, $2, $3, 25000, 49900) RETURNING id`,
    [businessId, productId, `SKU-${tag}`]
  );
  const variantId = varRes.rows[0]!.id;

  const locRes = await client.query<{ id: string }>(
    `INSERT INTO public.stock_locations (business_id, name, location_type, state_code)
     VALUES ($1, $2, 'godown', '24') RETURNING id`,
    [businessId, `Godown ${tag}`]
  );
  const locationId = locRes.rows[0]!.id;

  const custRes = await client.query<{ id: string }>(
    `INSERT INTO public.customers (business_id, name, state_code, pincode, customer_type)
     VALUES ($1, $2, '27', '411045', 'marketplace') RETURNING id`,
    [businessId, `Buyer ${tag}`]
  );
  const customerId = custRes.rows[0]!.id;

  const orderRes = await client.query<{ id: string }>(
    `INSERT INTO public.orders (business_id, selling_account_id, platform_code, customer_id, platform_order_id, order_date, status, payment_mode)
     VALUES ($1, $2, 'amazon', $3, $4, '2026-12-28', 'shipped', 'prepaid') RETURNING id`,
    [businessId, accountId, customerId, `ORD-${tag}`]
  );
  const orderId = orderRes.rows[0]!.id;

  const oiRes = await client.query<{ id: string }>(
    `INSERT INTO public.order_items (business_id, order_id, platform_order_item_id, variant_id, item_name, quantity, unit_price_paise, total_paise)
     VALUES ($1, $2, $3, $4, $5, 1, 49900, 49900) RETURNING id`,
    [businessId, orderId, `ITEM-${tag}`, variantId, `Tumbler ${tag}`]
  );
  const orderItemId = oiRes.rows[0]!.id;

  const invRes = await client.query<{ id: string }>(
    `INSERT INTO public.invoices (
       business_id, order_id, selling_account_id, gst_registration_id, invoice_series_id, customer_id,
       source, status, invoice_number, financial_year, invoice_date, place_of_supply_state_code,
       taxable_paise, igst_paise, total_paise
     ) VALUES ($1, $2, $3, $4, $5, $6, 'bikribill', 'draft', $7, '26-27', '2026-12-28', '27', 49900, 8982, 58882)
     RETURNING id`,
    [businessId, orderId, accountId, gstRegId, seriesId, customerId, `BB/26-27/${tag}`]
  );
  const invoiceId = invRes.rows[0]!.id;

  const setRes = await client.query<{ id: string }>(
    `INSERT INTO public.settlements (
       business_id, selling_account_id, platform_code, settlement_ref, period_start, period_end,
       gross_sales_paise, returns_paise, tcs_paise, net_payout_paise
     ) VALUES ($1, $2, 'amazon', $3, '2026-12-01', '2026-12-15', 10000000, 1000000, 45000, 8955000)
     RETURNING id`,
    [businessId, accountId, `SET-${tag}`]
  );
  const settlementId = setRes.rows[0]!.id;

  const bankRes = await client.query<{ id: string }>(
    `INSERT INTO public.bank_accounts (business_id, account_name, bank_name, account_type)
     VALUES ($1, $2, 'SBI', 'bank') RETURNING id`,
    [businessId, `Main Bank ${tag}`]
  );
  const bankAccountId = bankRes.rows[0]!.id;

  return {
    businessId,
    gstRegId,
    seriesId,
    accountId,
    productId,
    variantId,
    locationId,
    customerId,
    orderId,
    orderItemId,
    invoiceId,
    settlementId,
    bankAccountId,
  };
}

describe.skipIf(!DB_URL)('Step 2: Supabase database, RLS, and business rules', { timeout: 30000 }, () => {
  it('1. isolates User A from reading, adding, editing or deleting User B data', async () => {
    await withRollback(async (client) => {
      const userA = await seedAuthUser(client, 'usera');
      const userB = await seedAuthUser(client, 'userb');
      await seedBusinessCore(client, userA, '0001');
      const bizB = await seedBusinessCore(client, userB, '0002');

      await asUser(client, userA);

      // Cannot read User B business records
      const bProducts = await client.query('SELECT id FROM public.products WHERE business_id = $1', [bizB.businessId]);
      const bCustomers = await client.query('SELECT id FROM public.customers WHERE business_id = $1', [bizB.businessId]);
      const bInvoices = await client.query('SELECT id FROM public.invoices WHERE business_id = $1', [bizB.businessId]);
      const bSettlements = await client.query('SELECT id FROM public.settlements WHERE business_id = $1', [bizB.businessId]);
      const bBanks = await client.query('SELECT id FROM public.bank_accounts WHERE business_id = $1', [bizB.businessId]);
      const bAudit = await client.query('SELECT id FROM public.audit_logs WHERE business_id = $1', [bizB.businessId]);
      expect(bProducts.rowCount).toBe(0);
      expect(bCustomers.rowCount).toBe(0);
      expect(bInvoices.rowCount).toBe(0);
      expect(bSettlements.rowCount).toBe(0);
      expect(bBanks.rowCount).toBe(0);
      expect(bAudit.rowCount).toBe(0);

      // Cannot insert into User B's business (use savepoint so subsequent checks run cleanly)
      await client.query('SAVEPOINT sp_ins');
      await expect(
        client.query(`INSERT INTO public.products (business_id, name) VALUES ($1, 'Hack')`, [bizB.businessId])
      ).rejects.toThrow();
      await client.query('ROLLBACK TO SAVEPOINT sp_ins');

      // Cannot update or delete User B's product
      const upd = await client.query(
        `UPDATE public.products SET name = 'Hijack' WHERE id = $1`,
        [bizB.productId]
      );
      expect(upd.rowCount).toBe(0);

      const del = await client.query(`DELETE FROM public.products WHERE id = $1`, [bizB.productId]);
      expect(del.rowCount).toBe(0);
    });
  });

  it('2. denies all data access to anonymous visitors', async () => {
    await withRollback(async (client) => {
      const owner = await seedAuthUser(client, 'anonchk');
      await seedBusinessCore(client, owner, '0003');

      await asAnon(client);

      for (const tbl of ['states', 'platforms', 'tax_rates', 'tcs_rates', 'businesses', 'products', 'invoices', 'settlements', 'bank_accounts', 'audit_logs']) {
        await expect(client.query(`SELECT * FROM public.${tbl} LIMIT 1`)).rejects.toThrow();
      }
    });
  });

  it('3. blocks staff from settlements, bank accounts, and self-role escalation', async () => {
    await withRollback(async (client) => {
      const owner = await seedAuthUser(client, 'owner');
      const staff = await seedAuthUser(client, 'staff');
      const biz = await seedBusinessCore(client, owner, '0004');

      await client.query(
        `INSERT INTO public.business_members (business_id, user_id, role, status)
         VALUES ($1, $2, 'staff', 'active')`,
        [biz.businessId, staff]
      );

      await asUser(client, staff);

      // Staff can read products/invoices in their business
      const prod = await client.query('SELECT id FROM public.products WHERE business_id = $1', [biz.businessId]);
      expect(prod.rowCount).toBe(1);

      // Staff CANNOT see settlements, bank accounts, expenses, or audit_logs
      const settlements = await client.query('SELECT id FROM public.settlements WHERE business_id = $1', [biz.businessId]);
      const banks = await client.query('SELECT id FROM public.bank_accounts WHERE business_id = $1', [biz.businessId]);
      const audit = await client.query('SELECT id FROM public.audit_logs WHERE business_id = $1', [biz.businessId]);
      expect(settlements.rowCount).toBe(0);
      expect(banks.rowCount).toBe(0);
      expect(audit.rowCount).toBe(0);

      // Staff can only see their own membership row, not the owner's
      const members = await client.query('SELECT user_id, role FROM public.business_members WHERE business_id = $1', [biz.businessId]);
      expect(members.rowCount).toBe(1);
      expect(members.rows[0]?.user_id).toBe(staff);

      // Staff cannot escalate their own role (RLS filters UPDATE to 0 rows; role stays 'staff')
      const esc = await client.query(
        `UPDATE public.business_members SET role = 'owner' WHERE business_id = $1 AND user_id = $2`,
        [biz.businessId, staff]
      );
      expect(esc.rowCount).toBe(0);

      const stillStaff = await client.query<{ role: string }>(
        `SELECT role FROM public.business_members WHERE business_id = $1 AND user_id = $2`,
        [biz.businessId, staff]
      );
      expect(stillStaff.rows[0]?.role).toBe('staff');
    });
  });

  it('4. blocks cross-business foreign keys for product, customer, and invoice', async () => {
    await withRollback(async (client) => {
      const userA = await seedAuthUser(client, 'fka');
      const userB = await seedAuthUser(client, 'fkb');
      const bizA = await seedBusinessCore(client, userA, '0005');
      const bizB = await seedBusinessCore(client, userB, '0006');

      // Cross-business product_id on product_variants
      await client.query('SAVEPOINT sp1');
      await expect(
        client.query(
          `INSERT INTO public.product_variants (business_id, product_id, sku) VALUES ($1, $2, 'BAD-SKU')`,
          [bizA.businessId, bizB.productId]
        )
      ).rejects.toThrow(/foreign key/i);
      await client.query('ROLLBACK TO SAVEPOINT sp1');

      // Cross-business customer_id on orders
      await client.query('SAVEPOINT sp2');
      await expect(
        client.query(
          `INSERT INTO public.orders (business_id, platform_code, customer_id, platform_order_id, order_date)
           VALUES ($1, 'direct', $2, 'CROSS-ORD-1', '2026-12-28')`,
          [bizA.businessId, bizB.customerId]
        )
      ).rejects.toThrow(/foreign key/i);
      await client.query('ROLLBACK TO SAVEPOINT sp2');

      // Cross-business invoice_id on invoice_items
      await client.query('SAVEPOINT sp3');
      await expect(
        client.query(
          `INSERT INTO public.invoice_items (
             business_id, invoice_id, product_name, tax_rate_bps, quantity, unit_price_paise, taxable_paise, line_total_paise
           ) VALUES ($1, $2, 'Cross Item', 1800, 1, 10000, 10000, 11800)`,
          [bizA.businessId, bizB.invoiceId]
        )
      ).rejects.toThrow(/foreign key/i);
      await client.query('ROLLBACK TO SAVEPOINT sp3');
    });
  });

  it('5. issues distinct invoice numbers under two concurrent connections', async () => {
    const setupClient = createClient();
    const c1 = createClient();
    const c2 = createClient();
    let ownerId: string | null = null;
    let businessId: string | null = null;

    await setupClient.connect();
    await c1.connect();
    await c2.connect();

    try {
      ownerId = await seedAuthUser(setupClient, 'conc');
      const biz = await seedBusinessCore(setupClient, ownerId, '0007');
      businessId = biz.businessId;

      await Promise.all([
        (async () => {
          await c1.query('BEGIN');
          await asUser(c1, ownerId!);
          const r1 = await c1.query<{ num: string }>(
            'SELECT public.next_invoice_number($1) AS num',
            [biz.seriesId]
          );
          await c1.query('COMMIT');
          return r1.rows[0]!.num;
        })(),
        (async () => {
          await c2.query('BEGIN');
          await asUser(c2, ownerId!);
          const r2 = await c2.query<{ num: string }>(
            'SELECT public.next_invoice_number($1) AS num',
            [biz.seriesId]
          );
          await c2.query('COMMIT');
          return r2.rows[0]!.num;
        })(),
      ]).then(([n1, n2]) => {
        expect(n1).not.toBe(n2);
        expect(n1.length).toBeLessThanOrEqual(16);
        expect(n2.length).toBeLessThanOrEqual(16);
        expect([n1, n2].sort()).toEqual(['BB/26-27/0001', 'BB/26-27/0002']);
      });
    } finally {
      await c1.end().catch(() => {});
      await c2.end().catch(() => {});
      if (businessId) {
        await asAdmin(setupClient);
        await setupClient.query('DELETE FROM public.businesses WHERE id = $1', [businessId]).catch(() => {});
        await setupClient.query('DELETE FROM public.audit_logs WHERE business_id = $1', [businessId]).catch(() => {});
      }
      if (ownerId) {
        await setupClient.query('DELETE FROM auth.users WHERE id = $1', [ownerId]).catch(() => {});
      }
      await setupClient.end().catch(() => {});
    }
  });

  it('6. prevents editing or deleting a final invoice', async () => {
    await withRollback(async (client) => {
      const owner = await seedAuthUser(client, 'invlock');
      const biz = await seedBusinessCore(client, owner, '0008');

      await client.query(`UPDATE public.invoices SET status = 'final' WHERE id = $1`, [biz.invoiceId]);

      await client.query('SAVEPOINT sp_upd');
      await expect(
        client.query(`UPDATE public.invoices SET total_paise = 99999 WHERE id = $1`, [biz.invoiceId])
      ).rejects.toThrow(/final invoices cannot be edited/i);
      await client.query('ROLLBACK TO SAVEPOINT sp_upd');

      await client.query('SAVEPOINT sp_del');
      await expect(
        client.query(`DELETE FROM public.invoices WHERE id = $1`, [biz.invoiceId])
      ).rejects.toThrow(/cannot be deleted/i);
      await client.query('ROLLBACK TO SAVEPOINT sp_del');
    });
  });

  it('7. blocks duplicate imported sale rows while still keeping returns for the same order', async () => {
    await withRollback(async (client) => {
      const owner = await seedAuthUser(client, 'imp');
      const biz = await seedBusinessCore(client, owner, '0009');

      const batchRes = await client.query<{ id: string }>(
        `INSERT INTO public.import_batches (business_id, platform_code, selling_account_id, report_type, file_name, file_hash, status)
         VALUES ($1, 'amazon', $2, 'sales', 'mtr_dec.csv', 'abcdef0123456789abcdef0123456789', 'processing')
         RETURNING id`,
        [biz.businessId, biz.accountId]
      );
      const batchId = batchRes.rows[0]!.id;

      // First sale row imports cleanly
      await client.query(
        `INSERT INTO public.import_rows (
           business_id, import_batch_id, row_number, raw_data, selling_account_id,
           platform_order_item_id, document_number, transaction_type, status
         ) VALUES ($1, $2, 1, '{"type":"sale"}'::jsonb, $3, 'OI-100', 'AMZ-INV-100', 'sale', 'imported')`,
        [biz.businessId, batchId, biz.accountId]
      );

      // Duplicate sale row (same account, order item, document number, transaction_type = 'sale') is blocked
      await client.query('SAVEPOINT sp_dup');
      await expect(
        client.query(
          `INSERT INTO public.import_rows (
             business_id, import_batch_id, row_number, raw_data, selling_account_id,
             platform_order_item_id, document_number, transaction_type, status
           ) VALUES ($1, $2, 2, '{"type":"sale"}'::jsonb, $3, 'OI-100', 'AMZ-INV-100', 'sale', 'imported')`,
          [biz.businessId, batchId, biz.accountId]
        )
      ).rejects.toThrow(/duplicate key/i);
      await client.query('ROLLBACK TO SAVEPOINT sp_dup');

      // Return row for the SAME order item and invoice number IS saved
      await client.query(
        `INSERT INTO public.import_rows (
           business_id, import_batch_id, row_number, raw_data, selling_account_id,
           platform_order_item_id, document_number, transaction_type, status
         ) VALUES ($1, $2, 3, '{"type":"return"}'::jsonb, $3, 'OI-100', 'AMZ-INV-100', 'return', 'imported')`,
        [biz.businessId, batchId, biz.accountId]
      );

      const countRes = await client.query<{ cnt: string }>(
        `SELECT count(*) AS cnt FROM public.import_rows WHERE import_batch_id = $1 AND status = 'imported'`,
        [batchId]
      );
      expect(Number(countRes.rows[0]!.cnt)).toBe(2);
    });
  });

  it('8. blocks a BikriBill invoice item when a marketplace invoice already exists for that order item', async () => {
    await withRollback(async (client) => {
      const owner = await seedAuthUser(client, 'mpblk');
      const biz = await seedBusinessCore(client, owner, '0010');

      const mpInvRes = await client.query<{ id: string }>(
        `INSERT INTO public.invoices (
           business_id, order_id, selling_account_id, gst_registration_id, customer_id,
           source, status, invoice_number, financial_year, invoice_date, place_of_supply_state_code,
           taxable_paise, igst_paise, total_paise
         ) VALUES ($1, $2, $3, $4, $5, 'marketplace', 'final', 'AMZ-IN-999001', '26-27', '2026-12-28', '27', 49900, 8982, 58882)
         RETURNING id`,
        [biz.businessId, biz.orderId, biz.accountId, biz.gstRegId, biz.customerId]
      );
      const mpDraftRes = await client.query<{ id: string }>(
        `INSERT INTO public.invoices (
           business_id, order_id, selling_account_id, gst_registration_id, customer_id,
           source, status, invoice_number, financial_year, invoice_date, place_of_supply_state_code,
           taxable_paise, igst_paise, total_paise
         ) VALUES ($1, $2, $3, $4, $5, 'marketplace', 'draft', 'AMZ-IN-999002', '26-27', '2026-12-28', '27', 49900, 8982, 58882)
         RETURNING id`,
        [biz.businessId, biz.orderId, biz.accountId, biz.gstRegId, biz.customerId]
      );
      expect(mpInvRes.rows[0]!.id).toBeTruthy();

      // Attach order_item_id to marketplace invoice
      await client.query(
        `INSERT INTO public.invoice_items (
           business_id, invoice_id, order_item_id, product_name, tax_rate_bps, quantity, unit_price_paise, taxable_paise, igst_paise, line_total_paise
         ) VALUES ($1, $2, $3, 'Steel Tumbler', 1800, 1, 49900, 49900, 8982, 58882)`,
        [biz.businessId, mpDraftRes.rows[0]!.id, biz.orderItemId]
      );
      await client.query(`UPDATE public.invoices SET status = 'final' WHERE id = $1`, [mpDraftRes.rows[0]!.id]);

      // Attempt to link the SAME order_item_id onto a BikriBill invoice -> BLOCKED
      await expect(
        client.query(
          `INSERT INTO public.invoice_items (
             business_id, invoice_id, order_item_id, product_name, tax_rate_bps, quantity, unit_price_paise, taxable_paise, igst_paise, line_total_paise
           ) VALUES ($1, $2, $3, 'Steel Tumbler', 1800, 1, 49900, 49900, 8982, 58882)`,
          [biz.businessId, biz.invoiceId, biz.orderItemId]
        )
      ).rejects.toThrow(/marketplace invoice already exists/i);
    });
  });

  it('9. derives sellable stock 8 and damaged stock 1 from immutable movements', async () => {
    await withRollback(async (client) => {
      const owner = await seedAuthUser(client, 'stk');
      const biz = await seedBusinessCore(client, owner, '0011');

      await client.query(
        `INSERT INTO public.stock_movements (business_id, variant_id, location_id, movement_type, condition, quantity) VALUES
         ($1, $2, $3, 'opening',        'sellable', 10),
         ($1, $2, $3, 'sale',           'sellable', -3),
         ($1, $2, $3, 'good_return',    'sellable',  1),
         ($1, $2, $3, 'damaged_return', 'damaged',   1)`,
        [biz.businessId, biz.variantId, biz.locationId]
      );

      await asUser(client, owner);

      const bal = await client.query<{ sellable_qty: string; damaged_qty: string; total_qty: string }>(
        `SELECT sellable_qty, damaged_qty, total_qty
         FROM public.stock_balances
         WHERE business_id = $1 AND variant_id = $2 AND location_id = $3`,
        [biz.businessId, biz.variantId, biz.locationId]
      );
      expect(Number(bal.rows[0]!.sellable_qty)).toBe(8);
      expect(Number(bal.rows[0]!.damaged_qty)).toBe(1);
      expect(Number(bal.rows[0]!.total_qty)).toBe(9);
    });
  });

  it('10. confirms the Step 1 sample invoice still totals exactly ₹2,710.00 using DB tax rate', async () => {
    await withRollback(async (client) => {
      const owner = await seedAuthUser(client, 'smp');
      await seedBusinessCore(client, owner, '0012');
      await asUser(client, owner);

      const rateRes = await client.query<{ rate_bps: number }>(
        `SELECT rate_bps FROM public.tax_rates
         WHERE rate_bps = 1800
           AND effective_from <= '2026-12-28'
           AND (effective_to IS NULL OR effective_to >= '2026-12-28')`
      );
      const rateBps = rateRes.rows[0]!.rate_bps;

      const totals = calculateInvoiceTotals(
        FEATURED_SAMPLE_INVOICE.items.map((item) => ({ ...item, taxRateBps: rateBps })),
        false
      );

      expect(totals.taxablePaise).toBe(229700);
      expect(totals.igstPaise).toBe(41346);
      expect(totals.roundOffPaise).toBe(-46);
      expect(totals.grandTotalPaise).toBe(271000);
    });
  });

  it('11. computes TCS of ₹450.00 on ₹1,00,000 sales minus ₹10,000 returns at DB 0.5% rate', async () => {
    await withRollback(async (client) => {
      const owner = await seedAuthUser(client, 'tcs');
      await seedBusinessCore(client, owner, '0013');
      await asUser(client, owner);

      const tcsRes = await client.query<{ rate_bps: number; cgst_bps: number; sgst_bps: number; igst_bps: number }>(
        `SELECT rate_bps, cgst_bps, sgst_bps, igst_bps
         FROM public.tcs_rates
         WHERE effective_from <= '2026-12-28'
           AND (effective_to IS NULL OR effective_to >= '2026-12-28')
         LIMIT 1`
      );
      const tcs = tcsRes.rows[0]!;
      expect(tcs.rate_bps).toBe(50);
      expect(tcs.cgst_bps).toBe(25);
      expect(tcs.sgst_bps).toBe(25);
      expect(tcs.igst_bps).toBe(50);

      const grossSalesPaise = 10_000_000n; // ₹1,00,000.00
      const returnsPaise = 1_000_000n; // ₹10,000.00
      const netTaxablePaise = grossSalesPaise - returnsPaise; // ₹90,000.00
      const tcsPaise = Number((netTaxablePaise * BigInt(tcs.rate_bps)) / 10_000n);
      expect(tcsPaise).toBe(45000); // ₹450.00
    });
  });

  // -------------------------------------------------------------------------
  // Step 3 Part A: extra security checks
  // -------------------------------------------------------------------------

  it('A1. blocks user from generating invoice numbers on another business series', async () => {
    await withRollback(async (client) => {
      const userA = await seedAuthUser(client, 'sera');
      const userB = await seedAuthUser(client, 'serb');
      await seedBusinessCore(client, userA, '0101');
      const bizB = await seedBusinessCore(client, userB, '0102');

      await asUser(client, userA);
      await expect(
        client.query('SELECT public.next_invoice_number($1)', [bizB.seriesId])
      ).rejects.toThrow(/permission/i);
    });
  });

  it('A2. prevents admin from deleting the business or modifying owners', async () => {
    await withRollback(async (client) => {
      const owner = await seedAuthUser(client, 'admown');
      const admin = await seedAuthUser(client, 'adm');
      const biz = await seedBusinessCore(client, owner, '0103');

      await client.query(
        `INSERT INTO public.business_members (business_id, user_id, role, status)
         VALUES ($1, $2, 'admin', 'active')`,
        [biz.businessId, admin]
      );

      await asUser(client, admin);

      // Admin cannot delete the business (0 rows affected)
      const delBiz = await client.query(`DELETE FROM public.businesses WHERE id = $1`, [biz.businessId]);
      expect(delBiz.rowCount).toBe(0);

      // Admin cannot demote or remove the owner
      const demoteOwner = await client.query(
        `UPDATE public.business_members SET role = 'staff' WHERE business_id = $1 AND user_id = $2`,
        [biz.businessId, owner]
      );
      expect(demoteOwner.rowCount).toBe(0);

      const delOwner = await client.query(
        `DELETE FROM public.business_members WHERE business_id = $1 AND user_id = $2`,
        [biz.businessId, owner]
      );
      expect(delOwner.rowCount).toBe(0);

      // Admin cannot promote self or add another owner
      await client.query('SAVEPOINT sp_add_own');
      await expect(
        client.query(
          `INSERT INTO public.business_members (business_id, user_id, role, status)
           VALUES ($1, $2, 'owner', 'active')`,
          [biz.businessId, randomUUID()]
        )
      ).rejects.toThrow();
      await client.query('ROLLBACK TO SAVEPOINT sp_add_own');
    });
  });

  it('A3. allows accountant to read all and add payments/expenses/credit notes, but not edit products or members', async () => {
    await withRollback(async (client) => {
      const owner = await seedAuthUser(client, 'accown');
      const accountant = await seedAuthUser(client, 'acc');
      const biz = await seedBusinessCore(client, owner, '0104');

      await client.query(
        `INSERT INTO public.business_members (business_id, user_id, role, status)
         VALUES ($1, $2, 'accountant', 'active')`,
        [biz.businessId, accountant]
      );
      const catRes = await client.query<{ id: string }>(
        `INSERT INTO public.expense_categories (business_id, name) VALUES ($1, 'Packaging') RETURNING id`,
        [biz.businessId]
      );
      const catId = catRes.rows[0]!.id;

      await asUser(client, accountant);

      // Can read across operational and finance tables
      expect((await client.query('SELECT id FROM public.products WHERE business_id = $1', [biz.businessId])).rowCount).toBe(1);
      expect((await client.query('SELECT id FROM public.settlements WHERE business_id = $1', [biz.businessId])).rowCount).toBe(1);
      expect((await client.query('SELECT id FROM public.bank_accounts WHERE business_id = $1', [biz.businessId])).rowCount).toBe(1);

      // Can add payment
      const pay = await client.query<{ id: string }>(
        `INSERT INTO public.payments (business_id, direction, party_type, payment_date, payment_mode, amount_paise)
         VALUES ($1, 'in', 'customer', '2026-12-28', 'upi', 50000) RETURNING id`,
        [biz.businessId]
      );
      expect(pay.rowCount).toBe(1);

      // Can add expense
      const exp = await client.query<{ id: string }>(
        `INSERT INTO public.expenses (business_id, category_id, expense_date, description, total_paise)
         VALUES ($1, $2, '2026-12-28', 'Bubble wrap roll', 25000) RETURNING id`,
        [biz.businessId, catId]
      );
      expect(exp.rowCount).toBe(1);

      // Can add credit note
      const cn = await client.query<{ id: string }>(
        `INSERT INTO public.credit_notes (
           business_id, invoice_id, source, status, credit_note_number, financial_year, credit_note_date,
           place_of_supply_state_code, taxable_paise, igst_paise, total_paise
         ) VALUES ($1, $2, 'bikribill', 'draft', 'CN/26-27/0001', '26-27', '2026-12-28', '27', 10000, 1800, 11800)
         RETURNING id`,
        [biz.businessId, biz.invoiceId]
      );
      expect(cn.rowCount).toBe(1);

      // Cannot edit products or members
      const updProd = await client.query(`UPDATE public.products SET name = 'Tampered' WHERE id = $1`, [biz.productId]);
      expect(updProd.rowCount).toBe(0);

      const updMem = await client.query(
        `UPDATE public.business_members SET role = 'owner' WHERE business_id = $1 AND user_id = $2`,
        [biz.businessId, accountant]
      );
      expect(updMem.rowCount).toBe(0);

      await client.query('SAVEPOINT sp_acc_prod');
      await expect(
        client.query(`INSERT INTO public.products (business_id, name) VALUES ($1, 'Blocked')`, [biz.businessId])
      ).rejects.toThrow();
      await client.query('ROLLBACK TO SAVEPOINT sp_acc_prod');
    });
  });

  it('A4. isolates marketplace-reports storage folder between businesses and blocks staff', async () => {
    await withRollback(async (client) => {
      const userA = await seedAuthUser(client, 'stga');
      const userB = await seedAuthUser(client, 'stgb');
      const staffA = await seedAuthUser(client, 'stgstf');
      const bizA = await seedBusinessCore(client, userA, '0105');
      const bizB = await seedBusinessCore(client, userB, '0106');

      await client.query(
        `INSERT INTO public.business_members (business_id, user_id, role, status)
         VALUES ($1, $2, 'staff', 'active')`,
        [bizA.businessId, staffA]
      );

      // Seed a file inside Business B's folder as admin
      const bFileName = `${bizB.businessId}/sales-2026-12.csv`;
      await client.query(
        `INSERT INTO storage.objects (bucket_id, name, owner_id)
         VALUES ('marketplace-reports', $1, $2)`,
        [bFileName, userB]
      );

      // User A cannot list/read, upload, or delete in Business B's folder
      await asUser(client, userA);

      const listB = await client.query(
        `SELECT name FROM storage.objects WHERE bucket_id = 'marketplace-reports' AND name = $1`,
        [bFileName]
      );
      expect(listB.rowCount).toBe(0);

      await client.query('SAVEPOINT sp_stg_up');
      await expect(
        client.query(
          `INSERT INTO storage.objects (bucket_id, name, owner_id)
           VALUES ('marketplace-reports', $1, $2)`,
          [`${bizB.businessId}/evil.csv`, userA]
        )
      ).rejects.toThrow();
      await client.query('ROLLBACK TO SAVEPOINT sp_stg_up');

      await client.query('SAVEPOINT sp_stg_del');
      let deleteBlockedOrZero = false;
      try {
        const delB = await client.query(
          `DELETE FROM storage.objects WHERE bucket_id = 'marketplace-reports' AND name = $1`,
          [bFileName]
        );
        deleteBlockedOrZero = (delB.rowCount ?? 0) === 0;
      } catch {
        // Supabase storage.protect_delete() also blocks raw SQL deletes from storage.objects.
        deleteBlockedOrZero = true;
      }
      await client.query('ROLLBACK TO SAVEPOINT sp_stg_del');
      expect(deleteBlockedOrZero).toBe(true);

      // Verify Business B's file is untouched as admin
      await asAdmin(client);
      const stillThere = await client.query(
        `SELECT name FROM storage.objects WHERE bucket_id = 'marketplace-reports' AND name = $1`,
        [bFileName]
      );
      expect(stillThere.rowCount).toBe(1);

      // Staff of Business A cannot access Business A's folder either
      await asAdmin(client);
      const aFileName = `${bizA.businessId}/settlement-2026-12.csv`;
      await client.query(
        `INSERT INTO storage.objects (bucket_id, name, owner_id)
         VALUES ('marketplace-reports', $1, $2)`,
        [aFileName, userA]
      );

      await asUser(client, staffA);
      const staffList = await client.query(
        `SELECT name FROM storage.objects WHERE bucket_id = 'marketplace-reports' AND name = $1`,
        [aFileName]
      );
      expect(staffList.rowCount).toBe(0);

      await client.query('SAVEPOINT sp_stf_up');
      await expect(
        client.query(
          `INSERT INTO storage.objects (bucket_id, name, owner_id)
           VALUES ('marketplace-reports', $1, $2)`,
          [`${bizA.businessId}/staff-blocked.csv`, staffA]
        )
      ).rejects.toThrow();
      await client.query('ROLLBACK TO SAVEPOINT sp_stf_up');
    });
  });

  it('A5. prevents concurrent payment allocations from exceeding payment amount', async () => {
    const setupClient = createClient();
    const c1 = createClient();
    const c2 = createClient();
    let ownerId: string | null = null;
    let businessId: string | null = null;

    await setupClient.connect();
    await c1.connect();
    await c2.connect();

    try {
      ownerId = await seedAuthUser(setupClient, 'payc');
      const biz = await seedBusinessCore(setupClient, ownerId, '0107');
      businessId = biz.businessId;

      const payRes = await setupClient.query<{ id: string }>(
        `INSERT INTO public.payments (business_id, direction, party_type, payment_date, payment_mode, amount_paise)
         VALUES ($1, 'in', 'customer', '2026-12-28', 'upi', 100000) RETURNING id`,
        [biz.businessId]
      );
      const paymentId = payRes.rows[0]!.id;

      // Use a ₹1,500 invoice so 60,000 paise is valid for the invoice, testing the ₹1,000 payment limit.
      const bigInvRes = await setupClient.query<{ id: string }>(
        `INSERT INTO public.invoices (
           business_id, gst_registration_id, customer_id, source, status, invoice_number,
           financial_year, invoice_date, place_of_supply_state_code, total_paise
         ) VALUES ($1, $2, $3, 'bikribill', 'final', 'BB/26-27/0999', '26-27', '2026-12-28', '27', 150000)
         RETURNING id`,
        [biz.businessId, biz.gstRegId, biz.customerId]
      );
      const bigInvoiceId = bigInvRes.rows[0]!.id;

      // Two concurrent allocations of 60,000 each against a 100,000 payment -> only ONE may succeed
      const results = await Promise.allSettled([
        (async () => {
          await c1.query('BEGIN');
          await c1.query(
            `INSERT INTO public.payment_allocations (business_id, payment_id, invoice_id, amount_paise)
             VALUES ($1, $2, $3, 60000)`,
            [biz.businessId, paymentId, bigInvoiceId]
          );
          await c1.query('COMMIT');
        })(),
        (async () => {
          await c2.query('BEGIN');
          await c2.query(
            `INSERT INTO public.payment_allocations (business_id, payment_id, invoice_id, amount_paise)
             VALUES ($1, $2, $3, 60000)`,
            [biz.businessId, paymentId, bigInvoiceId]
          );
          await c2.query('COMMIT');
        })(),
      ]);

      const succeeded = results.filter((r) => r.status === 'fulfilled');
      const failed = results.filter((r) => r.status === 'rejected');
      expect(succeeded).toHaveLength(1);
      expect(failed).toHaveLength(1);

      const sumRes = await setupClient.query<{ total: string }>(
        `SELECT COALESCE(SUM(amount_paise), 0) AS total FROM public.payment_allocations WHERE payment_id = $1`,
        [paymentId]
      );
      expect(Number(sumRes.rows[0]!.total)).toBe(60000);
    } finally {
      await c1.query('ROLLBACK').catch(() => {});
      await c2.query('ROLLBACK').catch(() => {});
      await c1.end().catch(() => {});
      await c2.end().catch(() => {});
      if (businessId) {
        await asAdmin(setupClient);
        await setupClient.query('DELETE FROM public.businesses WHERE id = $1', [businessId]).catch(() => {});
        await setupClient.query('DELETE FROM public.audit_logs WHERE business_id = $1', [businessId]).catch(() => {});
      }
      if (ownerId) {
        await setupClient.query('DELETE FROM auth.users WHERE id = $1', [ownerId]).catch(() => {});
      }
      await setupClient.end().catch(() => {});
    }
  });

  it('A6. prevents editing or deleting stock_movements', async () => {
    await withRollback(async (client) => {
      const owner = await seedAuthUser(client, 'stklock');
      const biz = await seedBusinessCore(client, owner, '0108');

      const mvRes = await client.query<{ id: string }>(
        `INSERT INTO public.stock_movements (business_id, variant_id, location_id, movement_type, condition, quantity)
         VALUES ($1, $2, $3, 'opening', 'sellable', 5) RETURNING id`,
        [biz.businessId, biz.variantId, biz.locationId]
      );
      const mvId = mvRes.rows[0]!.id;

      await client.query('SAVEPOINT sp_mv_upd');
      await expect(
        client.query(`UPDATE public.stock_movements SET quantity = 99 WHERE id = $1`, [mvId])
      ).rejects.toThrow(/cannot be edited or deleted/i);
      await client.query('ROLLBACK TO SAVEPOINT sp_mv_upd');

      await client.query('SAVEPOINT sp_mv_del');
      await expect(
        client.query(`DELETE FROM public.stock_movements WHERE id = $1`, [mvId])
      ).rejects.toThrow(/cannot be edited or deleted/i);
      await client.query('ROLLBACK TO SAVEPOINT sp_mv_del');
    });
  });

  it('A7. maintains separate invoice number series for two GSTINs of one business', async () => {
    await withRollback(async (client) => {
      const owner = await seedAuthUser(client, 'twogst');
      const biz = await seedBusinessCore(client, owner, '0109');

      // Second GSTIN in Maharashtra (27)
      const gst2Res = await client.query<{ id: string }>(
        `INSERT INTO public.gst_registrations (business_id, gstin, legal_name, state_code, city, pincode, is_default)
         VALUES ($1, '27ABCDE1234F1Z5', 'Legal MH', '27', 'Pune', '411001', false) RETURNING id`,
        [biz.businessId]
      );
      const series2Res = await client.query<{ id: string }>(
        `INSERT INTO public.invoice_series (business_id, gst_registration_id, financial_year, prefix, separator, next_number, padding)
         VALUES ($1, $2, '26-27', 'MH', '/', 1, 4) RETURNING id`,
        [biz.businessId, gst2Res.rows[0]!.id]
      );

      await asUser(client, owner);
      const n1 = await client.query<{ num: string }>('SELECT public.next_invoice_number($1) AS num', [biz.seriesId]);
      const n2 = await client.query<{ num: string }>('SELECT public.next_invoice_number($1) AS num', [series2Res.rows[0]!.id]);
      const n3 = await client.query<{ num: string }>('SELECT public.next_invoice_number($1) AS num', [biz.seriesId]);

      expect(n1.rows[0]!.num).toBe('BB/26-27/0001');
      expect(n2.rows[0]!.num).toBe('MH/26-27/0001');
      expect(n3.rows[0]!.num).toBe('BB/26-27/0002');
    });
  });

  // -------------------------------------------------------------------------
  // Step 3: onboarding atomicity, idempotency, settings isolation, prefix lock
  // -------------------------------------------------------------------------

  it('S1. setup_business saves everything in one transaction and rolls back all on failure', async () => {
    await withRollback(async (client) => {
      const user = await seedAuthUser(client, 'obok');
      await asUser(client, user);

      // Failing call (invalid platform code in selling accounts) must save NOTHING
      await client.query('SAVEPOINT sp_ob_fail');
      await expect(
        client.query(
          `SELECT public.setup_business(
             'TEST Atomic Fail', 'TEST Atomic Fail Pvt', '9825011223',
             'Plot 1', '', 'Ahmedabad', '24', '380001',
             false, '', 'ENROL-1',
             '[{"platform_code":"invalid_plat","account_name":"Bad"}]'::jsonb,
             'AF', 'idem-fail-1'
           )`
        )
      ).rejects.toThrow(/invalid platform/i);
      await client.query('ROLLBACK TO SAVEPOINT sp_ob_fail');

      expect((await client.query('SELECT id FROM public.businesses')).rowCount).toBe(0);

      // Valid call saves business, owner, GST reg, 2 selling accounts, 1 stock location, 1 invoice series
      const res = await client.query<{ id: string }>(
        `SELECT public.setup_business(
           'TEST Kaveri Setup', 'TEST Kaveri Legal', '9825011223',
           'Plot 14', '', 'Ahmedabad', '24', '380001',
           false, '', 'ENROL-99',
           '[{"platform_code":"amazon","account_name":"AMZ Main"},{"platform_code":"direct","account_name":"Direct Sales"}]'::jsonb,
           'KV', 'idem-ok-1'
         ) AS id`
      );
      const businessId = res.rows[0]!.id;

      // Repeating same idempotency_key returns the SAME business ID (double-click safe)
      const dupRes = await client.query<{ id: string }>(
        `SELECT public.setup_business(
           'TEST Kaveri Setup', 'TEST Kaveri Legal', '9825011223',
           'Plot 14', '', 'Ahmedabad', '24', '380001',
           false, '', 'ENROL-99',
           '[{"platform_code":"amazon","account_name":"AMZ Main"},{"platform_code":"direct","account_name":"Direct Sales"}]'::jsonb,
           'KV', 'idem-ok-1'
         ) AS id`
      );
      expect(dupRes.rows[0]!.id).toBe(businessId);

      expect((await client.query('SELECT id FROM public.business_members WHERE business_id = $1 AND role = $2', [businessId, 'owner'])).rowCount).toBe(1);
      expect((await client.query('SELECT id FROM public.gst_registrations WHERE business_id = $1', [businessId])).rowCount).toBe(1);
      expect((await client.query('SELECT id FROM public.selling_accounts WHERE business_id = $1', [businessId])).rowCount).toBe(2);
      expect((await client.query('SELECT id FROM public.stock_locations WHERE business_id = $1', [businessId])).rowCount).toBe(1);
      expect((await client.query('SELECT id FROM public.invoice_series WHERE business_id = $1', [businessId])).rowCount).toBe(1);
    });
  });

  it('S2. prevents User B from editing User A settings and locks invoice prefix after invoices exist', async () => {
    await withRollback(async (client) => {
      const userA = await seedAuthUser(client, 'seta');
      const userB = await seedAuthUser(client, 'setb');
      const bizA = await seedBusinessCore(client, userA, '0201');
      await seedBusinessCore(client, userB, '0202');

      // User B cannot update User A's business, GST reg, selling account, or series
      await asUser(client, userB);
      expect((await client.query(`UPDATE public.businesses SET name = 'Hacked' WHERE id = $1`, [bizA.businessId])).rowCount).toBe(0);
      expect((await client.query(`UPDATE public.gst_registrations SET legal_name = 'Hacked' WHERE id = $1`, [bizA.gstRegId])).rowCount).toBe(0);
      expect((await client.query(`UPDATE public.selling_accounts SET account_name = 'Hacked' WHERE id = $1`, [bizA.accountId])).rowCount).toBe(0);
      expect((await client.query(`UPDATE public.invoice_series SET prefix = 'ZZ' WHERE id = $1`, [bizA.seriesId])).rowCount).toBe(0);

      // Owner A cannot change prefix of a series that already has an invoice
      await asUser(client, userA);
      await expect(
        client.query(`UPDATE public.invoice_series SET prefix = 'ZZ' WHERE id = $1`, [bizA.seriesId])
      ).rejects.toThrow(/cannot be changed after invoices/i);
    });
  });
});
