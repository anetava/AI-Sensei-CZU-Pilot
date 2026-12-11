import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDemoWorkspace, LESSON_ID } from '../public/institution/data.mjs';
import { assertInstitutionEnvironment, createFirebaseWorkspace } from '../public/institution/firebase-workspace.mjs';

function storage() {
  const values = new Map();
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
}
const result = { lessonId: LESSON_ID, completed: true, score: 67, path: 'guided', correct: 2, total: 3 };
const progress = { lessonId: LESSON_ID, version: 1, page: 1, answers: [[0], [], []] };

test('teacher edits a draft, publishes it and subsequently sees the first submitted result', async () => {
  const saved = storage();
  const teacher = createDemoWorkspace({ storage: saved });
  const student = createDemoWorkspace({ storage: saved });
  assert.equal((await student.load('student')).assignment.lessonId, null);
  await assert.rejects(student.submitResult(result));
  await teacher.load('teacher');
  await teacher.updateInstructions('Porovnejte údaje v obou skupinách.');
  await teacher.publishAssignment();
  await teacher.publishAssignment();
  await assert.rejects(teacher.updateInstructions('Nové pokyny'));
  assert.equal((await student.load('student')).assignment.instructions, 'Porovnejte údaje v obou skupinách.');
  await student.saveProgress(progress);
  const resumed = createDemoWorkspace({ storage: saved });
  assert.deepEqual((await resumed.load('student')).progress, progress);
  await resumed.submitResult(result);
  await resumed.submitResult({ ...result, correct: 3, score: 100 });
  const view = await teacher.load();
  assert.equal(view.submissions.length, 1);
  assert.deepEqual(view.submissions[0].result, result);
  assert.ok(Number.isFinite(Date.parse(view.submissions[0].submittedAt)));
  assert.equal(view.progress, null);
  assert.deepEqual(view.members, []);
});

test('enrollment changes affect access at write time and preserve previous work', async () => {
  const saved = storage();
  const manager = createDemoWorkspace({ storage: saved });
  const learner = createDemoWorkspace({ storage: saved });
  await manager.load('teacher');
  await manager.publishAssignment();
  const student = (await learner.load('student')).me;
  await learner.saveProgress(progress);
  await manager.load('admin');
  await manager.renameInstitution('  Nová instituce ');
  await manager.setEnrollment(student.id, false);
  await assert.rejects(learner.submitResult(result));
  await assert.rejects(learner.saveProgress(progress));
  const view = await learner.load();
  assert.equal(view.institution.name, 'Nová instituce');
  assert.equal(view.classRoom, null);
  assert.equal(view.assignment, null);
  assert.equal(view.progress, null);
  assert.deepEqual(view.submissions, []);
  await manager.setEnrollment(student.id, true);
  assert.deepEqual((await learner.load()).progress, progress);
  await assert.rejects(manager.setEnrollment('demo-admin', true));
});

test('malformed persisted payloads, wrong demo roles and oversized settings fail', async () => {
  const repo = createDemoWorkspace({ storage: storage() });
  await assert.rejects(repo.publishAssignment());
  await assert.rejects(repo.load('__proto__'));
  await repo.load('teacher');
  await assert.rejects(repo.updateInstructions('a'.repeat(4001)));
  await repo.publishAssignment();
  await repo.load('student');
  await assert.rejects(repo.submitResult({ ...result, score: 100 }));
  await assert.rejects(repo.saveProgress({ ...progress, page: 4 }));
  await assert.rejects(repo.saveProgress({ ...progress, answers: [[0, 0], [], []] }));
  await assert.rejects(repo.renameInstitution('Třída'));
  assert.equal((await repo.load('admin')).submissions.length, 0);
  await assert.rejects(repo.renameInstitution('   '));
  assert.equal((await createDemoWorkspace({ storage: storage() }).load('student')).assignment.published, false);
});

test('real adapter accepts only the dedicated project and host and one authenticated app', () => {
  const app = projectId => ({ options: { projectId } });
  for (const [project, host] of [['demo-ante-institution', 'localhost'], ['ante-institution-stage', 'ante-institution-stage.web.app']]) {
    const db = { app: app(project) };
    assert.doesNotThrow(() => assertInstitutionEnvironment(db, { app: db.app }, host));
    assert.throws(() => assertInstitutionEnvironment(db, { app: app(project) }, host));
    assert.throws(() => assertInstitutionEnvironment(db, { app: db.app }, 'ante.academy'));
  }
  for (const [project, host] of [['ai-sensei-czu-pilot','localhost'], ['ai-sensei-prod','ante-institution-stage.web.app'],
    ['demo-ante-institution','ante-institution-stage.web.app'], ['ante-institution-stage','localhost']]) {
    const db = { app: app(project) };
    assert.throws(() => createFirebaseWorkspace({ db, auth:{ app: db.app }, hostname:host, storage:storage() }));
  }
});

test('resetting the demo clears just the synthetic institution and returns it to draft', async () => {
  const saved = storage();
  saved.setItem('another-application', 'keep');
  const repo = createDemoWorkspace({ storage: saved });
  await repo.load('teacher');
  await repo.publishAssignment();
  await repo.load('student');
  await repo.submitResult(result);
  await repo.resetDemo();
  const view = await repo.load('teacher');
  assert.equal(view.assignment.published, false);
  assert.deepEqual(view.submissions, []);
  assert.equal(saved.getItem('another-application'), 'keep');
});
