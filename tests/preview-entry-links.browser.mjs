import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium,expect} from '@playwright/test';
import {buildOriginalPreview} from '../tools/build-original-preview.mjs';

test('private hosting opens sample projects, school roles and both sides of a class through fragment links', {timeout:80000},async t=>{
  const temp=await mkdtemp(join(tmpdir(),'ante-private-links-'));
  t.after(()=>rm(temp,{recursive:true,force:true}));
  const site=process.env.ANTE_ORIGINAL_PREVIEW_DIST||await buildOriginalPreview(join(temp,'dist'));
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||undefined});
  t.after(()=>browser.close());
  const ctx=await browser.newContext(), origin='http://127.0.0.1:39782', rejected=[];
  await ctx.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.origin!==origin)return route.abort();
    if(url.search){rejected.push(url.href);return route.fulfill({status:403,body:'Private entry'});}
    return route.fulfill({path:join(site,url.pathname.endsWith('/')?url.pathname+'index.html':url.pathname)});
  });
  const teacher=await ctx.newPage();
  await teacher.goto(origin+'/#ukazka/professor/hotel-snidane');
  await expect(teacher.locator('project-editor').getByRole('textbox',{name:'Název projektu'})).toHaveValue('Snídaně pro 48 hostů');
  const companion=teacher.getByRole('link',{name:'Otevřít studenta ve druhé kartě'});
  await expect(companion).toHaveAttribute('href','/#ukazka/student');
  const studentWait=ctx.waitForEvent('page');await companion.click();const student=await studentWait;
  await expect(student.locator('student-today')).toBeVisible();
  await student.reload();await expect(student.locator('student-today')).toBeVisible();
  await teacher.goto(origin+'/#ukazka/professor/seminar-dukazy');
  await expect(teacher.locator('project-editor').getByRole('textbox',{name:'Název projektu'})).toHaveValue('Co doloží změna výsledků?');
  for (const [slug,title,workedExample,prompt] of [
    ['lyceum-navstevnost','Kam nasměrovat návštěvníky?','50 a 20 průchodů za hodinu','Údaje o náhradním vstupu chybí.'],
    ['podnikani-bod-zvratu','Kolik rezervací uživí workshop?','Bod zvratu je 36 účastníků','Dodavatel zvýšil jednotkové náklady na 165 Kč.']
  ]) {
    await teacher.goto(origin+'/#ukazka/professor/'+slug);
    const project=teacher.locator('project-editor');
    await expect(project.getByLabel('Název projektu')).toHaveValue(title);
    await project.getByRole('button',{name:'Výstupy',exact:true}).click();
    await expect(project).toContainText(workedExample);
    await project.getByRole('button',{name:'Pohled studenta',exact:true}).click();
    const preview=project.getByRole('article',{name:'Náhled zadání pro studenta'});
    await expect(preview).toContainText(prompt);
    await expect(preview).not.toContainText(workedExample);
  }
  await teacher.goto(origin+'/#ukazka/professor/cestovni-ruch-itinerar');
  const studio=teacher.locator('project-editor');
  await expect(studio.getByRole('textbox',{name:'Název projektu'})).toHaveValue('Itinerář pro 24 hostů');
  await studio.getByRole('button',{name:'Výstupy',exact:true}).click();
  await expect(studio.getByText('Vlak s delším přestupem',{exact:false})).toContainText('10.05');
  await studio.getByRole('button',{name:'Pohled studenta',exact:true}).click();
  const learnerPreview=studio.getByRole('article',{name:'Náhled zadání pro studenta'});
  await expect(learnerPreview).toContainText('Přestup z vlaku trvá kvůli výluce o 25 minut déle.');
  await expect(learnerPreview).not.toContainText('10.05');
  await studio.getByRole('button',{name:'Pohled učitele',exact:true}).click();
  await studio.getByRole('button',{name:'Zveřejnit',exact:true}).click();
  await studio.getByLabel('Třída',{exact:true}).selectOption('ukazkova-trida');
  await studio.getByRole('button',{name:'Schválit a zveřejnit ve třídě'}).click();
  await student.goto(origin+'/#student/class/ukazkova-trida');
  await student.locator('student-class-detail').getByRole('heading',{name:'Itinerář pro 24 hostů'}).click();
  const work=student.locator('student-project-view');
  await work.getByRole('button',{name:'Plánovač trasy',exact:true}).click();
  const defence=work.locator('project-evidence');
  await defence.locator('[name=choice]').selectOption('0');
  await defence.locator('[name=evidence]').fill('Po výluce přijede vlak v 10.05.');
  await defence.locator('[name=reason]').fill('Autobus dodrží čas a zbývá rezerva 500 Kč.');
  await defence.locator('[name=defence]').fill('Ověřím dostupné vozidlo a místo nástupu.');
  await defence.getByRole('button',{name:'Odevzdat obhajobu učiteli'}).click();
  await expect(defence.getByText('Čeká na posouzení')).toBeVisible();
  await studio.getByRole('button',{name:'Hodnocení a reflexe'}).click();
  const review=studio.locator('project-evidence');
  await review.locator('summary').filter({hasText:'Ukázkový student'}).click();
  for(const key of ['evidence','decision','defence']) await review.locator('[name='+key+']').selectOption('2');
  await review.locator('[name=comment]').fill('Nabídka dodržela rozpočet i čas příjezdu.');
  await review.getByRole('button',{name:'Uložit posouzení'}).click();
  await expect(defence.getByText('Nabídka dodržela rozpočet i čas příjezdu.')).toBeVisible();
  const directorWait=ctx.waitForEvent('page');
  await teacher.getByLabel('Otevřít školní roli').selectOption('director');
  const director=await directorWait;
  await expect(director.locator('school-professional-portal')).toBeVisible();
  const adminWait=ctx.waitForEvent('page');await director.locator('#preview-institution').click();const admin=await adminWait;
  await expect(admin.locator('[data-role=admin]')).toHaveAttribute('aria-pressed','true');
  const companyWait=ctx.waitForEvent('page');await teacher.getByLabel('Otevřít školní roli').selectOption('employer');
  const company=await companyWait;await expect(company.getByRole('heading',{name:'ANTE Talent'})).toBeVisible();
  const candidateWait=ctx.waitForEvent('page');await company.locator('#preview-second-role').click();const candidate=await candidateWait;
  await expect(candidate.getByRole('heading',{name:'ANTE Career'})).toBeVisible();
  const enrolWait=ctx.waitForEvent('page');await candidate.getByRole('link',{name:'Založit samostatný modelový účet'}).click();const enrol=await enrolWait;
  await expect(enrol.getByRole('heading',{name:'Samostatný kariérní účet'})).toBeVisible();
  assert.deepEqual(rejected,[]);
});
