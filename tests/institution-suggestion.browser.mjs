import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

test('teachers review, discard or edit a proposed draft before saving', async t => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE || undefined });
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(4000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  // Serve only the renderer and its curriculum import; there is no provider or Firebase connection.
  await page.route('http://ante.test/**', async route => {
    const file = new URL(route.request().url()).pathname.slice(1);
    if (!file) return route.fulfill({ contentType: 'text/html', body: '<!doctype html><html lang="cs"><body><div id="app"></div></body></html>' });
    if (!['workspace.mjs', 'lesson.mjs', 'data.mjs'].includes(file)) return route.abort();
    await route.fulfill({ contentType: 'text/javascript', body: await readFile(new URL('../public/institution/' + file, import.meta.url)) });
  });
  await page.goto('http://ante.test/');
  async function mount(options = {}) {
    await page.evaluate(async opts => {
      window.release?.();
      const { mountWorkspace } = await import('./workspace.mjs');
      const view = {
        institution: { id: 'school', name: 'Testovací škola', aiDraftsEnabled: opts.enabled !== false },
        me: { id: 'actor', role: opts.role || 'teacher', displayName: 'Testovací účet' },
        classRoom: { id: 'class', title: 'Třída' },
        assignment: { id: 'task', lessonId: 'overovani-zdroju', title: 'Lekce', published: opts.published === true, instructions: 'Původní pokyny' },
        members: [], submissions: [], progress: null,
      };
      window.calls = [];
      window.saves = [];
      window.outcome = 'simulated';
      const store = {
        mode: opts.demo ? 'demo' : 'firebase', load: async () => structuredClone(view),
        updateInstructions: async text => { window.saves.push(text); view.assignment.instructions = text; },
      };
      const suggestInstructions = async args => {
        window.calls.push(args);
        if (window.outcome === 'hold') await new Promise(resolve => { window.finishRequest = resolve; });
        if (window.outcome === 'quota') throw Object.assign(new Error('quota'), { code: 'functions/resource-exhausted' });
        return { instructions: 'S oporou: použijte tabulku.\n\nVýzva: vysvětlete <b>rozdíl</b>.', simulated: window.outcome === 'simulated' };
      };
      window.release = await mountWorkspace(store, document.querySelector('#app'), {
        demo: opts.demo === true, suggestInstructions: opts.capability === false ? undefined : suggestInstructions,
      });
    }, options);
  }
  const button = name => page.getByRole('button', { name, exact: true });
  const edit = () => button('Upravit pokyny').click();
  const request = button('Navrhnout diferencované pokyny');
  const field = page.getByLabel('Pokyny k zadání', { exact: true });

  for (const gated of [{ enabled: false }, { capability: false }, { demo: true }]) {
    await mount(gated);
    await edit();
    assert.equal(await request.count(), 0);
  }
  for (const gated of [{ role: 'student' }, { role: 'admin' }, { published: true }]) {
    await mount(gated);
    assert.equal(await button('Upravit pokyny').count(), 0);
    assert.equal(await request.count(), 0);
  }

  await mount();
  await edit();
  await field.fill('Pracovní verze od vyučujícího.');
  await request.click();
  await page.getByRole('heading', { name: 'Simulovaný návrh pro testování' }).waitFor();
  assert.equal(await field.inputValue(), 'Pracovní verze od vyučujícího.');
  assert.equal(await page.locator('[data-proposal-text] b').count(), 0);
  assert.match(await page.locator('[data-proposal-text]').innerText(), /<b>rozdíl<\/b>/);
  assert.deepEqual(await page.evaluate(() => calls[0]), {
    institutionId: 'school', classId: 'class', assignmentId: 'task', instructions: 'Pracovní verze od vyučujícího.',
  });
  await button('Zahodit návrh').click();
  assert.equal(await field.inputValue(), 'Pracovní verze od vyučujícího.');
  await page.evaluate(() => { window.outcome = 'quota'; });
  await request.click();
  await page.getByText('Limit pro vytváření návrhů byl vyčerpán.', { exact: false }).waitFor();
  assert.equal(await field.inputValue(), 'Pracovní verze od vyučujícího.');
  assert.deepEqual(await page.evaluate(() => saves), []);

  await page.evaluate(() => { window.outcome = 'hold'; });
  await request.click();
  await button('Zrušit').click();
  await edit();
  await page.evaluate(() => window.finishRequest());
  assert.equal(await page.locator('.aw-proposal').isVisible(), false);
  assert.equal(await field.inputValue(), 'Původní pokyny');

  await page.evaluate(() => { window.outcome = 'generated'; });
  await request.click();
  await page.getByRole('heading', { name: 'Návrh vytvořený AI' }).waitFor();
  await button('Nahradit pokyny návrhem').click();
  assert.match(await field.inputValue(), /^S oporou/);
  assert.deepEqual(await page.evaluate(() => saves), []);
  await button('Zrušit').click();
  await edit();
  assert.equal(await field.inputValue(), 'Původní pokyny');
  await request.click();
  await button('Nahradit pokyny návrhem').click();
  await field.fill('Vlastní finální verze učitele.');
  await button('Uložit pokyny').click();
  await page.getByText('Pokyny k zadání byly uloženy.').waitFor();
  assert.deepEqual(await page.evaluate(() => saves), ['Vlastní finální verze učitele.']);
  assert.deepEqual(errors, []);
});
