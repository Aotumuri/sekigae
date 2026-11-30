import { expect, test } from '@playwright/test';

test('draws, changes reveal order, reveals, and restores progress after reload', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: '席替えの準備' })).toBeVisible();
  await page.getByLabel('生成する人数').fill('3');
  await page.getByRole('button', { name: '作成', exact: true }).click();
  await expect(page.getByText('3 人の参加者')).toBeVisible();
  await page.getByRole('button', { name: '抽選をはじめる', exact: true }).click();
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
  await page.getByRole('button', { name: '座席 1', exact: true }).click();
  await page.getByLabel('固定する参加者').selectOption({ label: '出席番号 01' });
  await page.getByRole('button', { name: '固定', exact: true }).click();
  await expect(page.locator('.fixed-list').getByText('出席番号 01', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '抽選をはじめる', exact: true }).click();
  await expect(page.locator('.remaining-count')).toBeVisible();
  await expect(page.getByRole('button', {
    name: '座席 1 出席番号 01 固定席',
    exact: true,
  })).toBeVisible();
});

test('imports attendance-number neighbor preferences and draws adjacent seats', async ({ page }) => {
  await page.goto('/');
  page.on('dialog', (dialog) => dialog.accept());
  await page.locator('input[type="file"]').setInputFiles('examples/adjacency-preferences.example.json');
  await expect(page.getByText('隣接希望を読み込みました。')).toBeVisible();
  await page.getByRole('button', { name: '抽選をはじめる', exact: true }).click();
  const assignments = await page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem('classroom-seat-shuffle-v1')!);
    return [saved.result.assignments['participant-1'], saved.result.assignments['participant-2']];
  });
  const [firstRow, firstCol] = assignments[0]!.split('-').map(Number);
  const [secondRow, secondCol] = assignments[1]!.split('-').map(Number);
  expect(Math.abs(firstRow! - secondRow!) + Math.abs(firstCol! - secondCol!)).toBe(1);
});

test('adds and removes participant adjacency preferences in the setup UI', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('隣接希望する参加者1').selectOption({ label: '出席番号 01' });
  await page.getByLabel('隣接希望する参加者2').selectOption({ label: '出席番号 02' });
  await page.getByRole('button', { name: '隣接希望を追加', exact: true }).click();
  await expect(page.locator('.adjacency-list').getByText(
    '出席番号 01 ↔ 出席番号 02',
    { exact: true },
  )).toBeVisible();
  await page.getByRole('button', {
    name: '出席番号 01と出席番号 02の隣接希望を削除',
    exact: true,
  }).click();
  await expect(page.locator('.adjacency-list')).toHaveCount(0);

  await page.getByLabel('隣接希望する参加者1').selectOption({ label: '出席番号 01' });
  await page.getByLabel('隣接希望する参加者2').selectOption({ label: '出席番号 02' });
  await page.getByRole('button', { name: '隣接希望を追加', exact: true }).click();
  await page.getByRole('button', { name: '抽選をはじめる', exact: true }).click();
  const assignments = await page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem('classroom-seat-shuffle-v1')!);
    return [
      saved.result.assignments['participant-1'],
      saved.result.assignments['participant-2'],
    ] as string[];
  });
  const [firstRow, firstCol] = assignments[0]!.split('-').map(Number);
  const [secondRow, secondCol] = assignments[1]!.split('-').map(Number);
  expect(Math.abs(firstRow! - secondRow!) + Math.abs(firstCol! - secondCol!)).toBe(1);
});

test('toggles seats on and off in the room editor', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.seat-total strong')).toHaveText('43');
  await page.getByRole('button', { name: '座席 1', exact: true }).click();
  await expect(page.locator('.seat-total strong')).toHaveText('42');
  await page.getByRole('button', { name: '通路・座席なし 1行 1列' }).click();
  await expect(page.locator('.seat-total strong')).toHaveText('43');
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
  await page.getByRole('button', { name: '抽選をはじめる', exact: true }).click();
  await page.clock.install();
  await page.getByRole('button', { name: /自動発表/ }).click();
  await page.clock.runFor(800);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await expect(page.locator('.reveal-status strong')).toContainText('1 / 2 人');
  await page.keyboard.press('a');
  await page.clock.runFor(1000);
  await expect(page.locator('.reveal-status strong')).toContainText('1 / 2 人');
  await page.keyboard.press('a');
  await page.clock.runFor(800);
  await expect(page.locator('.reveal-status strong')).toContainText('2 / 2 人');
});

test('fills the viewport with the 43-seat board and scrolls to it when auto reveal starts', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto('/');
  await expect(page.getByText('43 人の参加者')).toBeVisible();
  await expect(page.getByRole('button', {
    name: '座席 2 出席番号 25 固定席',
    exact: true,
  })).toBeVisible();
  const secondRowFirstSeat = await page.getByRole('button', {
    name: '座席 5',
    exact: true,
  }).boundingBox();
  const lastRowFirstSeat = await page.getByRole('button', {
    name: '座席 37',
    exact: true,
  }).boundingBox();
  expect(secondRowFirstSeat).not.toBeNull();
  expect(lastRowFirstSeat).not.toBeNull();
  expect(Math.abs(lastRowFirstSeat!.x - secondRowFirstSeat!.x)).toBeLessThan(1);
  await page.getByRole('button', { name: '抽選をはじめる', exact: true }).click();

  const room = await page.locator('.reveal-room').boundingBox();
  const controls = await page.locator('.reveal-panel').boundingBox();
  const mapWidth = await page.locator('.classroom').evaluate((element) => ({
    clientWidth: element.clientWidth,
    scrollWidth: element.scrollWidth,
  }));
  const seatBoxes = await page.locator('.seat').evaluateAll((elements) =>
    elements.map((element) => {
      const { x, y, width, height } = element.getBoundingClientRect();
      return { x, y, width, height };
    }),
  );
  expect(room).not.toBeNull();
  expect(controls).not.toBeNull();
  expect(controls!.y).toBeGreaterThanOrEqual(room!.y + room!.height);
  expect(room!.y + room!.height).toBeLessThanOrEqual(768);
  expect(Math.min(...seatBoxes.map(({ height }) => height))).toBeGreaterThan(45);
  expect(mapWidth.scrollWidth).toBeLessThanOrEqual(mapWidth.clientWidth + 1);
  for (let first = 0; first < seatBoxes.length; first += 1) {
    for (let second = first + 1; second < seatBoxes.length; second += 1) {
      const a = seatBoxes[first]!;
      const b = seatBoxes[second]!;
      const overlaps = a.x < b.x + b.width && b.x < a.x + a.width &&
        a.y < b.y + b.height && b.y < a.y + a.height;
      expect(overlaps, `seat ${first + 1} overlaps seat ${second + 1}`).toBe(false);
    }
  }
  await expect(page.locator('.seat-name.attendance')).toHaveCount(1);
  await expect(page.locator('.seat.fixed .seat-attendance-number')).toHaveText('25');
  await page.getByRole('button', { name: /次の人を発表/ }).click();
  await expect(page.locator('.seat-name.attendance')).toHaveCount(2);
  await expect(page.locator('.reveal-room .seat-number')).toHaveCount(0);
  await expect(page.locator('.seat-name.attendance .seat-attendance-label')).toHaveCount(2);
  await expect(page.locator('.seat.fixed .seat-attendance-number')).toHaveText('25');
  const revealedNumbers = await page.locator('.seat-name.attendance .seat-attendance-number').allTextContents();
  expect(revealedNumbers).toEqual(expect.arrayContaining(['01', '25']));
  await expect(page.getByText('着席しました')).toHaveCount(0);
});
