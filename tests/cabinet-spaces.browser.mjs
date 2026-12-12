import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, mkdir, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium, expect} from '@playwright/test';
import {buildOriginalPreview} from '../tools/build-original-preview.mjs';

test('five teaching spaces lead from a scheduled lesson or a PDF to an editable activity, examples and the review inbox', {timeout: 100000}, async t => {
  const temp = await mkdtemp(join(tmpdir(), 'ante-spaces-'));
  t.after(() => rm(temp, {recursive:true, force:true}));
  const site = process.env.ANTE_ORIGINAL_PREVIEW_DIST || await buildOriginalPreview(join(temp, 'dist'));
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE || undefined});
  t.after(() => browser.close());
  const page = await browser.newPage({viewport:{width:1440,height:940}});
  const origin = 'http://127.0.0.1:41823';
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.origin === origin ? route.fulfill({path:join(site,url.pathname === '/' ? 'index.html' : url.pathname)}) : route.abort();
  });
  const dir = process.env.ANTE_CABINET_CAPTURES;
  if (dir) await mkdir(dir, {recursive:true});
  async function checkView(slug, selector) {
    const element = page.locator(selector).first();
    for (const [device,width,height] of [['desktop',1440,940],['tablet',820,1024],['mobile',390,844]]) {
      await page.setViewportSize({width,height});
      await expect(element).toBeVisible();
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all([...document.images].filter(i => i.getBoundingClientRect().width > 0).map(i => i.decode().catch(() => {})));
      });
      const overflow = await page.locator('professor-app main[data-workspace]').evaluate(main => [main.scrollWidth-main.clientWidth, document.documentElement.scrollWidth-innerWidth]);
      assert.ok(overflow.every(n => n <= 1), slug+' on '+device+': '+overflow.join(', '));
      if (dir) await page.screenshot({path:join(dir,slug+'-'+device+'.jpg'),quality:83,animations:'disabled'});
    }
    await page.setViewportSize({width:1440,height:940});
  }
  await page.goto(origin+'/?previewRole=professor&institution=horizont#dashboard');
  const nav = page.locator('professor-navigation:visible .cabinet-nav');
  await expect(nav.getByRole('link')).toHaveText(['Dnes','Moje výuka','Moji žáci','Moje knihovna','Můj rozvoj – ADAPTIO']);
  const home = page.locator('professor-dashboard-view');
  await expect(home.locator('.desk-agenda')).toContainText('Kolik váží porce pro hosta?');
  await expect(home.locator('.desk-recent')).toContainText('Jak doporučit hostovi vhodné menu');
  await expect(home.locator('.desk-queue a[href*=student-profile]')).toBeVisible();
  await expect(home.locator('.desk-queue')).not.toContainText('Část podkladů se nepodařilo načíst.');
  await checkView('dnes','.desk-composer h1');
  const account = page.locator('professor-header summary');
  await account.click();
  const theme = page.locator('professor-header ante-theme-switch button');
  await theme.click();
  await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
  await account.click();
  await expect(home.getByRole('textbox')).toBeVisible();
  if (dir) await page.screenshot({path:join(dir,'dnes-dark.jpg'),quality:83,animations:'disabled'});
  await account.click();
  await theme.click();
  await expect(page.locator('html')).toHaveAttribute('data-theme','light');
  await account.click();
  await home.getByRole('button',{name:'Vybrat přípravu'}).click();
  await expect(home.getByRole('dialog').getByRole('link').first()).toBeVisible();
  await page.keyboard.press('Escape');
  await home.getByRole('textbox').fill('Přejímka surovin pro školní kuchyni');
  await home.locator('input[type=file]').setInputFiles({name:'Pracovni-list.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4\n%%EOF')});
  await home.getByRole('button',{name:'Připravit novou výuku'}).click();
  await expect(page.getByLabel('Název přípravy')).toHaveValue('Přejímka surovin pro školní kuchyni');
  await expect(page.locator('.ante-author-studio')).toContainText('Pracovni-list.pdf');
  assert.equal(await page.getByLabel('Druh výuky').locator('option').count(),10);
  await checkView('studium-autora','.ante-author-studio h1');
  await nav.locator('[data-view=teaching]').click();
  await expect(page.getByRole('heading',{name:'Moje výuka'})).toBeVisible();
  await checkView('moje-vyuka','.desk-page-title h1');
  await nav.locator('[data-view=learners]').click();
  await checkView('moji-zaci','professor-students-view h1');
  await nav.locator('[data-view=resources]').click();
  await expect(page.locator('professor-media-view input[type=file]').first()).toBeAttached();
  await expect(page.getByRole('link',{name:/Vyplněné portfolio|Portfolio.*PDF/i}).first()).toHaveAttribute('href','/ukazky/portfolio-z-praxe.pdf');
  await checkView('moje-knihovna','.cabinet-hub h1');
  await page.locator('professor-header a[href="#notifications"]').click();
  await checkView('upozorneni','teacher-growth h1');
  await page.goto(origin+'/#editor');
  await checkView('lekce','.via-wizard h1, .via-wizard h2');
  assert.deepEqual(errors,[]);
});
