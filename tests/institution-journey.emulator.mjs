import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import express from 'express';
import { expect } from '@playwright/test';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { LOCAL_PROJECT, resolveInstitutionConfig } from '../institution-stage/environment.mjs';
import { provisionInstitution, validateProvisionTarget } from '../tools/provision-institution.mjs';
import { inspectSchoolAccounts } from '../tools/check-institution-staging.mjs';

test('distinct signed-in accounts publish, study, submit, review and manage enrollment over HTTP', { timeout: 90000 }, async t => {
  validateProvisionTarget(LOCAL_PROJECT);
  // Exercise the real onCall HTTP handler and token verification using loopback TCP.
  process.env.FUNCTIONS_EMULATOR = 'true';
  process.env.GCLOUD_PROJECT = LOCAL_PROJECT;
  process.env.FIREBASE_CONFIG = JSON.stringify({ projectId: LOCAL_PROJECT });
  const { default: handlers } = await import('../functions-institution/index.cjs');
  const callable = express();
  callable.use(express.json({limit:'16kb'}));
  callable.all('/' + LOCAL_PROJECT + '/europe-west1/suggestInstitutionInstructions', handlers.suggestInstitutionInstructions);
  const api = createServer(callable);
  await new Promise((resolve, reject) => api.once('error', reject).listen(5198, '127.0.0.1', resolve));
  t.after(() => { api.closeAllConnections(); return new Promise(resolve => api.close(resolve)); });
  const adminSdk = initializeApp({ projectId: LOCAL_PROJECT }, 'journey-' + randomUUID());
  t.after(() => deleteApp(adminSdk));
  const spec = {
    name: 'Ukázková škola Linhart', classTitle: 'Seminář', institutionId: 'journey-' + randomUUID(),
    classId: 'seminar', assignmentId: 'overovani-zdroju', aiDraftsEnabled: true
  };
  const roles = ['teacher', 'student', 'admin'];
  const password = randomBytes(20).toString('hex');
  for (const role of roles) {
    const email = role + '-' + randomUUID() + '@example.invalid';
    const { uid } = await getAuth(adminSdk).createUser({ email, password });
    spec[role] = { uid, email, displayName: role + ' · test' };
  }
  await provisionInstitution(adminSdk, spec);
  const freshSessions = await inspectSchoolAccounts(await resolveInstitutionConfig('localhost'), spec, {
    teacher: {email:spec.teacher.email, password}, student: {email:spec.student.email, password}
  });
  assert.deepEqual(freshSessions, {accounts:2, roles:['teacher','student']});
  await assert.rejects(provisionInstitution(adminSdk, { ...spec, name: 'Duplicate should not replace data' }));
  const db = getFirestore(adminSdk);
  const org = db.doc('institutions/' + spec.institutionId);
  assert.equal((await org.get()).data().name, spec.name);
  const server = createServer(async (req, res) => {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    const name = pathname === '/' ? 'index.html' : pathname.slice(1);
    const types = { 'index.html':'text/html', 'writing.css':'text/css', 'workspace.css':'text/css', 'lesson.css':'text/css', 'access.css':'text/css', 'login.js':'text/javascript', 'podily.webm':'video/webm' };
    if (!Object.hasOwn(types, name)) {res.writeHead(404).end(); return;}
    try {
      const body = await readFile(new URL('../dist/institution-stage/' + name, import.meta.url));
      res.writeHead(200, { 'Content-Type': types[name], 'Cache-Control':'no-store' }).end(body);
    } catch { res.writeHead(500).end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.closeAllConnections(); return new Promise(resolve => server.close(resolve)); });
  const url = 'http://127.0.0.1:' + server.address().port + '/?institution=' + spec.institutionId;
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE || undefined });
  t.after(() => browser.close());
  const pages = {};
  const external = [];
  for (const role of roles) {
    const context = await browser.newContext();
    await context.route('**/*', route => {
      const { protocol, hostname } = new URL(route.request().url());
      if ((protocol === 'http:' || protocol === 'https:') && hostname !== '127.0.0.1') {
        external.push(hostname); return route.abort();
      }
      return route.continue();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(7500);
    await page.goto(url);
    await page.getByLabel('E-mail').fill(spec[role].email);
    await page.getByLabel('Heslo').fill(password);
    await page.getByRole('button', { name:'Přihlásit se' }).click();
    await expect(page.getByRole('heading', { name: { teacher:'Učitelský kabinet',student:'Moje výuka',admin:'Správa instituce' }[role] })).toBeVisible({timeout:15000});
    assert.equal(await page.locator('[data-role]').count(), 0);
    pages[role] = page;
  }
  const { teacher, student, admin } = pages;
  await expect(student.getByText('Třída zatím nemá zadání')).toBeVisible();
  await teacher.getByRole('button', { name:'Upravit pokyny' }).click();
  const draftEditor = teacher.getByRole('dialog');
  await draftEditor.getByLabel('Pokyny k zadání').fill('Porovnejte původní počty.');
  await draftEditor.getByRole('button', { name:'Navrhnout diferencované pokyny' }).click();
  await expect(draftEditor.getByText('Simulovaný návrh pro testování', { exact:true })).toBeVisible({timeout:20000});
  const taskRef = org.collection('classes').doc('seminar').collection('assignments').doc(spec.assignmentId);
  assert.notEqual((await taskRef.get()).data().instructions, 'Porovnejte původní počty.');
  await draftEditor.getByRole('button', { name:'Nahradit pokyny návrhem' }).click();
  await draftEditor.getByRole('button', { name:'Uložit pokyny' }).click();
  await expect(teacher.getByText('Pokyny k zadání byly uloženy.')).toBeVisible();
  assert.match((await taskRef.get()).data().instructions, /Porovnejte původní počty/);
  await teacher.getByRole('button', { name:'Zadat lekci třídě' }).click();
  await teacher.getByRole('dialog').getByRole('button', { name:'Zadat lekci' }).click();
  await expect(teacher.getByText('Lekce byla zadána třídě.')).toBeVisible();
  await student.getByRole('button', { name:'Obnovit přehled' }).click();
  await student.getByRole('button', { name:'Otevřít lekci' }).click();
  for (const [step, choice] of [1, 0, 1].entries()) {
    await student.getByRole('radio').nth(choice).check();
    await student.getByRole('button', { name:'Vyhodnotit odpověď' }).click();
    await student.getByRole('button', { name:step === 2 ? 'Dokončit lekci' : 'Pokračovat', exact:true }).click();
  }
  await expect(student.getByText('Výsledek byl odevzdán a je dostupný učiteli.')).toBeVisible();
  await teacher.getByRole('button', { name:'Obnovit výsledky' }).click();
  await expect(teacher.locator('.aw-result')).toHaveText('100 %');
  const enrolled = admin.getByRole('checkbox', { name:/Zařazení do třídy/ });
  await enrolled.uncheck();
  await expect(admin.getByText('Zařazení studenta do třídy bylo odebráno.')).toBeVisible();
  await student.reload();
  await expect(student.getByText('Čekáte na zařazení do třídy')).toBeVisible();
  // A new Auth account signs in and hands its own UID to the institution admin.
  const newcomerEmail = 'newcomer-' + randomUUID() + '@example.invalid';
  const newcomerAuth = await getAuth(adminSdk).createUser({ email: newcomerEmail, password });
  const newcomer = await browser.newPage();
  await newcomer.route('**/*', route => {
    const target = new URL(route.request().url());
    if (['http:', 'https:'].includes(target.protocol) && target.hostname !== '127.0.0.1') {
      external.push(target.hostname); return route.abort();
    }
    return route.continue();
  });
  await newcomer.goto(url);
  await newcomer.getByLabel('E-mail').fill(newcomerEmail);
  await newcomer.getByLabel('Heslo').fill(password);
  await newcomer.getByRole('button', { name:'Přihlásit se' }).click();
  await expect(newcomer.getByRole('status')).toContainText(newcomerAuth.uid);

  // The admin panel is usable even when the incoming route has no classroom yet.
  await admin.goto(url + '&class=empty');
  await admin.getByLabel('Jméno člena').fill('Další student');
  await admin.getByLabel('UID uživatele').fill(newcomerAuth.uid);
  await admin.getByRole('button', { name:'Přidat člena' }).click();
  await expect(admin.locator('.aw-list').getByText('Další student')).toBeVisible();
  await admin.getByLabel('Název třídy').fill('Mediální dílna');
  await expect(admin.getByLabel('Kód v odkazu')).toHaveValue('medialni-dilna');
  await admin.getByRole('button', { name:'Vytvořit třídu' }).click();
  await expect(admin.locator('[data-rooms]')).toHaveValue('medialni-dilna');
  const deepLink = admin.locator('[data-links] a');
  await expect(deepLink).toHaveAttribute('href', /class=medialni-dilna&assignment=overovani-zdroju/);
  const classUrl = await deepLink.evaluate(link => link.href);
  await deepLink.click();
  const joinClass = admin.getByRole('checkbox', { name:'Zařazení do třídy pro osobu Další student' });
  await joinClass.check();
  await expect(admin.getByText('Student byl zařazen do třídy.')).toBeVisible();
  await teacher.goto(classUrl);
  await teacher.getByRole('button', { name:'Upravit pokyny' }).click();
  await teacher.getByRole('dialog').getByLabel('Pokyny k zadání').fill('Porovnejte zdroje.');
  await teacher.getByRole('dialog').getByRole('button', { name:'Uložit pokyny' }).click();
  await expect(teacher.getByText('Porovnejte zdroje.')).toBeVisible();
  await teacher.getByRole('button', { name:'Zadat lekci třídě' }).click();
  await teacher.getByRole('dialog').getByRole('button', { name:'Zadat lekci' }).click();
  await expect(teacher.getByText('Lekce byla zadána třídě.')).toBeVisible();
  await newcomer.goto(classUrl);
  await expect(newcomer.getByRole('button', { name:'Otevřít lekci' })).toBeVisible();
  await teacher.getByRole('button', { name:'Odhlásit se' }).click();
  await expect(teacher.getByLabel('E-mail')).toBeVisible();
  assert.deepEqual(external, []);
});
