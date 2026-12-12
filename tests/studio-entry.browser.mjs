import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, expect } from '@playwright/test';
import { buildOriginalPreview } from '../tools/build-original-preview.mjs';

test('the branded entry loads its photo locally and opens both role forms on desktop and phone', { timeout: 60000 }, async t => {
  const temp = await mkdtemp(join(tmpdir(), 'ante-entry-'));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const site = process.env.ANTE_ORIGINAL_PREVIEW_DIST || await buildOriginalPreview(join(temp, 'dist'));
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE || undefined });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const origin = 'http://127.0.0.1:8413';
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    return route.fulfill({ path: join(site, url.pathname.endsWith('/') ? url.pathname + 'index.html' : url.pathname) });
  });
  await page.goto(origin);
  const entry = page.locator('login-view');
  await expect(page).toHaveTitle('ANTE Studio');
  for (const width of [1440, 375]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(entry.getByRole('heading', { name: 'Výuka a praxe na jednom místě.' })).toBeVisible();
    await expect.poll(() => entry.locator('.studio-entry-photo img').evaluate(img => img.naturalWidth)).toBeGreaterThan(1000);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    for (const role of ['professor', 'student']) {
      const roleButton = entry.getByRole('button', { name: role === 'professor' ? /Jsem Profesor/i : /Jsem Student/i });
      await roleButton.focus();
      await roleButton.press('Enter');
      await expect(entry.getByRole('textbox').first()).toBeVisible();
      await expect(entry.locator('#login-password')).toBeVisible();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      await entry.getByRole('button', { name: /Zpět/i }).first().click();
      await expect(roleButton).toBeVisible();
    }
  }
});
