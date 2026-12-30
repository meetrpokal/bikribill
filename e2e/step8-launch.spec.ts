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

const LEGAL_ROUTES = ['/privacy', '/terms', '/contact', '/data-export', '/account-deletion'];

test('Step 8: legal pages, security headers, data export/deletion settings & 360px layout', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });

  for (const route of LEGAL_ROUTES) {
    const resp = await page.goto(route);
    expect(resp?.status(), `${route} status`).toBe(200);
    const headers = resp?.headers() ?? {};
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['x-frame-options']).toBe('DENY');
    expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
    const m = await page.evaluate(() => ({
      sw: document.documentElement.scrollWidth,
      cw: document.documentElement.clientWidth,
    }));
    expect(m.sw, `${route} overflowed at 360px (${m.sw} > ${m.cw})`).toBeLessThanOrEqual(m.cw);
  }

  // Logged-in check on /app/settings/data
  await page.goto('/login');
  await page.getByLabel(/email address/i).fill(USER_A_EMAIL);
  await page.getByLabel(/^password$/i).fill(USER_A_PASSWORD);
  await page.getByRole('button', { name: /log in/i }).click();
  await expect(page.locator('header p').first()).toBeVisible({ timeout: 25_000 });

  const dataResp = await page.goto('/app/settings/data');
  expect(dataResp?.status()).toBe(200);
  expect(dataResp?.headers()['cache-control'] ?? '').toContain('no-store');
  await expect(page.getByText(/export business data/i)).toBeVisible();
  await expect(page.getByText(/request account deletion/i)).toBeVisible();
  const dm = await page.evaluate(() => ({
    sw: document.documentElement.scrollWidth,
    cw: document.documentElement.clientWidth,
  }));
  expect(dm.sw, `/app/settings/data overflowed at 360px (${dm.sw} > ${dm.cw})`).toBeLessThanOrEqual(dm.cw);
});
