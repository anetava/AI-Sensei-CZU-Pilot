import {before,after,test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {initializeApp as initAdmin,deleteApp as deleteAdmin} from 'firebase-admin/app';
import {getFirestore as adminFirestore} from 'firebase-admin/firestore';
import {initializeApp,deleteApp} from 'firebase/app';
import {collection,doc,connectFirestoreEmulator,getDocFromServer,getDocsFromServer,getFirestore,setDoc,setLogLevel} from 'firebase/firestore';

const projectId='demo-ante-practice';
const host=/^127\.0\.0\.1:(\d+)$/.exec(process.env.FIRESTORE_EMULATOR_HOST || '');
assert.ok(host && process.env.GCLOUD_PROJECT===projectId,'Run in the local practice Firestore emulator.');
setLogLevel('silent');
const require=createRequire(import.meta.url);
const {runStudioCommand}=require('../functions/lib/studio-gateway.js');
const prefix=randomUUID();
const schoolId='university-'+prefix;
const root='institutions/'+schoolId;
const roles={leader:'admin',teacher:'teacher',student:'student',other:'admin'};
const apps=[],clients={};
let admin,db;
const uid=actor=>actor+'-'+prefix;
const call=(actor,action,values={})=>runStudioCommand({auth:{uid:uid(actor),token:{role:actor==='student'?'student':'professor'}},data:{institutionId:schoolId,action,...values}},db,'framework');
const clientDoc=(actor,path)=>doc(clients[actor],path);
const denied=promise=>assert.rejects(promise,{code:'permission-denied'});
const content={title:'Fakultní rámec',audience:'educator',programme:'Modelový program',source:'Cvičné rozhodnutí rady 2/2026',sourceUrl:'https://example.edu/methods',
  criteria:[{id:'proof',title:'Vysvětlit použitou metodu',criterion:'Odůvodní výběr měřeného jevu.',evidence:'Poznámka k metodice a obhajoba.'}]};

before(async()=>{
  admin=initAdmin({projectId},'framework-'+prefix); db=adminFirestore(admin);
  const seed=db.batch();
  for(const [actor,role] of Object.entries(roles)){
    const id=uid(actor),app=initializeApp({projectId,apiKey:'local-emulator'},id);
    apps.push(app); clients[actor]=getFirestore(app);
    connectFirestoreEmulator(clients[actor],'127.0.0.1',Number(host[1]),{mockUserToken:{sub:id,role:actor==='student'?'student':'professor',platformAdmin:actor==='other'}});
    seed.set(db.doc('institutions/'+(actor==='other'?schoolId+'-other':schoolId)+'/members/'+id),{role});
  }
  await seed.commit();
});
after(async()=>{await Promise.all(apps.map(app=>deleteApp(app)));if(admin)await deleteAdmin(admin);});

test('approved university frameworks are tenant-scoped, concurrent drafts and permanent revisions stay separate',async()=>{
  const id='programme';
  const draft=root+'/academicFrameworkDrafts/'+id, published=root+'/academicFrameworks/'+id;
  const input={id,version:0,framework:content};
  for (const actor of ['teacher','student','other']) {
    await denied(call(actor,'saveDraft',input));
    await denied(call(actor,'listDrafts'));
  }
  assert.deepEqual((await call('teacher','listApproved')).frameworks,[]);
  const racing=await Promise.allSettled([call('leader','saveDraft',input),call('leader','saveDraft',input)]);
  assert.equal(racing.filter(result=>result.status==='fulfilled').length,1);
  assert.equal(racing.find(result=>result.status==='rejected').reason.code,'aborted');
  assert.equal((await getDocFromServer(clientDoc('leader',draft))).data().version,1);
  await denied(getDocFromServer(clientDoc('teacher',draft)));
  assert.deepEqual((await call('teacher','listApproved')).frameworks,[]);
  for(const actor of ['leader','teacher','other']) {
    await denied(setDoc(clientDoc(actor,published),content));
    await denied(setDoc(clientDoc(actor,draft),content));
    await denied(setDoc(clientDoc(actor,published+'/revisions/2'),content));
  }
  await denied(call('teacher','approve',{id,version:1}));
  await call('leader','approve',{id,version:1});
  await call('leader','approve',{id,version:1});
  const first=(await call('teacher','listApproved')).frameworks[0];
  assert.equal((await call('teacher','listApproved',{audience:'educator'})).frameworks[0].id,id);
  assert.deepEqual((await call('teacher','listApproved',{audience:'learner'})).frameworks,[]);
  assert.equal(first.version,2); assert.equal(first.approvedBy,undefined);
  assert.equal((await getDocFromServer(clientDoc('teacher',published+'/revisions/2'))).data().criteria[0].id,'proof');
  for(const actor of ['other','student']) {
    await denied(call(actor,'listApproved'));
    await denied(getDocFromServer(clientDoc(actor,published)));
    await denied(getDocsFromServer(collection(clients[actor],root+'/academicFrameworks')));
    await denied(getDocFromServer(clientDoc(actor,published+'/revisions/2')));
  }
  await call('leader','saveDraft',{id,version:2,framework:{...content,title:'Nové schválené znění'}});
  assert.equal((await call('teacher','listApproved')).frameworks[0].title,content.title);
  await assert.rejects(call('leader','saveDraft',input),{code:'aborted'});
  await call('leader','approve',{id,version:3});
  assert.equal((await getDocFromServer(clientDoc('teacher',published))).data().version,4);
  assert.equal((await getDocFromServer(clientDoc('teacher',published+'/revisions/2'))).data().title,content.title);
  await db.doc(root+'/members/'+uid('teacher')).delete();
  await denied(call('teacher','listApproved'));
  await denied(getDocFromServer(clientDoc('teacher',published+'/revisions/4')));
});

test('only complete criteria and an identified source can enter the approved collection',async()=>{
  const id='review';
  await call('leader','saveDraft',{id,version:0,framework:{...content,source:'',criteria:[]}});
  await assert.rejects(call('leader','approve',{id,version:1}),{code:'invalid-argument'});
  await assert.rejects(call('leader','saveDraft',{id,version:1,framework:{...content,criteria:[...content.criteria,...content.criteria]}}),{code:'invalid-argument'});
  await assert.rejects(call('leader','saveDraft',{id,version:1,framework:{...content,sourceUrl:'javascript:void(0)'}}),{code:'invalid-argument'});
  assert.equal((await db.doc(root+'/academicFrameworks/'+id).get()).exists,false);
});
