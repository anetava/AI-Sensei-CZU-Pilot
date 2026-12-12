import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { initializeApp as initializeAdmin, deleteApp as deleteAdmin } from 'firebase-admin/app';
import { getFirestore as adminFirestore } from 'firebase-admin/firestore';
import { deleteApp, initializeApp } from 'firebase/app';
import { collection, connectFirestoreEmulator, doc, getDocFromServer, getDocsFromServer, getFirestore, query, setDoc, setLogLevel, Timestamp, where } from 'firebase/firestore';

const host = /^127\.0\.0\.1:(\d+)$/.exec(process.env.FIRESTORE_EMULATOR_HOST || '');
assert.ok(host, 'Start the local Firestore emulator before running portfolio tests.');
const projectId = 'demo-ante-practice';
setLogLevel('silent');

// Run the original browser service, mapping its CDN SDK to the equivalent installed SDK.
// The only substituted app dependency is its emulator-bound database handle.
const root = fileURLToPath(new URL('../', import.meta.url));
const { outputFiles } = await build({
    stdin: {
        contents: "export { PracticeService } from './public/js/services/practice-service.js'; export { setDatabase } from './public/js/firebase-init.js';",
        resolveDir: root
    },
    format: 'esm', bundle: true, write: false,
    plugins: [{
        name: 'local-practice-db',
        setup(builder) {
            builder.onResolve({ filter: /firebase-init\.js$/ }, () => ({ path:'db', namespace:'test' }));
            builder.onLoad({ filter: /^db$/, namespace:'test' }, () => ({
                contents: 'export let db; export function setDatabase(value) { db = value; }'
            }));
            builder.onResolve({ filter: /^https:\/\/www\.gstatic\.com\/firebasejs\/[\d.]+\/firebase-firestore\.js$/ }, () => ({
                path: import.meta.resolve('firebase/firestore'), external: true
            }));
        }
    }]
});
const serviceModule = 'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64');

async function actor(t, role, uid = role + '-' + randomUUID()) {
    const app = initializeApp({ projectId, apiKey: 'emulator-only' }, randomUUID());
    t.after(() => deleteApp(app));
    const db = getFirestore(app);
    connectFirestoreEmulator(db, '127.0.0.1', Number(host[1]), { mockUserToken: { sub: uid, role } });
    const module = await import(serviceModule + '#' + randomUUID());
    module.setDatabase(db);
    return { uid, service: new module.PracticeService(), records: collection(db, 'pedagogical_practice') };
}

test('repeated and concurrent opens of a student portfolio share one document and keep its last edit time', async t => {
    const student = await actor(t, 'student');
    const teacher = await actor(t, 'professor');
    const { uid, records } = student;
    const ids = await Promise.all([student.service.generatePortfolio(uid),teacher.service.generatePortfolio(uid)]);
    assert.deepEqual(ids, ['portfolio_' + uid, 'portfolio_' + uid]);
    const record = doc(records, ids[0]);
    const first = (await getDocFromServer(record)).data();
    const rows = await getDocsFromServer(query(records, where('studentId', '==', uid), where('type', '==', 'portfolio')));
    assert.equal(rows.size, 1);
    assert.equal(await teacher.service.generatePortfolio(uid), ids[0]);
    assert.equal((await student.service.getPortfolio(uid)).id, ids[0]);
    assert.ok((await getDocFromServer(record)).data().updatedAt.isEqual(first.updatedAt));
});

test('a school practice portfolio follows its owner and the current teaching assignment', async t => {
    const [student, teacher, colleague, external, legacy] = await Promise.all([
        actor(t, 'student'), actor(t, 'professor'), actor(t, 'professor'), actor(t, 'professor'), actor(t, 'professor')
    ]);
    const hosted = initializeAdmin({ projectId }, randomUUID());
    t.after(() => deleteAdmin(hosted));
    const db = adminFirestore(hosted);
    const school = 'school-' + randomUUID();
    const otherSchool = 'school-' + randomUUID();
    const batch = db.batch();
    for (const [person, org, role, room] of [
        [student, school, 'student', 'seminar'], [teacher, school, 'teacher', 'seminar'],
        [colleague, school, 'teacher', 'dilna'], [external, otherSchool, 'teacher', 'seminar']
    ]) {
        batch.set(db.doc('users/' + person.uid), { institutionId: org });
        batch.set(db.doc('institutions/' + org + '/members/' + person.uid), { role, classIds: [room] });
    }
    await batch.commit();
    const id = await teacher.service.generatePortfolio(student.uid);
    await student.service.updatePortfolio(id, { selfReflection: 'Změřil jsem odchylku a doložil ji výkresem.' });
    assert.match((await teacher.service.getPortfolio(student.uid)).selfReflection, /výkresem/);
    const denied = failure => failure.code === 'permission-denied';
    for (const reader of [colleague, external, legacy]) {
        await assert.rejects(getDocFromServer(doc(reader.records, id)), denied);
        await assert.rejects(reader.service.getPortfolio(student.uid), denied);
        await assert.rejects(reader.service.updatePortfolio(id, { selfReflection: 'Cizí změna' }), denied);
    }
    await db.doc('institutions/' + school + '/members/' + teacher.uid).update({ classIds: [] });
    await assert.rejects(teacher.service.getPortfolio(student.uid), denied);
    assert.match((await student.service.getPortfolio(student.uid)).selfReflection, /výkresem/);
});

test('legacy portfolios preserve authored content and independently edited reflection and SWOT fields', async t => {
    const student = await actor(t, 'student');
    const teacher = await actor(t, 'professor');
    const { uid, records } = student;
    const stamp = Timestamp.fromMillis(1024);
    const base = { type:'portfolio', studentId:uid, createdAt:stamp, updatedAt:stamp, linkedObservationIds:[], linkedAnalysisIds:[] };
    const empty = doc(records, 'aaa-' + uid);
    const authored = doc(records, 'zzz-' + uid);
    const swot = { strengths:['Komunikace'], weaknesses:['Plánování'], opportunities:['Týmová práce'], threats:['Čas'] };
    await Promise.all([
        setDoc(empty, { ...base, selfReflection:'', swot:{ strengths:[], weaknesses:[] } }),
        setDoc(authored, { ...base, swot, selfReflection:'Vlastní reflexe z první hodiny.' })
    ]);
    assert.equal(await teacher.service.generatePortfolio(uid), authored.id);
    assert.equal((await student.service.getPortfolio(uid)).id, authored.id);
    assert.ok((await getDocFromServer(authored)).data().updatedAt.isEqual(stamp));
    assert.deepEqual((await getDocFromServer(empty)).data().swot, { strengths:[], weaknesses:[] });
    await Promise.all([
        student.service.updatePortfolio(authored.id, { selfReflection:'Doplněná reflexe.' }),
        teacher.service.updatePortfolio(authored.id, { 'swot.strengths':['Aktivizace'] })
    ]);
    const result = await student.service.getPortfolio(uid);
    assert.equal(result.selfReflection, 'Doplněná reflexe.');
    assert.deepEqual(result.swot, { ...swot, strengths:['Aktivizace'] });
    const rows = await getDocsFromServer(query(records, where('studentId', '==', uid), where('type', '==', 'portfolio')));
    assert.deepEqual(rows.docs.map(row => row.id).sort(), [empty.id, authored.id].sort());
});

test('observation and analysis records keep their student attribution across practice workflows', async t => {
    const student = await actor(t, 'student');
    const peer = await actor(t, 'student');
    const professor = await actor(t, 'professor');
    const isDenied = error => error.code === 'permission-denied';
    for (const type of ['observation', 'analysis']) {
        const id = type + '-' + randomUUID();
        const draft = { type, studentId: student.uid, status: 'draft' };
        const teacherCreated = doc(professor.records, 'teacher-' + id);
        await setDoc(teacherCreated, draft);
        await setDoc(doc(student.records, id), draft);
        await setDoc(doc(student.records, id), { status: 'ready' }, { merge: true });
        await setDoc(doc(professor.records, id), { status: 'reviewed' }, { merge: true });
        assert.equal((await getDocFromServer(doc(student.records, id))).data().status, 'reviewed');
        await assert.rejects(getDocFromServer(doc(peer.records, id)), isDenied);
        await assert.rejects(setDoc(doc(peer.records, 'other-' + id), draft), isDenied);
        await assert.rejects(setDoc(doc(peer.records, id), { status: 'changed' }, { merge: true }), isDenied);
        await assert.rejects(setDoc(doc(student.records, id), { studentId: peer.uid }, { merge: true }), isDenied);
        await assert.rejects(setDoc(teacherCreated, { studentId: peer.uid }, { merge: true }), isDenied);
        assert.equal((await getDocFromServer(teacherCreated)).data().studentId, student.uid);
    }
});

test('canonical portfolios support repeated special characters in UIDs and remain bound to their owner', async t => {
    const student = await actor(t, 'student', 'a/~b/c~~d-' + randomUUID());
    const peer = await actor(t, 'student');
    const expected = 'portfolio_' + student.uid.replaceAll('~', '~0').replaceAll('/', '~1');
    const own = doc(student.records, expected);
    const isDenied = error => error.code === 'permission-denied';
    assert.equal((await getDocFromServer(own)).exists(), false);
    await assert.rejects(getDocFromServer(doc(peer.records, expected)), isDenied);
    await assert.rejects(setDoc(doc(peer.records, expected), { type: 'portfolio', studentId: peer.uid }), isDenied);
    await assert.rejects(setDoc(doc(peer.records, expected), { type: 'portfolio', studentId: student.uid }), isDenied);
    await assert.rejects(setDoc(own, { type: 'observation', studentId: student.uid }), isDenied);
    assert.equal(await student.service.generatePortfolio(student.uid), expected);
    assert.equal((await getDocFromServer(own)).data().studentId, student.uid);
    await assert.rejects(getDocFromServer(doc(peer.records, expected)), isDenied);
});

test('pre-existing records at a canonical path keep their original data and ownership', async t => {
    const student = await actor(t, 'student');
    const peer = await actor(t, 'student');
    const professor = await actor(t, 'professor');
    const id = 'portfolio_' + student.uid;
    const existing = { type: 'analysis', studentId: peer.uid, notes: 'Historický záznam' };
    const admin = initializeAdmin({ projectId }, randomUUID());
    t.after(() => deleteAdmin(admin));
    await adminFirestore(admin).collection('pedagogical_practice').doc(id).set(existing);
    await assert.rejects(getDocFromServer(doc(student.records, id)), error => error.code === 'permission-denied');
    await assert.rejects(student.service.generatePortfolio(student.uid), error => error.code === 'permission-denied');
    await assert.rejects(professor.service.generatePortfolio(student.uid), /neodpovídá/);
    const originalRecord = doc(peer.records, id);
    assert.deepEqual((await getDocFromServer(originalRecord)).data(), existing);
    await setDoc(originalRecord, { notes: 'Doplněný historický záznam' }, { merge: true });
    assert.equal((await getDocFromServer(originalRecord)).data().notes, 'Doplněný historický záznam');
    await assert.rejects(setDoc(originalRecord, { type: 'portfolio' }, { merge: true }), error => error.code === 'permission-denied');
});

test('opening after a new observation or analysis synchronizes links without replacing the reflection', async t => {
    const student = await actor(t, 'student');
    const { uid, service, records } = student;
    const id = await service.generatePortfolio(uid);
    await service.updatePortfolio(id, { selfReflection: 'Chci si ověřit porozumění.' });
    await setDoc(doc(records, 'obs-' + uid), { type: 'observation', studentId: uid, createdAt: Timestamp.now() });
    await setDoc(doc(records, 'ana-' + uid), { type: 'analysis', studentId: uid, createdAt: Timestamp.now() });
    const { portfolio, observations, analyses } = await service.openPortfolio(uid);
    const saved = (await getDocFromServer(doc(records, id))).data();
    assert.equal(portfolio.id, id);
    assert.deepEqual(observations.map(row => row.id), ['obs-' + uid]);
    assert.deepEqual(analyses.map(row => row.id), ['ana-' + uid]);
    assert.deepEqual(saved.linkedObservationIds, ['obs-' + uid]);
    assert.deepEqual(saved.linkedAnalysisIds, ['ana-' + uid]);
    assert.equal(saved.selfReflection, 'Chci si ověřit porozumění.');
});
