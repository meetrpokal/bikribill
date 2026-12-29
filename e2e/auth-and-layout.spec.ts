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
const USER_A_EMAIL = ENV.TEST_USER_A_EMAIL || process.env.TEST_USER_A_EMAIL || '';
const USER_A_PASSWORD = ENV.TEST_USER_A_PASSWORD || process.env.TEST_USER_A_PASSWORD || '';
const USER_B_EMAIL = ENV.TEST_USER_B_EMAIL || process.env.TEST_USER_B_EMAIL || '';
const USER_B_PASSWORD = ENV.TEST_USER_B_PASSWORD || process.env.TEST_USER_B_PASSWORD || '';
const HAS_TEST_USERS = Boolean(USER_A_EMAIL && USER_A_PASSWORD && USER_B_EMAIL && USER_B_PASSWORD);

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

test.describe('Public routes, auth redirect, and responsive checks', () => {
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
});

test.describe('Authenticated E2E flows (requires TEST_USER_* in .env.local)', () => {
  test.skip(!HAS_TEST_USERS, 'Set TEST_USER_A_EMAIL, TEST_USER_A_PASSWORD, TEST_USER_B_EMAIL, TEST_USER_B_PASSWORD in .env.local');

  test('1c & 3 & 5 & 6 & 7b. login return, onboarding, settings persist, logout & Back safety, responsive checks', async ({ page }) => {
    await page.goto('/app');
    await expect(page).toHaveURL(/\/login\?next=%2Fapp/);

    await page.getByLabel(/email address/i).fill(USER_A_EMAIL);
    await page.getByLabel(/^password$/i).fill(USER_A_PASSWORD);
    await page.getByRole('button', { name: /log in/i }).click();
    await page.waitForURL(/\/(app|onboarding)/);

    if (page.url().includes('/onboarding')) {
      for (const vp of VIEWPORTS) {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await assertNoHorizontalOverflow(page, `/onboarding @ ${vp.name}`);
      }
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.getByLabel(/business name/i).fill('TEST E2E Kitchenware');
      await page.getByRole('button', { name: /continue/i }).click();
      await page.getByRole('button', { name: /i do not have a gstin/i }).click();
      await page.getByRole('button', { name: /continue/i }).click();
      await page.getByRole('button', { name: /complete setup/i }).click();
      await page.waitForURL(/\/app/);
    }

    await expect(page.locator('header')).toContainText(/TEST/i);

    // Check responsive widths on authenticated pages
    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      for (const route of ['/app', '/app/invoices', '/app/settings']) {
        await page.goto(route);
        await page.waitForLoadState('networkidle');
        await assertNoHorizontalOverflow(page, `${route} @ ${vp.name}`);
      }
    }

    // Settings persistence after refresh
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/app/settings');
    const phoneInput = page.locator('#st-biz-phone');
    await phoneInput.fill('+91 98250 99999');
    await page.getByRole('button', { name: /save business details/i }).click();
    await expect(page.getByRole('status')).toContainText(/saved/i);
    await page.reload();
    await expect(page.locator('#st-biz-phone')).toHaveValue('+91 98250 99999');

    // Logout & Back button safety
    await page.getByRole('button', { name: /open profile menu/i }).click();
    await page.getByRole('button', { name: /log out/i }).click();
    await expect(page).toHaveURL(/\/login/);
    await page.goBack();
    await expect(page).toHaveURL(/\/login/);
  });

  test('4. User B cannot see User A business even with a forged business cookie', async ({ page }) => {
    await page.context().addCookies([
      {
        name: 'bikribill_business_id',
        value: '00000000-0000-0000-0000-000000000099',
        domain: '127.0.0.1',
        path: '/',
      },
    ]);
    await page.goto('/login');
    await page.getByLabel(/email address/i).fill(USER_B_EMAIL);
    await page.getByLabel(/^password$/i).fill(USER_B_PASSWORD);
    await page.getByRole('button', { name: /log in/i }).click();
    await page.waitForURL(/\/(app|onboarding)/);
    await expect(page.locator('header')).not.toContainText('TEST E2E Kitchenware');
  });
});
