import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { initializeApp as initAdmin, deleteApp as dropAdmin } from 'firebase-admin/app';
import { getFirestore as adminStore } from 'firebase-admin/firestore';
import { initializeApp, deleteApp } from 'firebase/app';
import {
    connectFirestoreEmulator,
    doc,
    getDoc,
    getDocs,
    collection,
    setDoc,
    updateDoc,
    writeBatch,
    getFirestore,
    serverTimestamp,
    setLogLevel,
} from 'firebase/firestore';
const projectId = 'demo-ante-practice';
const host = /^127\.0\.0\.1:(\d+)$/.exec(process.env.FIRESTORE_EMULATOR_HOST || '');
assert.ok(host && process.env.GCLOUD_PROJECT === projectId);
setLogLevel('silent');

test('only enrolled students and the owning teacher can complete a class photo assignment and revision', async (t) => {
    const admin = initAdmin({ projectId }, randomUUID()),
        store = adminStore(admin);
    t.after(() => dropAdmin(admin));
    const group = randomUUID();
    async function actor(role, groups = []) {
        const uid = randomUUID(),
            app = initializeApp({ projectId, apiKey: 'demo' }, uid);
        t.after(() => deleteApp(app));
        const db = getFirestore(app);
        connectFirestoreEmulator(db, '127.0.0.1', Number(host[1]), { mockUserToken: { sub: uid, role } });
        await store.doc('users/' + uid).set({ role, memberOfGroups: groups });
        return { uid, db };
    }
    const [teacher, student, peer, other, outsider] = await Promise.all([
        actor('professor'),
        actor('student', [group]),
        actor('student', [group]),
        actor('professor'),
        actor('student'),
    ]);
    await store.doc('groups/' + group).set({ ownerId: teacher.uid, studentIds: [student.uid, peer.uid] });
    const path = 'groups/' + group + '/workshopHosts/' + teacher.uid + '/photos/joint';
    const target = (who, suffix = '') => doc(who.db, path + suffix);
    const denied = (action) => assert.rejects(action, { code: 'permission-denied' });
    const assignment = {
        title: 'Kontrola',
        prompt: 'Označte místo',
        alt: 'Spoj dvou dílů',
        closed: false,
        createdAt: serverTimestamp(),
    };
    const publish = (who) => {
        const batch = writeBatch(who.db);
        batch.set(target(who), assignment);
        batch.set(target(who, '/material/image'), { jpeg: 'synthetic-jpeg' });
        return batch.commit();
    };
    await denied(setDoc(target(teacher), assignment));
    await denied(publish(student));
    await denied(publish(other));
    await publish(teacher);
    await getDoc(target(student, '/material/image'));
    await denied(getDoc(target(outsider, '/material/image')));
    await denied(getDoc(target(other)));
    await denied(updateDoc(target(teacher, '/material/image'), { jpeg: 'replacement' }));
    const response = '/answers/' + student.uid,
        draft = '/drafts/' + student.uid;
    const data = {
        name: 'Student',
        action: 'Ověřím rozměr',
        zone: 4,
        observation: 'Vidím mezeru',
        state: 'submitted',
        attempt: 1,
        submittedAt: serverTimestamp(),
    };
    await setDoc(target(student, draft), { action: 'Koncept', zone: -1, observation: '', attempt: 1, version: 1 });
    await denied(getDoc(target(teacher, draft)));
    await denied(getDoc(target(peer, draft)));
    await denied(setDoc(target(peer, response), data));
    await denied(setDoc(target(student, response), { ...data, zone: 9 }));
    await updateDoc(target(teacher), { closed: true });
    await denied(setDoc(target(student, response), data));
    await updateDoc(target(teacher), { closed: false });
    const initial = writeBatch(student.db);
    initial.set(target(student, response), data);
    initial.delete(target(student, draft));
    await initial.commit();
    await denied(getDoc(target(peer, response)));
    await denied(getDocs(collection(target(student), 'answers')));
    assert.equal((await getDocs(collection(target(teacher), 'answers'))).size, 1);
    const review = { state: 'revise', feedback: 'Upřesněte místo', reviewedAt: serverTimestamp() };
    await denied(updateDoc(target(student, response), review));
    await denied(updateDoc(target(other, response), review));
    await updateDoc(target(teacher, response), review);
    const previous = (await getDoc(target(student, response))).data(),
        history = response + '/history/first';
    const second = { ...data, previous: 'first', attempt: 2, zone: 5 };
    await denied(setDoc(target(student, response), second));
    const amend = (archive) => {
        const batch = writeBatch(student.db);
        batch.set(target(student, history), archive);
        batch.set(target(student, response), second);
        return batch.commit();
    };
    await denied(amend({ ...previous, feedback: 'Vymyšlené hodnocení' }));
    await amend(previous);
    assert.deepEqual((await getDoc(target(teacher, history))).data(), previous);
    await denied(updateDoc(target(teacher, history), { zone: 1 }));
    await updateDoc(target(teacher, response), { ...review, state: 'accepted' });
    await denied(setDoc(target(student, response), { ...second, attempt: 3 }));
    await t.test('a preparation answer precedes submission and only the student may reflect on reviewed work', async () => {
        const preparedPath = path.replace(/joint$/, 'prepared');
        const onTask = (actor, suffix = '') => doc(actor.db, preparedPath + suffix);
        const withPreparation = async fields => {
            const batch = writeBatch(teacher.db);
            batch.set(onTask(teacher), { ...assignment, ...fields });
            batch.set(onTask(teacher, '/material/image'), { jpeg: 'synthetic-jpeg' });
            return batch.commit();
        };
        await denied(withPreparation({ preparationQuestion: 'Co budete potřebovat?' }));
        await denied(withPreparation({ preparationText: ' \n ', preparationQuestion: 'Co budete potřebovat?' }));
        await withPreparation({ preparationText: 'Porovnejte s podkladem.', preparationQuestion: 'Co budete potřebovat?' });
        await denied(updateDoc(onTask(teacher), { preparationQuestion: 'Jiná otázka' }));

        const ready = { ...data, readiness: 'Potřebuji výkres s požadavkem.' };
        const ref = actor => onTask(actor, response);
        const reflection = (text, version) => ({ reflection: text, reflectionVersion: version, reflectedAt: serverTimestamp() });
        await denied(setDoc(ref(student), data));
        await denied(setDoc(ref(student), { ...ready, readiness: ' \n\t' }));
        await denied(setDoc(ref(student), { ...ready, ...reflection('Předem', 1) }));
        await setDoc(onTask(student, draft), { action:'', observation:'', readiness:'Mé poznámky', zone:-1, attempt:1, version:1 });
        await denied(getDoc(onTask(teacher, draft)));
        await setDoc(ref(student), ready);
        assert.equal((await getDoc(ref(teacher))).get('readiness'), ready.readiness);
        await denied(updateDoc(ref(student), reflection('Před posouzením', 1)));
        await updateDoc(ref(teacher), review);
        await denied(updateDoc(ref(peer), reflection('Cizí poznámka', 1)));
        await denied(updateDoc(ref(teacher), reflection('Za žáka', 1)));
        await denied(updateDoc(ref(student), { ...reflection('Můj text', 1), feedback: 'Přepsaný komentář učitele' }));
        await updateDoc(ref(student), reflection('Upravím vysvětlení podle výkresu.', 1));
        const archived = (await getDoc(ref(student))).data();
        const amend = writeBatch(student.db);
        amend.set(onTask(student, response + '/history/review1'), archived);
        amend.set(ref(student), { ...ready, previous:'review1', attempt:2 });
        await amend.commit();
        assert.equal((await getDoc(onTask(teacher, response + '/history/review1'))).get('reflection'), archived.reflection);
        assert.equal((await getDoc(ref(teacher))).get('reflection'), undefined);
        await updateDoc(ref(teacher), { ...review, state:'accepted' });
        await updateDoc(onTask(teacher), { closed:true });
        await updateDoc(ref(student), reflection('Nyní dokážu spoj popsat.', 1));
        await denied(updateDoc(ref(student), reflection('Zastaralá verze.', 1)));
        await denied(updateDoc(ref(student), reflection(' \n', 2)));
        await updateDoc(ref(student), reflection('Příště vysvětlím i důvod kontroly.', 2));
        assert.equal((await getDoc(ref(teacher))).get('reflectionVersion'), 2);
        await denied(getDoc(ref(peer)));
    });
    await store.doc('users/' + student.uid).update({ memberOfGroups: [] });
    await denied(getDoc(target(student, '/material/image')));
});
