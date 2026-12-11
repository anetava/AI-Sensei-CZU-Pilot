import test from 'node:test';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium,expect} from '@playwright/test';
import {buildOriginalPreview} from '../tools/build-original-preview.mjs';

test('original teacher analytics distinguishes an absent measurement and shows an actual generated class report', {timeout:60000},async t=>{
    const temp=await mkdtemp(join(tmpdir(),'ante-measures-'));
    t.after(()=>rm(temp,{recursive:true,force:true}));
    const output=process.env.ANTE_ORIGINAL_PREVIEW_DIST||await buildOriginalPreview(join(temp,'dist'));
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||undefined});
    t.after(()=>browser.close());
    const page=await browser.newPage();
    const origin='http://127.0.0.1:8513';
    await page.route('**/*',route=>{
        const url=new URL(route.request().url());
        if(url.origin!==origin) return route.abort();
        return route.fulfill({path:join(output,url.pathname==='/'?'index.html':url.pathname)});
    });
    await page.goto(origin);
    await page.getByRole('button',{name:'Vstoupit jako ukázkový učitel'}).click();
    await page.locator('professor-app').waitFor();
    await page.goto(origin+'/#analytics');
    const view=page.locator('professor-analytics-view');
    await expect(view.getByText('Platné skóre u 0 z 0 odevzdání.')).toBeVisible();
    await page.evaluate(()=>{
        const key='ante-original-preview-documents-v1', data=JSON.parse(localStorage.getItem(key));
        data['quiz_submissions/behavior-test']={studentId:'preview-student',lessonId:'overeni-zdroje',score:0.75,submittedAt:new Date().toISOString()};
        localStorage.setItem(key,JSON.stringify(data));
    });
    await page.reload();
    await expect(view.getByText('Platné skóre u 1 z 1 odevzdání.')).toBeVisible();
    await expect(view.locator('#gradesChart')).toBeVisible();
    await view.getByRole('button',{name:'Vytvořit zprávu'}).click();
    await expect(view.locator('#knowledgeChart')).toBeVisible();
    await expect(view.getByText('Počet měření: 0.')).toBeVisible();
    await view.getByRole('button',{name:'Stáhnout CSV'}).click();
    await expect(page.getByText('Pro export není dostatek měření od pěti různých studentů.')).toBeVisible();
});
