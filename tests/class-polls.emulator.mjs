import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { initializeApp, deleteApp } from 'firebase/app';
import { collection, connectFirestoreEmulator, doc, getDoc, getDocs, getFirestore, setDoc, setLogLevel, updateDoc } from 'firebase/firestore';
import { initializeApp as admin, deleteApp as deleteAdmin } from 'firebase-admin/app';
import { getFirestore as adminStore } from 'firebase-admin/firestore';
import { build } from 'esbuild';
import { createRequire } from 'node:module';
const { leaveClass } = createRequire(import.meta.url)('../functions/lib/class-membership.js');
import { fileURLToPath } from 'node:url';

const [host,port] = (process.env.FIRESTORE_EMULATOR_HOST || '').split(':');
assert.equal(host,'127.0.0.1');
const projectId = process.env.GCLOUD_PROJECT;
assert.ok(projectId?.startsWith('demo-'));
setLogLevel('silent');
const { outputFiles } = await build({
    stdin:{contents:`export * from './public/js/services/class-polls.js'; export { configure } from './public/js/firebase-init.js';`,
        resolveDir:fileURLToPath(new URL('../',import.meta.url))},
    bundle:true,write:false,format:'esm',plugins:[{name:'emulator-sdk',setup(builder) {
        builder.onResolve({filter:/firebase-init\.js$/},() => ({path:'sdk',namespace:'local'}));
        builder.onLoad({filter:/.*/,namespace:'local'},() => ({contents:'export let db, auth; export function configure(database, uid) { db=database; auth={currentUser:{uid}}; }'}));
        builder.onResolve({filter:/^https:.*firebase-firestore\.js$/},() => ({path:import.meta.resolve('firebase/firestore'),external:true}));
    }}]
});
const source = 'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64');

test('only the owning teacher manages live questions, members revise one private ballot and teachers receive counts only', async t => {
    const group = 'group-' + randomUUID();
    const adminApp = admin({projectId},randomUUID()); t.after(() => deleteAdmin(adminApp));
    const store = adminStore(adminApp);
    async function actor(role, enrolled = false) {
        const uid = randomUUID(), app = initializeApp({projectId,apiKey:'local'},uid); t.after(() => deleteApp(app));
        const db = getFirestore(app); connectFirestoreEmulator(db,host,Number(port),{ mockUserToken:{sub:uid,role} });
        await store.doc('users/'+uid).set({role,memberOfGroups:enrolled?[group]:[]});
        const client = await import(source+'#'+uid); client.configure(db,uid);
        return {uid,db,client};
    }
    const [teacher, otherTeacher, first, second, outsider] = await Promise.all([
        actor('professor'),actor('professor'),actor('student',true),actor('student',true),actor('student')
    ]);
    await store.doc('groups/'+group).set({name:'Ukázka',ownerId:teacher.uid,studentIds:[first.uid,second.uid]});
    for (const actor of [teacher,otherTeacher,first,second,outsider]) actor.room = actor.client.classroomHost(group,teacher.uid);
    const denied = {code:'permission-denied'};
    assert.deepEqual((await teacher.client.ownedClassrooms()).map(row=>row.id),[group]);
    await assert.rejects(updateDoc(doc(otherTeacher.db,'groups',group),{ownerId:otherTeacher.uid}),denied);
    await assert.rejects(updateDoc(doc(otherTeacher.db,'groups',group),{studentIds:[outsider.uid]}),denied);
    await assert.rejects(outsider.client.openPoll(outsider.room,'Otázka?',['Ano','Ne']),denied);
    await assert.rejects(otherTeacher.client.openPoll(otherTeacher.room,'Otázka?',['Ano','Ne']),denied);
    const open = () => teacher.client.openPoll(teacher.room,'Který zdroj ověříte první?',['Původní dokument','Shrnutí']);
    const attempts = await Promise.allSettled([open(),open()]);
    assert.equal(attempts.filter(x => x.status === 'fulfilled').length,1);
    const id = (await getDoc(teacher.room)).data().roundId;
    const round = a => doc(a.room,'rounds',id);
    const totals = a => doc(round(a),'results','totals');
    const vote = (a,i) => a.client.answerPoll(a.room,id,i);
    await assert.rejects(getDoc(outsider.room),denied);
    await Promise.all([vote(first,0),vote(second,1)]);
    assert.deepEqual((await getDoc(totals(teacher))).data(),{c0:1,c1:1,c2:0,c3:0});
    await vote(first,1); await vote(first,1);
    assert.deepEqual((await getDoc(totals(teacher))).data(),{c0:0,c1:2,c2:0,c3:0});
    assert.deepEqual((await getDoc(doc(round(first),'answers',first.uid))).data(),{choice:1});
    for(const a of [teacher,second,otherTeacher]) {
        await assert.rejects(getDoc(doc(round(a),'answers',first.uid)),denied);
        await assert.rejects(getDocs(collection(round(a),'answers')),denied);
    }
    await assert.rejects(updateDoc(totals(first),{c0:5,c1:5}),denied);
    await assert.rejects(setDoc(doc(round(first),'answers',first.uid),{choice:0}),denied);
    await teacher.client.closePoll(teacher.room,id);
    await assert.rejects(vote(first,0), /closed/);
    await assert.rejects(updateDoc(round(second),{status:'open'}),denied);
    await open();
    assert.notEqual((await getDoc(teacher.room)).data().roundId,id);
    assert.deepEqual((await getDoc(totals(teacher))).data(),{c0:0,c1:2,c2:0,c3:0});
    await assert.rejects(getDoc(round(first)),denied);
    assert.equal((await getDocs(collection(teacher.room,'rounds'))).size,2);
    const leave = (actor, role, target) => leaveClass(store, {auth:{uid:actor.uid,token:{role}},data:{groupId:group,studentId:target.uid}});
    await assert.rejects(leave(otherTeacher,'professor',first),{code:'permission-denied'});
    await assert.rejects(leave(second,'student',first),{code:'permission-denied'});
    await store.doc('students/'+first.uid).set({memberOfGroups:[group,'other']});
    await leave(teacher,'professor',first);
    await leave(teacher,'professor',first);
    assert.deepEqual((await store.doc('students/'+first.uid).get()).get('memberOfGroups'),['other']);
    assert.deepEqual((await store.doc('users/'+first.uid).get()).get('memberOfGroups'),[]);
    await assert.rejects(getDoc(first.room),denied);
    await store.doc('users/'+first.uid).update({memberOfGroups:[group]});
    await assert.rejects(getDoc(first.room),denied);
    await leave(second,'student',second);
    assert.deepEqual((await store.doc('groups/'+group).get()).get('studentIds'),[]);
    await assert.rejects(getDoc(second.room),denied);
});
