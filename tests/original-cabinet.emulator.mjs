import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:http';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { expect } from '@playwright/test';
import { chromium } from 'playwright';
import { bundleOriginal } from '../tools/build-original-preview.mjs';
import { CABINET_EMULATOR_PROJECT as projectId } from '../public/js/firebase-project.mjs';

const publicDir = new URL('../public/', import.meta.url);

test('original signed-in cabinet opens Adaptio and feedback, localizes practice and keeps student navigation separate', {timeout: 90000}, async t => {
  assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9099');
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8080');
  assert.equal(process.env.GCLOUD_PROJECT, projectId);
  const adminApp = initializeApp({projectId}, randomUUID());
  t.after(() => deleteApp(adminApp));
  const auth = getAuth(adminApp);
  const db = getFirestore(adminApp);
  const password = randomUUID();
  const accounts = {};
  for (const role of ['professor','student']) {
    const email = role + '-' + randomUUID() + '@example.invalid';
    const {uid} = await auth.createUser({email,password});
    await auth.setCustomUserClaims(uid,{role});
    await db.doc('users/' + uid).set({email, role, name: role, memberOfGroups: []});
    if (role === 'student') await db.doc('students/' + uid).set({email, role, name: role, memberOfGroups: []});
    accounts[role] = {uid,email};
  }
  const temp = await mkdtemp(join(tmpdir(), 'ante-original-real-'));
  t.after(() => rm(temp, {recursive:true,force:true}));
  const outfile = join(temp, 'app.js');
  await bundleOriginal({outfile,mode:'firebase'});
  const html = (await readFile(new URL('index.html', publicDir),'utf8'))
    .replace(/<script(?![^>]*type="module")[^>]*>[\s\S]*?<\/script>/g,'')
    .replace(/<link[^>]*href="https:[^>]*>/g,'');
  const files = new Map([
    ['/', ['text/html',html]],
    ['/js/app.js', ['text/javascript',await readFile(outfile)]],
    ['/styles.css', ['text/css',await readFile(new URL('styles.css', publicDir))]],
    ['/studio.css', ['text/css',await readFile(new URL('studio.css', publicDir))]],
    ['/locales/cs.json', ['application/json',await readFile(new URL('locales/cs.json', publicDir))]],
    ['/__/firebase/init.json', ['application/json',JSON.stringify({projectId,apiKey:'local-emulator',appId:'local-emulator',authDomain:projectId+'.firebaseapp.com'})]]
  ]);
  const server = createServer((req,res) => {
    const pathname = new URL(req.url,'http://127.0.0.1').pathname;
    const asset = files.get(pathname);
    if (!asset) { res.writeHead(pathname === '/favicon.ico' ? 204 : 404).end(); return; }
    res.writeHead(200, {'Content-Type':asset[0]}).end(asset[1]);
  });
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  t.after(() => { server.closeAllConnections(); return new Promise(resolve => server.close(resolve)); });
  const origin = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE || undefined});
  t.after(() => browser.close());
  const errors = [];
  const blocked = [];
  const pages = {};
  for (const role of ['professor','student']) {
    const page = await browser.newPage({viewport:{width:1280,height:840}});
    pages[role] = page;
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.protocol === 'data:' || [origin,'http://127.0.0.1:9099','http://127.0.0.1:8080'].includes(url.origin)) return route.continue();
      blocked.push(url.hostname); return route.abort();
    });
    await page.goto(origin);
    await page.getByRole('button',{name: role === 'professor' ? /Jsem Profesor/i : /Jsem Student/i}).click();
    await page.locator('#login-email').fill(accounts[role].email);
    await page.locator('#login-password').fill(password);
    await page.getByRole('button',{name:'Přihlásit se',exact:true}).click();
    await page.waitForFunction(role => sessionStorage.getItem('userRole') === role, role);
  }
  const teacher = pages.professor;
  await teacher.getByRole('button',{name:/Adaptio/}).click();
  await expect(teacher.getByRole('heading', {name:'Adaptio pro učitele'})).toBeVisible();
  const school = teacher.getByRole('link',{name:/Vstoupit do školního Adaptia/});
  await expect(school).toHaveAttribute('href', /^https:\/\/adaptio-pruvodce-ucitele\.aneta-vadovicova\.chatgpt\.site\/signin-with-chatgpt\?/);
  await expect(teacher.locator('iframe')).toHaveCount(0);
  await teacher.getByRole('button',{name:/Zpětná vazba/}).click();
  await expect(teacher.locator('a[href="https://reflexe-akademie.aneta-vadovicova.chatgpt.site/zpetna-vazba"]')).toBeVisible();
  const portfolioLink = teacher.locator('a[href="#pedagogical-practice/portfolio"]');
  await portfolioLink.click();
  const portfolio = teacher.locator('portfolio-view');
  await expect(portfolio.getByRole('button',{name:/Stáhnout portfolio/})).toBeVisible();
  const reflection = portfolio.locator('textarea').last();
  await reflection.fill('Ověřená reflexe z původního kabinetu.');
  const saved = () => db.collection('pedagogical_practice').where('studentId','==',accounts.professor.uid).where('type','==','portfolio').get();
  await expect.poll(async () => (await saved()).docs.some(d => d.get('selfReflection') === 'Ověřená reflexe z původního kabinetu.')).toBe(true);
  await teacher.reload();
  await expect(reflection).toHaveValue('Ověřená reflexe z původního kabinetu.');
  await teacher.getByRole('button',{name:/Náslechy/}).click();
  await expect(teacher.getByRole('button',{name:/Zahájit náslech/})).toBeVisible();
  await teacher.getByRole('navigation',{name:'Části pedagogické praxe'}).getByRole('button',{name:/Výstupy/}).click();
  await expect(teacher.getByRole('button',{name:/Zahájit rozbor výstupu/})).toBeVisible();

  await teacher.setViewportSize({width:375,height:812});
  await teacher.locator('professor-header [aria-controls="teacher-mobile-menu"]').click();
  const drawer = teacher.getByRole('dialog');
  await drawer.getByRole('button',{name:/Adaptio/}).click();
  await expect(drawer).not.toBeVisible();
  await expect(teacher.getByRole('heading',{name:'Adaptio pro učitele'})).toBeVisible();
  assert.ok(await teacher.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

  const student = pages.student;
  await expect(student.locator('student-dashboard')).toBeAttached();
  await expect(student.getByRole('button',{name:/^Adaptio$/})).toHaveCount(0);
  await expect(student.locator('teacher-tools-view')).toHaveCount(0);
  assert.deepEqual(errors,[]);
  assert.deepEqual(blocked,[]);
});
