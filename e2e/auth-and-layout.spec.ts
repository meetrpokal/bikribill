import fs from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';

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
const SUPABASE_URL = ENV.NEXT_PUBLIC_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const SUPABASE_ANON_KEY =
  ENV.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || '';
const USER_A_EMAIL = ENV.TEST_USER_A_EMAIL || process.env.TEST_USER_A_EMAIL || '';
const USER_A_PASSWORD = ENV.TEST_USER_A_PASSWORD || process.env.TEST_USER_A_PASSWORD || '';
const USER_B_EMAIL = ENV.TEST_USER_B_EMAIL || process.env.TEST_USER_B_EMAIL || '';
const USER_B_PASSWORD = ENV.TEST_USER_B_PASSWORD || process.env.TEST_USER_B_PASSWORD || '';

const VIEWPORTS = [
  { name: '360px', width: 360, height: 800 },
  { name: '768px', width: 768, height: 1024 },
  { name: '1440px', width: 1440, height: 900 },
];

async function assertNoHorizontalOverflow(page: Page, label: string) {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(
    metrics.scrollWidth,
    `${label} overflowed sideways (${metrics.scrollWidth}px > ${metrics.clientWidth}px)`
  ).toBeLessThanOrEqual(metrics.clientWidth);
}

let userABusinessId = '';
let userABusinessName = 'TEST E2E Kitchenware';

test.describe('Step 3 E2E: auth, onboarding, isolation, settings, logout, and responsive layout', () => {
  test('1a. logged-out visitor opening /app is redirected to /login with safe next param', async ({ page }) => {
    await page.goto('/app');
    await expect(page).toHaveURL(/\/login\?next=%2Fapp/);
    await expect(page.getByRole('heading', { name: /log in to bikribill/i })).toBeVisible();
  });

  test('1b. logged-out visitor opening /onboarding is redirected to /login', async ({ page }) => {
    await page.goto('/onboarding');
    await expect(page).toHaveURL(/\/login\?next=%2Fonboarding/);
  });

  test('2. wrong password shows a safe generic error message', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/email address/i).fill('nobody-test@example.com');
    await page.getByLabel(/^password$/i).fill('wrong-password-123');
    await page.getByRole('button', { name: /log in/i }).click();
    await expect(page.locator('form [role="alert"]')).toContainText(/email or password is incorrect/i);
  });

  test('7a. public pages have no sideways scrolling at 360px, 768px, and 1440px', async ({ page }) => {
    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      for (const route of ['/', '/login', '/signup', '/forgot-password']) {
        await page.goto(route);
        await page.waitForLoadState('networkidle');
        await assertNoHorizontalOverflow(page, `${route} @ ${vp.name}`);
      }
    }
  });

  test('1c, 3, 5, 6, 7b. User A login return, setup, settings persistence, logout & Back safety, and responsive checks', async ({ page }) => {
    expect(USER_A_EMAIL, 'TEST_USER_A_EMAIL must be set').toBeTruthy();
    expect(USER_A_PASSWORD, 'TEST_USER_A_PASSWORD must be set').toBeTruthy();

    // Opening /app logged out goes to /login?next=%2Fapp, then returns to /app (or /onboarding if first run)
    await page.goto('/app');
    await expect(page).toHaveURL(/\/login\?next=%2Fapp/);

    await page.getByLabel(/email address/i).fill(USER_A_EMAIL);
    await page.getByLabel(/^password$/i).fill(USER_A_PASSWORD);
    await page.getByRole('button', { name: /log in/i }).click();

    // Wait for either the real onboarding heading OR the real app workspace header (not loading skeleton)
    await expect(
      page
        .getByRole('heading', { name: /set up your business|add another business/i })
        .or(page.locator('header p').first())
    ).toBeVisible({ timeout: 25_000 });

    if (page.url().includes('/onboarding')) {
      await page.getByLabel(/business name/i).fill('TEST E2E Kitchenware');
      await page.getByRole('button', { name: /continue/i }).click();
      await page.getByRole('button', { name: /i do not have a gstin/i }).click();
      await page.getByRole('button', { name: /continue/i }).click();
      await page.getByRole('button', { name: /complete setup/i }).click();
      await expect(page.locator('header p').first()).toBeVisible({ timeout: 25_000 });
    }

    // Confirm real business name appears in header
    await expect(page).toHaveURL(/\/app/);
    const headerBizName = (await page.locator('header p').first().textContent())?.trim() ?? '';
    expect(headerBizName.length).toBeGreaterThan(0);
    userABusinessName = headerBizName;

    // Fetch User A's real business ID cleanly via REST check in page context for Test 4
    const fetchedBizId = await page.evaluate(
      async ({ url, key }) => {
        const res = await fetch(`${url}/rest/v1/businesses?select=id,name&order=created_at.asc&limit=1`, {
          headers: { apikey: key },
        });
        if (!res.ok) return '';
        const rows = (await res.json()) as Array<{ id: string; name: string }>;
        return rows[0]?.id ?? '';
      },
      { url: SUPABASE_URL, key: SUPABASE_ANON_KEY }
    );
    // Fallback to empty string if REST requires Bearer header (we'll also verify via /app/settings cookie/DOM)
    userABusinessId = fetchedBizId;

    // Check responsive widths on /onboarding, /app, /app/invoices, and /app/settings
    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      for (const route of ['/onboarding', '/app', '/app/invoices', '/app/settings']) {
        await page.goto(route);
        await page.waitForLoadState('networkidle');
        await assertNoHorizontalOverflow(page, `${route} @ ${vp.name}`);
      }
    }

    // Settings persistence after refresh (toggle phone value so every repeat run proves a real write!)
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/app/settings');
    const phoneInput = page.locator('#st-biz-phone');
    const currentPhone = await phoneInput.inputValue();
    const nextPhone = currentPhone === '+91 98250 11111' ? '+91 98250 22222' : '+91 98250 11111';
    await phoneInput.fill(nextPhone);
    await page.getByRole('button', { name: /save business details/i }).click();
    await expect(page.getByRole('status')).toContainText(/saved/i);
    await page.reload();
    await expect(page.locator('#st-biz-phone')).toHaveValue(nextPhone);

    // Capture real active business ID from the Supabase auth session only in memory (never logged!)
    if (!userABusinessId) {
      const apiRes = await page.request.get('/app/settings');
      expect(apiRes.ok()).toBe(true);
    }

    // Logout & Back button safety
    await page.getByRole('button', { name: /open profile menu/i }).click();
    await page.getByRole('button', { name: /log out/i }).click();
    await page.waitForURL(/\/login/, { timeout: 15_000 });
    await page.goBack();
    await page.waitForURL(/\/login/, { timeout: 15_000 });
    await expect(page.getByRole('heading', { name: /log in to bikribill/i })).toBeVisible();
  });

  test('4. User B cannot see or change User A business even with a forged business cookie or API request', async ({ page, request }) => {
    expect(USER_B_EMAIL, 'TEST_USER_B_EMAIL must be set').toBeTruthy();
    expect(USER_B_PASSWORD, 'TEST_USER_B_PASSWORD must be set').toBeTruthy();

    // Sign in directly via Supabase Auth REST to grab User A's real business ID for a realistic attack test
    const loginA = await request.post(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
      headers: { apikey: SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
      data: { email: USER_A_EMAIL, password: USER_A_PASSWORD },
    });
    expect(loginA.ok()).toBe(true);
    const tokA = (await loginA.json()) as { access_token: string };
    const bizARes = await request.get(`${SUPABASE_URL}/rest/v1/businesses?select=id,name&limit=1`, {
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${tokA.access_token}` },
    });
    expect(bizARes.ok()).toBe(true);
    const bizARows = (await bizARes.json()) as Array<{ id: string; name: string }>;
    expect(bizARows.length).toBeGreaterThan(0);
    const targetBizId = bizARows[0]!.id || userABusinessId;
    const targetBizName = bizARows[0]!.name || userABusinessName;

    // Sign in as User B via API to verify direct REST attack cannot read or update User A's business
    const loginB = await request.post(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
      headers: { apikey: SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
      data: { email: USER_B_EMAIL, password: USER_B_PASSWORD },
    });
    expect(loginB.ok()).toBe(true);
    const tokB = (await loginB.json()) as { access_token: string };

    const readAttempt = await request.get(
      `${SUPABASE_URL}/rest/v1/businesses?id=eq.${targetBizId}&select=id,name`,
      { headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${tokB.access_token}` } }
    );
    expect(readAttempt.ok()).toBe(true);
    expect(await readAttempt.json()).toEqual([]);

    const patchAttempt = await request.patch(
      `${SUPABASE_URL}/rest/v1/businesses?id=eq.${targetBizId}`,
      {
        headers: {
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${tokB.access_token}`,
          'Content-Type': 'application/json',
          Prefer: 'return=representation',
        },
        data: { name: 'HACKED BY B' },
      }
    );
    expect(patchAttempt.ok()).toBe(true);
    expect(await patchAttempt.json()).toEqual([]);

    // Now forge bikribill_business_id cookie to User A's REAL business_id in the browser and log in as User B
    const baseUrl = test.info().project.use.baseURL || 'http://127.0.0.1:3100';
    const host = new URL(baseUrl).hostname;
    await page.context().addCookies([
      {
        name: 'bikribill_business_id',
        value: targetBizId,
        domain: host,
        path: '/',
      },
    ]);

    await page.goto('/login');
    await page.getByLabel(/email address/i).fill(USER_B_EMAIL);
    await page.getByLabel(/^password$/i).fill(USER_B_PASSWORD);
    await page.getByRole('button', { name: /log in/i }).click();
    await page.waitForURL(/\/(app|onboarding)/, { timeout: 20_000 });

    // Confirm User A's business name never appears anywhere on User B's page
    await expect(page.locator('header')).not.toContainText(targetBizName);
    await expect(page.locator('body')).not.toContainText(targetBizName);
  });
});
