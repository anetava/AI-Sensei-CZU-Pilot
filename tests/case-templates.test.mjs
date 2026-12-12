import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {academicCasePath, caseCompetencies, caseTemplates} from '../public/js/case-studio/templates.mjs';
import {caseKinds, localPicture, publicationProblems, resizeSet, teacherFields} from '../public/js/case-studio/author-model.mjs';
import {activeStages, needsInitial, publicSamples, validateAuditDraft} from '../public/js/case-studio/audit-model.mjs';
import {careerRoutes, learningPaths} from '../public/js/shared/teacher-learning.mjs';

const publicRoot = new URL('../public/', import.meta.url);
const expectedIds = ['porce','recepce','studie','matematika','ekonomika','dejepis','mereni','programovani','didaktika','pravo-datum'];

test('all ten subject examples can be edited and accepted by the authoring workspace', () => {
  assert.deepEqual(caseTemplates.map(template => template.id).sort(), [...expectedIds].sort());
  const competencies = new Set(caseCompetencies.map(entry => entry.title));
  const kinds = new Set(caseKinds.map(([id]) => id));
  for (const {id,label,set} of caseTemplates) {
    assert.ok(label, id);
    assert.deepEqual(publicationProblems(set), [], id);
    assert.ok(kinds.has(set.kind) && set.duration > 0 && Number.isInteger(set.duration), id);
    for (const field of ['title','subject','topic','audience','objectives','difficulty','allowedSources']) {
      assert.ok(set[field].trim(), id + ' ' + field);
    }
    assert.ok(set.competencies.split('\n').every(title => competencies.has(title)), id);
    const item = set.cards[0].cases[0];
    assert.equal(new Set(item.questions).size, 3, id);
    assert.ok(item.hint.trim() && item.change.trim() && item.sources.length > 0, id);
    assert.deepEqual(activeStages(set, item).map(([stage]) => stage), ['A','B','C','D','E','F'], id);
    assert.equal(needsInitial(set,item), true, id);
    const samples = publicSamples(item);
    assert.ok(samples.length >= 2 && samples.length <= 3, id);
    assert.equal(new Set(samples.map(sample => sample.text)).size, samples.length, id);
    assert.ok(samples.every(sample => sample.kind === 'training'), id);
    const resized = resizeSet(structuredClone(set), null, 2, 1, 3).set;
    assert.deepEqual(resized.cards[0].cases[0], item, id);
  }
});

test('published subject content contains no teacher keys or undisclosed sample verdicts', () => {
  const forbidden = new Set(['key','teacherKey','answerKey','expected','correct','verdict',...Object.keys(teacherFields)]);
  function inspect(value) {
    if (!value || typeof value !== 'object') return;
    for (const [field,child] of Object.entries(value)) {
      assert.ok(!forbidden.has(field), field + ' was shipped with the public template');
      inspect(child);
    }
  }
  inspect(caseTemplates);
});

test('an original guidance photo with an accessible text alternative is included in the practical task', async () => {
  const item = caseTemplates.find(template => template.id === 'porce').set.cards[0].cases[0];
  assert.equal(localPicture(item.media), item.media);
  assert.match(item.mediaAlt, /misky/i);
  assert.match(item.mediaCaption, /vytvořená pomocí AI/);
  const bytes = await readFile(new URL(item.media.slice(1), publicRoot));
  assert.equal(bytes.toString('ascii', 0, 4), 'RIFF');
  assert.equal(bytes.readUInt32LE(4) + 8, bytes.length);
  assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
});

test('the university seminar points to both real studies and is selectable from the ADAPTIO career path', () => {
  const {set} = caseTemplates.find(template => template.id === 'studie');
  const {sources} = set.cards[0].cases[0];
  assert.deepEqual(sources.filter(url => url.startsWith('https://doi.org/')), [
    'https://doi.org/10.1073/pnas.1821936116', 'https://doi.org/10.1073/pnas.1319030111'
  ]);
  assert.equal(learningPaths.find(path => path.id === academicCasePath.id), academicCasePath);
  assert.equal(careerRoutes.find(route => route.id === 'academic')?.pathId, academicCasePath.id);
  for (const field of ['title','lesson','example','rehearsal','experiment','check','sourceUrl']) {
    assert.ok(academicCasePath[field].trim(), field);
  }
});

test('every local competency has an observable criterion, activity, evidence and traceable source', () => {
  assert.equal(caseCompetencies.length, 12);
  assert.equal(new Set(caseCompetencies.map(entry => entry.id)).size, 12);
  assert.equal(new Set(caseCompetencies.map(entry => entry.title)).size, 12);
  const used = new Set(caseTemplates.flatMap(({set}) => set.competencies.split('\n')));
  for (const entry of caseCompetencies) {
    assert.ok(used.has(entry.title), entry.id);
    for (const field of ['title','criterion','task','evidence']) assert.ok(entry[field].trim(), entry.id + ' ' + field);
    assert.equal(new URL(entry.source).protocol, 'https:');
  }
});

test('model practice can be submitted without external AI and never satisfies a mandatory authentic AI audit', () => {
  const claims = [{
    origin:'sample-0', text:'Zvolený výukový výrok', kind:'fact',
    verdict:'uncertain', reason:'Vysvětlení studenta',
    evidence:[{type:'source',title:'Dokument',locator:'Položka',excerpt:'Údaj',meaning:'Vztah k výroku',checkedAt:'2026-12-12'}]
  }];
  for (const {id,set} of caseTemplates) {
    const item = set.cards[0].cases[0];
    const draft = {answers:{c0:{facts:'Záznam',comparison:'Srovnání',claims,decision:'Rozhodnutí',defense:'Obhajoba',
      questionAnswers:item.questions.map(() => 'Vlastní vyjádření'),reflection:'Reflexe',transfer:'Přenos'}}};
    const frozen = {initial:{c0:'Vlastní prvotní návrh'}};
    assert.deepEqual(validateAuditDraft(draft,set,[item],frozen), [], id);
    assert.ok(validateAuditDraft(draft,{...set,policy:'audit'},[item],frozen).some(issue => issue.includes('skutečný výstup')), id);
  }
});
