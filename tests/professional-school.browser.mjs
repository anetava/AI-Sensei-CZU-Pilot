import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, expect } from '@playwright/test';
import { buildOriginalPreview } from '../tools/build-original-preview.mjs';

test('school roles complete a shared mentoring record and a reviewed placement in the actual cabinet', {timeout: 95000}, async t => {
  const temp = await mkdtemp(join(tmpdir(), 'ante-school-'));
  t.after(() => rm(temp,{recursive:true,force:true}));
  const site = process.env.ANTE_ORIGINAL_PREVIEW_DIST || await buildOriginalPreview(join(temp,'site'));
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE || undefined});
  t.after(() => browser.close());
  const context = await browser.newContext({viewport:{width:1366,height:850}});
  const origin = 'http://127.0.0.1:39552';
  const unexpected = [];
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) {
      unexpected.push(url.hostname);
      return route.abort();
    }
    const asset = url.pathname.endsWith('/') ? url.pathname+'index.html' : url.pathname;
    return route.fulfill({path:join(site,asset)});
  });
  async function enter(role, page, desk='') {
    const tab = await context.newPage();
    tab.setDefaultTimeout(7500);
    tab.on('pageerror', e => unexpected.push(e.message));
    const url = new URL('/', origin);
    url.searchParams.set('institution','horizont');
    url.searchParams.set('previewRole',role);
    if (desk) url.searchParams.set('schoolDesk',desk);
    url.hash = page;
    await tab.goto(url.href);
    return tab;
  }

  const teacher = await enter('professor','adaptio/mentor');
  const topic = 'Pozorování zpětné vazby v dílně';
  await teacher.getByLabel('Téma setkání').fill(topic);
  await teacher.getByLabel('Cíl a kritérium pozorování').fill('Student pojmenuje jeden znak výsledku své práce.');
  await teacher.getByRole('button',{name:'Sdílet s přiděleným mentorem'}).click();
  await expect(teacher.getByRole('heading',{name:topic})).toBeVisible();

  const mentor = await enter('mentor','adaptio/mentor');
  const record = mentor.locator('article').filter({has:mentor.getByRole('heading',{name:topic})});
  await record.getByText('Připojit zpětnou vazbu',{exact:true}).click();
  const feedback = 'Všimla jsem si, že jste žákovi nechal čas na opravu.';
  await record.getByLabel('Zpětná vazba',{exact:true}).fill(feedback);
  await record.getByRole('button',{name:'Uložit společný zápis'}).click();
  await expect(record.getByText(feedback,{exact:true})).toBeVisible();
  await teacher.reload();
  await expect(teacher.getByText(feedback,{exact:true})).toBeVisible();

  const instructor = await enter('instructor','');
  const title = 'Odborné pozorování na pracovišti';
  await instructor.getByLabel('Název nabídky').fill(title);
  await instructor.getByLabel('Pracoviště, náplň a domluva účasti').fill('Modelová dílna, společné pozorování a metodický rozbor.');
  await instructor.getByRole('button',{name:'Předat škole ke schválení'}).click();
  await expect(instructor.getByRole('heading',{name:title})).toBeVisible();
  await teacher.goto(origin+'/?institution=horizont#adaptio/placements');
  await expect(teacher.getByRole('heading',{name:'Schválené nabídky partnerských pracovišť'})).toBeVisible();
  await expect(teacher.getByRole('heading',{name:title})).toHaveCount(0);

  const director = await enter('director','');
  await expect(director.getByRole('heading',{name:'Vedení školy'})).toBeVisible();
  await expect(director.locator('professor-app')).toHaveCount(0);
  await director.getByRole('button',{name:'Partnerské stáže'}).click();
  const offer = director.locator('li').filter({has:director.getByRole('heading',{name:title})});
  await offer.getByRole('button',{name:'Schválit nabídku',exact:true}).click();
  await expect(offer.getByRole('button',{name:'Stáhnout schválení'})).toBeVisible();
  await teacher.reload();
  await expect(teacher.getByRole('heading',{name:title})).toBeVisible();

  await director.getByRole('button',{name:'Výuka a odborný výcvik'}).click();
  await expect(director.getByRole('heading',{name:'Doložené výukové aktivity'})).toBeVisible();
  await expect(director.getByText(feedback,{exact:true})).toHaveCount(0);
  const theme = director.getByRole('button',{name:'Tmavý režim',exact:true});
  await theme.click();
  await expect(theme).toHaveAttribute('aria-pressed','true');
  await director.setViewportSize({width:375,height:812});
  assert.ok(await director.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth+1));

  await director.locator('school-professional-portal').getByRole('link',{name:'Správa ukázkové školy'}).click();
  await expect(director.getByRole('heading',{name:'Správa instituce'})).toBeVisible();
  await director.getByRole('link',{name:'Vedení školy'}).click();
  await expect(director.getByRole('heading',{name:'Vedení školy'})).toBeVisible();
  const forbidden = await enter('professor','leadership','leadership');
  await expect(forbidden.getByRole('alert')).toContainText('členství');
  assert.deepEqual(unexpected,[]);
});
