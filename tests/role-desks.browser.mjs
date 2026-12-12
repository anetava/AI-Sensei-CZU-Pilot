import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, mkdir, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium,expect} from '@playwright/test';
import {buildOriginalPreview} from '../tools/build-original-preview.mjs';

test('role workspaces turn personal submissions, school decisions and approved opportunities into direct next steps', {timeout:110000},async t=>{
    const temp=await mkdtemp(join(tmpdir(),'ante-role-desks-'));
    t.after(()=>rm(temp,{recursive:true,force:true}));
    const site=process.env.ANTE_ORIGINAL_PREVIEW_DIST||await buildOriginalPreview(join(temp,'site'));
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||undefined});
    t.after(()=>browser.close());
    const context=await browser.newContext({viewport:{width:1440,height:940}});
    const origin='http://127.0.0.1:39752';
    await context.route('**/*',route=>{
        const url=new URL(route.request().url());
        return url.origin===origin?route.fulfill({path:join(site,url.pathname==='/'?'index.html':url.pathname)}):route.abort();
    });
    const errors=[];
    async function enter(role,hash,extras={}) {
        const tab=await context.newPage();tab.on('pageerror',err=>errors.push(err.message));
        const url=new URL(origin);url.search=new URLSearchParams({previewRole:role,institution:'horizont',...extras});url.hash=hash;
        await tab.goto(url.href);return tab;
    }
    const saveTo=process.env.ANTE_ROLE_CAPTURES;
    if(saveTo)await mkdir(saveTo,{recursive:true});
    async function layouts(page,label,content) {
        for(const [size,width,height] of [['desktop',1440,940],['tablet',820,1024],['mobile',390,844]]){
            await page.setViewportSize({width,height});await expect(content).toBeVisible();
            assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1),label+' '+size+' horizontal overflow');
            if(label==='student' && size==='mobile'){
                const guide=await page.locator('guide-bot>button').boundingBox(),portfolio=await page.getByRole('button',{name:'Portfolio',exact:true}).boundingBox();
                assert.ok(guide && portfolio && guide.y+guide.height < portfolio.y,'The guide must leave mobile navigation clear');
            }
            if(saveTo)await page.screenshot({path:join(saveTo,label+'-'+size+'.png'),animations:'disabled'});
        }
        await page.setViewportSize({width:1440,height:940});
        const account=page.locator('professor-header .cabinet-account');
        const throughAccount=await account.count()>0;
        if(throughAccount)await account.locator('summary').click();
        const dark=page.getByRole('button',{name:'Tmavý režim',exact:true}).first();
        if(await dark.count()){
            await dark.click();
            if(throughAccount)await account.locator('summary').click();
            await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
            await expect(content).toBeVisible();
            if(saveTo)await page.screenshot({path:join(saveTo,label+'-dark.png'),animations:'disabled'});
            if(throughAccount)await account.locator('summary').click();
            const light=page.getByRole('button',{name:'Světlý režim',exact:true}).first();
            if(await light.count())await light.click();
            else await dark.click();
            await expect(page.locator('html')).toHaveAttribute('data-theme','light');
        }
        if(throughAccount)await account.locator('summary').click();
    }
    const learner=await enter('student','student/dashboard');
    const today=learner.locator('student-today');
    await expect(today.getByRole('heading',{name:'Moje studium'})).toBeVisible();
    await learner.evaluate(()=>{
        const key='ante-original-preview-documents-v1',data=JSON.parse(localStorage.getItem(key)),now=new Date().toISOString();
        const base='groups/ukazkova-trida/workshopHosts/preview-ucitel/photos/';
        data[base+'rozmer']={title:'Kontrola mezery ve spoji',problem:'Kde byste měřili?',closed:false,createdAt:{$previewTime:[1,0]}};
        data[base+'rozmer/answers/preview-student']={state:'revise',attempt:1,feedback:'Vysvětlete místo měření.',reviewedAt:{$previewTime:[2,0]}};
        data['quiz_submissions/osobni']={studentId:'preview-student',lessonId:'overeni-zdroje',lessonTitle:'Ověření odborného zdroje',score:2,scoreUnit:"points",totalQuestions:3,submittedAt:now};
        data['quiz_submissions/cizi']={studentId:'jiny-student',lessonTitle:'Cizí soukromá zkouška',score:1,submittedAt:now};
        data['institutions/horizont/qualityPlans/odborny-vycvik']={title:'Sjednotit hodnocení praktického výkonu',due:now.slice(0,10),status:'active',version:1,criterion:'Dva instruktoři použijí společná kritéria.',action:'Porovnat dvě hodnocení stejného postupu.',evidence:''};
        data['institutions/horizont/partnerOffers/praktikum']={title:'Stáž na recepci výukového hotelu',body:'Příjem objednávky a doložení pracovního postupu.',status:'proposed',ownerId:'preview-instruktor',date:now.slice(0,10),version:1};
        localStorage.setItem(key,JSON.stringify(data));
    });
    await learner.reload();
    await expect(today.getByRole('link',{name:'Dopracovat řešení'})).toHaveAttribute('href',/#student\/practice-photo\/ukazkova-trida\/rozmer$/);
    await expect(today).toContainText('Vysvětlete místo měření.');await expect(today).toContainText('67 %');await expect(today).not.toContainText('Cizí soukromá zkouška');
    await layouts(learner,'student',today.getByRole('heading',{name:'Moje studium'}));
    const assignedLesson=today.locator('[data-lesson-card="hero"]');
    const assignedHash=await assignedLesson.getAttribute('href');
    await assignedLesson.click();
    await expect(learner.locator('student-lesson-detail')).toBeVisible();
    await learner.reload();
    await expect(learner.locator('student-lesson-detail')).toBeVisible();
    assert.ok(learner.url().endsWith(assignedHash));
    await learner.goBack();
    await expect(assignedLesson).toBeVisible();
    await today.getByRole('link',{name:'Moje portfolio',exact:true}).click();
    await expect(learner).toHaveURL(/#student\/portfolio$/);
    await expect(learner.locator('case-studio-view').getByRole('heading',{name:'Moje kompetenční portfolio'})).toBeVisible();

    const director=await enter('director','leadership',{schoolDesk:'leadership'});
    const leadership=director.locator('growth-leadership'), agenda=leadership.locator('.school-agenda');
    await expect(agenda.getByText('Stáž na recepci výukového hotelu')).toBeVisible();
    await expect(agenda.getByText('Sjednotit hodnocení praktického výkonu')).toBeVisible();
    await layouts(director,'vedeni',agenda.getByRole('heading',{name:'Co potřebuje rozhodnutí školy'}));
    await agenda.getByRole('button',{name:'Posoudit nabídku'}).click();
    const offer=leadership.getByRole('listitem').filter({has:director.getByRole('heading',{name:'Stáž na recepci výukového hotelu'})});
    await offer.getByRole('button',{name:'Schválit nabídku',exact:true}).click();
    await expect(offer.getByRole('button',{name:'Stáhnout schválení'})).toBeVisible();
    await leadership.getByRole('button',{name:'K rozhodnutí',exact:true}).click();
    await expect(agenda).not.toContainText('Stáž na recepci výukového hotelu');
    await agenda.getByRole('button',{name:'Otevřít plán'}).first().click();
    await expect(leadership.getByLabel('Název priority')).toHaveValue('Sjednotit hodnocení praktického výkonu');

    const employer=await enter('employer','talent',{careerDesk:'1'});
    const company=employer.locator('ante-career-workspace');
    await expect(company.getByRole('heading',{name:'ANTE Talent'})).toBeVisible();
    await company.getByRole('button',{name:'Spolupráce se školami'}).click();
    await expect(company.getByRole('heading',{name:'Partnerská praxe ve škole'})).toBeVisible();
    await layouts(employer,'firma',company.getByRole('button',{name:'Připravit odborný projekt'}));
    await company.getByRole('button',{name:'Připravit odborný projekt'}).click();
    await expect(company.getByRole('combobox',{name:'Druh příležitosti',exact:true})).toHaveValue('project');
    const candidate=await enter('candidate','career',{careerDesk:'1'}), career=candidate.locator('ante-career-workspace');
    await expect(career.getByRole('heading',{name:'ANTE Career'})).toBeVisible();
    await layouts(candidate,'kariera',career.getByRole('heading',{name:'Příležitosti'}));
    await expect(career.getByRole('button',{name:'Spolupráce se školami'})).toHaveCount(0);

    await candidate.evaluate(()=>{
        const key='ante-original-preview-documents-v1', records=JSON.parse(localStorage.getItem(key));
        records['lessons/porovnani-porci']={title:'Porovnání hmotnosti porcí',ownerId:'preview-ucitel',isPublished:true,assignedToGroups:['ukazkova-trida']};
        for(const [index,lessonId,points] of [[0,'porovnani-porci',2],[1,'porovnani-porci',4],[2,'porovnani-porci',8],[3,'overeni-zdroje',3]]){
            records['test_submissions/cvicny-vysledek-'+index]={studentId:'preview-student',classId:'ukazkova-trida',lessonId,score:points,scoreUnit:'points',totalQuestions:10};
        }
        localStorage.setItem(key,JSON.stringify(records));
    });
    const teacher=await enter('professor','analytics'), insights=teacher.locator('professor-analytics-view');
    await insights.getByRole('button',{name:'Vytvořit zprávu'}).click();
    await expect(insights.locator('#knowledgeChart')).toBeVisible();
    await expect(insights.getByLabel('Detail lekce')).toBeVisible();
    const topic=insights.getByLabel('Detail lekce');
    await expect(topic).toHaveValue('0');
    await topic.selectOption('1');
    await expect(insights.locator('.guidance')).toContainText('50 %');
    const point=await insights.evaluate(el=>{
        const chart=el._knowledgeChart,bar=chart.getDatasetMeta(0).data[0];
        return {x:(bar.base+bar.x)/2,y:bar.y};
    });
    await insights.locator('#knowledgeChart').click({position:point});
    await expect(topic).toHaveValue('0');
    await expect(insights.locator('.guidance')).toContainText('66,7 %');
    await teacher.reload();
    await expect(insights.getByLabel('Detail lekce')).toHaveValue('0');
    await expect(insights.locator('.guidance')).toContainText('66,7 %');
    await layouts(teacher,'analyza',insights.getByRole('heading',{name:'Přehled výuky'}));
    await insights.getByRole('link',{name:'Otevřít vybranou třídu'}).click();
    await expect(teacher).toHaveURL(/#class-detail\/ukazkova-trida$/);
    assert.deepEqual(errors,[]);
});
