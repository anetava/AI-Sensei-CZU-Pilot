import test from 'node:test';
import {mkdtemp, rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {chromium, expect} from '@playwright/test';
import {buildOriginalPreview} from '../tools/build-original-preview.mjs';

const origin = 'http://127.0.0.1:8457';
const key = 'ante-original-preview-documents-v1';

test('a standard module becomes an assigned lesson with a real student preview and saved progress', {timeout:90000}, async t => {
    const dir = await mkdtemp(join(tmpdir(), 'ante-lesson-journey-'));
    t.after(() => rm(dir, {recursive:true, force:true}));
    const dist = process.env.ANTE_ORIGINAL_PREVIEW_DIST || await buildOriginalPreview(join(dir, 'dist'));
    const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE || undefined});
    t.after(() => browser.close());
    const context = await browser.newContext();
    await context.route('**/*', route => {
        const {origin:host, pathname} = new URL(route.request().url());
        if (host !== origin) return route.abort();
        return route.fulfill({path:join(dist, pathname === '/' ? 'index.html' : pathname)});
    });
    const teacher = await context.newPage();
    await teacher.goto(origin + '/?previewRole=professor#wizard');
    const wizard = teacher.locator('creation-wizard');
    await expect(wizard.getByLabel('Modelová ukázka výsledku')).toBeVisible();
    await wizard.getByLabel('Druh výuky').selectOption('lesson');
    const title = 'Rozbor školního měření';
    await wizard.getByLabel('Název přípravy').fill(title);
    await wizard.getByLabel('Zadání pro studenta').fill('Porovnejte tři naměřené objemy.');
    await expect(wizard.getByLabel('Náhled z vaší práce')).toContainText(title);
    await wizard.getByRole('button', {name:'Otevřít editor',exact:true}).click();
    await expect(teacher).toHaveURL(/#editor\/[\w-]+$/);
    const id = new URL(teacher.url()).hash.split('/')[1];
    const editor = teacher.locator('lesson-editor');
    await expect(editor.locator('[data-tour="editor-header"] input')).toHaveValue(title);
    await editor.getByRole('button',{name:/Textový obsah/}).click();
    const writing = editor.getByRole('textbox',{name:'Studijní text'});
    await expect(editor.getByText('Modelová ukázka studovny',{exact:true})).toBeVisible();
    const body = '## Výsledek měření\n\nPorovnejte **tři objemy** a uveďte rozdíl v mililitrech.';
    await writing.fill(body);
    const preview = editor.locator('[data-student-text-preview]');
    await expect(preview.getByRole('heading',{name:'Výsledek měření'})).toBeVisible();
    await expect(preview.locator('strong')).toHaveText('tři objemy');
    await teacher.setViewportSize({width:1440,height:940});
    const draftBox = await writing.boundingBox();
    await expect.poll(async () => (await preview.boundingBox()).x >= draftBox.x + draftBox.width).toBe(true);
    await teacher.setViewportSize({width:390,height:844});
    const mobileBox = await writing.boundingBox();
    await expect.poll(async () => (await preview.boundingBox()).y >= mobileBox.y + mobileBox.height).toBe(true);
    await teacher.setViewportSize({width:1440,height:940});
    await expect(editor.getByText('Živý náhled studovny',{exact:true})).toBeVisible();
    await editor.locator('professor-header-editor button').first().click();

    await editor.getByRole('button',{name:/^Kvíz/}).click();
    await editor.getByRole('button',{name:'Napsat první otázku kvízu'}).click();
    const question = editor.getByPlaceholder('Znění otázky');
    await question.fill('Který objem je největší?');
    const choices = editor.getByPlaceholder('Možnost odpovědi');
    for (const [index,value] of ['30 ml', '10 ml', '20 ml', '5 ml'].entries()) await choices.nth(index).fill(value);
    await expect(editor.getByLabel('Náhled z vaší práce')).toContainText('Který objem je největší?');
    await expect(editor.locator('[data-tour="ai-generate-btn"]')).toBeDisabled();
    await editor.getByRole('button',{name:'Zpět k přehledu lekce'}).click();

    const student = await context.newPage();
    await student.goto(origin + '/?previewRole=student');
    await student.getByText('Moje lekce',{exact:true}).first().click();
    const list = student.locator('student-lesson-list');
    const open = list.getByRole('button',{name:'Otevřít lekci ' + title, exact:true});
    await expect(list.locator('ante-module-guide')).toBeVisible();
    await editor.getByRole('checkbox',{name:'Ukázková třída'}).check();
    await expect(open).toHaveCount(0);
    await editor.getByRole('button',{name:/Koncept · zveřejnit/}).click();
    await open.click();
    const assessment=await teacher.evaluate(({key,id})=>{
        const docs=JSON.parse(localStorage.getItem(key));
        return {public:docs['lessons/'+id],key:docs['lessons/'+id+'/assessmentKeys/quiz']};
    },{key,id});
    await expect(assessment.public.quiz.questions[0]).not.toHaveProperty('correct_option_index');
    await expect(assessment.key).toMatchObject({indices:[0],revision:assessment.public.quizKeyRevision,ownerId:'preview-ucitel'});
    const lesson = student.locator('student-lesson-detail');
    await expect(lesson.getByRole('heading',{name:'Výsledek měření'})).toBeVisible();
    await expect(lesson.getByLabel('Průběh studia')).toContainText('0 z 2');
    await lesson.getByRole('button',{name:'Mám prostudováno'}).click();
    await expect(lesson.getByLabel('Průběh studia')).toContainText('1 z 2');
    await expect.poll(() => student.evaluate(({key,id}) => JSON.parse(localStorage.getItem(key))['students/preview-student/progress/' + id]?.completedSections, {key,id})).toEqual(['study']);
    await lesson.getByRole('button',{name:/Pokračovat na další materiál/}).click();
    await expect(lesson.locator('student-quiz')).toContainText('Který objem je největší?');
    await lesson.getByRole('radio',{name:'30 ml'}).check();
    await lesson.getByRole('button',{name:'Odevzdat kvíz'}).click();
    await expect(lesson.getByLabel('Průběh studia')).toContainText('2 z 2');
    await expect(lesson.getByLabel('Výsledek hodnocení')).toContainText('1 / 1');
    await expect(lesson).not.toContainText('Správná odpověď:');
    await teacher.reload();
    await editor.getByRole('button',{name:/^Kvíz/}).click();
    await expect(editor.getByPlaceholder('Znění otázky')).toHaveValue('Který objem je největší?');
    await editor.getByRole('button',{name:'Zpět k přehledu lekce'}).click();
    await student.goto(origin + '/?previewRole=student#student/lesson/' + id);
    await expect(lesson.getByRole('button',{name:'Splněno'})).toBeDisabled();

    await teacher.goto(origin + '/?previewRole=professor#timeline');
    await teacher.setViewportSize({width:390,height:844});
    const schedule = teacher.getByRole('form',{name:'Termín lekce'});
    await schedule.getByRole('combobox',{name:'Lekce',exact:true}).selectOption(id);
    const dateField = schedule.getByLabel('Datum a čas');
    await dateField.fill('2099-06-05T10:00');
    await schedule.getByRole('button',{name:'Uložit termín'}).focus();
    await schedule.getByRole('button',{name:'Uložit termín'}).press('Enter');
    await expect(lesson.getByText(/Lekce se otevře/)).toContainText('2099');
    await expect(dateField).toHaveValue('2099-06-05T10:00');
    await expect.poll(() => dateField.evaluate(el => el.getBoundingClientRect().right <= innerWidth)).toBe(true);
    await schedule.getByRole('button',{name:'Odebrat termín'}).click();
    await expect(lesson.getByRole('heading',{name:'Výsledek měření'})).toBeVisible();
    await expect(lesson.getByLabel('Průběh studia')).toContainText('2 z 2');
    // Separate date shapes occur in older assignments and teacher-calendar records.
    for (const field of ['availableAt','availableFrom']) {
        await teacher.evaluate(({key,id,field}) => {
            const docs = JSON.parse(localStorage.getItem(key)), data = docs['lessons/' + id];
            delete data.availableAt;
            delete data.availableFrom;
            data[field] = new Date(Date.now() + 4 * 86400000).toISOString();
            localStorage.setItem(key,JSON.stringify(docs));
        }, {key,id,field});
        await expect(lesson.getByText(/Lekce se otevře/)).toBeVisible();
        await expect(lesson.getByRole('heading',{name:'Výsledek měření'})).toHaveCount(0);
        await lesson.getByRole('button',{name:'Zpět na přehled'}).click();
        const card = list.locator('[data-lesson-card]').filter({has:student.getByRole('heading',{name:title})});
        await expect(card).toContainText('Naplánováno');
        await expect(card.getByRole('button')).toHaveCount(0);
        await student.goto(origin + '/?previewRole=student#student/lesson/' + id);
        await student.reload();
    }
});

test('the author separates historical answer keys while the published lesson stays available', {timeout:90000}, async t => {
    const dir = await mkdtemp(join(tmpdir(), 'ante-legacy-assessment-'));
    t.after(() => rm(dir, {recursive:true, force:true}));
    const dist = process.env.ANTE_ORIGINAL_PREVIEW_DIST || await buildOriginalPreview(join(dir, 'dist'));
    const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE || undefined});
    t.after(() => browser.close());
    const context = await browser.newContext();
    await context.route('**/*', route => {
        const {origin:host, pathname} = new URL(route.request().url());
        if (host !== origin) return route.abort();
        return route.fulfill({path:join(dist, pathname === '/' ? 'index.html' : pathname)});
    });
    const id = 'overeni-zdroje';
    const question = {question_text:'Který údaj je měření?',options:['Odhad','Hmotnost na váze'],correct_option_index:1};
    const teacher = await context.newPage({viewport:{width:390,height:844}});
    await teacher.goto(origin + '/?previewRole=professor');
    await teacher.waitForFunction(key=>localStorage.getItem(key)!==null,key);
    await teacher.evaluate(({key,id,question})=>{
        const docs=JSON.parse(localStorage.getItem(key));
        const lesson=docs['lessons/'+id];
        delete lesson.quiz;
        delete lesson.test;
        lesson.quizData=JSON.stringify({title:'Opakování',questions:[question]});
        lesson.content={...lesson.content,questions:[question]};
        localStorage.setItem(key,JSON.stringify(docs));
    },{key,id,question});
    await teacher.goto(origin + '/?previewRole=professor#editor/' + id);
    const editor=teacher.locator('lesson-editor');
    await expect(editor.getByRole('button',{name:'Publikováno · stáhnout'})).toBeVisible();
    const protect=editor.getByRole('button',{name:'Oddělit klíče k hodnocení'});
    await expect(protect).toBeVisible();
    await protect.click();
    await expect(protect).toHaveCount(0);
    await expect(editor.getByRole('button',{name:'Publikováno · stáhnout'})).toBeVisible();

    const assessment=await teacher.evaluate(({key,id})=>{
        const docs=JSON.parse(localStorage.getItem(key));
        const path='lessons/'+id;
        return {lesson:docs[path], quiz:docs[path+'/assessmentKeys/quiz'], test:docs[path+'/assessmentKeys/test']};
    },{key,id});
    const {correct_option_index,...visible}=question;
    await expect(assessment.lesson.quizData.questions).toEqual([visible]);
    await expect(assessment.lesson.content.questions).toEqual([visible]);
    await expect(assessment.quiz).toMatchObject({indices:[correct_option_index],revision:assessment.lesson.quizKeyRevision});
    await expect(assessment.test).toMatchObject({indices:[correct_option_index],revision:assessment.lesson.testKeyRevision});

    await editor.getByRole('button',{name:/^Kvíz/}).click();
    await expect(editor.getByPlaceholder('Znění otázky')).toHaveValue(question.question_text);
    await expect(editor.locator('input[name="correct-0"]').nth(1)).toBeChecked();
    const student=await context.newPage();
    await student.goto(origin + '/?previewRole=student#student/lesson/' + id);
    const detail=student.locator('student-lesson-detail');
    await detail.getByRole('button',{name:/Test/}).click();
    await detail.getByRole('radio',{name:'Hmotnost na váze'}).check();
    await detail.getByRole('button',{name:'Odevzdat test'}).click();
    await expect(detail.getByLabel('Výsledek hodnocení')).toContainText('1 / 1');
    await expect(detail).not.toContainText('Správná odpověď:');
});
