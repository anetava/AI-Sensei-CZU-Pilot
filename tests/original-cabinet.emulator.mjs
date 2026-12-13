import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { createServer } from 'node:http';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { expect } from '@playwright/test';
import { chromium } from 'playwright';
import { provisionEmulatorSchool } from '../tools/seed-professional-school.mjs';
import { buildOriginalPreview } from '../tools/build-original-preview.mjs';
import { CABINET_EMULATOR_PROJECT as projectId } from '../public/js/firebase-project.mjs';


test('independent logins hand in a photo, recover its review in a fresh session and retain private teaching evidence', {timeout: 150000}, async t => {
  assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9099');
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8080');
  assert.equal(process.env.FIREBASE_STORAGE_EMULATOR_HOST, '127.0.0.1:9199');
  assert.equal(process.env.GCLOUD_PROJECT, projectId);
  const adminApp = initializeApp({projectId}, randomUUID());
  t.after(() => deleteApp(adminApp));
  const db = getFirestore(adminApp);
  const password = randomUUID();
  const {accounts,schoolId} = await provisionEmulatorSchool(password);
  const schoolRef = db.doc('institutions/'+schoolId);
  assert.equal((await schoolRef.collection('members').count().get()).data().count,8);
  const pair = schoolRef.collection('mentorAssignments').doc(accounts.professor.uid);
  const initialPair = (await pair.get()).get('assignedAt');
  await provisionEmulatorSchool(password);
  assert.equal((await pair.get()).get('assignedAt').isEqual(initialPair),true);
  const temp = await mkdtemp(join(tmpdir(), 'ante-original-real-'));
  t.after(() => rm(temp, {recursive:true,force:true}));
  const site = await buildOriginalPreview(join(temp,'site'),{emulator:true});
  const mime = {'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.webp':'image/webp','.jpg':'image/jpeg','.woff2':'font/woff2'};
  const server = createServer(async (req,res) => {
    const path = new URL(req.url,'http://127.0.0.1').pathname;
    const asset = path === '/' ? 'index.html' : path.slice(1);
    try {
      const file = await readFile(join(site,asset));
      res.writeHead(200,{'Content-Type':mime[extname(asset)] || 'application/octet-stream'}).end(file);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  t.after(() => { server.closeAllConnections(); return new Promise(resolve => server.close(resolve)); });
  const origin = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE || undefined});
  t.after(() => browser.close());
  const errors = [];
  const blocked = [];
  async function signIn(role, viewport = {width:1280,height:840}) {
    const context = await browser.newContext({viewport});
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.protocol === 'data:' || [origin,'http://127.0.0.1:9099','http://127.0.0.1:8080','http://127.0.0.1:9199'].includes(url.origin)) return route.continue();
      blocked.push(url.hostname); return route.abort();
    });
    await page.goto(origin);
    await page.getByRole('button',{name: accounts[role].role === 'professor' ? /Jsem Profesor/i : /Jsem Student/i}).click();
    await page.locator('#login-email').fill(accounts[role].email);
    await page.locator('#login-password').fill(password);
    await page.getByRole('button',{name:'Přihlásit se',exact:true}).click();
    await page.waitForFunction(role => sessionStorage.getItem('userRole') === role, accounts[role].role);
    return page;
  }
  const teacher = await signIn('professor');
  const student = await signIn('student');
  const mentor = await signIn('mentor');
  const growth = teacher.locator('teacher-growth');
  const growthNav = growth.getByRole('navigation',{name:'Profesní rozvoj'});
  await teacher.locator('professor-navigation [data-view="adaptio"]').click();
  await expect(growth.getByRole('heading', {name:'Můj profesní rozvoj'})).toBeVisible();
  await expect(growth.locator('header').getByText(/Akademie Horizont/)).toBeVisible();
  await growthNav.getByText('Další možnosti',{exact:true}).click();
  await expect(growthNav.getByRole('link',{name:'Adaptační plán'})).toHaveAttribute('href','#adaptio/start');
  await expect(growth.locator('iframe')).toHaveCount(0);
  await teacher.goto(origin+'/#feedback');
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
  await drawer.locator('[data-view="adaptio"]').click();
  await expect(drawer).not.toBeVisible();
  await expect(growth.getByRole('heading',{name:'Můj profesní rozvoj'})).toBeVisible();
  assert.ok(await teacher.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

  await expect(student.locator('student-dashboard')).toBeAttached();
  await expect(student.locator('teacher-growth')).toHaveCount(0);
  await teacher.setViewportSize({width:1280,height:840});
  await teacher.goto(origin+'/#practice');
  const assignments=teacher.locator('photo-workshop');
  await assignments.getByText('Nové fotografické zadání').click();
  await assignments.getByText('Použít ukázku dřevěného spoje').click();
  await assignments.getByText('Zadat třídě').click();
  await student.goto(origin+'/#student/practice');
  const work=student.locator('photo-exercise');
  await work.getByRole('button',{name:'Uprostřed',exact:true}).click();
  await work.getByLabel('Co na tomto místě pozorujete?').fill('Mezi díly je vidět mezera.');
  await work.getByLabel('Jaký další krok navrhujete a proč?').fill('Ověřím rozměry podle výkresu.');
  await work.getByText('Odevzdat učiteli').click();
  await assignments.getByLabel('Zpětná vazba učitele').fill('Vysvětlete výběr místa.');
  await assignments.getByText('Vrátit k dopracování').click();
  await work.getByLabel('Jaký další krok navrhujete a proč?').fill('Porovnám výkres s šířkou ve středu.');
  await work.getByText('Odevzdat učiteli').click();
  await expect(assignments).toContainText('šířkou ve středu');
  await assignments.getByLabel('Zpětná vazba učitele').fill('Postup je zdůvodněný.');
  await assignments.getByText('Potvrdit splnění').click();
  await expect(work).toContainText('Pokus 2 · Splněno');
  await work.getByText('Předchozí pokusy').click();
  await expect(work.locator('details[open]')).toContainText('Vysvětlete výběr místa.');
  // Sign in again with an empty browser profile, like a student changing computers.
  // The new client must obtain the accepted answer and the first attempt from the server.
  const returningStudent = await signIn('student', {width:390,height:844});
  await returningStudent.goto(student.url());
  const recovered = returningStudent.locator('photo-exercise');
  await expect(recovered).toContainText('Pokus 2 · Splněno');
  await expect(recovered).toContainText('Postup je zdůvodněný.');
  await recovered.getByText('Předchozí pokusy').click();
  await expect(recovered.locator('details[open]')).toContainText('Vysvětlete výběr místa.');
  await returningStudent.context().close();
  await teacher.getByRole('button',{name:'Žák fotografuje vlastní práci'}).click();
  await student.getByRole('button',{name:'Fotografie mé práce'}).click();
  await teacher.getByPlaceholder(/Zadejte úkol/).fill('Vyfotografujte spoj.');
  await teacher.getByText('Zahájit výcvik',{exact:true}).click();
  await expect(student.getByText('Vyfotografujte spoj.',{exact:true})).toBeVisible();
  await student.locator('#fileInput').setInputFiles(join(site,'workshop-joint.jpg'));
  await expect(teacher.getByText('Ruční posouzení',{exact:true})).toBeVisible();
  await teacher.locator('professor-navigation [data-view="adaptio"]').click();
  await growthNav.getByRole('link',{name:'Upozornění'}).click();
  const needsReview = growth.locator('article').filter({has:teacher.getByRole('heading',{name:'Fotografie v probíhajícím výcviku čekají na posouzení učitelem'})});
  await expect(needsReview).toContainText('Počet pozorování: 1');
  await needsReview.getByRole('link',{name:'Otevřít podklad'}).click();
  await teacher.getByText('Ruční posouzení',{exact:true}).click();
  await expect.poll(()=>teacher.locator('practical-photo img').first().evaluate(i=>i.naturalWidth)).toBeGreaterThan(300);
  await teacher.getByLabel('Známka učitele').selectOption('B');
  await teacher.getByLabel('Zpětná vazba učitele',{exact:true}).fill('Příště přiložte měřítko.');
  await teacher.getByText('Předat hodnocení studentovi').click();
  await expect(student.getByText('Příště přiložte měřítko.')).toBeVisible();

  await teacher.locator('professor-navigation [data-view="adaptio"]').click();
  await growthNav.getByRole('link',{name:'Rozvojové cíle'}).click();
  const goalTitle = 'Vyžádat odůvodnění volby měřítka';
  await growth.getByLabel('Název cíle').fill(goalTitle);
  await growth.getByLabel('Co jsem zaznamenal/a ve výuce').fill('U fotografie spoje chybělo měřítko pro srovnání.');
  await growth.getByLabel('Co příště vyzkouším a podle čeho poznám změnu').fill('Žák uvede, jakým údajem ověřil svůj postup.');
  await growth.getByLabel('Metodická cesta').selectOption('formative');
  await growth.getByRole('button',{name:'Uložit rozvojový cíl'}).click();
  await expect(growth.getByRole('status')).toContainText('Rozvojový cíl byl uložen.');
  await growthNav.getByRole('link',{name:'Nácvik a pozorování'}).click();
  await expect(growth).toContainText('Váš cíl · ' + goalTitle);
  const rehearsal = growth.locator('growth-rehearsal');
  await rehearsal.getByLabel('Co přesně řeknete?').fill('Jak jste zkontroloval počet porcí?');
  await rehearsal.getByRole('button',{name:'Zobrazit odpověď v nácviku'}).click();
  await rehearsal.getByLabel('Vaše navazující věta').fill('Ukažte údaj, ze kterého jste při výpočtu vyšel.');
  await rehearsal.getByLabel('Vlastní reflexe nad konkrétním dokladem').fill('Druhá otázka vyžádala konkrétní údaj.');
  await rehearsal.getByLabel('Co vyzkoušíte při příští příležitosti?').fill('Položím obdobnou otázku při hodnocení fotografie.');
  await rehearsal.getByRole('button',{name:'Uložit pokus do mého rozvoje'}).click();
  await expect(rehearsal.getByRole('status')).toContainText('Tento pokus je uložený');

  const records = db.collection(`users/${accounts.professor.uid}/professionalRecords`);
  const ofType = type => records.where('type','==',type).get();
  const [goal] = (await ofType('goal')).docs;
  const [attempt] = (await ofType('rehearsal')).docs;
  assert.equal(attempt.get('fields.goalId'),goal.id);
  assert.equal(attempt.get('fields.performance'),'simulated');
  assert.equal((await ofType('evidence')).empty,true);
  await growthNav.getByRole('link',{name:'Moje portfolio'}).click();
  await growth.getByRole('button',{name:'Připravit doklad · ' + attempt.get('title')}).click();
  await expect(growth.getByLabel('Původ výkonu')).toHaveValue('simulated');
  const evidenceTitle = 'Nácvik otázky ke konkrétnímu údaji';
  await growth.getByLabel('Název dokladu').fill(evidenceTitle);
  await growth.getByLabel('Konkrétní důkaz nebo popis podkladu').fill('Ve druhé replice nácviku jsem požádal o zdroj výpočtu.');
  await growth.getByRole('button',{name:'Přijmout do mého portfolia'}).click();
  await expect(growth.getByRole('status')).toContainText('Doklad byl přijat do soukromého portfolia.');
  const [evidence] = (await ofType('evidence')).docs;
  assert.equal(evidence.get('fields.sourceId'),attempt.id);
  assert.equal(evidence.get('fields.performance'),'simulated');
  await teacher.reload();
  await expect(growth.getByRole('heading',{name:'Moje profesní portfolio'})).toBeVisible();
  await expect(growth.getByRole('checkbox',{name:evidenceTitle})).toBeVisible();
  await expect(growth).toContainText('Simulovaný nácvik');
  await expect(growth.getByRole('button',{name:'Připravit doklad · ' + attempt.get('title')})).toHaveCount(0);
  await growthNav.getByRole('link',{name:'Mentoring'}).click();
  await teacher.getByLabel('Téma setkání').fill('Náslech v odborném výcviku');
  await teacher.getByLabel('Cíl a kritérium pozorování').fill('Žák vysvětlí volbu měřítka.');
  await teacher.getByRole('button',{name:'Sdílet s přiděleným mentorem'}).click();
  await expect(teacher.getByRole('heading',{name:'Náslech v odborném výcviku'})).toBeVisible();
  await mentor.goto(origin+'/?institution='+schoolId+'#adaptio/mentor');
  await mentor.getByText('Připojit zpětnou vazbu',{exact:true}).click();
  const feedback = 'V této situaci učitel ověřil zdůvodnění volby měřítka.';
  await mentor.getByLabel('Zpětná vazba',{exact:true}).fill(feedback);
  await mentor.getByRole('button',{name:'Uložit společný zápis'}).click();
  await expect(mentor.getByText(feedback,{exact:true})).toBeVisible();
  await teacher.reload();
  await expect(teacher.getByText(feedback,{exact:true})).toBeVisible();
  await expect(mentor.getByText(evidenceTitle,{exact:true})).toHaveCount(0);
  const pupilProfile = await db.doc('users/' + accounts.student.uid).get();
  const classId = pupilProfile.get('memberOfGroups')[0];
  const lesson = db.collection('lessons').doc();
  const question = {question_text:'Jaký podklad doloží hmotnost?',options:['Odhad','Měření'],correct_option_index:1};
  await lesson.set({
    title:'Historický kvíz',
    ownerId:accounts.professor.uid,
    createdAt:new Date().toISOString(),
    isPublished:true,
    assignedToGroups:[classId],
    quizData:JSON.stringify({questions:[question]})
  });
  await teacher.goto(origin+'/#editor/'+lesson.id);
  const protect = teacher.getByRole('button',{name:'Oddělit klíče k hodnocení'});
  await expect(protect).toBeVisible();
  await protect.click();
  await expect(protect).toHaveCount(0);
  await expect.poll(async () => (await lesson.get()).get('quizKeyRevision')).toMatch(/^[a-f0-9-]{36}$/);
  const separated = (await lesson.get()).data();
  assert.equal(separated.isPublished,true);
  assert.deepEqual(separated.assignedToGroups,[classId]);
  assert.equal(separated.quizData.questions[0].correct_option_index,undefined);
  assert.deepEqual((await lesson.collection('assessmentKeys').doc('quiz').get()).data(),{
    indices:[1],revision:separated.quizKeyRevision,ownerId:accounts.professor.uid
  });
  const pupil = await signIn('student',{width:390,height:844});
  await pupil.goto(origin+'/#student/lesson/'+lesson.id);
  await expect(pupil.getByRole('radio',{name:'Měření'})).toBeVisible();
  await expect(pupil.getByRole('button',{name:'Oddělit klíče k hodnocení'})).toHaveCount(0);
  assert.deepEqual(errors,[]);
  assert.deepEqual(blocked,[]);
});
