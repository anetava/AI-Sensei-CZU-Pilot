import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {initializeApp, deleteApp} from 'firebase/app';
import {connectFirestoreEmulator, doc, getDoc, setDoc, updateDoc, writeBatch, getFirestore, serverTimestamp} from 'firebase/firestore';

const host=/^127\.0\.0\.1:(\d+)$/.exec(process.env.FIRESTORE_EMULATOR_HOST || '');
assert.ok(host && process.env.GCLOUD_PROJECT==='demo-ante-practice','An isolated demo-ante-practice emulator is required.');
const require=createRequire(import.meta.url);
const requireServer=createRequire(new URL('../functions/package.json',import.meta.url));
const {initializeApp:initAdmin,deleteApp:deleteAdmin}=requireServer('firebase-admin/app');
const {getFirestore:adminFirestore}=requireServer('firebase-admin/firestore');
const {runStudio,parseStudioInput,checkStudioResponse}=require('../functions/lib/studio-agent.js');
const projectId='demo-ante-practice';
function actor(t, uid, role) {
    const app=initializeApp({projectId,apiKey:'local'},randomUUID());
    t.after(()=>deleteApp(app));
    const db=getFirestore(app);
    connectFirestoreEmulator(db,'127.0.0.1',Number(host[1]),{mockUserToken:{sub:uid,role}});
    return db;
}
test('profile and approval stay with their teacher and approval creates an unpublished lesson atomically',async t=>{
    const teacher='studio-'+randomUUID(), other='other-'+randomUUID(), learner='s-'+randomUUID();
    const db=actor(t,teacher,'professor'), peer=actor(t,other,'professor'), student=actor(t,learner,'student');
    const sourceId='source-'+randomUUID(), id=randomUUID(), draftId='studio-'+id;
    const source={ownerId:teacher,text_content:'Tento výchozí podklad cituje konkrétní informace.',isPublished:false,assignedToGroups:[]};
    await setDoc(doc(db,'lessons',sourceId),source);
    const profile={name:'Zkouška',lessonId:sourceId,objective:'Porovnat údaje',tools:['plan'],instructions:'',updatedAt:serverTimestamp()};
    const path='users/'+teacher+'/studioProfiles/first';
    await setDoc(doc(db,path),profile);
    assert.deepEqual((await getDoc(doc(db,path))).data().tools,['plan']);
    await assert.rejects(getDoc(doc(peer,path)),{code:'permission-denied'});
    await assert.rejects(getDoc(doc(student,path)),{code:'permission-denied'});
    await assert.rejects(setDoc(doc(peer,'users/'+other+'/studioProfiles/foreign'),profile),{code:'permission-denied'});
    const receiptPath='users/'+teacher+'/studioApprovals/'+id;
    const receipt={name:'Zkouška',objective:profile.objective,sourceId,sourceTitle:'Zdroj',mode:'template',language:'cs',tools:profile.tools,
        sections:[{id:'plan',text:'Porovnejte',quote:'konkrétní informace'}],createdAt:serverTimestamp(),draftId};
    await assert.rejects(setDoc(doc(db,receiptPath),receipt),{code:'permission-denied'});
    let batch=writeBatch(db);
    batch.set(doc(db,'lessons',draftId),{...source,isPublished:true}); batch.set(doc(db,receiptPath),receipt);
    await assert.rejects(batch.commit(),{code:'permission-denied'});
    batch=writeBatch(db);
    batch.set(doc(db,'lessons',draftId),source); batch.set(doc(db,receiptPath),receipt);
    await batch.commit();
    await assert.rejects(updateDoc(doc(db,receiptPath),{mode:'model'}),{code:'permission-denied'});
    await assert.rejects(getDoc(doc(peer,receiptPath)),{code:'permission-denied'});
    await assert.rejects(setDoc(doc(db,'studioAgentGrants',teacher),{enabled:true}),{code:'permission-denied'});
});

test('callable enforces role, grant, source ownership, evidence and budget around an injected provider',async t=>{
    const app=initAdmin({projectId},randomUUID());t.after(()=>deleteAdmin(app));
    const db=adminFirestore(app);
    const uid='studio-'+randomUUID(), lessonId=randomUUID(), source='Pozorování přináší věcný popis situace před formulací závěru.';
    await db.collection('lessons').doc(lessonId).set({ownerId:uid,text_content:source});
    const grant=db.collection('studioAgentGrants').doc(uid);
    const teacher={uid,token:{role:'professor'}};
    const data={action:'prepare',lessonId,source,tools:['plan','assess'],objective:'Vyvodit podložený závěr.',instructions:'Použijte češtinu.',language:'cs'};
    const invoke=(auth,input,active,generate)=>runStudio({auth,data:input},db,active,generate);
    assert.deepEqual(await invoke(teacher,{action:'availability'},false),{available:false});
    await assert.rejects(invoke(null,data,true),{code:'unauthenticated'});
    await assert.rejects(invoke({uid,token:{role:'student'}},data,true),{code:'permission-denied'});
    await assert.rejects(invoke(teacher,data,true),{code:'permission-denied'});
    await grant.set({enabled:true});
    await assert.rejects(invoke(teacher,{...data,source:'starý podklad'},true),{code:'failed-precondition'});
    const wrongSource=randomUUID();await db.collection('lessons').doc(wrongSource).set({ownerId:'another',text_content:source});
    await assert.rejects(invoke(teacher,{...data,lessonId:wrongSource},true),{code:'permission-denied'});
    const quote='věcný popis situace';
    const out=await invoke(teacher,data,true,async(system,input)=>{
        assert.ok(system.includes('data'));assert.equal(JSON.parse(input).source,source);
        return JSON.stringify({sections:data.tools.map(id=>({id,text:'Posuďte důkaz.',quote}))});
    });
    assert.equal(out.provider,'vertex');
    await assert.rejects(invoke(teacher,data,true),{code:'resource-exhausted'});
    assert.throws(()=>checkStudioResponse(JSON.stringify({sections:[{id:'plan',text:'Popis',quote:'Citace odjinud'}]}),['plan'],source),{code:'failed-precondition'});
    assert.throws(()=>parseStudioInput({...data,tools:['publish']}),{code:'invalid-argument'});
    const day=new Date().toISOString().slice(0,10);
    await db.collection('studioAgentBudgets').doc(day).collection('teachers').doc(uid).delete();
    await assert.rejects(invoke(teacher,data,true,async()=>{
        await grant.set({enabled:false});
        return JSON.stringify({sections:data.tools.map(id=>({id,text:'Posuďte důkaz.',quote}))});
    }),{code:'failed-precondition'});

});
