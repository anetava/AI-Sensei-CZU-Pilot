import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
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
        const title = 'Zakázka & dílna – společná obhajoba';
        await teacher.getByLabel('Název projektu').fill(title);
        await teacher.getByRole('button',{name:'Zveřejnit',exact:true}).click();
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
        await teacher.getByRole('button',{name:'Hodnocení a reflexe',exact:true}).click();
        const assessment = teacher.locator('project-evidence');
        await assessment.locator('summary').click();
        for (const key of ['evidence', 'decision', 'defence'])
            await assessment.locator('select[name=' + key + ']').selectOption('1');
        await assessment.locator('[name=comment]').fill('Doplňte prosím náklady na druhou expedici.');
        // Firestore orders this queue by document ID. A new classmate can arrive before an open review.
        await student.evaluate(() => {
            const key = 'ante-original-preview-documents-v1';
            const rows = JSON.parse(localStorage.getItem(key));
            const original = Object.keys(rows).find(path=>path.endsWith('/projectEvidence/preview-student'));
            const incoming = original.replace('/preview-student','/another-student');
            localStorage.setItem(key, JSON.stringify({
                [incoming]:{ ...rows[original], studentId:'another-student', studentName:'Nově příchozí' },
                ...rows
            }));
        });
        await expect(assessment.locator('summary').first()).toContainText('Nově příchozí');
        const openReview=assessment.locator('details[open]');
        await expect(openReview.locator('summary')).toContainText('Ukázkový student');
        await expect(openReview.locator('[name=comment]')).toHaveValue('Doplňte prosím náklady na druhou expedici.');
        await openReview.getByRole('button', { name: 'Uložit posouzení' }).click();
        await expect(defence.getByText('Doplňte prosím náklady na druhou expedici.')).toBeVisible();
        const teacherRounds = openReview.locator('project-revisions');
        await teacherRounds.getByLabel('Co má student dopracovat?').fill('Vyčíslete druhou expedici a srovnejte ji s prostoji.');
        await teacherRounds.getByRole('button',{name:'Vrátit k dopracování'}).click();
        const learnerRounds = defence.locator('project-revisions');
        await expect(learnerRounds).toContainText('Vyčíslete druhou expedici');
        const statusFilter = assessment.getByLabel('Stav odevzdaných prací');
        await expect(statusFilter.locator('option[value=waitingStudent]')).toHaveText('Čeká na studenta (1)');
        await statusFilter.selectOption('waitingTeacher');
        await expect(assessment.locator('summary')).toHaveCount(1);
        await expect(assessment.locator('summary')).toHaveText(/Nově příchozí/);
        await learnerRounds.getByLabel('Upravená obhajoba').fill('Expedice navíc stojí 900 Kč, zpoždění by stálo 1 800 Kč.');
        await learnerRounds.getByLabel(/Co jste změnili/).fill('Doplnil jsem srovnání obou nákladů.');
        await learnerRounds.getByRole('button',{name:'Uložit rozepsanou práci'}).click();
        await expect(learnerRounds.getByRole('status')).toContainText('byla uložena');
        await expect(assessment).not.toContainText('1 800 Kč');
        await student.reload();
        await student.getByText('Moje třídy',{exact:true}).first().click();
        await student.locator('student-classes-view').getByText('Ukázková třída',{exact:true}).click();
        await student.locator('student-class-detail').getByRole('heading',{name:title,exact:true}).click();
        await expect(learnerRounds.getByLabel('Upravená obhajoba')).toHaveValue(/1 800 Kč/);
        await learnerRounds.getByRole('button',{name:'Odevzdat dopracování'}).click();
        await expect(statusFilter.locator('option[value=waitingTeacher]')).toHaveText('K posouzení (2)');
        await assessment.locator('summary').filter({hasText:'Ukázkový student'}).click();
        await statusFilter.selectOption('all');
        await expect(teacherRounds.getByText(/Expedice navíc stojí/)).toBeVisible();
        const revised = teacherRounds.locator('article').first();
        for (const key of ['evidence','decision','defence'])
            await revised.locator('select[name='+key+']').selectOption('2');
        await revised.getByLabel('Slovní zpětná vazba').fill('Obě možnosti už můžete porovnat podle částek.');
        await revised.getByRole('button',{name:'Uložit posouzení dopracování'}).click();
        await expect(learnerRounds).toContainText('Obě možnosti už můžete porovnat podle částek.');
        const comparison = learnerRounds.getByRole('table',{name:'Porovnání podle kritérií'});
        const evidenceRow = comparison.getByRole('row').filter({hasText:'Práce s důkazy'});
        await expect(evidenceRow.getByRole('cell')).toHaveText(['Splňuje kritérium','Překračuje kritérium']);
        await teacherRounds.getByLabel('Co má student dopracovat?').fill('Prověřte také riziko poškození při dopravě.');
        await teacherRounds.getByRole('button',{name:'Vrátit k dopracování'}).click();
        await expect(learnerRounds.locator('article')).toHaveCount(2);
        await expect(learnerRounds.locator('article').first()).toContainText('Obě možnosti už můžete porovnat');
        await expect(learnerRounds.getByLabel('Upravená obhajoba')).toHaveValue(/1 800 Kč/);
        await teacher.getByLabel('Název projektu').fill('Neuložené poznámky');
        const pendingDownload = teacher.waitForEvent('download');
        await teacher.getByRole('button', { name: /Stáhnout zveřejněný projekt pro LMS/ }).click();
        const download = await pendingDownload;
        assert.match(download.suggestedFilename(), /\.imscc$/);
        const bytes = await readFile(await download.path());
        const contents = await teacher.evaluate(
            async ({ base64, title }) => {
                const zip = await window.JSZip.loadAsync(base64, { base64: true, checkCRC32: true });
                const manifest = await zip.file('imsmanifest.xml').async('string');
                const parsed = new DOMParser().parseFromString(manifest, 'application/xml');
                const resources = [...parsed.querySelectorAll('resource')],
                    items = [...parsed.querySelectorAll('item[identifierref]')];
                const resolved = await Promise.all(
                    items.map(async (item) => {
                        const target = resources.find(
                            (r) =>
                                r.id === item.getAttribute('identifierref') ||
                                r.getAttribute('identifier') === item.getAttribute('identifierref'),
                        );
                        const path = target?.getAttribute('href');
                        if (
                            !target ||
                            target.getAttribute('type') !== 'webcontent' ||
                            target.querySelector('file').getAttribute('href') !== path
                        )
                            throw Error('Unresolved resource');
                        const source = await zip.file(path).async('string');
                        const doc = new DOMParser().parseFromString(source, 'text/html');
                        if (doc.querySelector('script, [src], link, form, iframe'))
                            throw Error('Unexpected dependency');
                        return doc.body.textContent;
                    }),
                );
                return {
                    names: Object.keys(zip.files).sort(),
                    ns: parsed.documentElement.namespaceURI,
                    rootErrors: parsed.querySelectorAll('parsererror').length,
                    version: parsed.querySelector('schemaversion').textContent,
                    validTitle:
                        parsed.getElementsByTagNameNS('http://ltsc.ieee.org/xsd/imsccv1p1/LOM/manifest', 'string')[0]
                            ?.textContent === title,
                    contents: resolved.join('\n'),
                };
            },
            { base64: bytes.toString('base64'), title },
        );
        assert.deepEqual(contents.names, [
            'imsmanifest.xml',
            'web_resources/project.html',
            'web_resources/worksheet.html',
        ]);
        assert.equal(contents.ns, 'http://www.imsglobal.org/xsd/imsccv1p1/imscp_v1p1');
        assert.equal(contents.version, '1.1.0');
        assert.equal(contents.rootErrors, 0);
        assert.ok(contents.validTitle);
        assert.match(contents.contents, /Plánovač/);
        assert.match(contents.contents, /Milníky/);
        assert.match(contents.contents, /Obhajoba postupu/);
        assert.doesNotMatch(
            contents.contents,
            /Neuložené poznámky|Sestavil jsem rozpis|Doplňte prosím náklady|1 800 Kč|poškození při dopravě|preview-student|Ukázkový student/,
        );
        assert.deepEqual(errors, []);
    },
);
