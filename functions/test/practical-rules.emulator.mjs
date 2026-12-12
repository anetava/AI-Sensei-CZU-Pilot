// firebase emulators:exec --project demo-ante-practice --only firestore,storage "node --test functions/test/practical-rules.emulator.mjs"
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { deleteApp, initializeApp } from 'firebase/app';
import { connectFirestoreEmulator, doc, getFirestore, serverTimestamp, setDoc, setLogLevel } from 'firebase/firestore/lite';
import { connectStorageEmulator, getBytes, getStorage, ref, uploadBytes } from 'firebase/storage';

setLogLevel('silent');
const projectId = 'demo-ante-practice';
const apps = [];
function localPort(envKey) {
  const match = /^127\.0\.0\.1:(\d+)$/.exec(process.env[envKey] ?? '');
  assert.ok(match, `Local ${envKey} is required.`);
  return Number(match[1]);
}
function client(uid, role) {
  const app = initializeApp({ projectId, apiKey: 'demo', storageBucket: projectId + '.appspot.com' }, uid);
  apps.push(app);
  const db = getFirestore(app);
  const storage = getStorage(app);
  const mockUserToken = { sub: uid, role };
  connectFirestoreEmulator(db, '127.0.0.1', localPort('FIRESTORE_EMULATOR_HOST'), { mockUserToken });
  connectStorageEmulator(storage, '127.0.0.1', localPort('FIREBASE_STORAGE_EMULATOR_HOST'), { mockUserToken });
  return { db, storage };
}
after(async () => { await Promise.all(apps.map(deleteApp)); });
const one = client('learner_a', 'student');
const two = client('learner_b', 'student');
const staff = client('teacher', 'professor');
before(async () => {
  localPort('FIRESTORE_EMULATOR_HOST');
  assert.equal(process.env.GCLOUD_PROJECT,projectId);
  const {initializeApp,deleteApp} = await import('firebase-admin/app');
  const {getFirestore} = await import('firebase-admin/firestore');
  const admin = initializeApp({projectId}, 'training-fixtures');
  const db = getFirestore(admin);
  await Promise.all([
    db.doc('groups/legacy-training').set({ownerId:'teacher',studentIds:['learner_a']}),
    db.doc('users/learner_a').set({role:'student',memberOfGroups:['legacy-training']}),
    db.doc('practical_sessions/practice').set({groupId:'legacy-training',professorId:'teacher',status:'active',task:'Zkontrolujte spoj.'})
  ]);
  await deleteApp(admin);
});
const storagePath = 'practical_uploads/practice/learner_a_1234.jpg';

test('practice form can queue its own photo and forbids unbound references', async () => {
  const data = {
    sessionId: 'practice', studentId: 'learner_a', storagePath,
    submittedAt: serverTimestamp(), status: 'pending'
  };
  await setDoc(doc(one.db, 'practical_submissions/own'), {...data,task:'Zkontrolujte spoj.'});
  await assert.rejects(setDoc(doc(one.db,'practical_submissions/wrong-task'),{...data,task:'Jiné zadání'}),{code:'permission-denied'});
  await assert.rejects(setDoc(doc(two.db, 'practical_submissions/foreign'), data), { code: 'permission-denied' });
  await assert.rejects(setDoc(doc(one.db, 'practical_submissions/changed-session'), { ...data, sessionId: 'other' }), { code: 'permission-denied' });
  await assert.rejects(setDoc(doc(one.db, 'practical_submissions/graded'), { ...data, signedUrl: 'placeholder' }), { code: 'permission-denied' });
});
test('photo can be opened by its owner and a professor', async () => {
  const bytes = new Uint8Array([0x61, 0x62, 0x63]);
  await uploadBytes(ref(one.storage, storagePath), bytes, {contentType:'image/jpeg'});
  const foreign = client('other-instructor','professor');
  await assert.rejects(getBytes(ref(foreign.storage,storagePath)),{code:'storage/unauthorized'});
  const {getDoc, updateDoc} = await import('firebase/firestore/lite');
  const review = {humanReview:{grade:'B',feedback:'Doplňte popis.',reviewedAt:serverTimestamp()}};
  await assert.rejects(getDoc(doc(foreign.db,'practical_submissions/own')),{code:'permission-denied'});
  await assert.rejects(updateDoc(doc(foreign.db,'practical_submissions/own'),review),{code:'permission-denied'});
  await updateDoc(doc(staff.db,'practical_submissions/own'),review);
  for (const client of [one, staff]) {
    assert.deepEqual(new Uint8Array(await getBytes(ref(client.storage, storagePath))), bytes);
  }
  await assert.rejects(getBytes(ref(two.storage, storagePath)), { code: 'storage/unauthorized' });
  await assert.rejects(uploadBytes(ref(two.storage, storagePath), bytes), { code: 'storage/unauthorized' });
});

test('legacy staff identity retains reads and only provisioned admins can change global settings', async () => {
  const old = client('historical', 'professor');
  // Mint test-only claims in independent local SDK app instances.
  function user(uid, claims) {
    const app = initializeApp({ projectId, apiKey: 'demo' }, uid);
    apps.push(app);
    const db = getFirestore(app);
    connectFirestoreEmulator(db, '127.0.0.1', localPort('FIRESTORE_EMULATOR_HOST'), { mockUserToken: { sub: uid, ...claims } });
    return db;
  }
  const { getDoc, deleteDoc, updateDoc } = await import('firebase/firestore/lite');
  const faculty = { role: 'professor', email: 'profesor@profesor.cz' };
  const reader = user('historic-reader', { ...faculty, email_verified: true });
  const unverified = user('unverified', faculty);
  const admin = user('operator', { role: 'professor', platformAdmin: true });
  const source = 'fileMetadata/owned-source';
  await setDoc(doc(old.db, source), { ownerId: 'historical', storagePath: 'courses/historical/media/source.pdf' });
  assert.ok((await getDoc(doc(reader, source))).exists());
  await assert.rejects(getDoc(doc(unverified, source)), { code: 'permission-denied' });
  await assert.rejects(deleteDoc(doc(reader, source)), { code: 'permission-denied' });
  await assert.rejects(updateDoc(doc(old.db, source), { ownerId: 'operator' }), { code: 'permission-denied' });
  const settings = 'system_settings/ai_config';
  await setDoc(doc(admin, settings), { language: 'cs' });
  assert.ok((await getDoc(doc(old.db, settings))).exists());
  await assert.rejects(setDoc(doc(reader, settings), { language: 'en' }), { code: 'permission-denied' });
  await deleteDoc(doc(admin, source));
});

test('Telegram link credentials are server-managed fields on legacy profiles', async () => {
  const { updateDoc } = await import('firebase/firestore/lite');
  const profile = doc(one.db, 'students/learner_a');
  await assert.rejects(setDoc(profile, { telegramChatId: 7 }), { code: 'permission-denied' });
  await setDoc(profile, { name: 'Student A' });
  await assert.rejects(updateDoc(profile, { telegramLinkToken: 'client-token' }), { code: 'permission-denied' });
});

test('private Telegram link, teacher message and assistant run on synthetic legacy records', async () => {
  localPort('FIRESTORE_EMULATOR_HOST');
  process.env.GCLOUD_PROJECT = projectId;
  process.env.FIREBASE_CONFIG = JSON.stringify({ projectId });
  process.env.FUNCTIONS_EMULATOR = 'true';
  process.env.TELEGRAM_WEBHOOK_SECRET = 'local-only-secret';
  delete process.env.TELEGRAM_BOT_TOKEN;
  const { default: handlers } = await import('../lib/index.js');
  const { getFirestore: adminDb } = await import('firebase-admin/firestore');
  const admin = adminDb();
  const profile = admin.collection('students').doc('telegram-student');
  const chatId = 1234567;
  await profile.set({ name: 'Test Student', telegramLinkToken: 'existing-fixture-token' });
  async function accept(text) {
    const req = { headers: {}, method: 'POST', get: () => 'local-only-secret',
      body: { message: { chat: { id: chatId, type: 'private' }, text } } };
    const res = { status(code) { this.code = code; return this; }, send() {} };
    await handlers.telegramBotWebhook(req, res);
    assert.equal(res.code, 200);
  }
  await accept('/start existing-fixture-token');
  const linked = await profile.get();
  assert.equal(linked.get('telegramChatId'), chatId);
  assert.equal(linked.get('telegramLinkToken'), undefined);
  await accept('/profesor Mám dotaz');
  await accept('Mohu si zopakovat pojmy?');
  const messages = await admin.collection('conversations/telegram-student/messages').get();
  assert.equal(messages.size, 3);
  assert.ok(messages.docs.some(doc => doc.get('type') === 'professor' && doc.get('text') === 'Mám dotaz'));
  assert.ok(messages.docs.some(doc => doc.get('sender') === 'ai' && doc.get('text').includes('mock')));
});

test('original quiz and test callable grade assigned published lessons once per attempt', async () => {
  localPort('FIRESTORE_EMULATOR_HOST');
  process.env.GCLOUD_PROJECT = projectId;
  process.env.FIREBASE_CONFIG = JSON.stringify({projectId});
  const {default:handlers}=await import('../lib/index.js');
  const {getFirestore}=await import('firebase-admin/firestore');
  const db=getFirestore(), uid='assessment-learner', lessonId='assessment-lesson';
  const questions=[{question_text:'Vyberte odpověď.',options:['První','Druhá'],correct_option_index:1}];
  const answers=[{question:questions[0].question_text,answer:'První'}];
  const lesson=db.doc('lessons/'+lessonId), profile=db.doc('users/'+uid);
  await profile.set({memberOfGroups:['assessment-class']});
  await lesson.set({assignedToGroups:['assessment-class'],ownerId:'teacher',isPublished:true,quiz:{title:'Kvíz učitele',questions},testData:JSON.stringify(questions)});
  const auth={uid,token:{role:'student'}};
  for(const [kind,call] of [['quiz',handlers.submitQuizResults],['test',handlers.submitTestResults]]) {
    const data={lessonId,attemptId:crypto.randomUUID(),answers,score:1,totalQuestions:100,[kind+'Title']:'Vlastní název'};
    const run=(auth,data)=>call.run({auth,data});
    await assert.rejects(run(undefined,data),{code:'unauthenticated'});
    await assert.rejects(run({...auth,token:{role:'professor'}},data),{code:'permission-denied'});
    await assert.rejects(run({...auth,uid:'assessment-other'},data),{code:'permission-denied'});
    const expected={success:true,correct:0,totalQuestions:1,score:0};
    await Promise.all([run(auth,data),run(auth,data)].map(async result=>assert.deepEqual(await result,expected)));
    await assert.rejects(run(auth,{...data,answers:[{...answers[0],answer:'Druhá'}]}),{code:'already-exists'});
    const saved=await db.collection(kind+'_submissions').where('lessonId','==',lessonId).get();
    assert.equal(saved.size,1); assert.equal(saved.docs[0].get('classId'),'assessment-class');
    assert.equal(saved.docs[0].get(kind+'Title'),kind==='quiz'?'Kvíz učitele':'Test');
    await assert.rejects(setDoc(doc(one.db,kind+'_submissions/direct'),{studentId:'learner_a',score:1}),{code:'permission-denied'});
    await lesson.update({isPublished:false});
    await assert.rejects(run(auth,data),{code:'permission-denied'});
    await lesson.update({isPublished:true});
  }
});

test('school consultation follows the class, protects earlier school history and records a reply atomically', async () => {
  localPort('FIRESTORE_EMULATOR_HOST');
  process.env.FIREBASE_CONFIG = JSON.stringify({projectId});
  process.env.FUNCTIONS_EMULATOR='true';
  const {default:handlers}=await import('../lib/index.js');
  const {getFirestore}=await import('firebase-admin/firestore');
  const {getDoc,getDocs,collection,query,where,updateDoc}=await import('firebase/firestore/lite');
  const db=getFirestore(), pupil='consult-pupil', room='room-with-same-name';
  const people={'consult-teacher':['alpha','teacher',room],'consult-abroad':['beta','teacher',room],
    'consult-other-class':['alpha','teacher','another-room'],[pupil]:['alpha','student',room]};
  const batch=db.batch();
  for(const [id,[school,role,group]] of Object.entries(people)){
    batch.set(db.doc('users/'+id),{institutionId:school});
    batch.set(db.doc('institutions/'+school+'/members/'+id),{role,classIds:[group]});
  }
  batch.set(db.doc('students/'+pupil),{name:'Student A'});
  await batch.commit();
  const teacher=client('consult-teacher','professor').db;
  const student=client(pupil,'student').db;
  const other=client('consult-abroad','professor').db;
  const anotherClass=client('consult-other-class','professor').db;
  const historical=client('consult-historical','professor').db;
  const thread='conversations/'+pupil, messages=thread+'/messages';
  const call=(name,uid,role,data)=>handlers[name].run({auth:{uid,token:{role}},data});
  const received={text:'Jak doplním záznam?',lessonId:'general',messageId:'pupil-first'};
  await call('sendMessageFromStudent',pupil,'student',received);
  await call('sendMessageFromStudent',pupil,'student',received);
  await setDoc(doc(student,messages,'rehearsal'),{sender:'student',type:'mission',text:'Soukromý nácvik'});
  await setDoc(doc(student,messages,'mission-error'),{sender:'system-error',type:'mission',text:'Připojení přerušeno'});
  const firstQuestion=await getDoc(doc(teacher,messages,'pupil-first'));
  assert.equal(firstQuestion.get('institutionId'),'alpha');
  const staffQuery=query(collection(teacher,messages),where('type','==','professor'),where('institutionId','==','alpha'));
  assert.equal((await getDocs(staffQuery)).size,1);
  assert.equal((await getDoc(doc(teacher,thread))).get('professorHasUnread'),true);
  await updateDoc(doc(teacher,thread),{professorHasUnread:false});
  await assert.rejects(getDoc(doc(teacher,messages,'rehearsal')),{code:'permission-denied'});
  for(const [id,viewer] of [['consult-abroad',other],['consult-other-class',anotherClass],['consult-historical',historical]]){
    for(const path of [thread,messages+'/pupil-first','students/'+pupil]){
      await assert.rejects(getDoc(doc(viewer,path)),{code:'permission-denied'});
    }
    await assert.rejects(call('sendMessageToStudent',id,'professor',{studentId:pupil,text:'Test'}),{code:'permission-denied'});
    await assert.rejects(call('getAiStudentSummary',id,'professor',{studentId:pupil}),{code:'permission-denied'});
  }
  await call('sendMessageToStudent','consult-teacher','professor',{studentId:pupil,text:'Uveďte postup.'});
  const last=await getDoc(doc(student,thread));
  const reply=await getDoc(doc(student,messages,last.get('lastMessageId')));
  assert.equal(last.get('professorHasUnread'),false);
  assert.equal(reply.get('teacherId'),'consult-teacher');
  assert.equal(reply.get('institutionId'),'alpha');
  assert.equal(reply.get('text'),'Uveďte postup.');

  // A transfer preserves the student's work but must separate old staff and new staff history.
  const transfer=db.batch();
  transfer.update(db.doc('institutions/alpha/members/'+pupil),{classIds:[]});
  transfer.set(db.doc('institutions/beta/members/'+pupil),{role:'student',classIds:[room]});
  transfer.update(db.doc('users/'+pupil),{institutionId:'beta'});
  await transfer.commit();
  for(const viewer of [teacher,other])await assert.rejects(getDoc(doc(viewer,messages,'pupil-first')),{code:'permission-denied'});
  await assert.rejects(call('sendMessageToStudent','consult-teacher','professor',{studentId:pupil,text:'Test'}),{code:'permission-denied'});
  await call('sendMessageFromStudent',pupil,'student',{text:'Dotaz pro novou školu',messageId:'second',lessonId:'general'});
  assert.equal((await getDoc(doc(other,messages,'second'))).get('institutionId'),'beta');
  assert.equal((await getDoc(doc(student,messages,'pupil-first'))).get('text'),received.text);
  await assert.rejects(getDoc(doc(teacher,thread)),{code:'permission-denied'});

  await db.doc('users/'+pupil).set({role:'student'});
  await assert.rejects(getDoc(doc(historical,messages,'second')),{code:'permission-denied'});
  await assert.rejects(call('sendMessageToStudent','consult-historical','professor',{studentId:pupil,text:'Test'}),{code:'permission-denied'});
  assert.equal((await getDoc(doc(student,messages,'second'))).get('institutionId'),'beta');

  await db.doc('students/consult-legacy-pupil').set({name:'Historický student'});
  await call('sendMessageToStudent','consult-historical','professor',{studentId:'consult-legacy-pupil',text:'Kontrola staršího účtu'});
  assert.equal((await getDoc(doc(historical,'conversations/consult-legacy-pupil'))).get('lastMessage'),'Kontrola staršího účtu');
});
