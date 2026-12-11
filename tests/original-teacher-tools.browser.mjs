import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { chromium, expect } from '@playwright/test';
import { buildOriginalPreview } from '../tools/build-original-preview.mjs';

const origin = 'http://cabinet.test';
const adaptio = 'https://adaptio-pruvodce-ucitele.aneta-vadovicova.chatgpt.site';
const reflexe = 'https://reflexe-akademie.aneta-vadovicova.chatgpt.site/zpetna-vazba';
const mime = { '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2', '.html': 'text/html' };

async function openStage(t, {adaptioDist, mockExternalDemo = false} = {}) {
    const folder = await mkdtemp(path.join(tmpdir(), 'ante-tools-'));
    t.after(() => rm(folder, {recursive: true, force: true}));
    const dist = await buildOriginalPreview(path.join(folder, 'site'), {adaptioDist});
    const browser = await chromium.launch({executablePath: process.env.CHROMIUM_EXECUTABLE || undefined});
    t.after(() => browser.close());
    const page = await browser.newPage({viewport: {width: 390, height: 844}});
    const embeds = [];
    const otherOrigins = [];
    await page.route('**/*', async route => {
        const url = new URL(route.request().url());
        if (mockExternalDemo && url.origin === adaptio) {
            embeds.push({url, headers: await route.request().allHeaders()});
            return route.fulfill({contentType: 'text/html', body: '<!doctype html><h1>Adaptio demo</h1>'});
        }
        if (url.origin !== origin) {
            otherOrigins.push(url.href);
            return route.abort();
        }
        const pathname = url.pathname.endsWith('/') ? url.pathname + 'index.html' : url.pathname;
        const file = path.resolve(dist, '.' + pathname);
        if (!file.startsWith(dist + path.sep)) return route.fulfill({status: 404});
        try {
            return await route.fulfill({contentType: mime[path.extname(file)], body: await readFile(file)});
        } catch {
            return route.fulfill({status: 404});
        }
    });
    await page.goto(origin);
    await page.getByRole('button', {name: 'Vstoupit jako ukázkový učitel'}).click();

    return {page, embeds, otherOrigins};
}

test('teacher can open either Adaptio role on demand, use feedback, and navigate by keyboard or touch', {timeout: 90000}, async t => {
    const {page, embeds, otherOrigins} = await openStage(t, {mockExternalDemo: true});
    const opener = page.getByRole('button', {name: 'Menu učitele'});
    const menu = page.getByRole('dialog', {name: 'Menu učitele'});
    await opener.click();
    await expect(menu).toBeVisible();
    assert.equal((await menu.boundingBox()).x, 0);
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await expect(opener).toBeFocused();
    await opener.click();
    await menu.locator('[data-view="adaptio"]').click();
    await expect(menu).toBeHidden();
    await expect(page.getByRole('heading', {name: 'Adaptio pro učitele'})).toBeVisible();
    const tools = page.locator('teacher-tools-view');
    const frame = tools.locator('iframe');
    const school = tools.getByRole('link', {name: /Vstoupit do školního Adaptia/});
    await expect(school).toHaveAttribute('href', adaptio + '/signin-with-chatgpt?return_to=%2F%3Fworkspace%3D1');
    await expect(school).toHaveAttribute('rel', 'noopener noreferrer');
    const role = tools.getByLabel('Pohled v ukázce');
    const show = tools.getByRole('button', {name: 'Vyzkoušet Adaptio v kabinetu'});
    await role.selectOption('mentor');
    await expect(frame).toHaveCount(0);
    assert.deepEqual(embeds, []);
    await show.click();
    await expect(page.frameLocator('iframe').getByRole('heading', {name: 'Adaptio demo'})).toBeVisible();
    await expect(tools.getByRole('heading', {name: 'Ukázka Adaptia'})).toBeFocused();
    await expect(frame).toHaveAttribute('sandbox', 'allow-scripts allow-same-origin');
    await expect(show).toHaveAttribute('aria-expanded', 'true');
    const currentDemo = new URL(await frame.getAttribute('src'));
    assert.equal(currentDemo.searchParams.get('demo'), 'mentor');
    assert.equal(currentDemo.searchParams.get('theme'), 'ante');
    await expect(tools.getByRole('link', {name: /Otevřít Adaptio v nové kartě/})).toHaveAttribute('href', currentDemo.href);
    await role.selectOption('teacher');
    await expect.poll(() => embeds.map(({url}) => url.searchParams.get('demo'))).toEqual(['mentor', 'teacher']);
    assert.ok(embeds.every(({headers}) => !headers.referer));
    await tools.getByRole('button', {name: 'Zavřít ukázku'}).click();
    await expect(frame).toHaveCount(0);
    await expect(show).toBeFocused();

    await opener.click();
    await expect(menu.locator('[data-view="adaptio"]')).toHaveAttribute('aria-current', 'page');
    await menu.locator('[data-view="feedback"]').click();
    await expect(tools.getByRole('link', {name: /Otevřít zpětnou vazbu/})).toHaveAttribute('href', reflexe);
    await tools.getByRole('link', {name: 'Otevřít reflexi praxe'}).click();
    await expect(page.locator('portfolio-view textarea').first()).toBeVisible();
    await opener.click();
    await page.setViewportSize({width: 1200, height: 820});
    await expect(menu).toBeHidden();
    const sidebar = page.locator('professor-navigation').first();
    await sidebar.locator('[data-view="feedback"]').click();
    await expect(sidebar.locator('[data-view="feedback"]')).toHaveAttribute('aria-current', 'page');
    assert.deepEqual(otherOrigins, []);
});

test('private Adaptio companion opens its actual teacher plan inside an isolated frame', {
    timeout: 90000,
    skip: !process.env.ANTE_ADAPTIO_DEMO_DIST && 'Provide ANTE_ADAPTIO_DEMO_DIST to verify the private companion.'
}, async t => {
    const {page, otherOrigins} = await openStage(t, {adaptioDist: process.env.ANTE_ADAPTIO_DEMO_DIST});
    await page.goto(origin + '/#adaptio');
    const tools = page.locator('teacher-tools-view');
    await tools.getByLabel('Pohled v ukázce').selectOption('mentor');
    await expect(tools.locator('iframe')).toHaveCount(0);
    await tools.getByRole('button', {name: 'Vyzkoušet Adaptio v kabinetu'}).click();
    const iframe = tools.locator('iframe');
    await expect(iframe).toHaveAttribute('sandbox', 'allow-scripts');
    await expect(tools.getByRole('link', {name: /Otevřít Adaptio v nové kartě/}))
        .toHaveAttribute('href', adaptio + '/?demo=mentor&theme=ante');
    const demo = page.frameLocator('iframe');
    await expect(demo.getByLabel('Role v naplněném demu')).toHaveValue('mentor');
    await demo.getByRole('button', {name: 'Plán a měsíční výkaz'}).click();
    await expect(demo.getByRole('heading', {name: 'Náš plán'})).toBeVisible();
    const isolated = await (await iframe.elementHandle()).contentFrame();
    assert.equal(await isolated.evaluate(() => window.origin), 'null');
    assert.equal(await isolated.evaluate(() => {
        try { return Boolean(parent.localStorage); } catch { return false; }
    }), false);
    await tools.getByRole('button', {name: 'Zavřít ukázku'}).click();
    await expect(iframe).toHaveCount(0);
    assert.deepEqual(otherOrigins, []);
});
