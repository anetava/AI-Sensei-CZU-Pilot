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
    await store.doc('users/' + student.uid).update({ memberOfGroups: [] });
    await denied(getDoc(target(student, '/material/image')));
});
