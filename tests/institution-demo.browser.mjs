import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { buildInstitutionPreview } from '../tools/build-institution-preview.mjs';

test('packaged Linhart preview completes and recovers a student journey', async t => {
  const temp = await mkdtemp(join(tmpdir(), 'ante-browser-'));
  const root = await buildInstitutionPreview(join(temp, 'preview'));
  const server = createServer(async (req, res) => {
    const path = new URL(req.url, 'http://localhost').pathname;
    const asset = path === '/' ? 'index.html' : path.slice(1);
    const types = { mjs: 'text/javascript', css: 'text/css', html: 'text/html', webm: 'video/webm', vtt: 'text/vtt' };
    if (!/^[\w.-]+$/.test(asset)) { res.writeHead(404).end(); return; }
    try {
      const file = await readFile(join(root, asset));
      res.writeHead(200, { 'Content-Type': types[asset.split('.').at(-1)] }).end(file);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  let browser;
  t.after(async () => {
    await browser?.close();
    await new Promise(resolve => server.close(resolve));
    await rm(temp, { recursive: true, force: true });
  });
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE || undefined, args: ['--disable-gpu'] });
  const origin = `http://127.0.0.1:${server.address().port}`;
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  page.setDefaultTimeout(5000);
  const errors = [], external = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('request', request => { if (new URL(request.url()).origin !== origin) external.push(request.url()); });
  await page.goto(origin);
  const button = name => page.getByRole('button', { name, exact: true });
  const role = name => button(name).click();
  const heading = name => page.getByRole('heading', { name, exact: true }).waitFor();
  await heading('Učitelský kabinet');

  await role('Student');
  await heading('Třída zatím nemá zadání');
  await role('Správce');
  const enrollment = page.getByRole('checkbox', { name: /Zařazení do třídy/ });
  await enrollment.uncheck();
  await page.getByText('Zařazení studenta do třídy bylo odebráno.').waitFor();
  await role('Student');
  await heading('Čekáte na zařazení do třídy');
  await role('Správce');
  await enrollment.check();
  await page.getByText('Student byl zařazen do třídy.').waitFor();
  await page.getByLabel('Zkratka instituce').fill('AK');
  await page.getByLabel('Barva instituce').selectOption('indigo');
  await page.getByRole('checkbox', {name:'Pozastavit AI návrhy zadání pro tuto instituci'}).check();
  await button('Uložit nastavení výuky').click();
  await page.getByText('Nastavení výuky bylo uloženo.').waitFor();
  await page.locator('.aw-shell[data-accent="indigo"] .aw-monogram').getByText('AK').waitFor();
  await page.getByLabel('Název instituce').fill('Škola Linhart');
  await button('Uložit název').click();
  await page.getByText('Název instituce byl uložen.').waitFor();
  await role('Učitel');
  await button('Upravit pokyny').click();
  await page.getByLabel('Pokyny k zadání').fill('Uveďte důkaz ze školního výkazu.');
  await button('Uložit pokyny').click();
  await page.getByText('Uveďte důkaz ze školního výkazu.').waitFor();
  await button('Zadat lekci třídě').click();
  await button('Zadat lekci').click();
  await page.getByText('Lekce byla zadána třídě.').waitFor();
  await role('Student');
  await page.getByText('Uveďte důkaz ze školního výkazu.').waitFor();
  await page.setViewportSize({ width: 360, height: 780 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await button('Otevřít lekci').click();

  async function answer(index, next) {
    await page.getByRole('radio').nth(index).check();
    await button('Vyhodnotit odpověď').click();
    await button(next).click();
  }
  await answer(0, 'Pokračovat');
  await heading('O kolik procentních bodů se úspěšnost liší?');
  await button('Podíly').click();
  await page.getByText('75 %', { exact: true }).waitFor();
  await page.getByText('Jak spočítat rozdíl podílů', { exact: false }).first().click();
  await page.locator('video').evaluate(video => video.play());
  await page.waitForFunction(() => document.querySelector('video')?.currentTime > 0);
  assert.equal(await page.locator('video').evaluate(video => Math.round(video.duration)), 18);
  await page.getByText('Textový přepis videa', { exact: true }).click();
  await page.getByText(/Ve skupině A dokončilo úkol 6 z 10 účastníků/).waitFor();
  await button('Zpět na přehled').click();
  await page.reload();
  await role('Student');
  await button('Pokračovat v lekci').click();
  await heading('O kolik procentních bodů se úspěšnost liší?');
  await answer(2, 'Pokračovat');
  await heading('Kterou větu dáte do výroční zprávy?');
  await answer(1, 'Dokončit lekci');
  await page.getByText('Výsledek byl odevzdán a je dostupný učiteli.').waitFor();
  await role('Učitel');
  await page.getByText('67 %', { exact: true }).waitFor();
  assert.equal(await page.getByText('Ukázkový student', { exact: true }).count(), 1);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);

  // Simulate a reload between the durable local checkpoint and a failed final write.
  await page.evaluate(() => {
    const key = 'ante:institution-demo:v1:linhart';
    const state = JSON.parse(localStorage.getItem(key));
    if (state.progress.page !== 3 || !state.submission) throw new Error('Final checkpoint missing');
    state.submission = null;
    localStorage.setItem(key, JSON.stringify(state));
  });
  await page.reload();
  await role('Student');
  await button('Odevzdat dokončenou lekci').click();
  await page.getByText('Výsledek byl odevzdán a je dostupný učiteli.').waitFor();
  await role('Učitel');
  await page.getByText('67 %', { exact: true }).waitFor();
  await button('Obnovit ukázku').click();
  await button('Zrušit').click();
  await page.getByText('67 %', { exact: true }).waitFor();
  await role('Správce');
  await button('Obnovit ukázku').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Obnovit ukázku' }).click();
  await heading('Učitelský kabinet');
  await page.getByText('Ukázka je připravena od začátku.').waitFor();
  await page.getByText('Zatím žádné odevzdání').waitFor();
  assert.equal(await button('Zadat lekci třídě').isVisible(), true);
  assert.deepEqual(errors, []);
  assert.deepEqual(external, []);
});
