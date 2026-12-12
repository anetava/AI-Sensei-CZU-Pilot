import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium, expect } from '@playwright/test';
import { buildOriginalPreview } from '../tools/build-original-preview.mjs';

test(
    'practical teaching in both directions, including a private draft, a corrected observation and manual photo grading',
    { timeout: 90000 },
    async (t) => {
        const temp = await mkdtemp(join(tmpdir(), 'ante-photo-'));
        t.after(() => rm(temp, { recursive: true, force: true }));
        const site = process.env.ANTE_ORIGINAL_PREVIEW_DIST || (await buildOriginalPreview(join(temp, 'site')));
        const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE || undefined });
        t.after(() => browser.close());
        const context = await browser.newContext(),
            origin = 'http://127.0.0.1',
            errors = [];
        await context.route('**/*', (route) => {
            const url = new URL(route.request().url());
            if (url.origin !== origin) return route.abort();
            return route.fulfill({ path: join(site, url.pathname === '/' ? 'index.html' : url.pathname) });
        });
        async function open(role) {
            const page = await context.newPage();
            page.on('pageerror', (err) => {
                errors.push(err.message);
                console.error(err.message);
            });
            await page.goto(origin);
            await page.locator('button[data-role="' + role + '"]').click();
            return page;
        }
        const teacher = await open('professor');
        await expect(teacher.locator('professor-dashboard-view')).toBeVisible();
        await teacher.goto(origin + '/#practice');
        const workshop = teacher.locator('photo-workshop');
        await workshop.getByText('Nové fotografické zadání').click();
        await workshop.getByText('Použít ukázku dřevěného spoje').click();
        await expect(workshop.getByLabel('Název úlohy')).toHaveValue('Kontrola dřevěného spoje');
        await workshop.getByLabel('Přidat vstupní přípravu s otázkou').check();
        await workshop.getByLabel('Podklad k přípravě').fill('Před kontrolou si přečtěte objednávku.');
        await workshop.getByLabel('Přípravná otázka pro žáka').fill('Který údaj potřebujete z objednávky?');
        const photo = resolve('public/workshop-joint.jpg');
        await workshop.getByLabel('Vybrat vlastní fotografii').setInputFiles(photo);
        await workshop.getByLabel('Název úlohy').fill('Přejímka výrobku');
        await workshop.getByRole('button',{name:'Pohled studenta'}).click();
        const trial=workshop.getByRole('region',{name:'Pohled studenta'});
        await trial.getByRole('button',{name:'Uprostřed',exact:true}).click();
        await trial.getByLabel('Co na tomto místě pozorujete?').fill('Ukázková mezera.');
        await trial.getByLabel('Jaký další krok navrhujete a proč?').fill('Porovnám ji s výkresem.');
        await trial.getByRole('button',{name:'Vyzkoušet odpověď'}).click();
        await expect(trial.getByRole('heading',{name:'Zkušební odpověď v náhledu'})).toBeVisible();
        await trial.getByRole('button',{name:'Zpět k zadání'}).click();
        await workshop.getByRole('button', { name: 'Zadat třídě' }).click();
        const model = workshop.locator('photo-exercise');
        await expect(model.getByText('Zatím nikdo neodevzdal odpověď.')).toBeVisible();
        const originalImage = await model.locator('img').getAttribute('src');
        const student = await open('student');
        async function studentPractice() {
            await student.getByText('Odborný výcvik', { exact: true }).first().click();
            await expect(student.locator('photo-exercise h3')).toHaveText('Přejímka výrobku');
        }
        await studentPractice();
        const work = student.locator('photo-exercise');
        assert.equal(await work.locator('img').getAttribute('src'), originalImage);
        await expect.poll(() => work.locator('img').evaluate((i) => i.naturalWidth)).toBeGreaterThan(300);
        await expect(work.getByText('Který údaj potřebujete z objednávky?')).toBeVisible();
        await work.getByLabel('Co na tomto místě pozorujete?').fill('Oba díly odděluje mezera.');
        await work.getByLabel('Jaký další krok navrhujete a proč?').fill('Porovnám ji s výkresem.');
        await work.getByRole('button', { name: 'Odevzdat učiteli' }).click();
        await expect(work.getByLabel('Vaše odpověď na přípravnou otázku')).toBeFocused();
        await expect(model.getByText('Zatím nikdo neodevzdal odpověď.')).toBeVisible();
        await work.getByLabel('Vaše odpověď na přípravnou otázku').fill('Potřebuji předepsaný rozměr spoje.');
        await work.getByRole('button', { name: 'Odevzdat učiteli' }).click();
        await expect(work.getByRole('status')).toContainText('Označte místo');
        const zone = work.getByRole('button', { name: 'Vpravo uprostřed' });
        await zone.focus();
        await zone.press('Space');
        await work.getByText('Uložit soukromý koncept').click();
        await expect(work.getByRole('status')).toHaveText('Koncept je uložený.');
        await expect(model).not.toContainText('Oba díly');
        await expect(model).not.toContainText('Potřebuji předepsaný rozměr spoje.');
        await student.reload();
        await studentPractice();
        await expect(zone).toHaveAttribute('aria-pressed', 'true');
        await expect(work.getByLabel('Co na tomto místě pozorujete?')).toHaveValue('Oba díly odděluje mezera.');
        await expect(work.getByLabel('Vaše odpověď na přípravnou otázku')).toHaveValue('Potřebuji předepsaný rozměr spoje.');
        await work.getByRole('button', { name: 'Odevzdat učiteli' }).click();
        await expect(model).toContainText('Oba díly odděluje mezera.');
        await expect(model).toContainText('Potřebuji předepsaný rozměr spoje.');
        await model.getByLabel('Zpětná vazba učitele').fill('Upřesněte místo kontroly.');
        await model.getByText('Vrátit k dopracování').click();
        await expect(work).toContainText('Upřesněte místo kontroly.');
        await expect(work.locator('ante-module-guide aside')).toContainText('Vráceno k dopracování');
        await expect(work.locator('ante-module-guide aside')).toContainText('Upřesněte místo kontroly.');
        await work.getByRole('button', { name: 'Uprostřed', exact: true }).click();
        await work
            .getByLabel('Jaký další krok navrhujete a proč?')
            .fill('Porovnám šířku ve středu spoje s tolerancí ve výkresu.');
        await work.getByRole('button', { name: 'Odevzdat učiteli' }).click();
        await expect(model).toContainText('šířku ve středu');
        await model.getByLabel('Zpětná vazba učitele').fill('Místo kontroly i způsob ověření jsou zřejmé.');
        await model.getByText('Potvrdit splnění').click();
        await expect(work).toContainText('Pokus 2 · Splněno');
        const accepted = work.locator('ante-module-guide aside');
        await expect(accepted).toContainText('Splnění potvrzeno');
        await expect(accepted).toContainText('Oba díly odděluje mezera.');
        await expect(accepted).toContainText('Porovnám šířku ve středu spoje s tolerancí ve výkresu.');
        await expect(accepted).toContainText('Místo kontroly i způsob ověření jsou zřejmé.');
        await expect(work.locator('img')).toHaveCount(1);
        const evidence = process.env.ANTE_JOURNEY_EVIDENCE_DIR;
        if (evidence) {
            await mkdir(evidence, { recursive: true });
            await student.setViewportSize({ width: 1480, height: 940 });
            await work.evaluate(el => el.scrollIntoView({ block: 'start' }));
            await student.screenshot({ path: join(evidence, 'fotografie-vysledek.png') });
        }
        await work.getByText('Předchozí pokusy').click();
        await expect(work.locator('details[open]')).toContainText('Upřesněte místo kontroly.');
        await model.getByText('Uzavřít příjem odpovědí').click();
        await expect(student.locator('photo-workshop option:checked')).toContainText('Uzavřené');
        await work.getByLabel('Moje reflexe po zpětné vazbě').fill('Nyní dokážu srovnání vysvětlit.');
        await work.getByRole('button', { name:'Odeslat reflexi učiteli' }).click();
        await expect(model).toContainText('Nyní dokážu srovnání vysvětlit.');
        await work.getByLabel('Moje reflexe po zpětné vazbě').fill('Příště vysvětlím také důvod kontroly.');
        await work.getByRole('button', { name:'Uložit opravenou reflexi' }).click();
        await expect(model).toContainText('Příště vysvětlím také důvod kontroly.');
        await model.getByText('Znovu otevřít zadání').click();
        await expect(student.locator('photo-workshop option:checked')).toContainText('Otevřené');

        await teacher.getByRole('button',{name:'Žák fotografuje vlastní práci'}).click();
        await student.getByRole('button',{name:'Fotografie mé práce'}).click();
        await teacher.getByPlaceholder(/Zadejte úkol/).fill('Odevzdejte vlastní fotografii spoje.');
        await teacher.getByText('Zahájit výcvik', { exact: true }).click();
        await expect(student.getByText('Odevzdejte vlastní fotografii spoje.', { exact: true })).toBeVisible();
        await student.locator('#fileInput').setInputFiles(photo);
        await teacher.getByText('Ruční posouzení', { exact: true }).click();
        await expect
            .poll(() =>
                teacher
                    .locator('practical-photo img')
                    .first()
                    .evaluate((i) => i.naturalWidth),
            )
            .toBeGreaterThan(300);
        await teacher.getByLabel('Známka učitele').selectOption('B');
        await teacher
            .getByLabel('Zpětná vazba učitele', { exact: true })
            .fill('Spoj je zdokumentovaný. Příště doplňte měřítko.');
        await teacher.getByText('Předat hodnocení studentovi').click();
        await expect(student.getByText('Hodnocení učitele', { exact: true })).toBeVisible();
        await expect(student.getByText('Spoj je zdokumentovaný. Příště doplňte měřítko.')).toBeVisible();
        await student.setViewportSize({ width: 375, height: 800 });
        await student.getByRole('button',{name:'Rozbor snímku učitele'}).click();
        await expect.poll(async () => (await work.locator('img').boundingBox()).width).toBeGreaterThan(180);
        assert.ok((await work.locator('img').boundingBox()).width <= 375);
        await teacher.getByRole('button', { name: /Ukončit výcvik/ }).click();
        await teacher.getByRole('button',{name:'Archiv výcviku',exact:true}).click();
        await student.getByRole('button',{name:'Moje odevzdané práce'}).click();
        const archived = teacher.locator('training-archive'),
            mine = student.locator('training-archive');
        await archived.getByText('Archiv ukončených výcviků').click();
        await archived.locator('summary').first().click();
        await archived.getByText('Ruční posouzení').click();
        await archived.getByLabel('Známka učitele').selectOption('A');
        await archived.getByLabel('Zpětná vazba učitele').fill('Kontrola po hodině byla dokončena.');
        await archived.getByText('Předat hodnocení studentovi').click();
        await mine.getByText('Moje odevzdané fotografie').click();
        await mine.locator('summary').first().click();
        await expect(mine).toContainText('Kontrola po hodině byla dokončena.');
        await expect.poll(() => mine.locator('img').evaluate((i) => i.naturalWidth)).toBeGreaterThan(300);
        assert.deepEqual(errors, []);
    },
);
