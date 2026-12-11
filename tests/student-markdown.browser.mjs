import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const files = new Set([
    '/js/utils/lesson-markdown.mjs',
    '/js/vendor/dompurify-3.5.1/purify.es.mjs',
    '/js/vendor/marked-18.4.1/marked.esm.mjs'
]);

test('lesson Markdown retains study materials and discards non-content controls before mounting', async t => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE || undefined });
    t.after(() => browser.close());
    const page = await browser.newPage();
    await page.route('**/*', async route => {
        const { origin, pathname } = new URL(route.request().url());
        if (origin === 'http://lesson.test' && pathname === '/') {
            return route.fulfill({ contentType: 'text/html', body: '<!doctype html><main></main>' });
        }
        if (origin !== 'http://lesson.test' || !files.has(pathname)) return route.abort();
        return route.fulfill({ contentType: 'text/javascript', body: await readFile(new URL('../public' + pathname, import.meta.url)) });
    });
    await page.goto('http://lesson.test/');
    const snapshot = await page.evaluate(async () => {
        const { renderLessonMarkdown } = await import('/js/utils/lesson-markdown.mjs');
        const content = `## Studijní text\n\n**Prameny** a [návod](/manual).\n\n- [x] Ověřeno\n\n| Údaj | Skupina |\n|---|---|\n| 15 | B |\n\n\`\`\`js\nconst bod = 5;\n\`\`\`\n\n<p style="color:blue" data-editor-marker="draft">Uloženo</p><input type="text">`;
        const node = renderLessonMarkdown(content);
        const wasFragment = node instanceof DocumentFragment;
        const main = document.querySelector('main');
        main.replaceChildren(node);
        return {
            wasFragment, title: main.querySelector('h2').textContent, strong: main.querySelector('strong').textContent,
            link: main.querySelector('a').getAttribute('href'), cell: main.querySelector('td').textContent,
            code: main.querySelector('pre code').textContent.trim(), checked: !!main.querySelector('input:disabled:checked'),
            editorMarkers: main.querySelectorAll('[style],[data-editor-marker],input[type=text]').length,
            savedText: main.lastElementChild.textContent
        };
    });
    assert.deepEqual(snapshot, { wasFragment: true, title: 'Studijní text', strong: 'Prameny', link: '/manual', cell: '15',
        code: 'const bod = 5;', checked: true, editorMarkers: 0, savedText: 'Uloženo' });
});
