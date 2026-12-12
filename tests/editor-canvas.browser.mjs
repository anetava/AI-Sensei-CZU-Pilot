import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, expect } from '@playwright/test';
import { buildOriginalPreview } from '../tools/build-original-preview.mjs';

test('the lesson canvas occupies the workspace, expands without losing edits and stacks on phones', { timeout: 90000 }, async t => {
  const temp = await mkdtemp(join(tmpdir(), 'antevia-canvas-'));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const site = process.env.ANTE_ORIGINAL_PREVIEW_DIST || await buildOriginalPreview(join(temp, 'dist'));
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE || undefined });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 2048, height: 960 } });
  const origin = 'http://127.0.0.1:8413';
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    return route.fulfill({ path: join(site, url.pathname.endsWith('/') ? url.pathname + 'index.html' : url.pathname) });
  });
  await page.goto(origin + '/?previewRole=professor#editor');
  const wizard = page.locator('.via-wizard');
  await expect(wizard.getByRole('heading', { name: 'Nová lekce' })).toBeVisible();
  const main = page.locator('professor-app main[data-workspace]');
  const title = wizard.getByLabel('Název lekce');
  const topic = wizard.getByLabel('Popis lekce');
  await title.fill('Pozorování při odborném výcviku');
  await topic.fill('Zvolte postup kontroly.\nOdůvodněte svůj výběr.');
  for (const width of [2048, 1440, 375]) {
    await page.setViewportSize({ width, height: width === 375 ? 812 : 960 });
    const dimensions = await wizard.evaluate(el => {
      const area = el.closest('main');
      const documentRoot = document.scrollingElement;
      return {
        canvas: el.getBoundingClientRect().width, main: area.clientWidth,
        bodyHeight: documentRoot.scrollHeight, bodyWidth: documentRoot.scrollWidth,
        windowHeight: innerHeight,
        nestedScrollers: Array.from(el.querySelectorAll('section,aside,div')).filter(n =>
          /^(auto|scroll)$/.test(getComputedStyle(n).overflowY) && n.scrollHeight > n.clientHeight + 1).length,
      };
    });
    assert.ok(Math.abs(dimensions.canvas - dimensions.main) <= 1);
    assert.ok(dimensions.bodyHeight <= dimensions.windowHeight + 1);
    assert.ok(dimensions.bodyWidth <= width + 1);
    assert.equal(dimensions.nestedScrollers, 0);
    const brief = await wizard.locator('.via-brief').boundingBox();
    const sources = await wizard.locator('.via-sources').boundingBox();
    if (width >= 1440) assert.ok(sources.x >= brief.x + brief.width - 1);
    else assert.ok(sources.y >= brief.y + brief.height - 1);
    await wizard.getByRole('button', { name: 'Celá plocha' }).click();
    await expect(page.locator('professor-header')).toBeHidden();
    assert.ok((await main.boundingBox()).width >= width - 1);
    await expect(topic).toHaveValue('Zvolte postup kontroly.\nOdůvodněte svůj výběr.');
    await wizard.getByRole('button', { name: 'Zobrazit navigaci' }).press('Escape');
    await expect(page.locator('professor-header')).toBeVisible();
    await expect(wizard.getByRole('button', { name: 'Celá plocha' })).toBeFocused();
  }
  await expect(wizard.getByRole('button', { name: 'Vytvořit návrh z podkladů' })).toBeDisabled();
  await wizard.getByRole('button', { name: 'Vytvořit koncept' }).click();
  await expect(page.locator('[data-tour="editor-header"] input')).toHaveValue('Pozorování při odborném výcviku');
});
