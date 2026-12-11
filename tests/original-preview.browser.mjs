import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { createServer } from 'node:http';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { chromium } from 'playwright';
import { expect } from '@playwright/test';
import { buildOriginalPreview } from '../tools/build-original-preview.mjs';

test(
  'private preview uses the original login, teacher and student modules without making external requests',
  { timeout: 60000 },
  async (t) => {
    const folder = await mkdtemp(path.join(tmpdir(), 'ante-original-browser-'));
    t.after(() => rm(folder, { recursive: true, force: true }));
    const adaptioDist = process.env.ANTE_ADAPTIO_DEMO_DIST;
    const output =
      process.env.ANTE_ORIGINAL_PREVIEW_DIST ||
      (await buildOriginalPreview(path.join(folder, 'dist'), { adaptioDist }));
    const server = createServer(async (req, res) => {
      const pathname = new URL(req.url, 'http://localhost').pathname;
      const asset = pathname.endsWith('/')
        ? pathname.slice(1) + 'index.html'
        : pathname.slice(1);
      const types = {
        '.html': 'text/html',
        '.js': 'text/javascript',
        '.mjs': 'text/javascript',
        '.css': 'text/css',
        '.json': 'application/json',
        '.woff2': 'font/woff2',
      };
      if (!/^[\w./-]+$/.test(asset) || asset.includes('..')) {
        res.writeHead(404).end();
        return;
      }
      try {
        const data = await readFile(path.join(output, asset));
        res
          .writeHead(200, {
            'Content-Type':
              types[path.extname(asset)] || 'application/octet-stream',
          })
          .end(data);
      } catch {
        res.writeHead(404).end();
      }
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    t.after(() => {
      server.closeAllConnections();
      return new Promise((resolve) => server.close(resolve));
    });
    const origin = 'http://127.0.0.1:' + server.address().port;
    const browser = await chromium.launch({
      executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
    });
    t.after(() => browser.close());
    for (const role of ['professor', 'student']) {
      const context = await browser.newContext(),
        page = await context.newPage();
      const errors = [],
        external = [];
      await context.route(/^https?:/, (route) => {
        const url = new URL(route.request().url());
        if (url.origin !== origin) {
          external.push(url.href);
          return route.abort();
        }
        return route.continue();
      });
      page.on('pageerror', (error) => errors.push(error.message));
      await page.goto(origin);
      await expect(page.locator('login-view')).toBeVisible();
      await page
        .getByRole('button', {
          name:
            role === 'professor'
              ? 'Vstoupit jako ukázkový učitel'
              : 'Vstoupit jako ukázkový student',
        })
        .click();
      if (role === 'professor') {
        await expect(page.locator('professor-dashboard-view')).toBeVisible();
        const opened = context.waitForEvent('page');
        await page.getByRole('link', {name: 'Otevřít studenta ve druhé kartě'}).click();
        const companion = await opened;
        await expect(companion.locator('student-dashboard')).toBeVisible();
        await expect(companion.getByRole('link', {name: 'Otevřít učitele ve druhé kartě'})).toBeVisible();
        assert.equal(await companion.evaluate(() => new URL(location.href).searchParams.has('previewRole')), false);
        assert.equal(await page.evaluate(() => sessionStorage.getItem('userRole')), 'professor');
        await companion.close();
        const adminOpened = context.waitForEvent('page');
        await page.getByRole('link',{name:'Správa ukázkové školy'}).click();
        const admin = await adminOpened;
        await expect(admin.locator('[data-role="admin"]')).toHaveAttribute('aria-pressed','true');
        await expect(admin).toHaveTitle('Akademie Horizont · ANTE Academy');
        await expect(admin.locator('.aw-org')).toContainText('Akademie Horizont');
        await admin.close();
        await page.goto(origin + '/#adaptio');
        await expect(
          page
            .locator('teacher-tools-view a[href*="adaptio-pruvodce"]')
            .first(),
        ).toBeVisible();
        if (adaptioDist) {
          await expect(page.locator('iframe')).toHaveCount(0);
          for (const role of ['teacher', 'mentor']) {
            await page.locator('#adaptio-demo-role').selectOption(role);
            await page.locator('[data-try-adaptio]').click();
            const frame = page.frameLocator('#adaptio-demo iframe');
            const source = new URL(
              await page.locator('#adaptio-demo iframe').getAttribute('src'),
            );
            assert.equal(source.origin, origin);
            assert.equal(source.pathname, '/adaptio/');
            assert.equal(source.searchParams.get('demo'), role);
            assert.equal(source.searchParams.get('theme'), 'ante');
            await expect(
              frame
                .getByText('Ukázková škola Horizont', { exact: false })
                .first(),
            ).toBeVisible();
            await page.getByRole('button', { name: 'Zavřít ukázku' }).click();
            await expect(page.locator('iframe')).toHaveCount(0);
          }
        }
        await page.goto(origin + '/#feedback');
        const portfolio = page.locator(
          'teacher-tools-view a[href="#pedagogical-practice/portfolio"]',
        );
        await expect(portfolio).toBeVisible();
        await portfolio.click();
        const reflection = page.locator('portfolio-view textarea').last();
        await expect(reflection).toBeVisible();
        await reflection.fill('V ukázce jsme samostatně porovnali dva zdroje.');
        await expect
          .poll(() =>
            page.evaluate(() =>
              localStorage.getItem('ante-original-preview-documents-v1'),
            ),
          )
          .toContain('V ukázce jsme samostatně porovnali dva zdroje.');
        await page.reload();
        await expect(
          page.locator('portfolio-view textarea').last(),
        ).toHaveValue('V ukázce jsme samostatně porovnali dva zdroje.');
      } else {
        await expect(page.locator('student-dashboard')).toBeVisible();
        const openClassLesson = async title => {
          await page.getByText('Moje třídy', {exact: true}).first().click();
          await page.locator('student-classes-view').getByText('Ukázková třída', {exact: true}).click();
          await page.locator('student-class-detail').getByText(title, {exact: true}).first().click();
        };
        await openClassLesson('Jak ověřit zdroj');
        await expect(
          page
            .locator('student-lesson-detail strong')
            .filter({ hasText: 'původní zdroj' }),
        ).toBeVisible();
        await openClassLesson('Co vypovídají údaje o cestě do školy?');
        await page.locator('student-lesson-detail').getByRole('button', {name: /Výukový scénář/}).first().click();
        await expect(page.locator('student-method-scenario textarea').first()).toBeVisible();
        await openClassLesson('Zakázka v dílně s omezenou kapacitou');
        await expect(page.locator('student-project-view').getByText('Koordinátor zakázky', {exact: true})).toBeVisible();
      }
      assert.deepEqual(errors, []);
      assert.deepEqual(external, []);
      await context.close();
    }
  },
);
