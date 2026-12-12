import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { initializeApp, deleteApp } from 'firebase/app';
import { collection, connectFirestoreEmulator, deleteDoc, doc, getDoc, getDocs, getFirestore, orderBy, query, serverTimestamp, setDoc, setLogLevel, updateDoc, writeBatch, where } from 'firebase/firestore';
const { initializeApp:admin, deleteApp:remove } = createRequire(new URL('../functions/package.json',import.meta.url))('firebase-admin/app');
const { getFirestore:adminDb } = createRequire(new URL('../functions/package.json',import.meta.url))('firebase-admin/firestore');
const { publishedFor, readVisibleLesson, teacherLesson, resolveClassCrisis } = createRequire(import.meta.url)('../functions/lib/lesson-access.js');

const original = await build({
    entryPoints:[fileURLToPath(new URL('../public/js/services/professor-data-service.js',import.meta.url))],
    bundle:true,write:false,format:'esm',plugins:[{name:'lesson-sdk',setup(builder) {
        builder.onResolve({filter:/firebase-init\.js$/},() => ({path:'firebase',namespace:'local'}));
        builder.onResolve({filter:/utils\/utils\.js$/},() => ({path:'utils',namespace:'local'}));
        builder.onLoad({filter:/.*/,namespace:'local'},args => ({contents:args.path==='firebase'
            ? 'export const db=null, auth=null;' : 'export const showToast=()=>{}, getCollectionPath=name=>name;'}));
        builder.onResolve({filter:/^https:.*firebase-firestore\.js$/},() => ({path:import.meta.resolve('firebase/firestore'),external:true}));
    }}]
});
const { ProfessorDataService } = await import('data:text/javascript;base64,'+Buffer.from(original.outputFiles[0].contents).toString('base64'));

test('existing lesson clients and AI services honor publication, personal editing, and the historical read-only library', async t => {
    const projectId = process.env.GCLOUD_PROJECT;
    const [host,port] = (process.env.FIRESTORE_EMULATOR_HOST || '').split(':');
    assert.equal(host,'127.0.0.1'); assert.ok(projectId?.startsWith('demo-'));
    const app = admin({projectId},randomUUID()); t.after(() => remove(app)); const store = adminDb(app);
    setLogLevel('silent');
    const gid = randomUUID();
    async function actor(role, enrolled = false, extra = {}) {
        const uid = randomUUID(), a = initializeApp({projectId,apiKey:'local'},uid); t.after(() => deleteApp(a));
        const client = getFirestore(a), token = { role,...extra };
        connectFirestoreEmulator(client,host,Number(port),{mockUserToken:{sub:uid,...token}});
        await store.doc('users/'+uid).set({role,memberOfGroups:enrolled?[gid]:[]});
        return { uid, token, client };
    }
    const [owner,peer,student,outsider,reader] = await Promise.all([actor('professor'),actor('professor'),actor('student',true),actor('student'),actor('professor',false,{email:'profesor@profesor.cz',email_verified:true})]);
    const id = randomUUID(), base = {ownerId:owner.uid,assignedToGroups:[gid],isPublished:false,title:'Koncept',createdAt:new Date()};
    const ref = (user,lesson=id) => doc(user.client,'lessons',lesson);
    const denied = {code:'permission-denied'};
    const physical = randomUUID(), alias = randomUUID();
    await setDoc(ref(owner,physical),{...base,id:alias});
    const service = new ProfessorDataService();
    service.auth={currentUser:owner}; service.db=owner.client;
    assert.equal((await service.fetchLessonById(alias)).id,physical);
    assert.equal((await service.fetchLessonById(physical)).id,physical);
    service.auth={currentUser:peer}; service.db=peer.client;
    assert.equal(await service.fetchLessonById(alias),null);
    await setDoc(ref(owner),base);
    const board = user => doc(ref(user),'features','whiteboard');
    const drawing={ownerId:owner.uid,revision:1,canvasData:{objects:[{type:'rect'}]},updatedAt:serverTimestamp()};
    await setDoc(board(owner),drawing);
    await assert.rejects(getDoc(board(student)),denied);
    await assert.rejects(setDoc(board(peer),drawing),denied);
    await assert.rejects(getDoc(ref(peer)),denied);
    await assert.rejects(getDoc(ref(student)),denied);
    await assert.rejects(readVisibleLesson(store,student,id),denied);
    await assert.rejects(readVisibleLesson(store,peer,id),denied);
    assert.ok((await getDoc(ref(reader))).exists());
    assert.equal((await readVisibleLesson(store,reader,id)).title,'Koncept');
    await assert.rejects(updateDoc(ref(reader),{title:'Foreign change'}),denied);
    await assert.rejects(updateDoc(ref(peer),{ownerId:peer.uid}),denied);
    await assert.rejects(updateDoc(ref(owner),{ownerId:peer.uid}),denied);
    await assert.rejects(deleteDoc(ref(peer)),denied);
    await assert.rejects(teacherLesson(store,peer,id),denied);
    const job = await teacherLesson(store,owner,id);
    await job.update({title:'Čtení',isPublished:true,activeCrisis:{title:'Změna poptávky',timestamp:new Date()}});
    assert.equal((await getDoc(board(student))).data().canvasData.objects[0].type,'rect');
    await assert.rejects(getDoc(board(outsider)),denied);
    await assert.rejects(updateDoc(board(student),{revision:2}),denied);
    await assert.rejects(setDoc(board(owner),drawing),denied);
    await setDoc(board(owner),{...drawing,revision:2});
    await assert.rejects(resolveClassCrisis(store,reader,id),denied);
    await assert.rejects(resolveClassCrisis(store,outsider,id),denied);
    assert.equal((await readVisibleLesson(store,student,id)).title,'Čtení');
    assert.equal((await getDoc(ref(student))).data().title,'Čtení');
    assert.equal(publishedFor({isPublished:false,assignedToGroups:[gid]},[gid]),false);
    for(const [op,value] of [['array-contains',gid],['array-contains-any',[gid]]]) {
        const current = query(collection(student.client,'lessons'),where('assignedToGroups',op,value),where('isPublished','==',true),orderBy('createdAt','desc'));
        assert.ok((await getDocs(current)).docs.some(x=>x.id===id));
    }
    await assert.rejects(getDocs(query(collection(student.client,'lessons'),where('assignedToGroups','array-contains',gid))),denied);
    await assert.rejects(getDoc(ref(outsider)),denied);
    await Promise.all([resolveClassCrisis(store,student,id),resolveClassCrisis(store,student,id)]);
    assert.equal((await getDoc(ref(owner))).data().activeCrisis,undefined);
    assert.equal((await store.collection('crisis_logs').where('lessonId','==',id).get()).size,1);
    await t.test('protected assessments are committed with owner keys, graded on the server and hidden from pupils, peers and a replacement owner',async()=>{
        const {saveAssessment}=createRequire(import.meta.url)('../functions/lib/assessment-results.js');
        const {prepareAssessmentWrite}=await import('../public/js/shared/assessment-document.mjs');
        const raw=[{question_text:'Který podklad?',options:['Výkres','Předpoklad'],correct_option_index:0}];
        const aid=randomUUID(),revision=randomUUID(),r=user=>ref(user,aid),k=(user,kind)=>doc(r(user),'assessmentKeys',kind);
        const {patch,keys}=prepareAssessmentWrite({...base,isPublished:true,quiz:{questions:raw},test:raw},{},()=>revision);
        const batch=writeBatch(owner.client);
        batch.set(r(owner),patch);
        for(const [kind,key] of Object.entries(keys))batch.set(k(owner,kind),{...key,ownerId:owner.uid});
        await batch.commit();
        const learnerDoc=(await getDoc(r(student))).data();
        assert.equal(learnerDoc.quiz.questions[0].correct_option_index,undefined);
        for(const kind of ['quiz','test']){
            assert.deepEqual((await getDoc(k(owner,kind))).data().indices,[0]);
            await assert.rejects(getDoc(k(student,kind)),denied);
            await assert.rejects(getDoc(k(peer,kind)),denied);
            await assert.rejects(getDoc(k(reader,kind)),denied);
            await assert.rejects(setDoc(k(student,kind),{revision,ownerId:student.uid,indices:[1]}),denied);
            const payload={lessonId:aid,attemptId:randomUUID(),answers:[{question:raw[0].question_text,answer:'Výkres'}]};
            await assert.rejects(saveAssessment(store,{auth:student,data:{...payload,assessmentRevision:'older'}},kind),{code:'failed-precondition'});
            const result=await saveAssessment(store,{auth:student,data:{...payload,assessmentRevision:revision}},kind);
            assert.equal(result.correct,1);assert.equal(result.score,1);assert.equal(result.indices,undefined);
            await assert.rejects(setDoc(k(owner,kind),{ownerId:owner.uid,indices:[1],revision}),denied);
        }
        await assert.rejects(getDocs(collection(r(student),'assessmentKeys')),denied);
        const authorised=await teacherLesson(store,owner,aid);
        await authorised.update({quiz:{questions:raw}});
        const regenerated=(await getDoc(r(student))).data();
        assert.notEqual(regenerated.quizKeyRevision,revision);assert.equal(regenerated.quiz.questions[0].correct_option_index,undefined);
        await deleteDoc(r(owner));await setDoc(r(peer),{...patch,ownerId:peer.uid});
        await assert.rejects(getDoc(k(peer,'test')),denied);
    });
    await deleteDoc(ref(owner));
    await setDoc(ref(peer),{...base,ownerId:peer.uid});
    await assert.rejects(getDoc(board(peer)),denied);
    await assert.rejects(job.update({title:'Stará úloha'}),denied);
    assert.equal((await getDoc(ref(peer))).data().title,'Koncept');
});
