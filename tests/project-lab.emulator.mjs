import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { initializeApp as initAdmin, deleteApp as dropAdmin } from 'firebase-admin/app';
import { getFirestore as adminStore } from 'firebase-admin/firestore';
import { initializeApp, deleteApp } from 'firebase/app';
import {
    getFirestore,
    connectFirestoreEmulator,
    doc,
    collection,
    query,
    where,
    getDoc,
    getDocs,
    setDoc,
    updateDoc,
    serverTimestamp,
    setLogLevel,
} from 'firebase/firestore';
import { projectExamples, createExample } from '../public/js/project-lab/catalog.mjs';

const projectId = 'demo-ante-practice';
const host = /^127\.0\.0\.1:(\d+)$/.exec(process.env.FIRESTORE_EMULATOR_HOST || '');
assert.ok(host && process.env.GCLOUD_PROJECT === projectId, 'Use the isolated practice emulator.');
setLogLevel('silent');

test('only an assigned learner can hand in their evidence and only the owning teacher can assess it', async (t) => {
    const admin = initAdmin({ projectId }, randomUUID());
    t.after(() => dropAdmin(admin));
    const store = adminStore(admin);
    async function actor(role, groups = []) {
        const uid = randomUUID(),
            app = initializeApp({ projectId, apiKey: 'emulator' }, uid);
        t.after(() => deleteApp(app));
        const db = getFirestore(app);
        connectFirestoreEmulator(db, '127.0.0.1', Number(host[1]), { mockUserToken: { sub: uid, role } });
        await store.doc('users/' + uid).set({ role, memberOfGroups: groups });
        return { uid, db };
    }
    const group = randomUUID(),
        lessonId = randomUUID();
    const [teacher, student, peer, otherTeacher, outsider] = await Promise.all([
        actor('professor'),
        actor('student', [group]),
        actor('student', [group]),
        actor('professor'),
        actor('student'),
    ]);
    const example = createExample(projectExamples[0]),
        path = 'lessons/' + lessonId;
    await setDoc(doc(teacher.db, path), {
        type: 'project',
        ownerId: teacher.uid,
        assignedToGroups: [group],
        isPublished: true,
        projectData: example,
    });
    const target = (who) => doc(who.db, path, 'projectEvidence', student.uid);
    const submission = {
        studentId: student.uid,
        teacherId: teacher.uid,
        studentName: 'Ukázkový student',
        role: 'Návrhář',
        question: example.lab.question,
        choice: example.lab.options[0].label,
        consequence: example.lab.options[0].consequence,
        evidence: 'Dopolední pozorování',
        reason: 'Porovnání čekací doby',
        defence: 'V zimě bych volbu změnil.',
        submittedAt: serverTimestamp(),
    };
    const denied = (e) => e.code === 'permission-denied';
    assert.equal((await getDoc(target(student))).exists(), false);
    await assert.rejects(
        setDoc(doc(outsider.db, path, 'projectEvidence', outsider.uid), { ...submission, studentId: outsider.uid }),
        denied,
    );
    await assert.rejects(setDoc(target(peer), submission), denied);
    await assert.rejects(setDoc(target(student), { ...submission, choice: 'mimo zadání' }), denied);
    await setDoc(target(student), submission);
    assert.equal((await getDoc(target(teacher))).get('reason'), submission.reason);
    await assert.rejects(getDoc(target(peer)), denied);
    await assert.rejects(getDoc(target(otherTeacher)), denied);
    await assert.rejects(updateDoc(doc(otherTeacher.db, path), { ownerId: otherTeacher.uid }), denied);
    const review = {
        decision: 2,
        evidence: 1,
        defence: 0,
        comment: 'Rozveďte argument.',
        reviewedAt: serverTimestamp(),
    };
    await assert.rejects(updateDoc(target(student), { review }), denied);
    await assert.rejects(updateDoc(target(teacher), { defence: 'Přepsáno' }), denied);
    await assert.rejects(updateDoc(target(teacher), { review: { ...review, decision: 10 } }), denied);
    await updateDoc(target(teacher), { review });
    const queue = query(collection(teacher.db, path, 'projectEvidence'), where('teacherId', '==', teacher.uid));
    assert.equal((await getDocs(queue)).size, 1);
    assert.equal((await getDoc(target(student))).get('review.comment'), review.comment);
});
