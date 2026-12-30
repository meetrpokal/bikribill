import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { Client } from 'pg';
import { describe, expect, it } from 'vitest';
import { sanitizeLogMeta } from '@/lib/logger';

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
    [id, `${label}-${id.slice(0, 8)}@step8.test`]
  );
  return id;
}

describe('Step 8: PII-safe logger and data_requests RLS', () => {
  it('redacts emails, phones, GSTINs, DB URLs, bearer tokens, and sensitive keys', () => {
    const clean = sanitizeLogMeta({
      email: 'alice@example.com',
      phone: '9876543210',
      gstin: '24AABCK1234F1Z5',
      password: 'super-secret-password',
      err: new Error('Failed connecting postgresql://user:pass@host/db for bob@example.com 24AABCK1234F1Z5 Bearer abc.def.ghi'),
      businessId: 'biz-123',
      ok: false,
    });
    expect(clean.email).toBe('[redacted]');
    expect(clean.phone).toBe('[redacted]');
    expect(clean.gstin).toBe('[redacted]');
    expect(clean.password).toBe('[redacted]');
    expect(clean.businessId).toBe('biz-123');
    const errObj = clean.err as { message: string };
    expect(errObj.message).not.toContain('pass@host');
    expect(errObj.message).not.toContain('bob@example.com');
    expect(errObj.message).not.toContain('24AABCK1234F1Z5');
    expect(errObj.message).not.toContain('abc.def.ghi');
    expect(errObj.message).toContain('[redacted-db-url]');
  });

  it.skipIf(!DB_URL)('enforces owner-only insert and multi-tenant isolation on public.data_requests', { timeout: 30000 }, async () => {
    const client = createClient();
    await client.connect();
    try {
      await client.query('BEGIN');
      const ownerA = await seedAuthUser(client, 's8a');
      const ownerB = await seedAuthUser(client, 's8b');
      const staffA = await seedAuthUser(client, 's8s');
      const bizA = (await client.query<{ id: string }>(
        `INSERT INTO public.businesses (name, default_state_code, created_by) VALUES ('TEST S8 A', '24', $1) RETURNING id`,
        [ownerA]
      )).rows[0]!.id;
      await client.query(
        `INSERT INTO public.business_members (business_id, user_id, role, status) VALUES ($1, $2, 'owner', 'active'), ($1, $3, 'staff', 'active')`,
        [bizA, ownerA, staffA]
      );

      // Owner A can create export and deletion requests
      await asUser(client, ownerA);
      expect((await client.query(
        `INSERT INTO public.data_requests (business_id, requested_by, request_type, status, confirmed_retention_notice) VALUES ($1, $2, 'data_export', 'completed', true)`,
        [bizA, ownerA]
      )).rowCount).toBe(1);
      expect((await client.query(
        `INSERT INTO public.data_requests (business_id, requested_by, request_type, status, reason, confirmed_retention_notice) VALUES ($1, $2, 'account_deletion', 'pending', 'Closing shop', true)`,
        [bizA, ownerA]
      )).rowCount).toBe(1);

      // Staff cannot view or insert data_requests
      await client.query('RESET ROLE');
      await asUser(client, staffA);
      expect((await client.query(`SELECT id FROM public.data_requests WHERE business_id = $1`, [bizA])).rowCount).toBe(0);
      await client.query('SAVEPOINT sp_stf_dr');
      await expect(client.query(
        `INSERT INTO public.data_requests (business_id, requested_by, request_type, status) VALUES ($1, $2, 'account_deletion', 'pending')`,
        [bizA, staffA]
      )).rejects.toThrow(/row-level security/i);
      await client.query('ROLLBACK TO SAVEPOINT sp_stf_dr');

      // User B cannot view User A data_requests
      await client.query('RESET ROLE');
      await asUser(client, ownerB);
      expect((await client.query(`SELECT id FROM public.data_requests WHERE business_id = $1`, [bizA])).rowCount).toBe(0);
    } finally {
      await client.query('ROLLBACK').catch(() => {});
      await client.end().catch(() => {});
    }
  });
});
