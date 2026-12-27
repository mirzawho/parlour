import { expect, test } from '@playwright/test';

test.describe('Persian-only interface', () => {
  test('the static export is already Persian and RTL without JavaScript', async ({ browser }) => {
    const context = await browser.newContext({ locale: 'en-US', javaScriptEnabled: false });
    try {
      const page = await context.newPage();
      for (const [url, copy] of [
        ['/', 'بازی'],
        ['/games/', 'قفسهٔ بازی‌ها'],
        ['/play/', 'بلیتز'],
        ['/profile/', 'پروفایل'],
        ['/404.html', 'این صفحه پیدا نشد.'],
        ['/offline.html', 'هنوز سر میز هستید.'],
        ['/recover.html', 'در حال تعمیر پارلور…'],
      ]) {
        await page.goto(url!);
        await expect(page.locator('html')).toHaveAttribute('lang', 'fa-IR');
        await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
        await expect(page.locator('body')).toContainText(copy!);
        await expect(page.locator('body')).toHaveCSS('font-family', /Vazirmatn/);
        await expect(page.locator('[data-testid^="language-"]')).toHaveCount(0);
      }
    } finally {
      await context.close();
    }
  });

  test('ignores browser and persisted languages across reloads while retaining settings', async ({
    browser,
  }) => {
    const context = await browser.newContext({ locale: 'es-MX' });
    try {
      const page = await context.newPage();
      await page.goto('/');
      await expect(page.getByTestId('play')).toHaveText('بازی');
      await expect(page.getByRole('button', { name: /صدا/ })).toBeVisible();
      await expect(page.locator('[data-testid^="language-"]')).toHaveCount(0);
      await page.goto('/profile/');
      await expect(page.getByRole('heading', { name: 'پروفایل' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'زبان' })).toHaveCount(0);
      await expect(page.locator('[data-testid^="language-"]')).toHaveCount(0);
      const motion = page.getByRole('switch', { name: /کاهش حرکت/ });
      await motion.click();
      await expect(motion).toHaveAttribute('aria-checked', 'true');
      for (const value of ['en', 'es', 'fr', 'pt', 'zh', 'unsupported', 'missing', 'corrupt']) {
        await page.evaluate(
          (locale) =>
            localStorage.setItem(
              'parlour.locale.v1',
              locale === 'corrupt'
                ? '{broken'
                : JSON.stringify({
                    state: { locale: locale === 'missing' ? undefined : locale, chosen: true },
                    version: 1,
                  }),
            ),
          value,
        );
        await page.reload();
        await expect(page.locator('html')).toHaveAttribute('lang', 'fa-IR');
        await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
        await expect(motion).toHaveAttribute('aria-checked', 'true');
        await expect(page.getByRole('heading', { name: 'پروفایل' })).toBeVisible();
      }
      await page.goto('/join/');
      await expect(page.getByRole('heading', { name: 'پیوستن به میز' })).toBeVisible();
      await expect(page.getByRole('textbox')).toHaveAttribute('dir', 'ltr');
    } finally {
      await context.close();
    }
  });

  test('searches both Persian and Latin game names', async ({ page }) => {
    await page.goto('/games/');
    await expect(page.getByText('قفسهٔ بازی‌ها')).toBeVisible();
    await expect(page.getByTestId('game-hearts')).toContainText('دل‌ها');
    await expect(page.getByPlaceholder('جستجوی بازی‌ها…')).toBeVisible();

    const search = page.getByPlaceholder('جستجوی بازی‌ها…');
    await search.fill('پوکر');
    await expect(page.getByTestId('game-poker')).toBeVisible();
    await expect(page.getByTestId('game-hearts')).toBeHidden();

    await search.fill('spades');
    await expect(page.getByTestId('game-spades')).toBeVisible();
  });

  test('keeps Persian shelf tiles from overflowing and uses the bundled face', async ({ page }) => {
    await page.goto('/games/');

    const tile = page.getByTestId('game-hearts');
    await expect(tile).toBeVisible();
    const overflow = await tile.evaluate((el) => ({
      x: el.scrollWidth - el.clientWidth,
      y: el.scrollHeight - el.clientHeight,
    }));
    expect(overflow.x, 'shelf tile overflows horizontally in Persian').toBeLessThanOrEqual(1);
    expect(overflow.y, 'shelf tile overflows vertically in Persian').toBeLessThanOrEqual(1);

    const family = await page.evaluate(() => getComputedStyle(document.body).fontFamily);
    expect(family.toLowerCase()).toContain('vazirmatn');
  });

  test('reaches representative setup screens in Persian and RTL', async ({ page }) => {
    // One from each family the Issue names, not all 23: the shelf test above
    // already boots every tile, and these are the setup surfaces with distinct
    // carousels, seat pickers and daily panels.
    for (const id of ['spades', 'wild', 'poker', 'gin', 'klondike', 'golf', 'cribbage']) {
      await page.goto(`/${id}/`);
      await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
      await expect(page.locator('section[aria-label="چیدن میز"]')).toBeVisible({ timeout: 15_000 });
    }
  });

  test('reaches representative tables in Persian and keeps their physical layout', async ({
    page,
  }) => {
    for (const route of ['/hearts/table/', '/wild/table/', '/gin/table/', '/klondike/table/']) {
      await page.goto(route);
      await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
      await expect(page.locator('[data-table-screen]')).toBeVisible({ timeout: 15_000 });
      await expect(page.locator('[data-zone]').first()).toBeVisible({ timeout: 15_000 });
    }
  });
});
