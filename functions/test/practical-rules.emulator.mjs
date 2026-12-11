// firebase emulators:exec --project demo-ante-practice --only firestore,storage "node --test functions/test/practical-rules.emulator.mjs"
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { deleteApp, initializeApp } from 'firebase/app';
import { connectFirestoreEmulator, doc, getFirestore, serverTimestamp, setDoc, setLogLevel } from 'firebase/firestore/lite';
import { connectStorageEmulator, getBytes, getStorage, ref, uploadBytes } from 'firebase/storage';

setLogLevel('silent');
const projectId = 'demo-ante-practice';
const apps = [];
function localPort(envKey) {
  const match = /^127\.0\.0\.1:(\d+)$/.exec(process.env[envKey] ?? '');
  assert.ok(match, `Local ${envKey} is required.`);
  return Number(match[1]);
}
function client(uid, role) {
  const app = initializeApp({ projectId, apiKey: 'demo', storageBucket: projectId + '.appspot.com' }, uid);
  apps.push(app);
  const db = getFirestore(app);
  const storage = getStorage(app);
  const mockUserToken = { sub: uid, role };
  connectFirestoreEmulator(db, '127.0.0.1', localPort('FIRESTORE_EMULATOR_HOST'), { mockUserToken });
  connectStorageEmulator(storage, '127.0.0.1', localPort('FIREBASE_STORAGE_EMULATOR_HOST'), { mockUserToken });
  return { db, storage };
}
after(async () => { await Promise.all(apps.map(deleteApp)); });
const one = client('learner_a', 'student');
const two = client('learner_b', 'student');
const staff = client('teacher', 'professor');
const storagePath = 'practical_uploads/practice/learner_a_1234.jpg';

test('practice form can queue its own photo and forbids unbound references', async () => {
  const data = {
    sessionId: 'practice', studentId: 'learner_a', storagePath,
    submittedAt: serverTimestamp(), status: 'pending'
  };
  await setDoc(doc(one.db, 'practical_submissions/own'), data);
  await assert.rejects(setDoc(doc(two.db, 'practical_submissions/foreign'), data), { code: 'permission-denied' });
  await assert.rejects(setDoc(doc(one.db, 'practical_submissions/changed-session'), { ...data, sessionId: 'other' }), { code: 'permission-denied' });
  await assert.rejects(setDoc(doc(one.db, 'practical_submissions/graded'), { ...data, signedUrl: 'placeholder' }), { code: 'permission-denied' });
});
test('photo can be opened by its owner and a professor', async () => {
  const bytes = new Uint8Array([0x61, 0x62, 0x63]);
  await uploadBytes(ref(one.storage, storagePath), bytes);
  for (const client of [one, staff]) {
    assert.deepEqual(new Uint8Array(await getBytes(ref(client.storage, storagePath))), bytes);
  }
  await assert.rejects(getBytes(ref(two.storage, storagePath)), { code: 'storage/unauthorized' });
  await assert.rejects(uploadBytes(ref(two.storage, storagePath), bytes), { code: 'storage/unauthorized' });
});
