import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, expect } from '@playwright/test';
import { buildOriginalPreview } from '../tools/build-original-preview.mjs';

test(
    'teacher publishes a project, learner hands in a reasoned decision and sees the human review',
    { timeout: 90000 },
    async (t) => {
        const temp = await mkdtemp(join(tmpdir(), 'ante-lab-'));
        t.after(() => rm(temp, { recursive: true, force: true }));
        const site = await buildOriginalPreview(join(temp, 'site'));
        const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE || undefined });
        t.after(() => browser.close());
        const context = await browser.newContext(),
            origin = 'http://127.0.0.1';
        const errors = [];
        await context.route('**/*', (route) => {
            const url = new URL(route.request().url());
            if (url.origin !== origin) return route.abort();
            return route.fulfill({ path: join(site, url.pathname === '/' ? 'index.html' : url.pathname) });
        });
        async function open(role) {
            const page = await context.newPage();
            page.on('pageerror', (err) => errors.push(err.message));
            await page.goto(origin);
            await page.locator('button[data-role="' + role + '"]').click();
            return page;
        }
        const teacher = await open('professor');
        await expect(teacher.locator('professor-dashboard-view')).toBeVisible();
        await teacher.goto(origin + '/#project-editor');
        await teacher.getByRole('button', { name: /Zakázka v dílně/ }).click();
        const title = 'Zakázka – společná obhajoba';
        await teacher.getByLabel('Název projektu').fill(title);
        await teacher.getByLabel('Třída', { exact: true }).selectOption('ukazkova-trida');
        await teacher.getByRole('button', { name: 'Schválit a zveřejnit ve třídě' }).click();
        await expect(teacher.getByText('Třída již má k projektu přístup.')).toBeVisible();
        const student = await open('student');
        await student.getByText('Moje třídy', { exact: true }).first().click();
        await student.locator('student-classes-view').getByText('Ukázková třída', { exact: true }).click();
        await student.locator('student-class-detail').getByRole('heading', { name: title, exact: true }).click();
        await student.getByText('Plánovač', { exact: true }).click();
        const task = student.locator('student-project-view input[type=checkbox]').first();
        await task.check();
        await expect(task).toBeChecked();
        const defence = student.locator('project-evidence');
        await defence.locator('[name=choice]').selectOption('0');
        await defence.locator('[name=evidence]').fill('300 minut dovolí dokončit nejvýše 37 kontrolovaných kusů.');
        await defence
            .locator('[name=reason]')
            .fill('Páteční dodávka umožní zahájit montáž. Druhá cesta je náklad navíc.');
        await defence.locator('[name=defence]').fill('Sestavil jsem rozpis. Změnil bych ho při novém termínu montáže.');
        await defence.getByRole('button', { name: 'Uložit rozepsanou práci' }).click();
        await expect(defence.getByText('Rozpracovaná obhajoba byla uložena.')).toBeVisible();
        await defence.getByRole('button', { name: 'Odevzdat obhajobu učiteli' }).click();
        await expect(defence.getByText('Čeká na posouzení')).toBeVisible();
        const assessment = teacher.locator('project-evidence');
        await assessment.locator('summary').click();
        for (const key of ['evidence', 'decision', 'defence'])
            await assessment.locator('select[name=' + key + ']').selectOption('1');
        await assessment.locator('[name=comment]').fill('Doplňte prosím náklady na druhou expedici.');
        await assessment.getByRole('button', { name: 'Uložit posouzení' }).click();
        await expect(defence.getByText('Doplňte prosím náklady na druhou expedici.')).toBeVisible();
        assert.deepEqual(errors, []);
    },
);
