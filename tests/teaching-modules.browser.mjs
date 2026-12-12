import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, expect } from '@playwright/test';
import { buildOriginalPreview } from '../tools/build-original-preview.mjs';

test(
    'Czech teaching modules open through the original cabinet and edited materials reach the assigned student',
    { timeout: 100000 },
    async (t) => {
        const temp = await mkdtemp(join(tmpdir(), 'ante-modules-'));
        t.after(() => rm(temp, { recursive: true, force: true }));
        const site = process.env.ANTE_ORIGINAL_PREVIEW_DIST || (await buildOriginalPreview(join(temp, 'site')));
        const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE || undefined });
        t.after(() => browser.close());
        const context = await browser.newContext(),
            origin = 'http://127.0.0.1',
            errors = [];
        await context.route('**/*', (route) => {
            const url = new URL(route.request().url());
            return url.origin === origin
                ? route.fulfill({ path: join(site, url.pathname === '/' ? 'index.html' : url.pathname) })
                : route.abort();
        });
        async function enter(role) {
            const p = await context.newPage();
            p.setDefaultTimeout(7500);
            p.on('pageerror', (err) => errors.push(err.message));
            await p.goto(origin);
            await p.locator('[data-role=' + role + ']').click();
            return p;
        }
        const p = await enter('professor');
        const screens = [
            ['dashboard', 'Co dnes chcete učit?'],
            ['classes', 'Správa Tříd'],
            ['library', 'Knihovna lekcí'],
            ['media', 'Knihovna Médií'],
            ['timeline', /Lekce bez termínu/i],
            ['students', 'Studenti'],
            ['interactions', 'Konverzace'],
            ['analytics', 'Přehled výuky'],
            ['practice', 'Fotografické zadání'],
            ['pedagogical-practice', 'Pedagogická praxe'],
            ['agent-studio', 'Studio agentů'],
            ['decision-lab', 'Rozhodovací laboratoř'],
            ['live-classroom', 'Živá učebna'],
            ['adaptio', 'Můj profesní rozvoj'],
            ['feedback', 'Zpětná vazba'],
            ['architect', 'Architekt předmětu'],
            ['observer', 'Rozbor nahrávky výuky'],
            ['project-editor', 'Plán projektové výuky'],
            ['wizard', 'Připravit novou výuku'],
            ['editor', /Nová lekce/],
        ];
        for (const [route, title] of screens) {
            await p.goto(origin + '/#' + route);
            await expect(
                p.getByRole('heading', { name: title, exact: typeof title === 'string' }).first(),
                route,
            ).toBeVisible();
            if (route === 'timeline') {
                await expect(p.locator('#group-filter option[value=ukazkova-trida]')).toHaveText('Ukázková třída');
                await p.locator('#group-filter').selectOption('ukazkova-trida');
                await expect(p.locator('timeline-view')).not.toContainText(/\b(Drafts|Scheduled|PROJECT)\b/i);
            }
        }
        const id = 'skolni-doprava',
            key = 'ante-original-preview-documents-v1';
        await p.evaluate(
            ({ id, key }) => {
                const records = JSON.parse(localStorage.getItem(key)),
                    lesson = records['lessons/' + id];
                lesson.podcast_script = [
                    { speaker: 'Učitel', text: 'Co jste ověřili?' },
                    { speaker: 'Student', text: 'Porovnal jsem měření.' },
                ];
                lesson.presentation = {
                    slides: [
                        { title: 'Kontrola <A>', points: ['Rozměr < mez'] },
                        { title: 'Závěr', points: ['Ověřeno'] },
                    ],
                };
                lesson.comic = { panels: [{ text: 'Druhý díl zapadá do prvního.' }] };
                localStorage.setItem(key, JSON.stringify(records));
            },
            { id, key },
        );
        await p.goto(origin + '/#editor/' + id);
        const editor = p.locator('lesson-editor');
        await editor
            .getByRole('button', { name: /Příspěvek/ })
            .first()
            .click();
        const post = editor.locator('editor-view-post');
        await post.getByRole('button', { name: 'Napsat vlastní příspěvek' }).click();
        await post
            .locator('[data-tour=post-editor-form] textarea')
            .fill('Před kontrolou popište, co na spoji vidíte.');
        await expect
            .poll(() =>
                p.evaluate(
                    ({ id, key }) => JSON.parse(localStorage.getItem(key))['lessons/' + id]?.social_post?.content,
                    { id, key },
                ),
            )
            .toContain('Před kontrolou');
        const s = await enter('student');
        await expect(s.locator('student-dashboard')).toBeVisible();
        await s.goto(origin + '/#student/class/ukazkova-trida/lesson/' + id);
        const lesson = s.locator('student-lesson-detail');
        await lesson.getByRole('button', { name: /Příspěvek/ }).click();
        await expect(lesson.getByText('Před kontrolou popište, co na spoji vidíte.')).toBeVisible();
        await lesson.getByRole('button', { name: 'Přečteno' }).click();
        await expect
            .poll(() =>
                s.evaluate(
                    (key) =>
                        JSON.parse(localStorage.getItem(key))['students/preview-student/progress/skolni-doprava']
                            ?.completedSections,
                    key,
                ),
            )
            .toContain('post');
        await lesson.getByRole('button', { name: /Podcast/ }).click();
        await expect(lesson.locator('student-podcast .script-container')).toContainText(
            'Student — Porovnal jsem měření.',
        );
        await lesson.getByRole('button', { name: /Prezentace/ }).click();
        await expect(lesson.getByRole('heading', { name: 'Kontrola <A>' })).toBeVisible();
        await lesson.getByRole('button', { name: 'Další' }).click();
        await expect(lesson.getByRole('heading', { name: 'Závěr' })).toBeVisible();
        await lesson.getByRole('button', { name: /Komiks/ }).click();
        await expect(lesson.getByText('Druhý díl zapadá do prvního.')).toBeVisible();
        async function chooseTool(name) {
            await editor.locator('professor-header-editor button').first().click();
            await editor.getByRole('button', { name }).click();
        }
        await chooseTool(/Video lekce/);
        await editor.locator('[data-tour=video-url-input]').fill('https://www.youtube.com/shorts/abcdefghijk');
        await expect(editor.locator('iframe')).toHaveAttribute('src', 'https://www.youtube.com/embed/abcdefghijk');
        await lesson.getByRole('button', { name: /Studovna/ }).click();
        await expect(lesson.locator('iframe')).toHaveAttribute('src', 'https://www.youtube.com/embed/abcdefghijk');
        await chooseTool(/Myšlenková mapa/);
        const mapEditor = editor.locator('editor-view-mindmap');
        await mapEditor.getByLabel('Výchozí pojem').fill('Kontrola');
        await mapEditor.getByLabel('Navazující pojem').fill('Porovnání');
        await mapEditor.getByRole('button', { name: 'Propojit pojmy' }).click();
        await expect(mapEditor.locator('#mermaid-preview svg')).toContainText('Porovnání');
        await lesson.getByRole('button', { name: /Myšlenková mapa/ }).click();
        await expect(lesson.locator('mindmap-component svg')).toContainText('Porovnání');
        await chooseTool(/Tabule/);
        const board = editor.locator('magic-board-view');
        await board.getByTitle('Obdélník').click();
        await lesson.getByRole('button', { name: /Tabule/ }).click();
        const learnerBoard = lesson.locator('magic-board-view');
        await expect
            .poll(() => learnerBoard.evaluate((b) => b.canvas?.getObjects().map((o) => o.type)))
            .toEqual(['rect']);
        await expect(learnerBoard.getByTitle('Obdélník')).toHaveCount(0);
        await s.reload();
        await lesson.getByRole('button', { name: /Tabule/ }).click();
        await expect.poll(() => learnerBoard.evaluate((b) => b.canvas?.getObjects().length)).toBe(1);
        assert.deepEqual(errors, []);
    },
);
