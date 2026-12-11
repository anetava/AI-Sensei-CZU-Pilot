import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, expect } from '@playwright/test';
import { buildOriginalPreview } from '../tools/build-original-preview.mjs';

test(
  'original signed-in lesson schedules real recalls, retains other progress and offers the missed card when due',
  { timeout: 60000 },
  async (t) => {
    const temp = await mkdtemp(join(tmpdir(), 'ante-recall-'));
    t.after(() => rm(temp, { recursive: true, force: true }));
    const site = process.env.ANTE_ORIGINAL_PREVIEW_DIST || (await buildOriginalPreview(join(temp, 'site')));
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE || undefined });
    t.after(() => browser.close());
    const page = await browser.newPage({ viewport: { width: 1180, height: 800 } });
    const origin = 'http://127.0.0.1:31476',
      progress = 'students/preview-student/progress/skolni-doprava';
    page.setDefaultTimeout(6000);
    await page.route('**/*', (route) => {
      const url = new URL(route.request().url());
      return url.origin === origin
        ? route.fulfill({ path: join(site, url.pathname === '/' ? 'index.html' : url.pathname) })
        : route.abort();
    });
    await page.clock.install({ time: new Date('2026-12-11T12:00:00Z') });
    await page.goto(origin);
    await page.getByRole('button', { name: 'Vstoupit jako ukázkový student' }).click();
    await expect(page.locator('student-dashboard')).toBeVisible();
    await page.evaluate((path) => {
      const key = 'ante-original-preview-documents-v1',
        data = JSON.parse(localStorage.getItem(key));
      data[path] = { completedSections: ['text'], personalNote: 'Moje poznámka k létošnímu dotazníku' };
      localStorage.setItem(key, JSON.stringify(data));
    }, progress);
    await page.goto(origin + '/#student/class/ukazkova-trida/lesson/skolni-doprava');
    const open = () =>
      page
        .locator('student-lesson-detail')
        .getByRole('button', { name: /Kartičky/ })
        .click();
    await open();
    const review = page.locator('flashcards-component');
    const firstText = await review.locator('h3').innerText();
    await expect(review.getByText('Odpověď na kartičce')).toHaveCount(0);
    await review.getByRole('textbox').fill('Moje vlastní odpověď, bez odeslání.');
    await review.getByRole('button', { name: 'Porovnat s odpovědí' }).click();
    await expect(review.getByText('Odpověď na kartičce')).toBeVisible();
    await review.getByRole('button', { name: /Ještě procvičit/ }).click();
    await expect(review.locator('h3')).not.toHaveText(firstText);
    for (let i = 1; i < 4; i++) {
      await review.getByRole('button', { name: 'Porovnat s odpovědí' }).click();
      await review.getByRole('button', { name: 'Vybavil/a jsem si' }).click();
    }
    await expect(review.getByText('Pro tuto chvíli máte procvičeno.')).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(
          (path) =>
            JSON.parse(localStorage.getItem('ante-original-preview-documents-v1'))[path].completedSections,
          progress,
        ),
      )
      .toContain('flashcards');
    const stored = await page.evaluate(
      (path) => JSON.parse(localStorage.getItem('ante-original-preview-documents-v1'))[path],
      progress,
    );
    assert.equal(Object.keys(stored.cardReviews).length, 4);
    assert.ok(stored.completedSections.includes('text') && stored.completedSections.includes('flashcards'));
    assert.ok(stored.personalNote.includes('dotazníku'));
    assert.ok(!JSON.stringify(stored).includes('bez odeslání'));
    await review.getByRole('button', { name: 'Prohlédnout všechny' }).click();
    await review.getByRole('button', { name: 'Otočit kartičku' }).press('Enter');
    await review.getByRole('button', { name: 'Další', exact: true }).click();
    await page.reload();
    await open();
    await expect(review.getByText('Pro tuto chvíli máte procvičeno.')).toBeVisible();
    await page.clock.fastForward(601000);
    await expect(review.locator('h3')).toHaveText(firstText);
    await page.evaluate(() => {
      const key = 'ante-original-preview-documents-v1',
        data = JSON.parse(localStorage.getItem(key));
      data['lessons/skolni-doprava'].language = 'en';
      localStorage.setItem(key, JSON.stringify(data));
      localStorage.setItem('app_language', 'en');
    });
    await page.reload();
    await page
      .locator('student-lesson-detail')
      .getByRole('button', { name: /Flashcards/i })
      .click();
    await expect(review.getByRole('button', { name: 'Compare with the answer' })).toBeVisible();
  },
);
