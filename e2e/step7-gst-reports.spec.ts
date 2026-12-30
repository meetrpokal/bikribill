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

const GST_ROUTES = [
  '/app/gst-reports',
  '/app/gst-reports/gstr-1',
  '/app/gst-reports/gstr-3b',
  '/app/gst-reports/b2b-b2c',
  '/app/gst-reports/notes',
  '/app/gst-reports/hsn',
  '/app/gst-reports/tax-summary',
  '/app/gst-reports/reconciliation',
  '/app/gst-reports/validation',
];

test('Step 7: GST Reports sidebar link, all 9 routes, working-report disclaimer & 360px layout', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel(/email address/i).fill(USER_A_EMAIL);
  await page.getByLabel(/^password$/i).fill(USER_A_PASSWORD);
  await page.getByRole('button', { name: /log in/i }).click();
  await expect(page.locator('header p').first()).toBeVisible({ timeout: 25_000 });

  // Sidebar includes GST Reports link
  await expect(page.locator('nav[aria-label="Dashboard navigation"] a[href="/app/gst-reports"]')).toBeVisible();

  // Check all 9 GST report routes render cleanly with working-report disclaimer & no 360px overflow
  await page.setViewportSize({ width: 360, height: 800 });
  for (const route of GST_ROUTES) {
    await page.goto(route);
    await page.waitForLoadState('networkidle');
    await expect(page.getByText(/working \/ preparation report only/i)).toBeVisible({ timeout: 15_000 });
    const m = await page.evaluate(() => ({
      sw: document.documentElement.scrollWidth,
      cw: document.documentElement.clientWidth,
    }));
    expect(m.sw, `${route} overflowed at 360px (${m.sw} > ${m.cw})`).toBeLessThanOrEqual(m.cw);
  }
});
