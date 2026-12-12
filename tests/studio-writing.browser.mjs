import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, expect } from '@playwright/test';
import { buildOriginalPreview } from '../tools/build-original-preview.mjs';

async function checkWritingField(field, minHeight, viewportWidth) {
    await field.focus();
    const metrics = await field.evaluate(el => {
        const rect = el.getBoundingClientRect();
        const style = getComputedStyle(el);
        return {
            left: rect.left, right: rect.right, width: rect.width, height: rect.height,
            font: parseFloat(style.fontSize), line: parseFloat(style.lineHeight),
            resize: style.resize, outline: style.outlineStyle
        };
    });
    assert.ok(metrics.height >= minHeight, JSON.stringify(metrics));
    assert.ok(metrics.width >= 180 && metrics.left >= 0 && metrics.right <= viewportWidth + 1, JSON.stringify(metrics));
    assert.ok(metrics.font >= 16 && metrics.line >= 24, JSON.stringify(metrics));
    assert.equal(metrics.resize, 'vertical');
    assert.equal(metrics.outline, 'solid');
}

test('Studio branding and writing space survive desktop and phone layouts in both teaching roles', { timeout: 90000 }, async t => {
    const temp = await mkdtemp(join(tmpdir(), 'ante-writing-'));
    t.after(() => rm(temp, { recursive: true, force: true }));
    const site = process.env.ANTE_ORIGINAL_PREVIEW_DIST || await buildOriginalPreview(join(temp, 'dist'));
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE || undefined });
    t.after(() => browser.close());
    const origin = 'http://127.0.0.1:8417';
    for (const width of [1280, 375]) {
        const minHeight = width === 375 ? 160 : 176;
        const context = await browser.newContext({ viewport: { width, height: 840 } });
        await context.route('**/*', route => {
            const url = new URL(route.request().url());
            if (url.origin !== origin) return route.abort();
            return route.fulfill({ path: join(site, url.pathname.endsWith('/') ? url.pathname + 'index.html' : url.pathname) });
        });
        const teacher = await context.newPage();
        await teacher.goto(origin);
        await expect(teacher).toHaveTitle('ANTE Studio');
        await expect(teacher.locator('login-view .ante-login-identity strong')).toHaveText('ANTE Studio');
        await teacher.locator('button[data-role="professor"]').click();
        await teacher.locator('professor-dashboard-view').waitFor();
        await teacher.goto(origin + '/#agent-studio');
        const agent = teacher.locator('agent-studio-view');
        await checkWritingField(agent.getByLabel('Co mají studenti dokázat?'), minHeight, width);
        assert.ok((await agent.getByLabel('Název agenta a konceptu').boundingBox()).height >= 48);
        assert.ok((await agent.getByLabel('Diferenciace').boundingBox()).height < 40);
        await teacher.goto(origin + '/#practice');
        const workshop = teacher.locator('photo-workshop');
        await workshop.getByText('Nové fotografické zadání').click();
        await workshop.getByText('Použít ukázku dřevěného spoje').click();
        await expect(workshop.getByLabel('Název úlohy')).toHaveValue('Kontrola dřevěného spoje');
        const prompt = workshop.locator('textarea[name="prompt"]');
        await checkWritingField(prompt, minHeight, width);
        await checkWritingField(workshop.getByLabel('Popis fotografie pro studenta'), minHeight, width);
        if (width === 375) assert.ok((await prompt.boundingBox()).width >= 300);
        const instruction = 'Prohlédněte si fotografii.\nPopište místo, které chcete ověřit.\nNavrhněte další krok.';
        await prompt.fill(instruction);
        await workshop.getByRole('button', { name: 'Zadat třídě' }).click();
        await expect(workshop.locator('photo-exercise')).toContainText('Navrhněte další krok.');
        const student = await context.newPage();
        await student.goto(origin);
        await student.locator('button[data-role="student"]').click();
        await student.locator('student-dashboard').waitFor();
        const studentBrand = student.locator('student-dashboard').getByText('ANTE Studio', { exact: true });
        await expect(studentBrand.filter({ visible: true }).first()).toBeVisible();
        await student.getByText(width === 375 ? 'Výcvik' : 'Odborný výcvik', { exact: true }).filter({ visible: true }).first().click();
        const observation = student.getByLabel('Co na tomto místě pozorujete?');
        await checkWritingField(observation, minHeight, width);
        await observation.fill('Vidím mezeru.\nPorovnám ji s výkresem.');
        await expect(observation).toHaveValue('Vidím mezeru.\nPorovnám ji s výkresem.');
        await context.close();
    }
});
