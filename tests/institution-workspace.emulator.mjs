import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { initializeApp, deleteApp } from 'firebase/app';
import * as sdk from 'firebase/firestore';
import { initializeApp as initializeAdmin, deleteApp as deleteAdmin } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { createFirebaseWorkspace } from '../public/institution/firebase-workspace.mjs';
import { LESSON_ID } from '../public/institution/data.mjs';

const projectId = 'demo-ante-institution';
if (!/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST || '')) throw new Error('A loopback ANTE Firestore emulator is required.');
const port = Number(process.env.FIRESTORE_EMULATOR_HOST.split(':')[1]);

test('live adapter handles enrollment, draft privacy, retry-safe publication and per-learner results', async t => {
  const orgId = 'org-' + randomUUID();
  const scope = { institutionId: orgId, classId: 'seminar', assignmentId: 'overovani-zdroju' };
  const clients = [];
  const fixture = initializeAdmin({ projectId }, orgId);
  t.after(async () => {
    await Promise.all(clients.map(deleteApp));
    await deleteAdmin(fixture);
  });
  const adminDb = getFirestore(fixture);
  const org = adminDb.doc('institutions/' + orgId);
  const room = org.collection('classes').doc(scope.classId);
  const task = room.collection('assignments').doc(scope.assignmentId);
  const batch = adminDb.batch();
  batch.set(org, { name: 'Ukázka' });
  batch.set(room, { title: 'Seminář', teacherId: 'teacher' });
  batch.set(task, { title: 'Jak ověřit tvrzení AI', instructions: 'Soukromý koncept', lessonId: LESSON_ID, published: false });
  for (const [id, role, classIds] of [['admin', 'admin', []], ['teacher','teacher',['seminar']], ['participant','student',['seminar']], ['peer','student',['seminar']]]) {
    batch.set(org.collection('members').doc(id), { role, displayName:id, classIds });
  }
  await batch.commit();
  function connect(uid, selectedScope = scope) {
    const app = initializeApp({ projectId, apiKey: 'demo' }, randomUUID());
    clients.push(app);
    const db = sdk.getFirestore(app);
    sdk.connectFirestoreEmulator(db, '127.0.0.1', port, { mockUserToken: { sub: uid } });
    const data = new Map();
    const storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
    return createFirebaseWorkspace({ ...selectedScope, sdk, db, auth:{ app,currentUser:{uid} }, hostname:'localhost', storage });
  }
  const teacher = connect('teacher');
  const learner = connect('participant');
  const peer = connect('peer');
  const admin = connect('admin');
  const result = { lessonId:LESSON_ID, completed:true, path:'guided', correct:2, total:3, score:67 };
  const progress = { lessonId: LESSON_ID, version: 1, page: 1, answers: [[0], [], []] };

  const emptyClass = connect('admin', { ...scope, classId: 'budouci-trida' });
  const emptyClassView = await emptyClass.load();
  assert.equal(emptyClassView.classRoom, null);
  assert.equal(emptyClassView.members.length, 4);
  await assert.rejects(emptyClass.setEnrollment('participant', true), /Třída/);

  const closed = await learner.load();
  assert.equal(closed.assignment.published, false);
  assert.equal(closed.assignment.instructions, '');
  await assert.rejects(learner.submitResult(result));
  assert.equal((await admin.load()).members.length, 4);
  await admin.renameInstitution('Linhart · zkušební škola');
  const preferences = {accent:'indigo', monogram:'IV', paused:true};
  await admin.setTeachingPreferences(preferences);
  const updatedSchool = (await learner.load()).institution;
  assert.deepEqual(updatedSchool.teaching, preferences);
  assert.equal(updatedSchool.aiDraftsEnabled, false);
  await assert.rejects(learner.setTeachingPreferences({...preferences, paused:false}));
  const receipts = await org.collection('teachingEvents').get();
  assert.equal(receipts.size, 1);
  assert.equal(receipts.docs[0].get('actor'), 'admin');
  assert.equal(receipts.docs[0].get('paused'), true);

  await admin.setEnrollment('participant', false);
  assert.equal((await learner.load()).classRoom, null);
  await admin.setEnrollment('participant', true);
  await assert.rejects(teacher.load('admin'));
  assert.equal((await teacher.load()).institution.name, 'Linhart · zkušební škola');
  await teacher.updateInstructions('Porovnejte číselné údaje.');
  await teacher.publishAssignment();
  await teacher.publishAssignment();
  await assert.rejects(teacher.updateInstructions('Přepsaný koncept'));
  assert.equal((await learner.load()).assignment.instructions, 'Porovnejte číselné údaje.');
  await learner.saveProgress(progress);
  assert.deepEqual((await learner.load()).progress, progress);
  await learner.submitResult(result);
  await learner.submitResult({ ...result, correct: 0, score: 0 });
  assert.deepEqual((await learner.load()).submissions[0].result, result);
  await task.collection('submissions').doc('historical-record').set({ response:'older schema', submittedAt:new Date() });
  const review = await teacher.load();
  assert.equal(review.unreadableSubmissionCount, 1);
  assert.equal(review.submissions.length, 1);
  assert.equal(review.submissions[0].studentId, 'participant');
  assert.equal(review.submissions[0].displayName, 'participant');
  assert.equal(review.submissions[0].result.score, 67);
  assert.deepEqual((await peer.load()).submissions, []);
  await admin.setEnrollment('participant', false);
  assert.deepEqual((await learner.load()).submissions, []);
});
