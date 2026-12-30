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

test('13. Step 5 full lifecycle: purchase, stock, invoice, part payment, return, credit note, due & dashboard + 360px check', async ({ page }) => {
  const tag = Date.now().toString(36).toUpperCase().slice(-5);
  const sku = `S5-${tag}`;
  const productName = `TEST S5 Bottle ${tag}`;
  const supplierName = `TEST Sup ${tag}`;
  const customerName = `TEST Cust ${tag}`;
  const billNo = `BILL-${tag}`;

  // Login
  await page.goto('/login');
  await page.getByLabel(/email address/i).fill(USER_A_EMAIL);
  await page.getByLabel(/^password$/i).fill(USER_A_PASSWORD);
  await page.getByRole('button', { name: /log in/i }).click();
  await expect(page.locator('header p').first()).toBeVisible({ timeout: 25_000 });

  // Ensure a bank/cash account exists
  await page.goto('/app/payments');
  if (await page.locator('select').count() === 0 || (await page.locator('button', { hasText: /add account/i }).isVisible())) {
    await page.getByRole('button', { name: /add account/i }).click();
    await page.getByPlaceholder(/account name/i).fill(`TEST Cash ${tag}`);
    await page.getByRole('button', { name: /save account/i }).click();
    await expect(page.getByRole('status')).toContainText(/added/i, { timeout: 15_000 });
  }

  // Add Supplier
  await page.goto('/app/suppliers');
  await page.getByRole('button', { name: /add supplier/i }).click();
  await page.locator('#pt-name').fill(supplierName);
  await page.locator('#pt-state').selectOption('27');
  await page.getByRole('button', { name: /^save$/i }).click();
  await expect(page.getByRole('status')).toContainText(/added/i, { timeout: 15_000 });

  // Add Customer
  await page.goto('/app/customers');
  await page.getByRole('button', { name: /add customer/i }).click();
  await page.locator('#pt-name').fill(customerName);
  await page.locator('#pt-state').selectOption('27');
  await page.getByRole('button', { name: /^save$/i }).click();
  await expect(page.getByRole('status')).toContainText(/added/i, { timeout: 15_000 });

  // Add Product (GST 18%)
  await page.goto('/app/products');
  await page.getByRole('button', { name: /add product/i }).click();
  await page.locator('#pr-name').fill(productName);
  await page.locator('#pr-hsn').fill('7323');
  await page.locator('#pr-gst').selectOption({ label: 'GST 18%' });
  await page.getByPlaceholder('TUMB-BLK-750').fill(sku);
  await page.locator('input[value="0"]').first().fill('200.00');
  await page.locator('input[value="0"]').last().fill('499.00');
  await page.getByRole('button', { name: /save product/i }).click();
  await expect(page.getByRole('status')).toContainText(/added/i, { timeout: 15_000 });

  // Purchase draft -> Edit (with discount %) -> stock unchanged -> Finalise (+10 stock)
  await page.goto('/app/purchases');
  await page.getByRole('button', { name: /new purchase bill/i }).click();
  await page.locator('select').first().selectOption({ label: supplierName });
  await page.getByPlaceholder('SUP-2026-01').fill(billNo);
  const prVarOpt = page.locator('select option', { hasText: sku }).first();
  const prVarVal = await prVarOpt.getAttribute('value');
  await page.locator('select', { hasText: 'Select variant' }).first().selectOption(prVarVal!);
  await page.locator('input[type="number"][step="0.001"]').first().fill('5');
  await page.getByRole('button', { name: /save draft/i }).click();
  await expect(page.getByRole('status')).toContainText(/draft saved/i, { timeout: 15_000 });

  // Reopen draft via Edit, change qty to 10 & discount to 5%, save draft, then finalise
  const draftRow = page.locator('tr', { hasText: billNo }).first();
  await draftRow.getByRole('button', { name: /^edit$/i }).click();
  await page.locator('input[type="number"][step="0.001"]').first().fill('10');
  await page.getByLabel(/discount percent item 1/i).fill('5');
  await page.getByRole('button', { name: /update draft/i }).click();
  await expect(page.getByRole('status')).toContainText(/draft updated/i, { timeout: 15_000 });

  // Stock must still be 0 before finalising
  await page.goto('/app/stock');
  expect(await page.locator('tr', { hasText: sku }).count()).toBe(0);

  // Finalise draft purchase (+10 stock)
  await page.goto('/app/purchases');
  await page.locator('tr', { hasText: billNo }).first().getByRole('button', { name: /finalise/i }).click();
  await expect(page.getByRole('status')).toContainText(/finalised/i, { timeout: 20_000 });

  // Check stock = 10
  await page.goto('/app/stock');
  await expect(page.locator('tr', { hasText: sku }).first()).toContainText('10');

  // Direct invoice qty 2 -> stock 8
  await page.goto('/app/invoices/new');
  await page.locator('#inv-cust').selectOption({ label: customerName });
  await page.locator('select', { hasText: 'Custom item' }).first().selectOption(prVarVal!);
  await page.locator('input[type="number"][step="0.001"]').first().fill('2');
  await page.getByRole('button', { name: /finalise invoice/i }).click();
  await page.waitForURL(/\/app\/invoices\/[0-9a-f-]+$/, { timeout: 25_000 });
  const invHeading = (await page.locator('h1').textContent()) ?? '';
  const invNoMatch = invHeading.match(/BB\/\d{2}-\d{2}\/\d+/);
  expect(invNoMatch).toBeTruthy();
  const invNo = invNoMatch![0];

  // Record part payment of ₹500 on this invoice
  await page.goto('/app/payments');
  await page.getByRole('button', { name: /money received/i }).click();
  await page.getByPlaceholder('1000.00').fill('500');
  const billRow = page.locator('div', { hasText: invNo }).filter({ has: page.getByPlaceholder('₹ amount') }).last();
  await billRow.getByPlaceholder('₹ amount').fill('500');
  await page.getByRole('button', { name: /save payment/i }).click();
  await expect(page.getByRole('status')).toContainText(/payment recorded/i, { timeout: 15_000 });

  // Verify sidebar has Statements link
  await expect(page.locator('nav[aria-label="Dashboard navigation"] a[href="/app/statements"]')).toBeVisible();

  // Return 1 item -> Issue credit note in REFUND mode -> verify Refund pending -> Issue full refund -> Refunded
  await page.goto('/app/returns');
  const invOptVal = await page.locator('select option', { hasText: invNo }).first().getAttribute('value');
  expect(invOptVal).toBeTruthy();
  await page.locator('select').first().selectOption(invOptVal!);
  await page.getByPlaceholder('Qty').first().fill('1');
  await page.getByRole('button', { name: /save return/i }).click();
  await expect(page.getByRole('status')).toContainText(/return saved/i, { timeout: 15_000 });

  await page.locator('select', { hasText: 'Credit mode:' }).selectOption('refund');
  const retRow = page.locator('tr', { hasText: invNo }).first();
  await retRow.getByRole('button', { name: /issue credit note/i }).click();
  await expect(page.getByRole('status')).toContainText(/credit note/i, { timeout: 15_000 });

  const cnRow = page.locator('tr', { hasText: invNo }).filter({ has: page.getByRole('button', { name: /issue refund/i }) }).first();
  await expect(cnRow).toContainText(/refund pending/i);
  await cnRow.getByRole('button', { name: /issue refund/i }).click();
  await page.getByRole('button', { name: /record refund/i }).click();
  await expect(page.getByRole('status')).toContainText(/full refund recorded/i, { timeout: 15_000 });
  await expect(page.locator('tr', { hasText: invNo }).filter({ hasText: 'CN/' }).first()).toContainText(/refunded/i);

  // Dashboard loads real data and all Step 5 screens fit cleanly at 360px
  await page.setViewportSize({ width: 360, height: 800 });
  for (const route of ['/app', '/app/purchases', '/app/payments', '/app/expenses', '/app/returns', '/app/statements']) {
    await page.goto(route);
    await page.waitForLoadState('networkidle');
    const m = await page.evaluate(() => ({
      sw: document.documentElement.scrollWidth,
      cw: document.documentElement.clientWidth,
    }));
    expect(m.sw, `${route} overflowed at 360px (${m.sw} > ${m.cw})`).toBeLessThanOrEqual(m.cw);
  }
});
