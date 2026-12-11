import test from 'node:test';
import assert from 'node:assert/strict';
import * as sdk from '../staging/original/preview-sdk.mjs';

test('private original preview isolates its two accounts and serializes local portfolio and message writes', async () => {
  const memory = () => {
    const data = new Map();
    return {
      getItem: (key) => data.get(key) ?? null,
      setItem: (key, val) => data.set(key, val),
      removeItem: (key) => data.delete(key),
    };
  };
  Object.defineProperties(globalThis, {
    localStorage: { value: memory(), configurable: true },
    sessionStorage: { value: memory(), configurable: true },
  });
  await sdk.initializeFirebase();
  const chat = sdk.collection(sdk.db, 'conversations');
  await assert.rejects(sdk.getDocs(chat));
  await assert.rejects(
    sdk.signInWithEmailAndPassword(sdk.auth, 'real@example.test', 'anything'),
  );
  await sdk.signInWithEmailAndPassword(
    sdk.auth,
    sdk.accounts.professor.email,
    sdk.previewPassword,
  );
  const thread = (await sdk.getDocs(chat)).docs[0];
  const send = sdk.httpsCallable(sdk.functions, 'sendMessageToStudent');
  await send({ studentId: thread.id, text: 'Porovnejte dva zdroje.' });
  assert.equal(
    (await sdk.getDocs(sdk.collection(thread.ref, 'messages'))).size,
    2,
  );
  assert.equal(
    (await sdk.getDoc(thread.ref)).data().lastMessage,
    'Porovnejte dva zdroje.',
  );
  await assert.rejects(
    sdk.httpsCallable(sdk.functions, 'generatePortfolioFeedback')({}),
    /školnímu serveru/,
  );
  const portfolio = sdk.doc(sdk.db, 'pedagogical_practice', 'my-portfolio');
  await sdk.setDoc(portfolio, {
    reflection: 'Dnes',
    swot: { strengths: 'Opora' },
    visits: 0,
  });
  await Promise.all(
    [1, 2].map(() =>
      sdk.runTransaction(sdk.db, async (tx) => {
        const count = (await tx.get(portfolio)).data().visits;
        tx.update(portfolio, { visits: count + 1 });
      }),
    ),
  );
  await sdk.updateDoc(portfolio, { 'swot.strengths': 'Ověřeno' });
  assert.deepEqual((await sdk.getDoc(portfolio)).data(), {
    reflection: 'Dnes',
    swot: { strengths: 'Ověřeno' },
    visits: 2,
  });
  await sdk.signOut();
  assert.equal(sdk.auth.currentUser, null);
});
