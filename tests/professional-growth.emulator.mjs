import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { initializeApp as initializeAdmin, deleteApp as deleteAdmin } from 'firebase-admin/app';
import { getFirestore as adminFirestore } from 'firebase-admin/firestore';
import { initializeApp, deleteApp } from 'firebase/app';
import {
  collection, connectFirestoreEmulator, deleteDoc, doc, getDocFromServer,
  getDocsFromServer, getFirestore, serverTimestamp, setDoc, setLogLevel, updateDoc,
} from 'firebase/firestore';

const projectId = 'demo-ante-practice';
const host = /^127\.0\.0\.1:(\d+)$/.exec(process.env.FIRESTORE_EMULATOR_HOST || '');
assert.ok(host && process.env.GCLOUD_PROJECT === projectId, 'Run against the isolated local practice emulator.');
setLogLevel('silent');

// Exercise the cabinet service using an independent Firebase client for every account.
// Resolve the CDN imports to the installed modular SDK; keep the transactions and rules real.
const compiled = await build({
  stdin: {
    contents: `export {professionalWorkspace} from './public/js/services/professional-growth.js';
      export {useAccount} from './public/js/firebase-init.js';`,
    resolveDir: fileURLToPath(new URL('../', import.meta.url)),
  },
  format: 'esm', bundle: true, write: false, define: { 'location.search': '""' },
  plugins: [{
    name: 'emulated-growth-clients',
    setup(builder) {
      builder.onResolve({ filter: /firebase-init\.js$/ }, () => ({ path:'account', namespace:'test' }));
      builder.onLoad({ filter: /^account$/, namespace:'test' }, () => ({ contents:
        'export let auth, db, functions; export function useAccount(database, uid) { db=database; auth={currentUser:{uid}}; }' }));
      builder.onResolve({ filter: /^https:\/\/www\.gstatic\.com\/firebasejs\/[\d.]+\/firebase-(firestore|functions)\.js$/ }, ({path}) => ({
        path: import.meta.resolve(path.includes('firebase-firestore') ? 'firebase/firestore' : 'firebase/functions'), external: true,
      }));
    },
  }],
});
const serviceUrl = 'data:text/javascript;base64,' + Buffer.from(compiled.outputFiles[0].contents).toString('base64');
const run = randomUUID();
const schoolId = 'growth-' + run;
const schoolPath = 'institutions/' + schoolId;
const apps = [];
let adminApp;
let fixtureDb;
const actors = {};
const roles = {
  teacher:'teacher', mentor:'teacher', peer:'teacher', director:'admin',
  student:'student', instructor:'instructor', outsider:'admin',
};
const denied = promise => assert.rejects(promise, { code:'permission-denied' });
const documentAt = (actor,path) => doc(actors[actor].db,path);
const get = (actor,path) => getDocFromServer(documentAt(actor,path));
const list = (actor,path) => getDocsFromServer(collection(actors[actor].db,path));
const schoolOf = actor => ({ id:schoolId, role:roles[actor] });
const revision = version => ({ updatedAt:serverTimestamp(), version });

before(async () => {
  adminApp = initializeAdmin({ projectId }, 'growth-' + run);
  fixtureDb = adminFirestore(adminApp);
  const seed = fixtureDb.batch();
  seed.set(fixtureDb.doc(schoolPath), { name:'Fiktivní odborná škola' });
  seed.set(fixtureDb.doc(schoolPath + '-other'), { name:'Druhá fiktivní škola' });
  for (const [actor, schoolRole] of Object.entries(roles)) {
    const uid = actor + '-' + run;
    // The institution director deliberately also has the legacy platform admin claim.
    const role = ['student','instructor'].includes(schoolRole) ? 'student' : 'professor';
    const app = initializeApp({ projectId, apiKey:'local-emulator' }, uid);
    apps.push(app);
    const db = getFirestore(app);
    connectFirestoreEmulator(db, '127.0.0.1', Number(host[1]), { mockUserToken:{ sub:uid, role, platformAdmin:actor === 'director' } });
    const service = await import(serviceUrl + '#' + actor);
    service.useAccount(db, uid);
    actors[actor] = { uid, db, api:service.professionalWorkspace(uid) };
    const institutionId = actor === 'outsider' ? schoolId + '-other' : schoolId;
    seed.set(fixtureDb.doc('users/' + uid), { role, name:actor, institutionId });
    seed.set(fixtureDb.doc(`institutions/${institutionId}/members/${uid}`), { role:schoolRole, displayName:actor, classIds:[] });
  }
  await seed.commit();
});
after(async () => {
  await Promise.all(apps.map(app => deleteApp(app)));
  if (adminApp) await deleteAdmin(adminApp);
});

test('professional evidence and coach notes stay with their teacher, including on concurrent edits', async () => {
  const {uid,api} = actors.teacher;
  const privatePath = `users/${uid}/professionalRecords`;
  const path = privatePath + '/reflection';
  assert.equal((await api.school()).role,'teacher');
  await api.savePrivate('evidence','reflection',0,'Práce v hodině',{ reflection:'Soukromá reflexe.', kind:'real' });
  await api.savePrivate('coach','conversation',0,'Rozhovor s mentorem',{ text:'Jedna soukromá otázka.' });
  assert.equal((await api.privateRecords()).find(row=>row.id === 'reflection').fields.reflection,'Soukromá reflexe.');
  for (const actor of ['mentor','peer','director','student','instructor','outsider']) {
    await denied(get(actor,path));
    await denied(get(actor,privatePath + '/conversation'));
    await denied(list(actor,privatePath));
    await denied(updateDoc(documentAt(actor,path), { title:'Cizí změna', ...revision(2) }));
    await denied(deleteDoc(documentAt(actor,path)));
  }
  await denied(actors.student.api.savePrivate('goal','reflection',0,'Rozvoj',{ text:'Cíl' }));
  const writes = await Promise.allSettled(['První návrh','Druhý návrh'].map(text =>
    api.savePrivate('evidence','reflection',1,'Doplněný doklad',{ reflection:text, kind:'real' })));
  assert.equal(writes.filter(w => w.status === 'fulfilled').length,1);
  // The competing commit may hit version rules before Firebase retries the transaction.
  const conflict = writes.find(w=>w.status === 'rejected').reason;
  assert.ok(conflict.code === 'permission-denied' || /změněn/.test(conflict.message));
  const saved = (await get('teacher',path)).data();
  assert.equal(saved.version,2);
  assert.ok(['První návrh','Druhý návrh'].includes(saved.fields.reflection));
  await assert.rejects(api.savePrivate('evidence','reflection',1,'Starší návrh',{ reflection:'Původní verze' }),/změněn/);
  await denied(updateDoc(documentAt('teacher',path), { type:'goal', ...revision(3) }));
  await assert.rejects(api.removePrivate({ id:'reflection', version:1 }),/změněn/);
  await api.removePrivate({ id:'reflection', version:2 });
  assert.equal((await get('teacher',path)).exists(),false);
  assert.equal((await get('teacher',privatePath + '/conversation')).exists(),true);
});

test('only the assigned induction mentor sees explicitly shared material; reassignment has no retroactive access', async () => {
  const {teacher,mentor,peer,director,outsider} = actors;
  const assign = (target,coach,kind) => director.api.assign(schoolOf('director'),target.uid,coach.uid,kind);
  const path = `${schoolPath}/mentorAssignments/${teacher.uid}`;
  const sessions = path + '/sessions';
  const sessionId = 'schuzka';
  const session = sessions + '/' + sessionId;
  const details = { title:'Společné plánování', criterion:'Žáci vysvětlí volbu postupu.', observation:'', reflection:'Sdílená věta.', step:'Zkusit otázku navíc.', due:'2027-01-20' };
  await denied(peer.api.assign(schoolOf('peer'),teacher.uid,peer.uid,'induction'));
  await denied(assign(teacher,teacher,'induction'));
  await denied(assign(teacher,outsider,'induction'));
  await assign(teacher,mentor,'induction');
  const [pair] = await teacher.api.pairs(schoolOf('teacher'));
  assert.equal(pair.mentorId,mentor.uid);
  assert.equal((await mentor.api.pairs(schoolOf('mentor')))[0].teacherId,teacher.uid);
  assert.deepEqual(await peer.api.pairs(schoolOf('peer')),[]);
  assert.deepEqual(await mentor.api.meetings(schoolOf('mentor'),pair),[]);
  await teacher.api.newMeeting(schoolOf('teacher'),pair,sessionId,details);
  const [shared] = await mentor.api.meetings(schoolOf('mentor'),pair);
  assert.equal(shared.reflection,details.reflection);
  for (const actor of ['director','peer','student','outsider','instructor']) {
    await denied(get(actor,session));
    await denied(list(actor,sessions));
  }
  await denied(mentor.api.editMeeting(schoolOf('mentor'),pair,shared,{ reflection:'Přepsat učitele.' }));
  await denied(teacher.api.editMeeting(schoolOf('teacher'),pair,shared,{ feedback:'Přepsat mentora.' }));
  await mentor.api.editMeeting(schoolOf('mentor'),pair,shared,{ feedback:'Žáci pojmenovali dvě kritéria.', recommendation:'Vyžádat zdůvodnění.', verification:'Příští návštěva.' });
  const revised = (await teacher.api.meetings(schoolOf('teacher'),pair))[0];
  assert.equal(revised.version,2);
  assert.equal(revised.feedback,'Žáci pojmenovali dvě kritéria.');
  await denied(updateDoc(documentAt('director',path), { mentorId:peer.uid }));
  await director.api.finishPair(schoolOf('director'),pair);
  await denied(get('mentor',session));
  await denied(mentor.api.editMeeting(schoolOf('mentor'),pair,revised,{ feedback:'Pozdní změna.' }));
  await assign(teacher,peer,'induction');
  const [replacement] = await teacher.api.pairs(schoolOf('teacher'));
  assert.equal(replacement.mentorId,peer.uid);
  assert.deepEqual(await peer.api.meetings(schoolOf('peer'),replacement),[]);
  await denied(get('peer',session));
  await teacher.api.newMeeting(schoolOf('teacher'),replacement,'dalsi',details);
  const [fresh] = await peer.api.meetings(schoolOf('peer'),replacement);
  await teacher.api.withdraw(schoolOf('teacher'),replacement,fresh);
  assert.equal((await get('teacher',sessions + '/dalsi')).exists(),false);
  assert.deepEqual(await peer.api.meetings(schoolOf('peer'),replacement),[]);
  assert.equal((await get('teacher',session)).data().version,2);
  await director.api.finishPair(schoolOf('director'),replacement);
  await assign(teacher,mentor,'induction');
  const [renewed]=await teacher.api.pairs(schoolOf('teacher'));
  await denied(get('mentor',session));
  assert.deepEqual(await mentor.api.meetings(schoolOf('mentor'),renewed),[]);
  await teacher.api.withdraw(schoolOf('teacher'),pair,revised);
  await director.api.finishPair(schoolOf('director'),renewed);
});

test('a student teacher can read their placement assignment and participants lose access when membership ends', async () => {
  const {student,mentor,director} = actors;
  await denied(director.api.assign(schoolOf('director'),student.uid,mentor.uid,'induction'));
  await director.api.assign(schoolOf('director'),student.uid,mentor.uid,'placement');
  const [pair] = await student.api.pairs(schoolOf('student'));
  assert.equal(pair.kind,'placement');
  await student.api.newMeeting(schoolOf('student'),pair,'naslech',{
    title:'Náslech v praxi', criterion:'Kdy žáci formulují otázky?', observation:'V úvodu řešili případ.', reflection:'', step:'Společná příprava.', due:'',
  });
  const session = `${schoolPath}/mentorAssignments/${student.uid}/sessions/naslech`;
  assert.equal((await get('mentor',session)).exists(),true);
  const member = fixtureDb.doc(`${schoolPath}/members/${mentor.uid}`);
  const old = (await member.get()).data();
  try {
    await member.delete();
    await denied(get('mentor',session));
  } finally { await member.set(old); }
  await director.api.finishPair(schoolOf('director'),pair);
  await denied(get('mentor',session));
});

test('support requests expose fixed topics only to their author; school quality plans are director-only', async () => {
  const {teacher,director} = actors;
  const supportPath = `${schoolPath}/supportRequests/${teacher.uid}`;
  assert.equal(await teacher.api.request(schoolOf('teacher')),null);
  await teacher.api.setRequest(schoolOf('teacher'),'formative',null);
  const request = await teacher.api.request(schoolOf('teacher'));
  assert.equal(request.topic,'formative');
  assert.deepEqual(Object.keys(request).sort(),['id','topic','updatedAt','version']);
  for (const actor of ['mentor','peer','director','student','instructor','outsider']) {
    await denied(get(actor,supportPath));
    await denied(list(actor,schoolPath + '/supportRequests'));
    await denied(deleteDoc(documentAt(actor,supportPath)));
  }
  await denied(updateDoc(documentAt('teacher',supportPath), { note:'Nepovolená soukromá informace.', ...revision(2) }));
  await denied(updateDoc(documentAt('teacher',supportPath), { topic:'Jméno žáka', ...revision(2) }));
  await teacher.api.setRequest(schoolOf('teacher'),'',request);
  assert.equal(await teacher.api.request(schoolOf('teacher')),null);
  const planId = 'priorita';
  const plan = { title:'Rozvoj odborného výcviku', criterion:'Zpětná vazba k postupu', action:'Připravit metodické setkání.', evidence:'', due:'2027-03-01', status:'planned' };
  await director.api.savePlan(schoolOf('director'),planId,0,plan);
  const item = (await director.api.plans(schoolOf('director'))).find(row=>row.id === planId);
  assert.equal(item.version,1);
  for (const actor of ['teacher','mentor','instructor','student','outsider']) {
    await denied(get(actor,`${schoolPath}/qualityPlans/${planId}`));
    await denied(actors[actor].api.savePlan(schoolOf(actor),planId,1,{...plan, status:'active'}));
  }
  await director.api.savePlan(schoolOf('director'),planId,1,{ ...plan, status:'active' });
  assert.equal((await director.api.plans(schoolOf('director')))[0].status,'active');
});

test('the leadership callable counts only current teachers and suppresses small support groups', async () => {
  const { collectSupport } = await import('../functions/lib/professional-growth.js');
  const org = fixtureDb.doc(schoolPath);
  const report = actor => collectSupport({ auth:actor ? { uid:actors[actor].uid } : null, data:{ institutionId:schoolId } },fixtureDb);
  await assert.rejects(report(null), { code:'unauthenticated' });
  for (const actor of ['teacher','student','mentor','instructor','outsider']) {
    await assert.rejects(report(actor), { code:'permission-denied' });
  }
  const volunteers = Array.from({ length:5 }, (_,i) => `respondent-${run}-${i}`);
  const seed = fixtureDb.batch();
  volunteers.forEach((uid,i) => {
    seed.set(org.collection('members').doc(uid),{ role:'teacher', displayName:uid, classIds:[] });
    if (i < 4) seed.set(org.collection('supportRequests').doc(uid), { topic:'formative', version:1, updatedAt:new Date() });
  });
  seed.set(org.collection('supportRequests').doc(actors.student.uid), { topic:'formative', version:1, updatedAt:new Date() });
  await seed.commit();
  assert.deepEqual((await report('director')).topics,[]);
  await org.collection('supportRequests').doc(volunteers[4]).set({ topic:'formative', version:1, updatedAt:new Date() });
  const published = await report('director');
  assert.equal(published.threshold,5);
  assert.deepEqual(published.topics,[{ topic:'formative', count:5 }]);
  assert.deepEqual(Object.keys(published).sort(),['source','threshold','topics']);
  for (const uid of volunteers) assert.equal(JSON.stringify(published).includes(uid),false);
  await org.collection('members').doc(volunteers[4]).delete();
  assert.deepEqual((await report('director')).topics,[]);
});

test('community sharing keeps private drafts separate and allows author withdrawal and school-only discussion', async () => {
  const {teacher,peer} = actors;
  const publicationId = 'karticka';
  const postPath = `${schoolPath}/sharedMaterials/${publicationId}`;
  await teacher.api.savePrivate('goal','moje-priprava',0,'Soukromý cíl',{ text:'Soukromá pracovní poznámka.' });
  assert.deepEqual(await peer.api.community(schoolOf('peer')),[]);
  await teacher.api.saveMaterial(schoolOf('teacher'),publicationId,0,{ title:'Pozorování při ukázce', category:'lesson-study', body:'Společně vyberte jedno kritérium.' });
  const [post] = await peer.api.community(schoolOf('peer'));
  assert.equal(post.authorId,teacher.uid);
  assert.equal(JSON.stringify(post).includes('Soukromá pracovní poznámka.'),false);
  await denied(peer.api.saveMaterial(schoolOf('peer'),publicationId,1,{ title:'Cizí úprava', category:post.category, body:post.body }));
  await denied(peer.api.removeMaterial(schoolOf('peer'),post));
  const commentId = await peer.api.comment(schoolOf('peer'),publicationId,'V příští hodině vyzkouším druhé kritérium.');
  assert.equal((await teacher.api.comments(schoolOf('teacher'),publicationId))[0].id,commentId);
  for (const actor of ['student','instructor','outsider']) {
    await denied(get(actor,postPath));
    await denied(get(actor,`${postPath}/responses/${commentId}`));
  }
  await teacher.api.removeMaterial(schoolOf('teacher'),post);
  assert.deepEqual(await peer.api.community(schoolOf('peer')),[]);
  await denied(get('peer',`${postPath}/responses/${commentId}`));
  await denied(peer.api.comment(schoolOf('peer'),publicationId,'K nedostupnému příspěvku.'));
});

test('instructors submit partner offers and only school approval makes them visible to teachers', async () => {
  const {instructor,teacher,director} = actors;
  const id = 'odborna-staz';
  const path = `${schoolPath}/partnerOffers/${id}`;
  const offer = { title:'Stínování instruktora', body:'Společná příprava ukázkové zakázky.', date:'2027-02-02' };
  await instructor.api.createOffer(schoolOf('instructor'),id,offer);
  const [submitted] = await instructor.api.offers(schoolOf('instructor'));
  assert.equal(submitted.status,'proposed');
  assert.equal(submitted.ownerId,instructor.uid);
  assert.equal((await director.api.offers(schoolOf('director')))[0].status,'proposed');
  assert.deepEqual(await teacher.api.offers(schoolOf('teacher')),[]);
  for (const actor of ['teacher','student','outsider']) await denied(get(actor,path));
  await denied(instructor.api.reviewOffer(schoolOf('instructor'),submitted,'approved'));
  await denied(setDoc(documentAt('teacher',`${schoolPath}/partnerOffers/other`),{ ...offer, ownerId:teacher.uid, status:'proposed', ...revision(1) }));
  await director.api.reviewOffer(schoolOf('director'),submitted,'approved');
  const [approved] = await teacher.api.offers(schoolOf('teacher'));
  assert.equal(approved.status,'approved');
  assert.equal(approved.version,2);
  await denied(get('student',path));
  await denied(get('outsider',path));
  await director.api.reviewOffer(schoolOf('director'),approved,'declined');
  assert.deepEqual(await teacher.api.offers(schoolOf('teacher')),[]);
});
test('school learning summary counts registered activities and suppresses small subgroups independently',async()=>{
  const {collectSchoolLearning}=await import('../functions/lib/school-learning.js');
  const org=fixtureDb.doc(schoolPath),group='class-'+run,teacher=actors.teacher.uid;
  const report=actor=>collectSchoolLearning({auth:{uid:actors[actor].uid},data:{institutionId:schoolId}},fixtureDb);
  const batch=fixtureDb.batch();
  const room=org.collection('classes').doc(group),legacy=fixtureDb.collection('groups').doc(group);
  batch.set(room,{teacherId:teacher});batch.set(legacy,{ownerId:teacher});
  batch.set(room.collection('assignments').doc('open'),{published:true});
  batch.set(room.collection('assignments').doc('draft'),{published:false});
  const photo=legacy.collection('workshopHosts').doc(teacher).collection('photos').doc('first');
  batch.set(photo,{title:'Případ'});
  for(let i=0;i<5;i++){
    const uid='learning-'+i+'-'+run;
    batch.set(org.collection('members').doc(uid),{role:'student',classIds:[group]});
    batch.set(photo.collection('answers').doc(uid),{state:i===0?'revise':'accepted',reflectedAt:new Date(),observation:'PRIVATE'});
  }
  batch.set(photo.collection('answers').doc('not-enrolled-'+run),{state:'revise'});
  await batch.commit();
  await assert.rejects(report('teacher'),{code:'permission-denied'});
  await assert.rejects(report('outsider'),{code:'permission-denied'});
  const data=await report('director');
  assert.equal(data.publishedAssignments,1);assert.equal(data.photoAssignments,1);
  assert.deepEqual(data.outcome,{contributors:5,submitted:5,reviewed:5,revisions:null,reflections:5});
  assert.equal(JSON.stringify(data).includes('PRIVATE'),false);
  await org.collection('members').doc('learning-0-'+run).delete();
  assert.equal((await report('director')).outcome,null);
});

test('professional coach uses explicit excerpt consent, grant, quota, verified quote and a text-free audit',async(t)=>{
  const {professionalCoachRequest}=await import('../functions/lib/professional-growth.js');
  // The Functions package owns its Admin SDK and FieldValue constructors.
  const require=createRequire(new URL('../functions/package.json',import.meta.url));
  const serviceApp=require('firebase-admin/app').initializeApp({projectId},'coach-'+run);
  const coachDb=require('firebase-admin/firestore').getFirestore(serviceApp);
  t.after(()=>require('firebase-admin/app').deleteApp(serviceApp));
  const uid=actors.teacher.uid,auth={uid,token:{role:'professor'}},source='Žáci po mé otázce samostatně zdůvodnili svou volbu.';
  const grant=coachDb.collection('studioAgentGrants').doc(uid);
  await grant.set({enabled:true});
  const entry=coachDb.doc('users/'+uid+'/professionalRecords/coach-test');
  await entry.set({type:'goal',fields:{summary:source,other:'NEUKAZOVAT'},version:1});
  const data={action:'prepare',agent:'instruction',question:'Jak ověřit účinek nové otázky?',recordId:entry.id,version:1,source,consent:true};
  let calls=0;
  const model=async(_system,input)=>{
    calls++;assert.equal(input.includes('NEUKAZOVAT'),false);
    return JSON.stringify({quote:source.slice(0,20),suggestion:'Porovnejte dvě doložená zdůvodnění.',check:'Popsal žák výběr podkladu?'});
  };
  await assert.rejects(professionalCoachRequest({auth,data},coachDb,false,model),{code:'failed-precondition'});
  await assert.rejects(professionalCoachRequest({auth,data:{...data,consent:false}},coachDb,true,model),{code:'invalid-argument'});
  await assert.rejects(professionalCoachRequest({auth,data:{...data,source:'Úplně jiný podklad.'}},coachDb,true,model),{code:'permission-denied'});
  assert.equal(calls,0);
  const output=await professionalCoachRequest({auth,data},coachDb,true,model);
  assert.equal(output.quote,source.slice(0,20));assert.equal(calls,1);
  const audit=await coachDb.collection('users').doc(uid).collection('professionalCoachEvents').get();
  const event=audit.docs.find(row=>row.get('recordId')===entry.id);
  assert.equal(event.get('status'),'delivered');assert.equal(JSON.stringify(event.data()).includes(source),false);
  await assert.rejects(professionalCoachRequest({auth,data},coachDb,true,model),{code:'resource-exhausted'});
});
