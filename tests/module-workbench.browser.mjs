import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, mkdir, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium, expect} from '@playwright/test';
import {buildOriginalPreview} from '../tools/build-original-preview.mjs';
import {moduleGroups} from '../public/js/shared/module-directory.mjs';

test('teachers inspect an outcome for every available activity and open the same module; students resume their own assignment', {timeout:90000}, async t=>{
  const dir=await mkdtemp(join(tmpdir(),'ante-workbench-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const site=process.env.ANTE_ORIGINAL_PREVIEW_DIST || await buildOriginalPreview(join(dir,'site'));
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE || undefined});
  t.after(()=>browser.close());
  const context=await browser.newContext({viewport:{width:1440,height:940},deviceScaleFactor:1});
  const origin='http://127.0.0.1:40743', errors=[];
  await context.route('**/*',route=>{
    const url=new URL(route.request().url());
    return url.origin===origin ? route.fulfill({path:join(site,url.pathname==='/'?'index.html':url.pathname)}) : route.abort();
  });
  async function enter(role,hash) {
    const page=await context.newPage();
    page.on('pageerror',err=>errors.push(err.message));
    await page.goto(origin+'/?previewRole='+role+'&institution=horizont#'+hash);
    return page;
  }
  const teacher=await enter('professor','dashboard');
  const nav=teacher.locator('professor-navigation:visible .cabinet-nav');
  await expect(nav.getByRole('link')).toHaveCount(5);
  await expect(teacher.locator('ante-module-workbench')).toHaveCount(0);
  await nav.locator('[data-view=resources]').click();
  await teacher.getByRole('link',{name:'Prohlédnout všechny ukázky'}).click();
  const workbench=teacher.locator('ante-module-workbench');
  const sample=workbench.locator('article');
  await expect(sample.getByRole('heading')).toHaveText('Kontrola porce před výdejem');
  await expect.poll(()=>sample.locator('img').evaluate(i=>i.naturalWidth)).toBeGreaterThan(300);
  await expect(sample.getByRole('link',{name:/Vyplněný rozbor/})).toHaveAttribute('href','/ukazky/fotografie-vysledek.png');
  const evidence=process.env.ANTE_JOURNEY_EVIDENCE_DIR;
  if(evidence) {
    await mkdir(evidence,{recursive:true});
    await teacher.screenshot({path:join(evidence,'kabinet-moduly.png')});
  }
  const groups=workbench.locator('nav button');
  for(const [index,group] of moduleGroups.entries()) {
    await groups.nth(index).click();
    for(const id of group.routes){
      const choice=workbench.locator(`[data-preview="${id}"]`);
      await choice.click();
      await expect(choice).toHaveAttribute('aria-pressed','true');
      await expect(sample).toHaveAttribute('data-example',id);
      await expect(sample.locator('h3')).not.toBeEmpty();
      assert.ok(await sample.locator('dd').count()>=2,id);
      await expect(sample.locator('.open')).toHaveAttribute('href','#'+id);
      if (id === 'pedagogical-practice') {
        const path=await sample.getByRole('link',{name:/Vyplněné portfolio/}).getAttribute('href');
        const pdf=await teacher.evaluate(async url=>Array.from(new Uint8Array(await (await fetch(url)).arrayBuffer()).slice(0,5)),path);
        assert.equal(String.fromCharCode(...pdf),'%PDF-');
      }
    }
  }
  const find=workbench.getByRole('searchbox');
  await find.fill('hlasovat');
  await expect(sample).toHaveAttribute('data-example','live-classroom');
  await sample.locator('.open').click();
  await expect(teacher.locator('live-classroom-view')).toBeVisible();
  await expect(teacher.locator('.workbench-trail [aria-current=page]')).toHaveText('Živá hodina');
  await teacher.goBack();
  await expect(workbench).toBeVisible();
  await find.fill('nenalezitelny-predmet');
  await expect(workbench.getByRole('status')).toContainText('Žádná činnost');
  await workbench.getByRole('button',{name:'Zrušit hledání'}).click();
  await teacher.setViewportSize({width:375,height:812});
  await groups.nth(1).click();
  await workbench.locator('[data-preview=library]').focus();
  await workbench.locator('[data-preview=library]').press('Enter');
  await expect(sample).toHaveAttribute('data-example','library');
  assert.ok(await workbench.evaluate(el=>el.getBoundingClientRect().right<=innerWidth+1));
  await teacher.setViewportSize({width:320,height:780});
  const account=teacher.locator('professor-header summary');
  await account.click();
  await teacher.locator('professor-header ante-theme-switch button').click();
  await expect(teacher.locator('html')).toHaveAttribute('data-theme','dark');
  assert.ok(await teacher.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  assert.ok(await sample.evaluate(el=>el.getBoundingClientRect().right<=innerWidth+1));
  await teacher.locator('professor-header ante-theme-switch button').click();
  await account.click();
  await sample.locator('.open').click();
  await expect(teacher.locator('professor-library-view')).toBeVisible();
  await teacher.goto(origin+'/#student-profile/outside-roster');
  await expect(teacher).toHaveURL(/#students$/);
  await expect(teacher.locator('professor-student-profile-view')).toHaveCount(0);

  await teacher.goto(origin+'/#architect');
  const architect=teacher.locator('architect-view');
  await architect.getByRole('button',{name:'Otevřít modelovou mapu'}).click();
  await architect.getByRole('button',{name:'Obhájit závěr'}).click();
  await expect(architect.locator('ante-module-guide [aria-current=step]')).toHaveText('Prozkoumat vazby');
  await expect(architect).toContainText('Doložte závěr oběma hodnotami a popište jeho omezení.');
  await teacher.goto(origin+'/#admin-users');
  await expect(teacher).toHaveURL(/#dashboard$/);

  const student=await enter('student','student/lessons');
  await expect(student.locator('student-lesson-list')).toBeVisible();
  await student.goto(origin+'/#student/dashboard');
  const lesson=student.locator('[data-lesson-card=hero]');
  const id=await lesson.getAttribute('href');
  await lesson.click();
  await expect(student.locator('student-lesson-detail')).toBeVisible();
  await student.reload();
  await expect(student.locator('student-lesson-detail')).toBeVisible();
  assert.ok(student.url().endsWith(id));
  await student.goBack();
  await expect(lesson).toBeVisible();
  await student.goto(origin+'/#student/lesson/not-an-assignment');
  await expect(student).toHaveURL(/#student\/lessons$/);
  assert.deepEqual(errors,[]);
});
