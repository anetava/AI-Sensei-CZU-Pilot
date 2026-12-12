import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { buildInstitutionPreview } from '../tools/build-institution-preview.mjs';

const files = ['data.mjs', 'growth.css', 'index.html', 'lesson.css', 'lesson.mjs', 'podily.webm', 'theme.mjs', 'workspace.css', 'workspace.mjs', 'writing.css'];

async function withBuild(t) {
    const dir = await mkdtemp(path.join(tmpdir(), 'ante-institution-test-'));
    t.after(() => rm(dir, { recursive: true, force: true }));
    const output = path.join(dir, 'dist');
    await buildInstitutionPreview(output);
    return output;
}

test('standalone preview ships only offline assets and blocks outbound requests before loading code', async t => {
    const output = await withBuild(t);
    assert.deepEqual((await readdir(output)).sort(), files);
    const html = await readFile(path.join(output, 'index.html'), 'utf8');
    assert.match(html, /<head\s*>\s*<meta http-equiv="Content-Security-Policy"[^>]+connect-src 'none'/i);
    assert.match(html, /media-src 'self'/);
    assert.match(html, /name="robots" content="noindex, nofollow, noarchive"/);
    assert.match(html, /src="(?:\.\/)?workspace\.mjs"/);
    for (const asset of files.filter(name => name !== 'index.html')) {
        const directory = ['growth.css','theme.mjs'].includes(asset) ? 'public' : 'public/institution';
        const original = await readFile(new URL(`../${directory}/${asset}`, import.meta.url));
        assert.deepEqual(await readFile(path.join(output, asset)), original);
    }
});

test('identical preview builds are repeatable and unrelated output is preserved', async t => {
    const output = await withBuild(t);
    await Promise.all([buildInstitutionPreview(output), buildInstitutionPreview(output)]);
    await writeFile(path.join(output, 'other.html'), 'unrelated', 'utf8');
    await assert.rejects(() => buildInstitutionPreview(output), /fresh directory/);
    assert.equal(await readFile(path.join(output, 'other.html'), 'utf8'), 'unrelated');
});
