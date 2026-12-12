import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, expect } from '@playwright/test';
import { buildOriginalPreview } from '../tools/build-original-preview.mjs';

test(
  'a student defends a branching decision, resumes a draft and saves two distinct portfolio attempts',
  { timeout: 60000 },
  async (t) => {
    const temp = await mkdtemp(join(tmpdir(), 'ante-lab-'));
    t.after(() => rm(temp, { recursive: true, force: true }));
    const site = process.env.ANTE_ORIGINAL_PREVIEW_DIST || (await buildOriginalPreview(join(temp, 'site')));
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE || undefined });
    t.after(() => browser.close());
    const page = await browser.newPage({ viewport: { width: 1180, height: 800 } });
    page.setDefaultTimeout(6000);
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const origin = 'http://127.0.0.1:31481';
    await page.route('**/*', (route) => {
      const url = new URL(route.request().url());
      return url.origin === origin
        ? route.fulfill({ path: join(site, url.pathname === '/' ? 'index.html' : url.pathname) })
        : route.abort();
    });
    await page.goto(origin);
    await page.getByRole('button', { name: 'Vstoupit jako ukázkový student' }).click();
    await page.getByRole('button', { name: 'Moje lekce', exact: true }).click();
    await page.getByRole('link', { name: 'Rozhodovací laboratoř', exact: true }).click();
    const lab = page.locator('decision-lab-view');
    await lab.getByRole('button', { name: /Otevřít případ · Dílna/ }).click();
    await lab.getByRole('radio').first().check();
    await lab.getByLabel('Který podklad používáte?').selectOption('card');
    await lab.getByLabel('Obhajoba rozhodnutí').fill('Nejprve zjistím stav dílu.');
    const model = lab.locator('workshop-capacity-view');
    await expect(model.getByRole('status')).toHaveText(/135 min.*45 min/);
    await page.setViewportSize({ width: 375, height: 812 });
    await page.context().setOffline(true);
    const available = model.getByRole('slider', { name: /Čas do zavření/ }),
      repair = model.getByRole('slider', { name: /Délka opravy/ });
    await available.focus();
    await available.press('End');
    await repair.press('Home');
    await repair.press('ArrowRight');
    await expect(model.getByRole('status')).toHaveText(/110 min.*70 min/);
    await expect(model.getByRole('figure')).toContainText('90–110');
    assert.ok(
      await model.evaluate((el) => el.shadowRoot.querySelector('section').scrollWidth <= el.clientWidth),
    );
    await model.getByRole('button', { name: 'Přiložit výpočet k rozhodnutí' }).press('Enter');
    await model.getByRole('button', { name: 'Původní hodnoty' }).click();
    await expect(model.getByText(/Model dílny při dostupném dílu/)).toContainText('180 min');
    await expect(lab.getByLabel('Obhajoba rozhodnutí')).toHaveValue('Nejprve zjistím stav dílu.');
    await page.context().setOffline(false);
    await page.reload();
    await expect(lab.getByLabel('Obhajoba rozhodnutí')).toHaveValue('Nejprve zjistím stav dílu.');
    await expect(model.getByText(/Model dílny při dostupném dílu/)).toContainText('rezerva 70 min');
    await lab.getByRole('button', { name: 'Provést rozhodnutí' }).click();
    await expect(lab.getByText(/Prohlídka odhalila/)).toBeVisible();
    await lab.getByRole('radio').first().check();
    await lab.getByLabel('Který podklad používáte?').selectOption('request');
    await lab.getByLabel('Obhajoba rozhodnutí').fill('Potřebuje čas na náhradní řešení.');
    await lab.getByRole('button', { name: 'Provést rozhodnutí' }).click();
    await lab.getByLabel(/Co byste příště/).fill('Včas uvedu možnosti náhrady.');
    await lab.getByRole('button', { name: 'Uložit do mého portfolia' }).click();
    await expect(lab.getByRole('status')).toContainText('Pokus je uložený');
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      lab.getByRole('button', { name: 'Stáhnout obhajobu' }).click(),
    ]);
    const report = await readFile(await download.path(), 'utf8');
    assert.match(report, /Nejprve zjistím stav dílu/);
    assert.match(report, /rezerva 70 min/);
    await lab.getByRole('button', { name: 'Zkusit jinou cestu' }).click();
    await lab.getByLabel('Jazyk případu').selectOption('en');
    await expect(model.getByRole('slider', { name: /Time until closing/ })).toBeVisible();
    await lab.getByRole('radio').last().check();
    await lab.getByLabel('Which source').selectOption('board');
    await lab.getByLabel('Justification').fill('A is the confirmed booking.');
    await lab.getByRole('button', { name: 'Commit decision' }).click();
    await expect(lab.getByText(/Bike A is ready after 60 minutes/)).toBeVisible();
    await lab.getByRole('radio').last().check();
    await lab.getByLabel('Which source').selectOption('request');
    await lab.getByLabel('Justification').fill('We should discuss uncertainty.');
    await lab.getByRole('button', { name: 'Commit decision' }).click();
    await lab.getByLabel(/What would you verify/).fill('Inspect before promising a time.');
    await lab.getByRole('button', { name: 'Save to my portfolio' }).click();
    await expect(lab.locator('.history li')).toHaveCount(2);
    await page.reload();
    await expect(lab.locator('.history li')).toHaveCount(2);
    await page.setViewportSize({ width: 375, height: 812 });
    assert.ok(await lab.evaluate((node) => node.getBoundingClientRect().right <= innerWidth));
    // Visiting the original practice module without membership must not join an unrelated running session.
    await page.evaluate(() => {
      const key = 'ante-original-preview-documents-v1',
        data = JSON.parse(localStorage.getItem(key));
      // joinClass writes to users and the group roster. A stale legacy profile cannot retain access.
      data['users/preview-student'].memberOfGroups = [];
      data['groups/ukazkova-trida'].studentIds = [];
      data['practical_sessions/unrelated'] = {
        groupId: 'another-school',
        status: 'active',
        startTime: Date.now(),
      };
      localStorage.setItem(key, JSON.stringify(data));
    });
    await page.getByRole('button', { name: 'Výcvik', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Zatím nejste v žádné třídě' })).toBeVisible();
    await page.getByRole('button',{name:'Připojit se k třídě',exact:true}).click();
    const joinDialog = page.getByRole('dialog',{name:'Připojit se k třídě'});
    await expect(joinDialog.getByRole('textbox',{name:'Kód třídy'})).toBeVisible();
    await joinDialog.getByRole('button',{name:'Zavřít'}).click();
    assert.deepEqual(
      await page.evaluate(
        () =>
          JSON.parse(localStorage.getItem('ante-original-preview-documents-v1'))['users/preview-student']
            .memberOfGroups,
      ),
      [],
    );
    await page.getByRole('link', { name: /Rozhodovací laboratoř/ }).click();
    await expect(lab.getByRole('heading', { name: 'Rozhodovací laboratoř' })).toBeVisible();
    await page.getByRole('button',{name:'Přehled',exact:true}).click();
    await page.reload();
    await expect(page.locator('student-today').getByRole('heading',{name:'Zatím nejste v žádné třídě'})).toBeVisible();
    assert.deepEqual(errors, []);
  },
);
