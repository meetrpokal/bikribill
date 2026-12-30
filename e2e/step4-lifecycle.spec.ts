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

test('13. Full Step 4 lifecycle: add product, stock, customer, invoice, check stock, cancel invoice, check stock restored', async ({ page }) => {
  const tag = Date.now().toString(36).toUpperCase().slice(-5);
  const sku = `E2E-${tag}`;
  const productName = `TEST Tumbler ${tag}`;
  const customerName = `TEST Buyer ${tag}`;

  // Login as User A
  await page.goto('/login');
  await page.getByLabel(/email address/i).fill(USER_A_EMAIL);
  await page.getByLabel(/^password$/i).fill(USER_A_PASSWORD);
  await page.getByRole('button', { name: /log in/i }).click();
  await expect(page.locator('header p').first()).toBeVisible({ timeout: 25_000 });

  // 1. Add Product
  await page.goto('/app/products');
  await page.getByRole('button', { name: /add product/i }).click();
  await page.locator('#pr-name').fill(productName);
  await page.locator('#pr-hsn').fill('7323');
  await page.locator('#pr-gst').selectOption({ label: 'GST 18%' });
  await page.getByPlaceholder('TUMB-BLK-750').fill(sku);
  await page.locator('input[value="0"]').nth(1).fill('499.00');
  await page.getByRole('button', { name: /save product/i }).click();
  await expect(page.getByRole('status')).toContainText(/added/i, { timeout: 15_000 });
  await expect(page.locator('body')).toContainText(sku);

  // 2. Add Opening Stock = 10
  await page.goto('/app/stock');
  await page.getByRole('button', { name: /opening stock/i }).click();
  const varOption = page.locator('#sk-var option', { hasText: sku });
  const varValue = await varOption.getAttribute('value');
  expect(varValue).toBeTruthy();
  await page.locator('#sk-var').selectOption(varValue!);
  await page.locator('#sk-qty').fill('10');
  await page.getByRole('button', { name: /save movement/i }).click();
  await expect(page.getByRole('status')).toContainText(/saved/i, { timeout: 15_000 });
  const rowBefore = page.locator('tr', { hasText: sku }).first();
  await expect(rowBefore).toContainText('10');

  // 3. Add Customer
  await page.goto('/app/customers');
  await page.getByRole('button', { name: /add customer/i }).click();
  await page.locator('#pt-name').fill(customerName);
  await page.locator('#pt-state').selectOption('27');
  await page.getByRole('button', { name: /^save$/i }).click();
  await expect(page.getByRole('status')).toContainText(/added/i, { timeout: 15_000 });

  // 4. Create & Finalise Direct Invoice (qty 2)
  await page.goto('/app/invoices/new');
  const custOption = page.locator('#inv-cust option', { hasText: customerName });
  const custValue = await custOption.getAttribute('value');
  await page.locator('#inv-cust').selectOption(custValue!);
  await page.locator('select', { hasText: 'Custom item' }).first().selectOption(varValue!);
  await page.locator('input[type="number"][step="0.001"]').first().fill('2');
  await page.getByRole('button', { name: /finalise invoice/i }).click();
  await page.waitForURL(/\/app\/invoices\/[0-9a-f-]+$/, { timeout: 25_000 });
  await expect(page.locator('h1')).toContainText(/invoice/i);

  const invoiceUrl = page.url();

  // 5. Check stock reduced to 8
  await page.goto('/app/stock');
  const rowAfterSale = page.locator('tr', { hasText: sku }).first();
  await expect(rowAfterSale).toContainText('8');

  // 6. Cancel invoice (keeps number, restores stock to 10)
  await page.goto(invoiceUrl);
  await page.getByRole('button', { name: /cancel invoice/i }).click();
  await page.locator('#cancel-reason').fill('TEST cancel lifecycle');
  await page.getByRole('button', { name: /confirm cancel/i }).click();
  await expect(page.locator('body')).toContainText('CANCELLED', { timeout: 15_000 });

  // 7. Check stock restored back to 10
  await page.goto('/app/stock');
  const rowRestored = page.locator('tr', { hasText: sku }).first();
  await expect(rowRestored).toContainText('10');
});
