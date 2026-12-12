import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { chromium, expect } from '@playwright/test';
import { buildOriginalPreview } from '../tools/build-original-preview.mjs';

const origin = 'http://cabinet.test';
const reflexe = 'https://reflexe-akademie.aneta-vadovicova.chatgpt.site/zpetna-vazba';
const mime = { '.mjs':'text/javascript', '.webp':'image/webp', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2', '.html': 'text/html' };

async function openStage(t) {
    const folder = await mkdtemp(path.join(tmpdir(), 'ante-tools-'));
    t.after(() => rm(folder, {recursive: true, force: true}));
    const dist = await buildOriginalPreview(path.join(folder, 'site'));
    const browser = await chromium.launch({executablePath: process.env.CHROMIUM_EXECUTABLE || undefined});
    t.after(() => browser.close());
    const page = await browser.newPage({viewport: {width: 390, height: 844}});
    const otherOrigins = [];
    await page.route('**/*', async route => {
        const url = new URL(route.request().url());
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

    return {page,otherOrigins};
}

test('teacher reaches native induction and feedback by keyboard or touch', {timeout: 90000}, async t => {
    const {page,otherOrigins} = await openStage(t);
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
    await expect(page.getByRole('heading', {name:'Můj profesní rozvoj'})).toBeVisible();
    await expect(page.locator('iframe')).toHaveCount(0);
    await page.getByText('Další možnosti',{exact:true}).click();
    await page.getByRole('link',{name:'Adaptační plán',exact:true}).click();
    await expect(page.locator('growth-plan')).toBeVisible();
    const tools=page.locator('teacher-tools-view');
    await opener.click();
    await expect(menu.locator('[data-view="adaptio"]')).toHaveAttribute('aria-current', 'page');
    await menu.locator('[data-view="learners"]').click();
    await page.locator('.cabinet-hub a[href="#feedback"]').click();
    await expect(tools.getByRole('link', {name: /Otevřít zpětnou vazbu/})).toHaveAttribute('href', reflexe);
    await tools.getByRole('link', {name: 'Otevřít reflexi praxe'}).click();
    await expect(page.locator('portfolio-view textarea').first()).toBeVisible();
    await opener.click();
    await page.setViewportSize({width: 1200, height: 820});
    await expect(menu).toBeHidden();
    const sidebar = page.locator('professor-navigation').first();
    await sidebar.locator('[data-view="learners"]').click();
    await page.locator('.cabinet-hub a[href="#feedback"]').click();
    await expect(sidebar.locator('[data-view="learners"]')).toHaveAttribute('aria-current', 'page');
    assert.deepEqual(otherOrigins, []);
});
