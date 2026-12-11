import test from 'node:test';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {chromium,expect} from '@playwright/test';
import {buildOriginalPreview} from '../tools/build-original-preview.mjs';

test('teacher transforms a lesson and approves its branching method before a student can save evidence', {timeout:60000},async t=>{
  const dir=await mkdtemp(join(tmpdir(),'ante-methods-ui-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const site=process.env.ANTE_ORIGINAL_PREVIEW_DIST || await buildOriginalPreview(join(dir,'site'));
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE || undefined});
  t.after(()=>browser.close());
  const context=await browser.newContext();
  const origin='http://localhost:4217';
  await context.route('**/*',route=>{
    const url=new URL(route.request().url());
    return url.origin===origin ? route.fulfill({path:join(site,url.pathname==='/'?'index.html':url.pathname)}) : route.abort();
  });
  const teacher=await context.newPage(),student=await context.newPage();
  const errors=[];
  for(const page of [teacher,student]) page.on('pageerror',err=>errors.push(err.message));
  await teacher.goto(origin);
  await teacher.getByRole('button',{name:'Vstoupit jako ukázkový učitel'}).click();
  await teacher.goto(origin+'/#editor/overeni-zdroje');
  await teacher.getByRole('button',{name:/^(Připravit|Upravit) scénář$/}).click();
  const editor=teacher.locator('editor-method-scenario');
  await editor.getByLabel('Cíle učení (každý na nový řádek)').fill('Určíte původ tvrzení.');
  await editor.getByLabel('Výuková metoda').selectOption('inquiry');
  await editor.getByLabel('Čas v minutách',{exact:true}).first().fill('37');
  await editor.getByRole('button',{name:/Sestavit návrh|Přestavět návrh/}).click();
  await editor.getByLabel('Výuková metoda').selectOption('case');
  await expect(editor.getByRole('button',{name:'Schválit a uložit do lekce'})).toBeDisabled();
  await editor.getByRole('button',{name:'Přestavět návrh podle nastavení'}).click();
  await expect(editor.getByLabel('Cíle učení (každý na nový řádek)')).toHaveValue('Určíte původ tvrzení.');
  await editor.locator('[name=p1-action]').fill('Porovnejte výpověď svědka s datem vzniku zprávy.');
  await editor.locator('[name=task-b]').fill('Vyhledejte dvě nezávislé výpovědi.');
  await editor.getByRole('button',{name:'Schválit a uložit do lekce'}).click();
  await expect(editor.getByRole('status')).toHaveText('Schváleno a uloženo v lekci.');
  await teacher.reload();
  await teacher.getByRole('button',{name:'Upravit scénář'}).click();
  await expect(editor.locator('[name=p1-action]')).toHaveValue('Porovnejte výpověď svědka s datem vzniku zprávy.');

  await student.goto(origin);
  await student.getByRole('button',{name:'Vstoupit jako ukázkový student'}).click();
  async function openScenario() {
    await student.getByText('Moje třídy',{exact:true}).first().click();
    await student.locator('student-classes-view').getByText('Ukázková třída',{exact:true}).click();
    await student.locator('student-class-detail').getByText('Jak ověřit zdroj',{exact:true}).click();
    await student.getByRole('button',{name:/Výukový scénář/}).first().click();
  }
  await openScenario();
  const work=student.locator('student-method-scenario');
  await expect(work).toContainText('Porovnejte výpověď svědka s datem vzniku zprávy.');
  await work.getByRole('radio',{name:'Nezávislý pozorovatel'}).check();
  await work.getByLabel('Váš výstup').first().fill('Dopis byl napsán až po události.');
  await work.getByRole('button',{name:'Uložit výstup'}).first().click();
  await expect(work).toContainText('1 / 3');
  await expect(work).toContainText('Vyhledejte dvě nezávislé výpovědi.');
  await student.reload();
  await openScenario();
  await expect(work.getByLabel('Váš výstup').first()).toHaveValue('Dopis byl napsán až po události.');
  await expect(work.getByRole('radio',{name:'Nezávislý pozorovatel'})).toBeChecked();
  assert.deepEqual(errors,[]);
});
