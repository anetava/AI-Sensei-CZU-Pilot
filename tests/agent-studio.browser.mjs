import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium, expect} from '@playwright/test';
import {buildOriginalPreview} from '../tools/build-original-preview.mjs';

test('teacher turns a source-based agent draft into a published method lesson and receives the completed student work', {timeout: 75000}, async t => {
    const temp = await mkdtemp(join(tmpdir(), 'ante-studio-'));
    t.after(() => rm(temp, {recursive:true, force:true}));
    const output = process.env.ANTE_ORIGINAL_PREVIEW_DIST || await buildOriginalPreview(join(temp, 'dist'));
    const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE || undefined});
    t.after(()=>browser.close());
    const context = await browser.newContext({viewport:{width:950, height:800}});
    const page = await context.newPage();
    const origin='http://127.0.0.1:8397';
    const external=[];
    await context.route('**/*', route=>{
        const url=new URL(route.request().url());
        if (url.origin!==origin) {external.push(url.origin); return route.abort();}
        return route.fulfill({path:join(output,url.pathname==='/'?'index.html':url.pathname)});
    });
    await page.goto(origin);
    await page.getByRole('button',{name:'Vstoupit jako ukázkový učitel'}).click();
    await page.locator('professor-app').waitFor();
    await page.goto(origin+'/#agent-studio');
    const studio=page.locator('agent-studio-view');
    await expect(studio.getByRole('heading',{name:'Studio agentů'})).toBeVisible();
    await expect(studio.getByRole('button',{name:'Vytvořit pomocí AI'})).toBeDisabled();
    await studio.getByLabel('Název agenta a konceptu').fill('Dílna argumentace');
    await studio.getByLabel('Co mají studenti dokázat?').fill('Zdůvodnit volbu důvěryhodného zdroje.');
    await studio.getByLabel('Povolený zdroj').selectOption('overeni-zdroje');
    await studio.getByLabel('Diferenciace').uncheck();
    await studio.getByRole('button',{name:'Uložit nastavení'}).click();
    await expect(studio.getByRole('status')).toContainText('uloženo');
    await page.reload();
    await studio.getByLabel('Uložené nastavení').selectOption({label:'Dílna argumentace'});
    await expect(studio.getByLabel('Povolený zdroj')).toHaveValue('overeni-zdroje');
    await expect(studio.getByLabel('Diferenciace')).not.toBeChecked();
    await studio.getByRole('button',{name:'Připravit ze šablony'}).click();
    await expect(studio.getByRole('heading',{name:'Kontrola návrhu'})).toBeVisible();
    await expect(studio.locator('.output')).toHaveCount(2);
    const edited='Porovnejte dvě tvrzení a vysvětlete svoji volbu pomocí důkazů ze zdroje.';
    await studio.locator('.output textarea').first().fill(edited);
    await studio.getByRole('button',{name:'Schválit a uložit nový koncept'}).click();
    const link=studio.getByRole('link',{name:'Otevřít v editoru'});
    await expect(link).toBeVisible();
    const id=(await link.getAttribute('href')).split('/').pop();
    const records=await page.evaluate(()=>JSON.parse(localStorage.getItem('ante-original-preview-documents-v1')));
    assert.equal(records['lessons/'+id].isPublished,false);
    assert.deepEqual(records['lessons/'+id].assignedToGroups,[]);
    assert.ok(records['lessons/'+id].text_content.includes(edited));
    assert.equal(records['lessons/overeni-zdroje'].isPublished,true);
    await page.reload();
    await studio.getByRole('link',{name:'Otevřít v editoru'}).click();
    const lesson = page.locator('lesson-editor');
    await expect(lesson).toBeVisible();
    await lesson.getByRole('button', {name:'Připravit scénář'}).click();
    const method = page.locator('editor-method-scenario');
    await method.getByLabel('Cíle učení (každý na nový řádek)').fill('Zdůvodníte rozhodnutí pomocí zdroje.');
    await method.getByLabel('Výuková metoda').selectOption('case');
    await method.getByRole('button', {name:/Sestavit návrh/}).click();
    await method.getByRole('button', {name:'Schválit a uložit do lekce'}).click();
    await expect(method.getByRole('status')).toContainText('Schváleno');
    await method.getByRole('button', {name:'Zpět do lekce'}).click();
    await lesson.getByRole('checkbox', {name:'Ukázková třída'}).check();
    await lesson.getByRole('button', {name:/Koncept/}).click();
    await expect.poll(() => page.evaluate(key => {
        const saved = JSON.parse(localStorage.getItem('ante-original-preview-documents-v1'))['lessons/' + key];
        return {published:saved?.isPublished, assigned:saved?.assignedToGroups?.length, scenario:Boolean(saved?.methodScenario?.revision)};
    }, id)).toEqual({published:true, assigned:1, scenario:true});
    const openStudent = page.getByRole('link',{name:'Otevřít studenta ve druhé kartě'});
    const studentTab = context.waitForEvent('page');
    await openStudent.click();
    const student = await studentTab;
    await student.getByText('Moje třídy',{exact:true}).first().click();
    await student.locator('student-classes-view').getByText('Ukázková třída',{exact:true}).click();
    await student.locator('student-class-detail').getByText('Dílna argumentace',{exact:true}).click();
    await student.getByRole('button',{name:/Výukový scénář/}).first().click();
    const work = student.locator('student-method-scenario');
    await expect(work).toContainText('Zdůvodníte rozhodnutí pomocí zdroje.');
    await work.getByRole('radio').first().check();
    const responses = [
        'První zdroj uvádí původ tvrzení i způsob ověření.',
        'Ověřila jsem datum a porovnala dvě nezávislá svědectví.',
        'Přijímám první tvrzení, protože jeho původ dokládají oba prameny.'
    ];
    for (const [index,response] of responses.entries()) {
        const phase = work.locator('article').nth(index);
        await phase.getByLabel('Váš výstup').fill(response);
        await phase.getByRole('button',{name:'Uložit výstup'}).click();
        await expect(work).toContainText((index + 1) + ' / 3');
    }
    await work.getByText('Náhled odevzdání učiteli').click();
    await work.getByRole('button',{name:'Odevzdat učiteli'}).click();
    await expect(work).toContainText('Odevzdáno učiteli.');
    await lesson.getByRole('button',{name:'Upravit scénář'}).click();
    await method.getByRole('button',{name:'Zobrazit odevzdané práce této verze'}).click();
    const submissions = method.locator('method-submissions');
    await expect(submissions).toContainText('Počet odevzdaných prací · 1');
    await submissions.locator('summary').click();
    for (const response of responses) await expect(submissions).toContainText(response);
    assert.deepEqual(external,[]);
});
