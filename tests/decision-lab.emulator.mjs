import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { initializeApp, deleteApp } from 'firebase/app';
import {
  getFirestore,
  connectFirestoreEmulator,
  doc,
  setDoc,
  getDoc,
  getDocs,
  collection,
  serverTimestamp,
  setLogLevel,
} from 'firebase/firestore';
const address = /^127\.0\.0\.1:(\d+)$/.exec(process.env.FIRESTORE_EMULATOR_HOST || '');
assert.ok(address && process.env.GCLOUD_PROJECT === 'demo-ante-practice');
setLogLevel('silent');
test('decision attempts are owner-only, completed against a known path and immutable after submission', async (t) => {
  const databases = [];
  for (const uid of ['owner', 'peer', 'teacher']) {
    const app = initializeApp({ projectId: 'demo-ante-practice', apiKey: 'local' }, randomUUID());
    t.after(() => deleteApp(app));
    const db = getFirestore(app);
    connectFirestoreEmulator(db, '127.0.0.1', Number(address[1]), {
      mockUserToken: { sub: uid, role: uid === 'teacher' ? 'professor' : 'student' },
    });
    databases.push(db);
  }
  const [owner, ...others] = databases;
  const path = ['users', 'owner', 'decisionAttempts', randomUUID()];
  const valid = {
    version: 1,
    caseId: 'workshop',
    finishedAt: serverTimestamp(),
    decisions: [
      { choice: 'inspect', source: 'card', reason: 'Potřebujeme přesně určit díl.' },
      { choice: 'notify', source: 'request', reason: 'Zákaznice musí stihnout zápůjčku.' },
    ],
    reflection: 'Příště si také předem domluvím čas hovoru.',
  };
  await setDoc(doc(owner, ...path), valid);
  assert.equal((await getDoc(doc(owner, ...path))).data().reflection, valid.reflection);
  const denied = (e) => e.code === 'permission-denied';
  await assert.rejects(setDoc(doc(owner, ...path), { ...valid, reflection: 'Změna' }), denied);
  await assert.rejects(
    setDoc(doc(owner, ...path.slice(0, -1), randomUUID()), {
      ...valid,
      decisions: [valid.decisions[0], { ...valid.decisions[1], choice: 'promise' }],
    }),
    denied,
  );
  const withModel = (capacity) => ({
    ...valid,
    decisions: [{ ...valid.decisions[0], capacity }, valid.decisions[1]],
  });
  const modeled = doc(owner, ...path.slice(0, -1), randomUUID());
  await setDoc(modeled, withModel({ available: 180, repair: 20 }));
  assert.deepEqual((await getDoc(modeled)).data().decisions[0].capacity, { available: 180, repair: 20 });
  await assert.rejects(
    setDoc(doc(owner, ...path.slice(0, -1), randomUUID()), withModel({ available: 181, repair: 20 })),
    denied,
  );
  for (const other of others) {
    await assert.rejects(getDoc(doc(other, ...path)), denied);
    await assert.rejects(getDocs(collection(other, ...path.slice(0, -1))), denied);
    await assert.rejects(setDoc(doc(other, ...path.slice(0, -1), randomUUID()), valid), denied);
  }
});
