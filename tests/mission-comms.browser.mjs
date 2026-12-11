import test from 'node:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, expect } from '@playwright/test';
import { buildOriginalPreview } from '../tools/build-original-preview.mjs';

test('mission chat shows Czech states, preserves student text and formats AI replies', { timeout: 60000 }, async t => {
  const temp = await mkdtemp(join(tmpdir(), 'ante-mission-'));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const site = process.env.ANTE_ORIGINAL_PREVIEW_DIST || await buildOriginalPreview(join(temp, 'site'));
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE || undefined });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const origin = 'http://mission.test';
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    return route.fulfill({ path: join(site, url.pathname === '/' ? 'index.html' : url.pathname) });
  });
  await page.goto(origin);
  await page.locator('#preview-accounts button[data-role="student"]').click();
  await page.locator('student-dashboard').waitFor();
  await page.evaluate(async () => {
    await customElements.whenDefined('mission-comms');
    const chat = document.createElement('mission-comms');
    chat.id = 'sample-chat';
    document.body.append(chat);
  });
  const chat = page.locator('#sample-chat');
  await expect(chat).toContainText('Pro otevření chatu mise se přihlaste.');
  await chat.evaluate(element => { element.currentUserData = { id: 'example' }; });
  await expect(chat).toContainText('Načítám zprávy…');
  await chat.evaluate(element => { element._isHistoryLoaded = true; });
  await expect(chat).toContainText('Zatím zde nejsou žádné zprávy.');
  await chat.evaluate(element => { element._historyFailed = true; });
  await expect(chat).toContainText('Zprávy se nepodařilo načíst.');
  await chat.evaluate(element => {
    element.chatHistory = [
      { sender: 'student', text: 'Jaký je význam značky <b>?' },
      { sender: 'ai', text: 'Značka **zvýrazňuje** text.\n\n- Ukázka' },
      { sender: 'ai', text: 'NO DATA RECEIVED' },
      { sender: 'system-error', text: 'TRANSMISSION ERROR: fixture' },
      { sender: 'ai-typing' }
    ];
  });
  await expect(chat).toContainText('Jaký je význam značky <b>?');
  await expect(chat.locator('b')).toHaveCount(0);
  await expect(chat).not.toContainText('NO DATA RECEIVED');
  await expect(chat).not.toContainText('TRANSMISSION ERROR');
  await expect(chat).toContainText('Odpověď AI se nepodařilo získat.');
  await expect(chat.locator('strong')).toHaveText('zvýrazňuje');
  await expect(chat.locator('li')).toHaveText('Ukázka');
  await expect(chat).toContainText('AI připravuje odpověď…');
  await expect(chat.getByRole('button', { name: 'Odeslat' })).toBeVisible();
});
