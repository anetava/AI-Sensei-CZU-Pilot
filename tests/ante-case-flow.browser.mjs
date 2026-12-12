import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, expect } from '@playwright/test';
import { buildOriginalPreview } from '../tools/build-original-preview.mjs';

const setTitle = 'Rozhodování ve školní knihovně';
const cardTitle = 'Karta o dostupnosti četby';
const question = 'Který údaj si před objednávkou ověříte?';
const questionAnswer = 'Ve školním katalogu ověřím počet použitelných výtisků.';
const decision = 'Zajistím další dva výtisky pro čtenářské skupiny.';
const defense = 'Pět skupin potřebuje po jedné knize současně a k dispozici jsou tři výtisky.';
const revisedDefense = defense+' Jednu knihu proto nelze ve stejnou chvíli započítat dvěma skupinám.';
const feedback = 'Vycházíte z konkrétního počtu skupin a vysvětlujete, které údaje jste použili.';
const revisionRequest = 'Doplňte, proč nelze jeden výtisk započítat dvěma skupinám.';

async function downloadedRecord(page, trigger) {
  const [download] = await Promise.all([page.waitForEvent('download'), trigger.click()]);
  assert.match(download.suggestedFilename(), /\.json$/i);
  assert.equal(await download.failure(), null);
  return JSON.parse(await readFile(await download.path(), 'utf8'));
}

async function prepareTeacherCard(teacher) {
  const editor = teacher.locator('case-set-author');
  await editor.getByLabel('Název sady', {exact:true}).fill(setTitle);

  await editor.getByText('Počet karet, případů a otázek', {exact:true}).click();
  for (const label of ['Karet v celé sadě', 'Případů na každé kartě', 'Otázek u každého případu']) {
    await editor.getByLabel(label).fill('1');
  }
  await editor.getByRole('button', {name:'Použít počty na celou sadu'}).click();
  await editor.getByRole('button', {name:'Potvrdit zkrácení'}).click();
  await expect(editor.getByLabel('Otázka 2', {exact:true})).toHaveCount(0);

  await editor.getByText('Nastavení výuky a zkoušení', {exact:true}).click();
  await editor.getByLabel('Předmět', {exact:true}).fill('Práce s informacemi');
  await editor.getByLabel('Rozvíjené kompetence').fill('Rozhodování na základě evidence');
  await editor.getByLabel('Pravidla práce s AI').selectOption({label:'Samostatná práce bez AI'});
  const stages = editor.getByRole('group', {name:'Etapy řešení'});
  for (const stage of ['A', 'B', 'C', 'D', 'F']) {
    await stages.getByRole('checkbox', {name:new RegExp('^'+stage+' · ')}).uncheck();
  }
  await expect(stages.getByRole('checkbox', {name:/^E · /})).toBeChecked();

  await editor.getByLabel('Název karty', {exact:true}).fill(cardTitle);
  await editor.getByLabel('Název případu', {exact:true}).fill('Pět skupin nad jednou knihou');
  const story = editor.getByLabel('Případová situace a rozhodovací problém');
  await story.fill(
    'Pět skupin čte současně. Každá potřebuje jednu knihu. Katalog uvádí tři použitelné výtisky. Rozhodněte o objednávce.'
  );
  const [fieldBounds, editorBounds] = await Promise.all([story.boundingBox(), editor.boundingBox()]);
  assert.ok(fieldBounds.width >= editorBounds.width * 0.75 && fieldBounds.height >= 175,
    'The teacher needs a broad writing area for a complete case.');
  await editor.getByLabel('Otázka 1', {exact:true}).fill(question);
  await editor.getByRole('button', {name:'Náhled pro žáka'}).click();
  await expect(editor.getByRole('region', {name:'Žákovský náhled'}).getByText(question)).toBeVisible();
  await editor.getByRole('checkbox', {name:/Zkontroloval\/a jsem všechny karty/}).check();
  await editor.getByRole('button', {name:'Schválit a zveřejnit sadu'}).click();
}

test('a teacher releases a case and a student keeps the reviewed evidence after reload', {timeout:110_000}, async t => {
  const temporary = await mkdtemp(join(tmpdir(), 'ante-case-flow-'));
  t.after(() => rm(temporary, {recursive:true, force:true}));
  const site = process.env.ANTE_ORIGINAL_PREVIEW_DIST || await buildOriginalPreview(join(temporary, 'site'));
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE || undefined});
  t.after(() => browser.close());
  const context = await browser.newContext({viewport:{width:1366, height:850}, acceptDownloads:true});
  const origin = 'http://127.0.0.1:39552';
  const unexpected = [];
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) {
      unexpected.push(url.hostname);
      return route.abort();
    }
    const asset = url.pathname.endsWith('/') ? url.pathname+'index.html' : url.pathname;
    return route.fulfill({path:join(site, asset)});
  });
  async function enter(role, hash) {
    const tab = await context.newPage();
    tab.setDefaultTimeout(7500);
    tab.on('pageerror', error => unexpected.push(role+' · '+hash+' · '+error.message));
    const url = new URL('/', origin);
    url.searchParams.set('institution', 'horizont');
    url.searchParams.set('previewRole', role);
    url.hash = hash;
    await tab.goto(url.href);
    return tab;
  }

  const teacherTab = await enter('professor', 'case-studio');
  const studentTab = await enter('student', 'student/cases');
  const teacher = teacherTab.locator('case-studio-view');
  const student = studentTab.locator('case-studio-view');
  // The teacher and student share the school's store and keep separate tab sessions.
  await expect(student.getByRole('heading', {name:'Případové karty a audit AI'})).toBeVisible();
  await teacher.getByLabel('Výchozí materiál').selectOption({label:'Vlastní předmět · nastavitelná šablona'});
  await expect(teacher.getByLabel('Soukromý import zadání a klíče')).toHaveCount(0);
  await teacher.getByRole('button', {name:'Připravit pracovní kopii'}).click();
  await prepareTeacherCard(teacher);
  await expect(teacher.getByRole('status')).toContainText('Schválená verze byla zadána třídě.');

  const teacherRelease = teacher.getByRole('listitem').filter({hasText:setTitle});
  const studentRelease = student.getByRole('listitem').filter({hasText:setTitle});
  const openStudent = () => studentRelease.getByRole('button', {name:'Otevřít přidělenou kartu'}).click();
  const openTeacher = () => teacherRelease.getByRole('button', {name:'Odevzdané práce'}).click();
  const review = teacher.getByRole('listitem').filter({hasText:'Ukázkový student'});
  const work = student.locator('case-audit-workspace');
  const submit = student.getByRole('button', {name:'Odevzdat učiteli'});
  const wallet = student.getByRole('button', {name:'Přijmout výsledek do mého portfolia'});

  await studentTab.reload();
  await openStudent();
  await expect(work.getByRole('navigation', {name:'Etapy auditu'}).getByRole('button')).toHaveCount(1);
  await submit.click();
  await expect(student.getByRole('alert')).toContainText('Odpovězte na všechny otázky');
  await work.getByLabel(question).fill(questionAnswer);
  await work.getByLabel('Moje konečné rozhodnutí').fill(decision);
  await student.getByRole('button', {name:'Uložit rozpracovanou práci'}).click();
  await expect(student.getByRole('status')).toContainText('Uloženo.');
  await openTeacher();
  await expect(teacher.getByText('Zatím nikdo práci neodevzdal.')).toBeVisible();

  await studentTab.setViewportSize({width:390, height:844});
  await studentTab.reload();
  await openStudent();
  await expect(work.getByLabel(question)).toHaveValue(questionAnswer);
  await expect(work.getByLabel('Moje konečné rozhodnutí')).toHaveValue(decision);
  assert.ok(await studentTab.evaluate(() => document.documentElement.scrollWidth <= innerWidth+1),
    'The mobile workspace must fit the screen while editing.');
  await work.getByLabel('Moje obhajoba a zvážené alternativy').fill(defense);
  await submit.click();
  await expect(student.getByRole('status')).toContainText('Odevzdáno vyučujícímu.');
  await expect(work.getByLabel(question)).toHaveAttribute('readonly', '');
  await expect(wallet).toHaveCount(0);

  async function assess(choice, note, defenseToRead) {
    await teacher.getByRole('button', {name:'Zadáno třídě'}).click();
    await openTeacher();
    await review.getByRole('button', {name:'Otevřít práci'}).click();
    const submitted = teacher.locator('case-audit-workspace');
    await expect(submitted.getByLabel(question)).toHaveValue(questionAnswer);
    await expect(submitted.getByLabel('Moje obhajoba a zvážené alternativy')).toHaveValue(defenseToRead);
    for (const label of ['Práce s důkazy', 'Vlastní argumentace', 'Přenos na změněnou situaci', 'Odborné řešení']) {
      await teacher.getByRole('combobox', {name:label, exact:true}).selectOption({label:'Doloženo'});
    }
    await teacher.getByLabel('Slovní zpětná vazba').fill(note);
    await teacher.getByRole('combobox', {name:'Rozhodnutí', exact:true}).selectOption({label:choice});
    await teacher.getByRole('button', {name:'Uložit hodnocení'}).click();
    await expect(teacher.getByRole('status')).toContainText('Hodnocení bylo uloženo.');
  }

  await assess('Vrátit k dopracování', revisionRequest, defense);
  await studentTab.reload();
  await openStudent();
  await expect(student.getByText(revisionRequest, {exact:true})).toBeVisible();
  await expect(wallet).toHaveCount(0);
  await work.getByLabel('Moje obhajoba a zvážené alternativy').fill(revisedDefense);
  await submit.click();
  await expect(student.getByRole('status')).toContainText('Odevzdáno vyučujícímu.');
  await assess('Přijmout práci', feedback, revisedDefense);

  await studentTab.reload();
  await openStudent();
  await expect(student.getByText(feedback, {exact:true})).toBeVisible();
  await wallet.click();
  await expect(student.getByRole('heading', {name:'Moje kompetenční portfolio'})).toBeVisible();
  await student.getByRole('button', {name:'Moje zadání', exact:true}).click();
  await openStudent();
  await wallet.click();
  await expect(student.getByRole('listitem').filter({hasText:cardTitle})).toHaveCount(1);

  await teacher.getByRole('button', {name:'Zadáno třídě'}).click();
  await teacherRelease.getByText('Správa zadání', {exact:true}).click();
  await teacherRelease.getByRole('button', {name:'Stáhnout zadání ze třídy'}).click();
  await expect(teacherRelease).toContainText('Staženo');
  await studentTab.reload();
  await expect(student.getByLabel('Třída nebo seminární skupina')).toBeVisible();
  await expect(studentRelease).toHaveCount(0);
  await student.getByRole('button', {name:'Moje portfolio', exact:true}).click();
  const record = student.getByRole('listitem').filter({hasText:cardTitle});
  await expect(record.getByText(feedback, {exact:true})).toBeVisible();
  const exported = await downloadedRecord(studentTab, record.getByRole('button', {name:'Stáhnout doklad (JSON)'}));
  assert.equal(exported.record.title, cardTitle);
  assert.equal(exported.record.issuer, 'Akademie Horizont');
  assert.equal(exported.record.subject, 'Práce s informacemi');
  assert.equal(exported.record.criteria, 'Rozhodování na základě evidence');
  assert.deepEqual(exported.record.review.scores, {evidence:2, argument:2, transfer:2, accuracy:2});
  assert.equal(exported.record.review.decision, 'accepted');
  assert.equal(exported.record.review.feedback, feedback);
  assert.equal(exported.record.card.title, cardTitle);
  assert.deepEqual(exported.record.card.cases[0].questions, [question]);
  assert.equal(Object.hasOwn(exported.record.card.cases[0], 'solution'), false);
  assert.equal(exported.record.draft.answers.c0.defense, revisedDefense);
  assert.deepEqual(exported.record.draft.answers.c0.questionAnswers, [questionAnswer]);

  const classmate = (await enter('learner2', 'student/cases')).locator('case-studio-view');
  await classmate.getByRole('button', {name:'Moje portfolio', exact:true}).click();
  await expect(classmate.getByText('Po přijetí práce vyučujícím zde můžete uložit svůj první doklad.')).toBeVisible();
  await expect(classmate.getByText(feedback, {exact:true})).toHaveCount(0);
  assert.deepEqual(unexpected, []);
});
