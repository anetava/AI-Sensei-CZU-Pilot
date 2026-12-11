import test from 'node:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { expect, chromium } from '@playwright/test';
import { buildOriginalPreview } from '../tools/build-original-preview.mjs';

test('the original dashboard and planner react to lessons in the fifteenth class and keep a shared lesson once', {timeout:90000}, async t => {
    const temp = await mkdtemp(join(tmpdir(),'ante-many-groups-'));
    t.after(() => rm(temp,{recursive:true,force:true}));
    const site = process.env.ANTE_ORIGINAL_PREVIEW_DIST || await buildOriginalPreview(join(temp,'site'));
    const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE || undefined});
    t.after(() => browser.close());
    const page = await browser.newPage();
    const origin='http://127.0.0.1:4899';
    await page.route('**/*',route=>{
        const url=new URL(route.request().url());
        if (url.origin!==origin) return route.abort();
        return route.fulfill({path:join(site,url.pathname==='/'?'index.html':url.pathname)});
    });
    await page.goto(origin);
    await page.locator('#preview-accounts button[data-role="student"]').click();
    await page.locator('student-dashboard').waitFor();
    await page.evaluate(()=>{
        const key='ante-original-preview-documents-v1', records=JSON.parse(localStorage.getItem(key));
        const classes=Array.from({length:15},(_,i)=>'section-'+String(i).padStart(2,'0'));
        records['users/preview-student'].memberOfGroups=classes;
        const add=(id,title,groups,date,isPublished=true)=>{
            records['lessons/'+id]={id,title,subject:'Práce se zdroji',ownerId:'preview-ucitel',assignedToGroups:groups,createdAt:date,isPublished};
        };
        add('both','Ve dvou třídách',[classes[1],classes[14]],'2025-01-02');
        add('later','Patnáctá třída',[classes[14]],'2025-04-04');
        add('draft','Nepublikovaný návrh',[classes[14]],'2025-04-05',false);
        localStorage.setItem(key,JSON.stringify(records)); window.dispatchEvent(new StorageEvent('storage',{key}));
    });
    await expect(page.getByRole('heading',{name:'Patnáctá třída'})).toBeVisible();
    await page.getByText('Moje lekce',{exact:true}).first().click();
    const list=page.locator('student-lesson-list');
    await expect(list.getByText('Patnáctá třída',{exact:true})).toHaveCount(1);
    await expect(list.getByText('Ve dvou třídách',{exact:true})).toHaveCount(1);
    await expect(list).not.toContainText('Nepublikovaný návrh');
    await page.evaluate(()=>{
        const key='ante-original-preview-documents-v1', records=JSON.parse(localStorage.getItem(key));
        records['users/preview-student'].memberOfGroups=['section-01'];
        localStorage.setItem(key,JSON.stringify(records)); window.dispatchEvent(new StorageEvent('storage',{key}));
    });
    await expect(list.getByText('Patnáctá třída',{exact:true})).toHaveCount(0);
    await expect(list.getByText('Ve dvou třídách',{exact:true})).toHaveCount(1);
    await page.getByText('Přehled',{exact:true}).first().click();
    await expect(page.getByRole('heading',{name:'Ve dvou třídách'})).toBeVisible();
});
