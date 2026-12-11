import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import * as lite from 'firebase/firestore/lite';
import { createInstitutionManagement, registerInstitutionIdentity } from '../public/institution/admin-management.mjs';
import { initializeApp, deleteApp } from 'firebase/app';
import {
  collection, connectFirestoreEmulator, deleteDoc, doc, getDoc, getDocs,
  getFirestore, query, serverTimestamp, setDoc, setLogLevel, updateDoc, where
} from 'firebase/firestore/lite';
import { initializeApp as initializeAdmin, deleteApp as deleteAdmin } from 'firebase-admin/app';
import { getFirestore as getAdminFirestore } from 'firebase-admin/firestore';

// All clients including the fixture writer are restricted to this local emulator.
setLogLevel('silent'); // Permission-denied results are asserted explicitly below.
const projectId = 'demo-ante-institution';
const host = process.env.FIRESTORE_EMULATOR_HOST;
if (!/^127\.0\.0\.1:\d+$/.test(host ?? '')) {
  throw new Error('Run this suite using the dedicated local ANTE Firestore emulator.');
}
const port = Number(host.split(':')[1]);
const run = randomUUID();
const org = 'institutions/test-' + run;
const otherOrg = 'institutions/other-' + run;
const classroom = org + '/classes/seminar';
const assignments = classroom + '/assignments';
const published = assignments + '/case';
const draft = assignments + '/draft';
const submission = published + '/submissions/student';
const appInstances = [];

function client(uid, claims = {}) {
  const app = initializeApp({ projectId, apiKey: 'demo' }, randomUUID());
  appInstances.push(app);
  const db = getFirestore(app);
  const options = uid ? { mockUserToken: { sub: uid, ...claims } } : {};
  connectFirestoreEmulator(db, '127.0.0.1', port, options);
  return db;
}

const admin = client('manager');
const teacher = client('teacher');
const otherTeacher = client('other-teacher');
const student = client('student');
const peer = client('peer');
const outsider = client('outsider', { role: 'professor' });
const anonymous = client();
const assignment = { title: 'Source review', instructions: 'Compare the two sources.', lessonId: 'source-check', published: true };
const membership = (role, classIds = []) => ({ role, classIds, displayName: role });
const answer = () => ({ response: 'A supported conclusion', submittedAt: serverTimestamp() });
const deny = promise => assert.rejects(promise, { code: 'permission-denied' });

let fixtureApp;
before(async () => {
  fixtureApp = initializeAdmin({ projectId }, 'fixture-' + run);
  const db = getAdminFirestore(fixtureApp);
  const batch = db.batch();
  const records = {
    [org]: { name: 'Test school' },
    [otherOrg]: { name: 'Second school' },
    [org + '/members/manager']: membership('admin'),
    [org + '/members/teacher']: membership('teacher'),
    [org + '/members/other-teacher']: membership('teacher'),
    [org + '/members/student']: membership('student', ['seminar']),
    [org + '/members/peer']: membership('student', ['seminar']),
    [otherOrg + '/members/outsider']: membership('admin'),
    [classroom]: { title: 'Seminar', teacherId: 'teacher' },
    [org + '/classes/other']: { title: 'Other class', teacherId: 'other-teacher' },
    [published]: assignment,
    [draft]: { ...assignment, published: false },
    [published + '/submissions/previous-student']: { response: 'Initial response', submittedAt: new Date() }
  };
  for (const [path, data] of Object.entries(records)) batch.set(db.doc(path), data);
  await batch.commit();
});
after(async () => {
  await Promise.all(appInstances.map(deleteApp));
  if (fixtureApp) await deleteAdmin(fixtureApp);
});

test('each institution is visible to its members, and has no public directory', async () => {
  assert.equal((await getDoc(doc(student, org))).data().name, 'Test school');
  assert.equal((await getDoc(doc(outsider, otherOrg))).data().name, 'Second school');
  await deny(getDocs(collection(admin, 'institutions')));
  await deny(getDoc(doc(anonymous, org)));
  await deny(getDoc(doc(outsider, org)));
  await deny(getDoc(doc(outsider, published)));
  await deny(getDoc(doc(outsider, submission)));
  await deny(setDoc(doc(outsider, org + '/members/outsider'), membership('admin')));
  await deny(setDoc(doc(admin, 'institutions/new-' + run), { name: 'Unauthorized' }));
  await deny(getDocs(collection(admin, 'users')));
});

test('admin manages the roster and class owner within the institution', async () => {
  const apprentice = org + '/members/apprentice-' + run;
  const newcomer = client('apprentice-' + run);
  const knownUid = 'apprentice-' + run;
  const account = 'institution_accounts/' + knownUid;
  const sdk = { ...lite, getDocsFromServer: lite.getDocs };
  const connection = (db, uid) => ({ db, sdk, auth: { app: db.app, currentUser: { uid } }, hostname: 'localhost' });
  const management = createInstitutionManagement({ ...connection(admin, 'manager'), institutionId: org.split('/')[1] });
  const person = { uid: knownUid, displayName: 'Apprentice', role: 'student' };
  await deny(management.addMember(person));
  await deny(setDoc(doc(outsider, account), { registered: true }));
  await registerInstitutionIdentity(connection(newcomer, knownUid));
  await registerInstitutionIdentity(connection(newcomer, knownUid));
  await deny(updateDoc(doc(newcomer, account), { role: 'admin' }));
  await deny(getDoc(doc(admin, account)));
  await deny(getDocs(collection(outsider, 'institution_accounts')));
  await management.addMember(person);
  await assert.rejects(management.addMember({ ...person, role: 'teacher' }), /členem instituce/);
  assert.equal((await getDoc(doc(admin, apprentice))).data().role, 'student');
  await management.addClass({ classId: 'new-workshop', title: 'Advanced workshop', teacherId: 'teacher' });
  await assert.rejects(management.addClass({ classId: 'new-workshop', title: 'Replacement', teacherId: 'teacher' }), /již používá/);
  const workshopPath = org + '/classes/new-workshop';
  const workshop = await getDoc(doc(teacher, workshopPath));
  assert.equal(workshop.data().title, 'Advanced workshop');
  const links = await management.classLinks('new-workshop');
  assert.equal(links.length, 1);
  const assignmentId = new URLSearchParams(links[0].href).get('assignment');
  const draftTask = doc(teacher, workshopPath + '/assignments/' + assignmentId);
  assert.equal((await getDoc(draftTask)).data().published, false);
  await updateDoc(draftTask, { instructions: 'Teacher edited', published: true });
  assert.ok((await management.listClasses()).some(room => room.id === 'new-workshop'));
  await assert.rejects(management.addClass({ classId: 'broken-room', title: 'Invalid owner', teacherId: knownUid }), /Vyberte učitele/);
  assert.equal((await getDoc(doc(admin, org + '/classes/broken-room'))).exists(), false);
  assert.equal((await getDocs(collection(admin, org + '/members'))).docs.length, 6);
  await deny(getDocs(collection(teacher, org + '/members')));
  await deny(getDoc(doc(peer, apprentice)));
  await deny(updateDoc(doc(student, org + '/members/student'), { role: 'admin' }));
  await deny(updateDoc(doc(teacher, org + '/members/peer'), { classIds: ['other'] }));
  await deny(updateDoc(doc(admin, org + '/members/manager'), { role: 'teacher' }));
  await deny(deleteDoc(doc(admin, org + '/members/manager')));
  const newClass = doc(admin, org + '/classes/workshop');
  await deny(setDoc(newClass, { title: 'Workshop', teacherId: 'outsider' }));
  await deny(setDoc(newClass, { title: 'Workshop', teacherId: 'peer' }));
  await setDoc(newClass, { title: 'Workshop', teacherId: 'teacher' });
  await deleteDoc(doc(admin, apprentice));
  await updateDoc(doc(admin, org), { name: 'Updated school' });
  await deny(updateDoc(doc(admin, org), { billingPlan: 'free' }));
  await deny(updateDoc(doc(admin, org), { aiDraftsEnabled: true }));
});

test('teachers manage their own classes and assignments', async () => {
  const path = assignments + '/new';
  const docs = await getDocs(query(collection(teacher, org + '/classes'), where('teacherId', '==', 'teacher')));
  assert.ok(docs.docs.some(row => row.id === 'seminar'));
  await deny(getDocs(collection(teacher, org + '/classes')));
  await setDoc(doc(teacher, path), { ...assignment, published: false });
  await updateDoc(doc(teacher, path), { published: true });
  await updateDoc(doc(teacher, path), { published: true }); // Same publication can be retried.
  assert.equal((await getDoc(doc(student, path))).data().published, true);
  await deny(updateDoc(doc(otherTeacher, path), { published: false }));
  await deny(updateDoc(doc(teacher, path), { instructions: 'Changed after publication' }));
  await deny(updateDoc(doc(admin, path), { published: false }));
  await deny(setDoc(doc(teacher, org + '/classes/missing/assignments/task'), assignment));
  await deny(setDoc(doc(admin, org + '/classes/missing/assignments/task'), assignment));
  await deny(updateDoc(doc(student, path), { title: 'Changed' }));
  await deny(updateDoc(doc(teacher, path), { answerKey: 'teacher-only' }));
  await deny(getDoc(doc(otherTeacher, submission)));
});

test('students see published work in enrolled classes and their own submissions', async () => {
  assert.equal((await getDoc(doc(student, classroom))).data().teacherId, 'teacher');
  await deny(getDoc(doc(student, org + '/classes/other')));
  await deny(getDoc(doc(student, draft)));
  const visible = await getDocs(query(collection(student, assignments), where('published', '==', true)));
  assert.ok(visible.docs.some(row => row.id === 'case'));
  await deny(getDocs(collection(student, assignments)));
  await deny(setDoc(doc(student, draft + '/submissions/student'), answer()));
  await deny(setDoc(doc(student, submission), { ...answer(), approvedGrade: 100 }));
  await deny(setDoc(doc(student, submission), { ...answer(), submittedAt: new Date(0) }));
  await deny(setDoc(doc(student, submission), { ...answer(), studentDisplayName: 'Another student' }));
  await setDoc(doc(student, submission), { ...answer(), studentDisplayName: 'student' });
  await deny(setDoc(doc(student, submission), answer()));
  assert.equal((await getDoc(doc(student, submission))).data().response, 'A supported conclusion');
  assert.ok((await getDocs(collection(teacher, published + '/submissions'))).size > 0);
  await deny(getDoc(doc(peer, submission)));
  await deny(getDocs(collection(student, published + '/submissions')));
  await deny(setDoc(doc(peer, submission), answer()));
  await deny(setDoc(doc(teacher, submission), answer()));
});

test('revoking enrollment and membership takes effect for existing clients', async () => {
  const path = assignments + '/revocation';
  await setDoc(doc(teacher, path), assignment);
  const work = doc(peer, path + '/submissions/peer');
  assert.equal((await getDoc(doc(peer, path))).data().published, true);
  await updateDoc(doc(admin, org + '/members/peer'), { classIds: [] });
  await deny(getDoc(doc(peer, path)));
  await deny(setDoc(work, answer()));
  await deleteDoc(doc(admin, org + '/members/peer'));
  await deny(getDoc(doc(peer, org)));
});

test('institution teaching settings require a matching admin audit entry in the same commit', async () => {
  const ref = doc(collection(admin, org + '/teachingEvents'));
  const preferences = {accent: 'sea', monogram: 'EDU', paused: true};
  const receipt = {...preferences, actor:'manager', changedAt: serverTimestamp()};
  await deny(setDoc(ref, receipt));
  await deny(updateDoc(doc(admin, org), {teaching:{...preferences,eventId:ref.id}}));
  await deny(getDocs(collection(teacher, org + '/teachingEvents')));
  await deny(getDocs(collection(outsider, org + '/teachingEvents')));
  const batch = lite.writeBatch(admin);
  batch.update(doc(admin, org), {teaching:{...preferences, eventId:ref.id}});
  batch.set(ref, receipt);
  await batch.commit();
  assert.equal((await getDoc(ref)).data().monogram,'EDU');
  await deny(updateDoc(ref,{monogram:'OLD'}));
  await deny(deleteDoc(ref));
});
