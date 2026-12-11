import test from 'node:test';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium,expect} from '@playwright/test';
import {buildOriginalPreview} from '../tools/build-original-preview.mjs';

test('student opens an actual teacher passage from clearly labelled non-model tutoring in the private preview', {timeout:60000},async t=>{
  const dir=await mkdtemp(join(tmpdir(),'ante-tutor-ui-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const site=process.env.ANTE_ORIGINAL_PREVIEW_DIST || await buildOriginalPreview(join(dir,'site'));
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE || undefined});
  t.after(()=>browser.close());
  const context=await browser.newContext(),page=await context.newPage();
  const origin='http://localhost:4217';
  await context.route('**/*',route=>{
    const url=new URL(route.request().url());
    return url.origin===origin ? route.fulfill({path:join(site,url.pathname==='/'?'index.html':url.pathname)}) : route.abort();
  });
  await page.goto(origin);
  await page.getByRole('button',{name:'Vstoupit jako ukázkový student'}).click();
  await page.getByText('Moje třídy',{exact:true}).first().click();
  await page.locator('student-classes-view').getByText('Ukázková třída',{exact:true}).click();
  await page.locator('student-class-detail').getByText('Jak ověřit zdroj',{exact:true}).click();
  await page.getByRole('button',{name:/AI Asistent/}).first().click();
  const chat=page.locator('chat-panel');
  await chat.locator('#chat-input').fill('Jak poznám původní zdroj?');
  await chat.getByRole('button',{name:'Nápověda z textu bez AI'}).click();
  const reply=chat.locator('lesson-source-reference').last();
  await expect(reply).toContainText('Nápověda ze studijního textu · bez AI');
  await reply.getByRole('button',{name:/Otevřít úryvek/}).click();
  await expect(reply.locator('blockquote')).toContainText('zjistěte jeho autora');
  await reply.getByRole('button',{name:/Skrýt úryvek/}).click();
  await expect(reply.locator('blockquote')).toHaveCount(0);
});
