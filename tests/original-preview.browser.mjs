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
    const output =
      process.env.ANTE_ORIGINAL_PREVIEW_DIST ||
      (await buildOriginalPreview(path.join(folder, 'dist')));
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
      await context.addInitScript(() => {
        const original = history.replaceState.bind(history);
        history.replaceState = (state, title, next) => {
          const linked = new URL(location.href).searchParams.get('previewRole');
          if (linked && next && !new URL(next,location.href).searchParams.has('previewRole') &&
              sessionStorage.getItem('ante-original-preview-account-v1') !== linked) {
            sessionStorage.setItem('test-role-cleared-before-sign-in','true');
          }
          return original(state, title, next);
        };
      });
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
        assert.equal(await companion.evaluate(() => sessionStorage.getItem('test-role-cleared-before-sign-in')),null);
        await companion.reload();
        await expect(companion.locator('student-dashboard')).toBeVisible();
        await companion.close();
        await expect(page.getByRole('link',{name:'Správa ukázkové školy'})).toHaveCount(0);
        const director = await context.newPage();
        await director.goto(origin+'/?previewRole=director&institution=horizont&schoolDesk=leadership#leadership');
        const adminOpened = context.waitForEvent('page');
        await director.locator('#preview-institution').click();
        const admin = await adminOpened;
        await expect(admin.locator('[data-role="admin"]')).toHaveAttribute('aria-pressed','true');
        await expect(admin).toHaveTitle('Akademie Horizont · ANTE Studio');
        await expect(admin.locator('.aw-org')).toContainText('Akademie Horizont');
        await admin.close();
        await director.close();
        await page.goto(origin + '/#adaptio');
        await expect(page.getByRole('heading', {name:'Můj profesní rozvoj'})).toBeVisible();
        await expect(page.locator('iframe')).toHaveCount(0);
        await page.getByText('Další možnosti',{exact:true}).click();
        await page.getByRole('link',{name:'Adaptační plán',exact:true}).click();
        await expect(page.locator('growth-plan')).toBeVisible();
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
        const lesson = page.locator('student-lesson-detail');
        for (const [kind,label,selection,expected] of [['quiz','Kvíz',[0,1,1],'2 / 3'],['test','Test',[0,1],'2 / 2']]) {
          await lesson.getByRole('button',{name:new RegExp(label)}).first().click();
          const form = lesson.locator('student-' + kind);
          for (const [index, choice] of selection.entries()) await form.locator('input[name="' + (kind==='quiz'?'q':'t') + index + '"]').nth(choice).check();
          if (kind === 'quiz') {
            // Exercise a failed save without disrupting the open form or its selected answers.
            const setMembership = groups => page.evaluate(groups => {
              const key = 'ante-original-preview-documents-v1';
              const records = JSON.parse(localStorage.getItem(key));
              records['users/preview-student'].memberOfGroups = groups;
              localStorage.setItem(key,JSON.stringify(records));
            },groups);
            await setMembership([]);
            await form.locator('#submit-quiz-btn').click();
            await expect(page.getByText('Nepodařilo se odevzdat kvíz do databáze.')).toBeVisible();
            await expect(form.locator('#submit-quiz-btn')).toBeEnabled();
            await expect(form.getByText('Váš konečný výsledek kvízu')).toHaveCount(0);
            await setMembership(['ukazkova-trida']);
          }
          await form.locator('#submit-' + kind + '-btn').click();
          await expect(form.getByText(expected,{exact:true})).toBeVisible();
          const rows = await page.evaluate(kind => Object.entries(JSON.parse(localStorage.getItem('ante-original-preview-documents-v1'))).filter(([key])=>key.startsWith(kind+'_submissions/')).map(([,row])=>row),kind);
          assert.equal(rows.length,1);
          assert.equal(rows[0].classId,'ukazkova-trida');
          assert.equal(rows[0].score,kind==='quiz' ? 2/3 : 1);
        }
        const openedTeacher = context.waitForEvent('page');
        await page.getByRole('link',{name:'Otevřít učitele ve druhé kartě'}).click();
        const teacher = await openedTeacher;
        await expect(teacher.locator('professor-dashboard-view')).toBeVisible();
        await teacher.goto(origin + '/#analytics');
        const analytics = teacher.locator('professor-analytics-view');
        await analytics.getByRole('button',{name:'Vytvořit zprávu'}).click();
        await expect(analytics.locator('#knowledgeChart')).toBeVisible();
        const metrics = await teacher.evaluate(() => JSON.parse(localStorage.getItem('ante-original-preview-documents-v1'))['groups/ukazkova-trida/analytics/latest_report'].metrics.cognitive);
        assert.deepEqual([metrics.quizCount,metrics.avgQuizScore,metrics.testCount,metrics.avgTestScore],[1,66.7,1,100]);
        await teacher.close();
        await openClassLesson('Zakázka v dílně s omezenou kapacitou');
        await expect(page.locator('student-project-view').getByText('Koordinátor zakázky', {exact: true})).toBeVisible();
      }
      assert.deepEqual(errors, []);
      assert.deepEqual(external, []);
      await context.close();
    }
  },
);
