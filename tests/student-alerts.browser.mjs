import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { expect, chromium } from '@playwright/test';
import { buildOriginalPreview } from '../tools/build-original-preview.mjs';

test('student handles own photo notices and opens the exact assigned exercise on desktop and phone', {timeout:90000}, async t => {
    const temp=await mkdtemp(join(tmpdir(),'ante-alerts-'));
    t.after(()=>rm(temp,{recursive:true,force:true}));
    const dist=process.env.ANTE_ORIGINAL_PREVIEW_DIST || await buildOriginalPreview(join(temp,'site'));
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE || undefined});
    t.after(()=>browser.close());
    const page=await browser.newPage({viewport:{width:1360,height:840}});
    const origin='http://127.0.0.1:39582';
    await page.route('**/*',route=>{
        const url=new URL(route.request().url());
        return url.origin === origin ? route.fulfill({path:join(dist,url.pathname==='/'?'index.html':url.pathname)}) : route.abort();
    });
    const errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    await page.goto(origin+'/?previewRole=student');
    await expect(page.locator('student-dashboard')).toBeVisible();
    const photo=await readFile(join(dist,'workshop-joint.jpg'),'base64');
    await page.evaluate(photo=>{
        const key='ante-original-preview-documents-v1', data=JSON.parse(localStorage.getItem(key));
        const root='groups/ukazkova-trida/workshopHosts/preview-ucitel/photos/';
        const samples=[
            ['starší-foto','Starší zadání na dopracování',1],
            ['nové-foto','Nové zadání přesnosti spoje',2],
            ['jiz-odevzdano','Již odevzdaná práce',3],
            ['uzavrene','Uzavřený úkol bez mé odpovědi',4],
        ];
        for (const [id,title,second] of samples) {
            data[root+id]={title,alt:'Model spoje',prompt:'Ověřte přesnost.',closed:id==='uzavrene',createdAt:{$previewTime:[second,0]}};
            data[root+id+'/material/image']={jpeg:photo};
        }
        data[root+'starší-foto/answers/preview-student']={state:'revise',attempt:1,zone:4,name:'Studující',observation:'Můj popis',action:'Ověřím rozměr',feedback:'Doplňte naměřenou délku.',reviewedAt:{$previewTime:[6,0]}};
        data[root+'starší-foto/answers/někdo-jiný']={state:'revise',attempt:2,feedback:'Privátní odpověď jiné osoby.'};
        data[root+'jiz-odevzdano/answers/preview-student']={state:'submitted',attempt:1};
        data['groups/neprirazena']={title:'Cizí třída',ownerId:'preview-ucitel',studentIds:['preview-student']};
        data['groups/neprirazena/workshopHosts/preview-ucitel/photos/zakazane']={title:'Cizí zadání',closed:false,createdAt:{$previewTime:[9,0]}};
        localStorage.setItem(key,JSON.stringify(data));
    },photo);
    await page.getByRole('button',{name:'Upozornění',exact:true}).click();
    const view=page.locator('student-alerts-view');
    await expect(view.getByRole('heading',{name:'Upozornění',exact:true})).toBeVisible();
    const revised=()=>view.getByRole('listitem').filter({hasText:'Starší zadání na dopracování'});
    const fresh=()=>view.getByRole('listitem').filter({hasText:'Nové zadání přesnosti spoje'});
    await expect(revised()).toContainText('Učitel žádá dopracování');
    await expect(fresh()).toContainText('Zadání čeká na odevzdání');
    for (const other of ['Cizí zadání','Privátní odpověď jiné osoby.','Již odevzdaná práce','Uzavřený úkol bez mé odpovědi'])
        await expect(view).not.toContainText(other);
    await fresh().getByRole('button',{name:'Přednostní'}).click();
    await expect(fresh().getByRole('button',{name:'Přednostní'})).toHaveAttribute('aria-pressed','true');
    await revised().getByRole('button',{name:'Odložit do zítřka'}).click();
    await expect(view.getByText('Odložená a uzavřená upozornění (1)')).toBeVisible();
    await page.reload();
    await view.getByText('Odložená a uzavřená upozornění (1)').click();
    await expect(revised()).toContainText('Odloženo do');
    await revised().getByRole('button',{name:'Vrátit do přehledu'}).click();
    await expect(revised().getByRole('button',{name:'Uzavřít upozornění'})).toBeVisible();
    await revised().getByRole('link',{name:'Otevřít zadání k dopracování'}).click();
    const exercise=page.locator('student-linked-photo photo-exercise');
    await expect(exercise.getByRole('heading',{name:'Starší zadání na dopracování'})).toBeVisible();
    await expect(exercise).toContainText('Doplňte naměřenou délku.');
    await expect(exercise).not.toContainText('Privátní odpověď jiné osoby.');
    await exercise.getByRole('button',{name:'Uprostřed',exact:true}).click();
    await exercise.getByLabel('Co na tomto místě pozorujete?').fill('Mezera je širší než na modelu.');
    await exercise.getByLabel('Jaký další krok navrhujete a proč?').fill('Porovnám ji s rozměrem ve výkresu.');
    await exercise.getByRole('button',{name:'Odevzdat učiteli'}).click();
    await expect(exercise).toContainText('Čeká na posouzení');
    await page.setViewportSize({width:375,height:800});
    await page.getByRole('link',{name:'Upozornění',exact:true}).click();
    await expect(revised()).toHaveCount(0);
    await fresh().getByRole('button',{name:'Uzavřít upozornění'}).click();
    await expect(view.getByText('Odložená a uzavřená upozornění (1)')).toBeVisible();
    await view.getByText('Odložená a uzavřená upozornění (1)').click();
    await expect(fresh()).toContainText('Uzavřené upozornění');
    await expect(page.getByRole('link',{name:'Upozornění',exact:true})).toHaveAttribute('aria-current','page');
    await page.goto(origin+'/#student/practice-photo/neprirazena/zakazane');
    await expect(page.getByText('Toto fotografické zadání není v dostupných třídách.')).toBeVisible();
    await expect(page.locator('student-linked-photo')).toHaveCount(0);
    assert.deepEqual(errors,[]);
});
