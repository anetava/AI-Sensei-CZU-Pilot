import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium, expect} from '@playwright/test';
import {buildOriginalPreview} from '../tools/build-original-preview.mjs';

const origin = 'http://127.0.0.1:8412';
const storageKey = 'ante-original-preview-documents-v1';
const a = 'editor-a';
const b = 'editor-b';
const question = {question_text:'Jaký máte důkaz?', options:['Měření', 'Odhad'], correct_option_index:0};
const line = {speaker:'Host', text:'Záznam ze školního měření.'};

async function openLesson(page, id) {
    await page.evaluate(id => { location.hash = 'editor/' + id; }, id);
    const editor = page.locator('lesson-editor');
    const title = editor.locator('[data-tour="editor-header"] input');
    await expect(title).toBeVisible();
    return {editor, title};
}

function savedLesson(page, id) {
    return page.evaluate(({storageKey, id}) => JSON.parse(localStorage.getItem(storageKey))['lessons/' + id], {storageKey, id});
}

test('original teacher lesson editor preserves document and author boundaries across pending saves', {timeout: 95000}, async t => {
    const dir = await mkdtemp(join(tmpdir(), 'ante-lesson-writes-'));
    t.after(() => rm(dir, {recursive:true, force:true}));
    const output = process.env.ANTE_ORIGINAL_PREVIEW_DIST || await buildOriginalPreview(join(dir, 'dist'));
    const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE || undefined});
    t.after(() => browser.close());

    async function setup(t) {
        const context = await browser.newContext();
        t.after(() => context.close());
        await context.route('**/*', route => {
            const url = new URL(route.request().url());
            if (url.origin !== origin) return route.abort();
            return route.fulfill({path:join(output, url.pathname === '/' ? 'index.html' : url.pathname)});
        });
        const enter = async () => {
            const page = await context.newPage();
            await page.goto(origin);
            await page.locator('#preview-accounts button[data-role="professor"]').click();
            await page.locator('professor-app').waitFor();
            return page;
        };
        const page = await enter();
        await page.evaluate(({storageKey, a, b, question, line}) => {
            const records = JSON.parse(localStorage.getItem(storageKey));
            const common = {ownerId:'preview-ucitel', createdAt:'2026-01-01', isPublished:false, assignedToGroups:[], files:[]};
            records['lessons/' + a] = {...common, id:a, title:'Lekce A', text_content:'Původní text A', test:[question], podcast_script:[line]};
            records['lessons/' + b] = {...common, id:b, title:'Lekce B', text_content:'', test:[], podcast_script:[]};
            localStorage.setItem(storageKey, JSON.stringify(records));
        }, {storageKey, a, b, question, line});
        return {page, enter};
    }

    await t.test('the creation wizard saves exactly one draft and preserves its fields after the first class assignment', async t => {
        const {page} = await setup(t);
        const lessonPaths = () => page.evaluate(key => Object.keys(JSON.parse(localStorage.getItem(key))).filter(path => path.startsWith('lessons/')), storageKey);
        const before = await lessonPaths();
        await page.evaluate(() => { location.hash = 'editor'; });
        const editor = page.locator('lesson-editor');
        const fields = {title:'Měření teploty ve školním dvoře', subject:'Přírodopis', topic:'Srovnání půdy ve stínu a na slunci'};
        await editor.getByPlaceholder('Např. Úvod do marketingu').fill(fields.title);
        await editor.getByPlaceholder('Např. Dějepis').fill(fields.subject);
        await editor.getByLabel('Popis lekce').fill(fields.topic);
        assert.deepEqual(await lessonPaths(), before);
        const create = editor.getByRole('button', {name:/Vytvořit koncept/});
        // Two activations during the same pending write must reuse the newly allocated document.
        await create.evaluate(button => { button.click(); button.click(); });
        await expect(page).toHaveURL(/#editor\/[^/]+$/);
        const id = decodeURIComponent(new URL(page.url()).hash.split('/')[1]);
        assert.deepEqual((await lessonPaths()).filter(path => !before.includes(path)), ['lessons/' + id]);
        const draft = {id, ...fields, ownerId:'preview-ucitel', isPublished:false, status:'draft'};
        assert.deepEqual((await savedLesson(page, id)).assignedToGroups, []);
        const assigned = editor.getByRole('checkbox', {name:'Ukázková třída'});
        await assigned.check();
        await expect.poll(() => savedLesson(page, id)).toMatchObject({...draft, assignedToGroups:['ukazkova-trida']});
        await page.reload();
        await expect(editor.locator('[data-tour="editor-header"] input')).toHaveValue(fields.title);
        await expect(assigned).toBeChecked();
        assert.deepEqual((await lessonPaths()).filter(path => !before.includes(path)), ['lessons/' + id]);
    });

    await t.test('changing route during typing saves both edits to A and leaves empty B intact', async t => {
        const {page} = await setup(t);
        const {editor, title} = await openLesson(page, a);
        const originalB = await savedLesson(page, b);
        await title.fill('Upravený název A');
        await editor.getByRole('button', {name:/Textový obsah/}).click();
        const text = editor.locator('[contenteditable="true"]');
        await text.fill('Upravené zadání pouze pro lekci A.');
        // Both edits are still debounced. Switch through the actual hash router in this tab.
        await page.evaluate(id => { location.hash = 'editor/' + id; }, b);
        await expect(title).toHaveValue('Lekce B');
        await expect.poll(() => savedLesson(page, a)).toMatchObject({title:'Upravený název A', text_content:'Upravené zadání pouze pro lekci A.', test:[question], podcast_script:[line]});
        assert.deepEqual(await savedLesson(page, b), originalB);
        await page.reload();
        await expect(title).toHaveValue('Lekce B');
        await expect(editor.getByRole('button', {name:/Podcast/})).toContainText('Vytvořit obsah');
    });

    await t.test('deleting the last test question and podcast line survives a reload', async t => {
        const {page} = await setup(t);
        const {editor} = await openLesson(page, a);
        await editor.getByRole('button', {name:/Závěrečný test/}).click();
        await editor.getByTitle('Odebrat otázku').click();
        await editor.locator('professor-header-editor button').first().click();
        await editor.getByRole('button', {name:/Podcast/}).click();
        await editor.locator('[data-tour="audio-script-list"]').getByTitle('Smazat').click();
        await expect.poll(() => savedLesson(page, a)).toMatchObject({test:[], podcast_script:[], text_content:'Původní text A'});
        await page.reload();
        for (const name of [/Závěrečný test/, /Podcast/]) {
            await expect(editor.getByRole('button', {name})).toContainText('Vytvořit obsah');
        }
    });

    await t.test('publishing immediately after class selection preserves another tab’s saved edit', async t => {
        const {page, enter} = await setup(t);
        const {editor, title} = await openLesson(page, b);
        const other = await enter();
        const otherLesson = await openLesson(other, b);
        await otherLesson.title.fill('Aktualizováno v druhé kartě');
        await expect.poll(() => savedLesson(other, b)).toMatchObject({title:'Aktualizováno v druhé kartě'});
        // The first tab still displays its older copy of this document.
        await expect(title).toHaveValue('Lekce B');
        await editor.getByRole('checkbox', {name:'Ukázková třída'}).check();
        await editor.getByRole('button', {name:/Koncept/}).click();
        await expect.poll(() => savedLesson(page, b)).toMatchObject({title:'Aktualizováno v druhé kartě', ownerId:'preview-ucitel', assignedToGroups:['ukazkova-trida'], isPublished:true, status:'published'});
        await page.reload();
        await expect(title).toHaveValue('Aktualizováno v druhé kartě');
        await expect(editor.getByRole('checkbox', {name:'Ukázková třída'})).toBeChecked();
    });

    await t.test('changing account before autosave prevents a write under the student identity', async t => {
        const {page} = await setup(t);
        const {title} = await openLesson(page, b);
        const original = await savedLesson(page, b);
        await page.clock.install();
        await title.fill('Rozpracovaná změna před odhlášením');
        await page.locator('professor-header .cabinet-account summary').click();
        await page.locator('professor-header').getByRole('button',{name:'Odhlásit se'}).click();
        await page.locator('#preview-accounts button[data-role="student"]').click();
        await page.locator('student-dashboard').waitFor();
        await page.clock.runFor(2500);
        assert.deepEqual(await savedLesson(page, b), original);
    });
});
