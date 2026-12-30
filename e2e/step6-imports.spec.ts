import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';

function loadEnvLocal(): Record<string, string> {
  const envPath = path.resolve(process.cwd(), '.env.local');
  const map: Record<string, string> = {};
  if (!fs.existsSync(envPath)) return map;
  const raw = fs.readFileSync(envPath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && m[1]) map[m[1]] = (m[2] ?? '').trim();
  }
  return map;
}

const ENV = loadEnvLocal();
const USER_A_EMAIL = ENV.TEST_USER_A_EMAIL || process.env.TEST_USER_A_EMAIL || '';
const USER_A_PASSWORD = ENV.TEST_USER_A_PASSWORD || process.env.TEST_USER_A_PASSWORD || '';

test('Step 6: Meesho marketplace import pages, wizard upload/preview/import/reverse & 360px responsive layout', async ({ page }) => {
  const tag = Date.now().toString(36).toUpperCase().slice(-5);

  await page.goto('/login');
  await page.getByLabel(/email address/i).fill(USER_A_EMAIL);
  await page.getByLabel(/^password$/i).fill(USER_A_PASSWORD);
  await page.getByRole('button', { name: /log in/i }).click();
  await expect(page.locator('header p').first()).toBeVisible({ timeout: 25_000 });

  // Sidebar includes Imports link
  await expect(page.locator('nav[aria-label="Dashboard navigation"] a[href="/app/imports"]')).toBeVisible();

  // Check all 4 import routes at 360px mobile width
  await page.setViewportSize({ width: 360, height: 800 });
  for (const route of ['/app/imports', '/app/imports/upload', '/app/imports/history', '/app/imports/reconciliation']) {
    await page.goto(route);
    await page.waitForLoadState('networkidle');
    const m = await page.evaluate(() => ({
      sw: document.documentElement.scrollWidth,
      cw: document.documentElement.clientWidth,
    }));
    expect(m.sw, `${route} overflowed at 360px (${m.sw} > ${m.cw})`).toBeLessThanOrEqual(m.cw);
  }

  // Test settlement import upload -> mapping -> preview -> atomic import -> history -> reverse (desktop)
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/app/imports/upload');
  const hasMeesho = (await page.locator('#imp-acct').count()) > 0;
  if (!hasMeesho) {
    // User A may not have a Meesho selling account yet — confirm helpful prompt is shown cleanly.
    await expect(page.getByText(/add a meesho selling account/i)).toBeVisible();
    return;
  }

  const csvContent = [
    'settlement_id,order_id,sub_order_id,settlement_date,gross_amount,platform_fee,shipping_fee,other_fee,tds_amount,tcs_amount,refund_adjustment,net_payout,payout_reference',
    `SET-E2E-${tag},MSH-E2E-${tag},MSH-E2E-${tag}-1,2026-12-13,549.0,40.0,30.0,5.0,1.0,3.0,549.0,-79.0,UTR-E2E-${tag}`,
  ].join('\n');

  await page.locator('#imp-file').setInputFiles({
    name: `msh-e2e-${tag}.csv`,
    mimeType: 'text/csv',
    buffer: Buffer.from(csvContent, 'utf8'),
  });
  await page.getByRole('button', { name: /parse & map columns/i }).click();
  await expect(page.getByText(/step 2: confirm column mapping/i)).toBeVisible({ timeout: 20_000 });

  await page.getByRole('button', { name: /preview & validate/i }).click();
  await expect(page.getByText(/-₹79\.00/)).toBeVisible({ timeout: 20_000 });

  await page.getByRole('button', { name: /confirm & run atomic import/i }).click();
  await expect(page.getByRole('status')).toContainText(/import finished/i, { timeout: 20_000 });

  // Verify Reconciliation shows negative payout
  await page.goto('/app/imports/reconciliation');
  await expect(page.locator('tr', { hasText: `SET-E2E-${tag}` }).first()).toContainText('-₹79.00');

  // Reverse the E2E batch in History so the test leaves clean state
  await page.goto('/app/imports/history');
  await page.locator('tr', { hasText: `msh-e2e-${tag}.csv` }).first().getByRole('button', { name: /reverse/i }).click();
  await page.locator('#rev-reason').fill('E2E cleanup');
  await page.getByRole('button', { name: /confirm reversal/i }).click();
  await expect(page.getByRole('status')).toContainText(/reversed/i, { timeout: 20_000 });
});
