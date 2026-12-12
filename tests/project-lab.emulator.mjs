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
    deleteDoc,
    writeBatch,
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
    await store.doc('groups/'+group).set({ownerId:teacher.uid,studentIds:[student.uid,peer.uid]});
    await setDoc(doc(student.db,'students',student.uid,'progress',lessonId),{selectedRole:'role-1'});
    const teamPath=[path,'projectTeams',group,'milestones','etapa-1','handoffs'];
    const handoff=who=>doc(who.db,...teamPath,student.uid);
    const entry={roleId:'role-1',text:'Předávám ověřené podklady.',version:1,updatedAt:serverTimestamp()};
    await setDoc(handoff(student),entry);
    assert.equal((await getDocs(collection(peer.db,...teamPath))).size,1);
    assert.equal((await getDoc(handoff(teacher))).get('text'),entry.text);
    await assert.rejects(getDoc(handoff(outsider)),denied);
    await assert.rejects(getDoc(handoff(otherTeacher)),denied);
    await assert.rejects(updateDoc(handoff(peer),{text:'Cizí změna',version:2,updatedAt:serverTimestamp()}),denied);
    await assert.rejects(setDoc(handoff(student),{...entry,roleId:'role-2',version:2}),denied);
    await assert.rejects(setDoc(handoff(student),{...entry,version:4}),denied);
    await assert.rejects(setDoc(handoff(student),{...entry,version:2,grade:2}),denied);
    await assert.rejects(setDoc(doc(student.db,path,'projectTeams','cizi-trida','milestones','etapa-1','handoffs',student.uid),entry),denied);
    await store.doc('groups/'+group).update({studentIds:[student.uid]});
    await assert.rejects(getDoc(handoff(peer)),denied);
    await store.doc('groups/'+group).update({studentIds:[student.uid,peer.uid]});
    await deleteDoc(handoff(student));
    assert.equal((await getDocs(collection(peer.db,...teamPath))).size,0);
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

    const first = randomUUID(), second = randomUUID();
    const round = (who,id) => doc(target(who),'revisions',id);
    const draft = (who,id) => doc(who.db,'students',student.uid,'progress',lessonId,'projectRevisionDrafts',id);
    const open = (who,id,number) => {
        const batch = writeBatch(who.db);
        batch.update(target(who),{roundId:id,roundCount:number,roundState:'requested'});
        batch.set(round(who,id),{number,instruction:'Porovnejte náklady obou variant.',requestedAt:serverTimestamp()});
        return batch.commit();
    };
    await assert.rejects(updateDoc(target(teacher),{roundId:first,roundCount:1}),denied);
    await assert.rejects(setDoc(round(teacher,first),{number:1,instruction:'A',requestedAt:serverTimestamp()}),denied);
    await assert.rejects(open(student,first,1),denied);
    await assert.rejects(open(otherTeacher,first,1),denied);
    await assert.rejects(open(teacher,first,2),denied);
    await open(teacher,first,1);
    await assert.rejects(open(teacher,second,2),denied);
    await assert.rejects(updateDoc(target(teacher),{review:{...review,comment:'Přepsat historii'}}),denied);
    const privateDraft = {version:1,changes:'Doplnil jsem cenu.',defence:'Druhá expedice stojí 900 Kč.'};
    await setDoc(draft(student,first),privateDraft);
    await assert.rejects(getDoc(draft(teacher,first)),denied);
    await assert.rejects(getDoc(draft(peer,first)),denied);
    await assert.rejects(getDoc(round(peer,first)),denied);
    await assert.rejects(getDocs(collection(target(otherTeacher),'revisions')),denied);
    const answer = {changes:privateDraft.changes,defence:privateDraft.defence,submittedAt:serverTimestamp()};
    await assert.rejects(updateDoc(round(teacher,first),{answer}),denied);
    await assert.rejects(updateDoc(round(teacher,first),{review}),denied);
    await assert.rejects(updateDoc(round(peer,first),{answer}),denied);
    await store.doc('users/'+student.uid).update({memberOfGroups:[]});
    await assert.rejects(updateDoc(round(student,first),{answer}),denied);
    await assert.rejects(getDoc(round(student,first)),denied);
    await store.doc('users/'+student.uid).update({memberOfGroups:[group]});
    await assert.rejects(updateDoc(round(student,first),{answer:{...answer,changes:''}}),denied);
    await assert.rejects(updateDoc(round(student,first),{answer}),denied);
    await assert.rejects(updateDoc(target(student),{roundState:'submitted'}),denied);
    const submit = writeBatch(student.db);
    submit.update(round(student,first),{answer});
    submit.delete(draft(student,first));
    submit.update(target(student),{roundState:'submitted'});
    await submit.commit();
    assert.equal((await getDoc(draft(student,first))).exists(),false);
    assert.equal((await getDoc(round(teacher,first))).get('answer.defence'),answer.defence);
    await assert.rejects(setDoc(draft(student,first),privateDraft),denied);
    await assert.rejects(updateDoc(round(student,first),{answer}),denied);
    await assert.rejects(updateDoc(round(student,first),{review}),denied);
    await assert.rejects(updateDoc(target(teacher),{roundState:'assessed'}),denied);
    await assert.rejects(updateDoc(round(teacher,first),{review}),denied);
    const assess = writeBatch(teacher.db);
    assess.update(target(teacher),{roundState:'assessed'});
    assess.update(round(teacher,first),{review});
    await assess.commit();
    await assert.rejects(updateDoc(round(teacher,first),{review:{...review,defence:2}}),denied);
    await open(teacher,second,2);
    await assert.rejects(deleteDoc(round(teacher,first)),denied);
    assert.equal((await getDocs(collection(target(student),'revisions'))).size,2);
    assert.equal((await getDoc(target(student))).get('defence'),submission.defence);
    const competingAnswer = text => {
        const batch = writeBatch(student.db);
        batch.update(round(student,second),{answer:{...answer,changes:text}});
        batch.update(target(student),{roundState:'submitted'});
        return batch.commit();
    };
    const competing = await Promise.allSettled([competingAnswer('Verze z první karty'),competingAnswer('Verze z druhé karty')]);
    assert.deepEqual(competing.map(result=>result.status).sort(),['fulfilled','rejected']);
    assert.equal((await getDoc(target(teacher))).get('roundState'),'submitted');
    assert.equal((await getDoc(round(teacher,first))).get('answer.defence'),answer.defence);

});
