import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

test('legacy components keep the selected language with Czech fallbacks and interpolate user text', async t => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE || undefined });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const files = new Set(['/js/utils/localization-mixin.js', '/js/utils/translation-service.js', '/locales/pt-br.json', '/locales/cs.json']);
  await page.route('**/*', async route => {
    const { origin, pathname } = new URL(route.request().url());
    if (origin !== 'http://locale.test') return route.abort();
    if (pathname === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html>' });
    if (!files.has(pathname)) return route.fulfill({ status: 404 });
    const body = await readFile(new URL('../public' + pathname, import.meta.url), 'utf8');
    if (pathname === '/locales/pt-br.json') {
      // Model a partially translated catalog even if this label is added to Portuguese later.
      const catalog = JSON.parse(body);
      if (catalog.observation) delete catalog.observation.new_btn;
      return route.fulfill({ json: catalog });
    }
    return route.fulfill({ contentType: pathname.endsWith('.json') ? 'application/json' : 'text/javascript', body });
  });
  await page.goto('http://locale.test/');
  const result = await page.evaluate(async () => {
    localStorage.setItem('app_language', 'pt-br');
    const { translationService: service } = await import('/js/utils/translation-service.js');
    const { Localized } = await import('/js/utils/localization-mixin.js');
    const component = new (Localized(class {}))();
    await service.init();
    const portuguese = {
      language: service.currentLanguage,
      login: component.t('auth.login_btn'),
      practice: component.t('observation.new_btn'),
      custom: component.t('test.absent', 'Náhradní text')
    };
    await service.changeLanguage('cs');
    const deletion = component.t('media.delete_confirm', { name: '$&.pdf' });
    await service.changeLanguage('en');
    return { portuguese, deletion, fallbackLogin: component.t('auth.login_btn'), savedLanguage: localStorage.getItem('app_language') };
  });
  assert.deepEqual(result.portuguese, {
    language: 'pt-br', login: 'Entrar', practice: 'Zahájit náslech', custom: 'Náhradní text'
  });
  assert.match(result.deletion, /"\$&\.pdf"/);
  assert.equal(result.fallbackLogin, 'Přihlásit se');
  assert.equal(result.savedLanguage, 'cs');
});
