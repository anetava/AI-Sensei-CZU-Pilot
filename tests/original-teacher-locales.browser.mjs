import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, expect } from '@playwright/test';
import { buildOriginalPreview } from '../tools/build-original-preview.mjs';

test('original teacher workflows display localized controls and retain project option values', async t => {
  const temp = await mkdtemp(join(tmpdir(), 'ante-teacher-copy-'));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const directory = await buildOriginalPreview(join(temp, 'site'));
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE || undefined });
  t.after(() => browser.close());

  const cases = [
    { lang: 'cs', title: 'Plán projektové výuky', duration: '4 týdny', difficulty: 'Střední',
      practice: 'Pedagogická praxe', livePhoto: 'Žák fotografuje vlastní práci', observer: 'Rozbor nahrávky výuky', unsaved: 'Neuložené změny',
      other: 'Ostatní', overview: 'Přehled výuky', eqf: 'Faktické a teoretické znalosti v širších souvislostech oboru.' },
    { lang: 'pt-br', title: 'Planejamento da aprendizagem por projetos', duration: '4 semanas', difficulty: 'Intermediária',
      practice: 'Prática pedagógica', livePhoto: 'O aluno fotografa o próprio trabalho', observer: 'Análise da gravação da aula', unsaved: 'Alterações não salvas',
      other: 'Outros', overview: 'Visão geral do ensino', eqf: 'Conhecimentos factuais e teóricos em contextos amplos da área.' }
  ];

  for (const labels of cases) {
    await t.test(labels.lang, async t => {
      const page = await browser.newPage();
      t.after(() => page.close());
      const origin = 'http://teacher.test';
      await page.route('**/*', route => {
        const { origin: source, pathname } = new URL(route.request().url());
        if (source !== origin) return route.abort();
        return route.fulfill({ path: join(directory, pathname === '/' ? 'index.html' : pathname) });
      });
      await page.addInitScript(lang => localStorage.setItem('app_language', lang), labels.lang);
      await page.goto(origin);
      await page.locator('login-view').waitFor();
      await page.locator('#preview-accounts button[data-role="professor"]').click();
      await page.locator('professor-dashboard-view').waitFor();
      const navigate = view => page.evaluate(view => { location.hash = view; }, view);

      await navigate('project-editor');
      const project = page.locator('project-editor');
      await expect(project.getByRole('heading', { name: labels.title })).toBeVisible();
      await project.locator('[data-tour=project-input-form] > summary').click();
      const options = project.getByRole('combobox');
      await expect(options.nth(0)).toHaveValue('4 weeks');
      await expect(options.nth(1)).toHaveValue('Intermediate');
      await expect(options.nth(0).locator('option:checked')).toHaveText(labels.duration);
      await expect(options.nth(1).locator('option:checked')).toHaveText(labels.difficulty);
      await options.nth(1).selectOption('Advanced');
      assert.equal(await project.evaluate(el => el._complexity), 'Advanced');
      const resumed = await page.evaluate(async () => {
        const editor = document.createElement('project-editor');
        editor.lesson = { title: 'Starší projekt', projectParams: { duration: '8 weeks', complexity: 'Advanced' } };
        document.body.append(editor);
        await editor.updateComplete;
        const values = [...editor.querySelectorAll('select')].map(select => select.value);
        editor.remove();
        return values;
      });
      assert.deepEqual(resumed, ['8 weeks', 'Advanced']);

      await navigate('analytics');
      await expect(page.locator('professor-analytics-view').getByRole('heading', { name: labels.overview })).toBeVisible();

      await navigate('architect');
      const architect = page.locator('architect-view');
      await architect.evaluate(el => {
        el._graphData = { nodes: [], edges: [] };
        el._selectedNode = { label: 'Uzlový bod', bloomLevel: 3, eqfLevel: 4 };
      });
      await expect(architect.getByText(labels.eqf, { exact: true })).toBeVisible();

      await navigate('observer');
      const observer = page.locator('observer-view');
      await expect(observer.getByRole('heading', { name: labels.observer })).toBeVisible();
      await expect(observer.getByRole('button')).toHaveCount(0);
      await observer.evaluate(view => { view.result = {emotionalTone:'legacy-classification'}; });
      await expect(observer).not.toContainText('legacy-classification');
      await navigate('pedagogical-practice');
      await expect(page.locator('pedagogical-practice-view').getByRole('heading', { name: labels.practice })).toBeVisible();
      const observation = page.locator('observation-view');
      await observation.evaluate(el => {
        el.currentSession = { questions: {}, timeline: [{ type: 'legacy_event_v1', timestamp: 0, note: 'Poznámka' }] };
      });
      await expect(observation.getByText(labels.other, { exact: true })).toBeVisible();
      assert.equal(await observation.locator('input').inputValue(), 'Poznámka');

      await navigate('practice');
      const vocational = page.locator('practice-view');
      await vocational.getByRole('button',{name:labels.livePhoto}).click();
      await vocational.locator('[data-practice-section=live] textarea').fill('Nácvik');
      await expect(vocational.getByRole('status')).toHaveText(labels.unsaved);
    });
  }
});
