import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { chromium, expect } from '@playwright/test';
import { observedDurations, practicePercent, photoPhase, photoJourney } from '../public/js/shared/journeys/practice.mjs';
import { buildOriginalPreview } from '../tools/build-original-preview.mjs';

test('pedagogical practice resumes the right record, shows the current step, and exports an individual portfolio', { timeout: 90000 }, async t => {
    const temp = await mkdtemp(join(tmpdir(), 'ante-practice-journey-'));
    t.after(() => rm(temp, { recursive: true, force: true }));
    const dist = process.env.ANTE_ORIGINAL_PREVIEW_DIST || await buildOriginalPreview(join(temp, 'dist'));
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE || undefined });
    t.after(() => browser.close());
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const origin = 'http://127.0.0.1';
    const errors = [];
    await context.route('**/*', route => {
        const url = new URL(route.request().url());
        if (url.origin !== origin) return route.abort();
        return route.fulfill({ path: join(dist, url.pathname === '/' ? 'index.html' : url.pathname) });
    });

    async function enter(role) {
        const page = await context.newPage();
        page.on('pageerror', err => errors.push(err.message));
        await page.goto(origin);
        await page.locator('button[data-role="' + role + '"]').click();
        if (role === 'professor') {
            await expect(page.locator('professor-dashboard-view')).toBeVisible();
            await page.goto(origin + '/#pedagogical-practice');
        } else {
            await page.locator('student-today').getByRole('link', {name:'Moje portfolio', exact:true}).click();
            await page.getByRole('link', {name:'Deník pedagogické praxe', exact:true}).click();
        }
        return page;
    }
    const teacher = await enter('professor');
    const view = teacher.locator('pedagogical-practice-view');
    const nav = view.getByRole('navigation', { name: 'Části pedagogické praxe' });
    const guide = view.locator('ante-module-guide');
    const step = guide.locator('[aria-current="step"]');
    await expect(step).toHaveText('Zahájení');
    await expect(guide.getByLabel('Modelová ukázka výsledku')).toContainText('Kdo vysvětluje postup?');
    await view.getByRole('button', { name: 'Zahájit náslech', exact: true }).click();
    await expect(step).toHaveText('Časová osa');
    await view.getByRole('button', { name: 'Činnost žáků', exact: true }).click();
    await nav.getByRole('button', { name: /portfolio/i }).click();
    await view.getByRole('button', { name: /Rozpracovaný náslech/ }).click();
    await expect(step).toHaveText('Časová osa');
    await view.getByRole('button', { name: /Hotovo/ }).click();
    await expect(step).toHaveText('Rozbor');
    const question = view.getByLabel(/Jaký byl cíl hodiny/);
    const note = 'Každá dvojice obhájila jeden postup.';
    await question.fill(note);
    const secondTab = await enter('professor');
    await secondTab.goto(origin + '/#pedagogical-practice/portfolio');
    await secondTab.getByRole('button', { name: /Záznam náslechu/ }).click();
    const method = 'Každá dvojice nejdříve pracovala samostatně.';
    await secondTab.getByLabel(/Jaké výukové metody/).fill(method);
    await secondTab.getByRole('button', { name: 'Přejít do portfolia' }).click();
    await expect(secondTab.locator('portfolio-view')).toBeVisible();
    await secondTab.close();
    await view.getByRole('button', { name: 'Přejít do portfolia' }).click();
    await expect(step).toHaveText('Vlastní reflexe');
    await view.getByRole('button', { name: /Záznam náslechu/ }).click();
    await expect(question).toHaveValue(note);
    await expect(view.getByLabel(/Jaké výukové metody/)).toHaveValue(method);

    await nav.getByRole('button', { name: /Výstupy/ }).click();
    await expect(step).toHaveText('Nový rozbor');
    await view.getByRole('button', { name: 'Zahájit rozbor výstupu', exact: true }).click();
    await expect(step).toHaveText('Cíl výuky');
    const goal = 'Žák porovná dvě řešení a zdůvodní volbu.';
    const goalField = view.locator('#microteaching-goal');
    await goalField.fill(goal);
    await expect(step).toHaveText('Doklady z výuky');
    const micro = view.locator('microteaching-view');
    await micro.locator('button[aria-pressed]').first().click();
    await micro.getByTitle('Přidat poznámku').first().click();
    await micro.locator('input').first().fill('Žáci uvedli příklad na tabuli.');
    await expect(step).toHaveText('Využití v portfoliu');
    await micro.getByRole('button', { name: 'Přejít do portfolia' }).click();
    await view.getByRole('button', { name: new RegExp(goal.slice(0, 15)) }).click();
    await expect(goalField).toHaveValue(goal);
    await expect(micro.locator('input').first()).toHaveValue('Žáci uvedli příklad na tabuli.');
    await nav.getByRole('button', { name: /portfolio/i }).click();
    const reflection = view.locator('portfolio-view textarea').last();
    await reflection.fill('Příště si vyžádám zdůvodnění od každé dvojice.');
    await expect(step).toHaveText('Export');
    const pdf = teacher.waitForEvent('download');
    await view.getByRole('button', { name: /Stáhnout portfolio/ }).click();
    const file = await pdf;
    assert.equal(file.suggestedFilename(), 'portfolio.pdf');
    assert.equal((await readFile(await file.path())).subarray(0, 5).toString(), '%PDF-');

    const student = await enter('student');
    const own = student.locator('pedagogical-practice-view');
    await expect(own.locator('ante-module-guide')).toHaveAttribute('audience', 'student');
    await own.getByRole('button', { name: /Reflexe \(portfolio\)/ }).click();
    await expect(own.locator('ante-module-guide [aria-current="step"]')).toHaveText('Doklady z praxe');
    await expect(own).not.toContainText(goal);
    await expect(own.locator('portfolio-view textarea').last()).toHaveValue('');
    await student.setViewportSize({ width: 375, height: 812 });
    await own.getByRole('button', { name: 'Založit nový náslech' }).click();
    await expect(own.getByRole('button', { name: 'Zahájit náslech', exact: true })).toBeVisible();
    assert.ok(await own.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    assert.deepEqual(errors, []);
});

test('workshop guide follows the selected attempt and distinguishes closure, review and reflection', () => {
    const cases = [
        [false, null, 'work', 'work'],
        [false, { state: 'submitted' }, 'submitted', 'review'],
        [false, { state: 'revise' }, 'revise', 'work'],
        [true, { state: 'submitted' }, 'closedReview', 'review'],
        [true, { state: 'revise' }, 'closed', 'work'],
        [true, { state: 'accepted' }, 'accepted', 'reflect'],
        [true, { state: 'accepted', reflection: 'Doplním měřítko.' }, 'reflected', 'reflect'],
    ];
    for (const [closed, row, phase, step] of cases) {
        assert.equal(photoPhase({ closed }, row), phase);
        for (const audience of ['student', 'teacher']) {
            const journey = photoJourney(audience, phase);
            assert.equal(journey.step, step);
            assert.ok(journey.guide.steps.find(item => item.id === step).task.length > 10);
            assert.equal(journey.guide.example.rows.length, 3);
        }
    }
});

test('recorded durations agree across the timeline, portfolio and PDF without inventing time for open records', () => {
    const timeline = [
        { type: 'teacher_talk', timestamp: 100 },
        { type: 'admin', timestamp: 110 },
        { type: 'group_work', timestamp: 120 },
        { type: 'unknown-legacy-event', timestamp: 170 },
        { type: 'teacher_activity', timestamp: 190 },
    ];
    const result = observedDurations({ timeline, endTime: 200 });
    assert.deepEqual(result, { teacher: 20, student: 50, other: 30 });
    assert.equal(practicePercent(result, 'other'), 30);
    assert.deepEqual(observedDurations({ timeline }), { teacher: 10, student: 50, other: 30 });
    assert.deepEqual(observedDurations({ timeline: [{ type: 'student_activity', timestamp: { seconds: 1 } }], endTime: { seconds: 2 } }), { teacher: 0, student: 1000, other: 0 });
});
