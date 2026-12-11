const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID, createHash } = require('node:crypto');
const { initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { suggest, LIMITS, LOCAL } = require('../policy.cjs');

assert.match(process.env.FIRESTORE_EMULATOR_HOST || '', /^127\.0\.0\.1:[0-9]+$/);
process.env.FUNCTIONS_EMULATOR = 'true';
process.env.GCLOUD_PROJECT = LOCAL;
process.env.FIREBASE_CONFIG = JSON.stringify({ projectId: LOCAL });
const handler = require('../index.cjs').suggestInstitutionInstructions;
const db = getFirestore(initializeApp({ projectId: LOCAL }, 'fixture'));

async function seed(teachers = ['teacher']) {
  const org = db.collection('institutions').doc('ai-' + randomUUID());
  const batch = db.batch();
  batch.set(org, { name: 'Syntetická škola', aiDraftsEnabled: true });
  const requests = teachers.map((prefix, index) => {
    const uid = prefix + '-' + randomUUID();
    const classId = 'trida-' + index;
    const assignmentId = 'koncept';
    const group = org.collection('classes').doc(classId);
    batch.set(org.collection('members').doc(uid), { role: 'teacher', displayName: 'Učitel', classIds: [] });
    batch.set(group, { title: 'Seminář', teacherId: uid });
    batch.set(group.collection('assignments').doc(assignmentId), { published: false, instructions: 'Původní',
      title: 'Lekce', lessonId: 'overovani-zdroju' });
    return { auth: { uid }, data: { institutionId: org.id, classId, assignmentId, instructions: 'Zvažte závěr.' } };
  });
  await batch.commit();
  return { org, requests };
}

test('callable returns a labeled teacher-only suggestion without modifying the assignment', async () => {
  const { org, requests: [request] } = await seed();
  const assignment = org.collection('classes').doc(request.data.classId).collection('assignments').doc(request.data.assignmentId);
  const original = (await assignment.get()).data();
  const result = await handler.run(request);
  assert.ok(result.simulated);
  assert.match(result.instructions, /Zvažte závěr/);
  assert.deepEqual((await assignment.get()).data(), original);
  for (const role of ['student', 'admin']) {
    await org.collection('members').doc(request.auth.uid).update({ role });
    await assert.rejects(handler.run(request), { code: 'permission-denied' });
  }
  await org.collection('members').doc(request.auth.uid).update({ role: 'teacher' });
  await assert.rejects(handler.run({ ...request, auth: { uid: 'foreign-teacher' } }), { code: 'permission-denied' });
  const differentTeacher = org.collection('members').doc('other-teacher');
  await differentTeacher.set({ role: 'teacher', displayName: 'Jiný učitel', classIds: [] });
  await assert.rejects(handler.run({ ...request, auth: { uid: differentTeacher.id } }), { code: 'permission-denied' });
  await assignment.update({ published: true });
  await assert.rejects(handler.run(request), { code: 'failed-precondition' });
  await assignment.update({ published: false });
  await org.update({ aiDraftsEnabled: false });
  await assert.rejects(handler.run(request), { code: 'failed-precondition' });
});

test('concurrent calls honor personal and shared institution limits, even under separate teacher identities', async () => {
  const { requests } = await seed(['one', 'two', 'three']);
  const releases = [];
  async function hold(request) {
    let entered;
    const started = new Promise(resolve => { entered = resolve; });
    const run = suggest(request, { db, simulated: true, generate: () => new Promise(resolve => {
      releases.push(() => resolve('Hotovo')); entered();
    }) });
    await Promise.race([started, run]);
    return { run };
  }
  const first = await hold(requests[0]);
  const second = await hold(requests[1]);
  try {
    for (const request of [requests[0], requests[2]]) {
      await assert.rejects(suggest(request, { db, simulated: true, generate: () => assert.fail('quota must precede inference') }),
        { code: 'resource-exhausted' });
    }
  } finally {
    releases.forEach(release => release());
    await Promise.all([first.run, second.run]);
  }
  assert.ok((await handler.run(requests[2])).simulated);
});

test('failed and oversized responses consume quota, free the lease and never overwrite instructions', async () => {
  const { org, requests: [request] } = await seed();
  const args = { db, simulated: true };
  await assert.rejects(suggest(request, { ...args, generate: async () => { throw new Error('test provider failure'); } }));
  await assert.rejects(suggest(request, { ...args, generate: async () => 'a'.repeat(3501) }), { code: 'unavailable' });
  const adminUser = db.collection('_aiUserQuota').doc(createHash('sha256').update(request.auth.uid).digest('hex'));
  const adminOrg = db.collection('_aiInstitutionQuota').doc(org.id);
  for (const ref of [adminUser, adminOrg]) {
    const value = (await ref.get()).data();
    assert.deepEqual(value.leases, {});
    assert.equal(value.count, 2);
  }
  for (const [ref, limit] of [[adminUser, LIMITS.user], [adminOrg, LIMITS.institution]]) {
    await ref.update({ count: limit.daily });
    await assert.rejects(handler.run(request), { code: 'resource-exhausted' });
    await ref.update({ count: 0 });
  }
});

test('rechecks draft and membership after generation', async () => {
  const { org, requests: [request] } = await seed();
  await assert.rejects(suggest(request, { db, simulated: true, generate: async () => {
    await org.collection('members').doc(request.auth.uid).update({ role: 'student' });
    return 'Návrh';
  } }), { code: 'permission-denied' });
});

test('a school can pause licensed model drafts before or during a request', async () => {
  const { org, requests: [request] } = await seed();
  await org.update({teaching: {paused: true}});
  await assert.rejects(suggest(request, {db, simulated: true, generate: () => assert.fail('paused before generation')}), {code: 'failed-precondition'});
  await org.update({teaching: {paused: false}});
  await assert.rejects(suggest(request, {db, simulated: true, generate: async () => {
    await org.update({teaching: {paused: true}});
    return 'Návrh';
  }}), {code: 'failed-precondition'});
});
