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
  await sdk.httpsCallable(sdk.functions, 'leaveClass')({groupId:'ukazkova-trida', studentId:sdk.accounts.student.uid});
  assert.deepEqual((await sdk.getDoc(sdk.doc(sdk.db,'users',sdk.accounts.student.uid))).get('memberOfGroups'),[]);
  await sdk.signOut();
  await sdk.signInWithEmailAndPassword(sdk.auth,sdk.accounts.student.email,sdk.previewPassword);
  await assert.rejects(sdk.httpsCallable(sdk.functions,'joinClass')({joinCode:'missing'}));
  await sdk.httpsCallable(sdk.functions,'joinClass')({joinCode:'ANTE00'});
  assert.deepEqual((await sdk.getDoc(sdk.doc(sdk.db,'groups','ukazkova-trida'))).get('studentIds'),[sdk.accounts.learner2.uid,sdk.accounts.learner3.uid,sdk.accounts.student.uid]);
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
  await Promise.all([1, 1, -1].map(delta => sdk.updateDoc(portfolio, {'totals.choiceA': sdk.increment(delta)})));
  assert.equal((await sdk.getDoc(portfolio)).get('totals.choiceA'), 1);
  await sdk.signOut();
  assert.equal(sdk.auth.currentUser, null);
});

test('existing sample classrooms gain published activities without replacing edits or recreating a deliberately removed lesson', async () => {
  const docsKey = 'ante-original-preview-documents-v1';
  const storage = () => {
    const data = new Map();
    return {getItem: key => data.get(key) ?? null, setItem: (key, val) => data.set(key, val), removeItem: key => data.delete(key)};
  };
  Object.defineProperties(globalThis, {
    localStorage: {value: storage(), configurable: true}, sessionStorage: {value: storage(), configurable: true},
  });
  const retained = {title: 'Moje rozpracovaná pomůcka', notes: 'Poznámka k ukázce'};
  localStorage.setItem(docsKey, JSON.stringify({
    'groups/ukazkova-trida': {ownerId: sdk.accounts.professor.uid},
    'lessons/overeni-zdroje': retained,
  }));
  await sdk.initializeFirebase();
  await sdk.signInWithEmailAndPassword(sdk.auth, sdk.accounts.professor.email, sdk.previewPassword);
  const read = async id => (await sdk.getDoc(sdk.doc(sdk.db, 'lessons', id))).data();
  assert.deepEqual(await read('overeni-zdroje'), retained);
  const inquiry = await read('skolni-doprava'), workshop = await read('projekt-dilna');
  assert.equal(inquiry.methodScenario.approvedBy, sdk.accounts.professor.uid);
  assert.equal(inquiry.methodScenario.steps.reduce((sum, step) => sum + step.minutes, 0), 45);
  assert.equal(inquiry.flashcards.cards.length, 4);
  assert.equal(workshop.projectData.milestones.length, 3);
  assert.deepEqual(workshop.assignedToGroups, ['ukazkova-trida']);
  await sdk.deleteDoc(sdk.doc(sdk.db, 'lessons', 'skolni-doprava'));
  await sdk.initializeFirebase();
  assert.equal(await read('skolni-doprava'), undefined);
});
