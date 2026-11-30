import { expect, test } from '@playwright/test';

test('draws, changes reveal order, reveals, and restores progress after reload', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: '席替えの準備' })).toBeVisible();
  await page.getByLabel('生成する人数').fill('3');
  await page.getByRole('button', { name: '作成', exact: true }).click();
  await expect(page.getByText('3 人の参加者')).toBeVisible();
  await page.getByRole('button', { name: '抽選をはじめる' }).click();
  await expect(page.getByRole('heading', { name: '新しい席を発表' })).toBeVisible();
  await page.getByLabel('公開順').selectOption('seat');
  await page.getByRole('button', { name: /次の人を発表/ }).click();
  await expect(page.locator('.reveal-status strong')).toContainText('1 / 3 人');
  await page.reload();
  await expect(page.getByRole('heading', { name: '新しい席を発表' })).toBeVisible();
  await expect(page.locator('.reveal-status strong')).toContainText('1 / 3 人');
});

test('supports irregular seats and fixed-seat assignment before drawing', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('生成する人数').fill('2');
  await page.getByRole('button', { name: '作成', exact: true }).click();
  await page.getByRole('button', { name: '固定席を指定' }).click();
  await page.getByRole('button', { name: '座席 1' }).click();
  await page.getByLabel('固定する参加者').selectOption({ label: '出席番号 01' });
  await page.getByRole('button', { name: '固定', exact: true }).click();
  await expect(page.getByText('出席番号 01').last()).toBeVisible();
  await page.getByRole('button', { name: /抽選をはじめる/ }).click();
  await expect(page.getByText('残り')).toBeVisible();
  await expect(page.getByRole('button', { name: /座席 1 .*固定席/ })).toBeVisible();
});

test('toggles seats on and off in the room editor', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('30', { exact: true }).first()).toBeVisible();
  await page.getByRole('button', { name: '座席 1' }).click();
  await expect(page.getByText('29', { exact: true }).first()).toBeVisible();
  await page.getByRole('button', { name: '通路・座席なし 1行 1列' }).click();
  await expect(page.getByText('30', { exact: true }).first()).toBeVisible();
});

test('renders on mobile and supports dark mode', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByLabel('テーマ').selectOption('dark');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByRole('heading', { name: '席替えの準備' })).toBeVisible();
  await expect(page.locator('.seat-grid')).toBeVisible();
});

test('auto reveal can be paused and resumed', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('生成する人数').fill('2');
  await page.getByRole('button', { name: '作成', exact: true }).click();
  await page.getByLabel('自動発表の間隔').selectOption('800');
  await page.getByRole('button', { name: '抽選をはじめる' }).click();
  await page.getByRole('button', { name: /自動発表/ }).click();
  await expect(page.locator('.reveal-status strong')).toContainText('1 / 2 人');
  await page.getByRole('button', { name: /一時停止/ }).click();
  await page.waitForTimeout(1000);
  await expect(page.locator('.reveal-status strong')).toContainText('1 / 2 人');
  await page.getByRole('button', { name: /自動発表/ }).click();
  await expect(page.locator('.reveal-status strong')).toContainText('2 / 2 人');
});
