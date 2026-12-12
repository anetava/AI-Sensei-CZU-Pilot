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
