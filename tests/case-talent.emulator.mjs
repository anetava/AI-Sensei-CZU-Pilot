import {after,before,test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {randomUUID} from 'node:crypto';
import {initializeApp,deleteApp} from 'firebase/app';
import {connectFirestoreEmulator,doc,getDocFromServer,getFirestore,setLogLevel} from 'firebase/firestore';
import {demoOpportunities,normalizeOffer} from '../public/js/career/domain.mjs';

const projectId='demo-ante-practice';
const host=/^127\.0\.0\.1:(\d+)$/.exec(process.env.FIRESTORE_EMULATOR_HOST||'');
assert.ok(host && process.env.GCLOUD_PROJECT===projectId,'Use the isolated local practice emulator.');
const require=createRequire(new URL('../functions/package.json',import.meta.url));
const admin=require('firebase-admin/app'),{getFirestore:firestore}=require('firebase-admin/firestore');
const {runStudioCommand,generateCaseRequest}=require('../functions/lib/studio-gateway.js');
const run=randomUUID(),school='univerzita-'+run,group='trida-'+run,base='institutions/'+school,room=base+'/classes/'+group;
const roles={teacher:'professor',director:'professor',otherTeacher:'professor',student:'student',peer:'student',other:'student',adult:'student',firm:'student',otherFirm:'student',minor:'student'};
const id=who=>who+'-'+run;
const token=who=>({uid:id(who),token:{role:roles[who]}});
const schoolCall=(who,action,data={})=>runStudioCommand({auth:token(who),data:{action,school,group,...data}},db,'case');
const career=(who,action,data={})=>runStudioCommand({auth:token(who),data:{action,...data}},db,'talent');
const denied=p=>assert.rejects(p,{code:'permission-denied'});
let app,db;
const clients={},clientApps=[];
const company='firma-'+run,company2='firma2-'+run,offerId='nabidka-'+run,uid=id('student'),teacherId=id('teacher');
before(async()=>{
  process.env.ANTE_SYNTHETIC_TALENT='true';
  app=admin.initializeApp({projectId},'cards-'+run);db=firestore(app);
  setLogLevel('silent');
  const batch=db.batch(),put=(path,data)=>batch.set(db.doc(path),data);
  put(base,{name:'Modelová univerzita'});put(room,{title:'Seminář',teacherId});
  put('groups/'+group,{ownerId:teacherId,studentIds:[uid,id('peer')]});
  for(const [who,role] of Object.entries(roles)){
    const user=id(who),a=initializeApp({projectId,apiKey:'local-emulator'},user);
    clientApps.push(a);clients[who]=getFirestore(a);
    connectFirestoreEmulator(clients[who],'127.0.0.1',Number(host[1]),{mockUserToken:{sub:user,role}});
    if(['student','peer','teacher','director','otherTeacher'].includes(who))put(base+'/members/'+user,{displayName:who,role:who==='director'?'admin':role==='professor'?'teacher':'student',classIds:[group]});
  }
  put('careerTestActors/'+id('adult'),{role:'candidate',adult:true,synthetic:true});
  put('careerTestActors/'+id('minor'),{role:'candidate',adult:false,synthetic:true});
  for(const [who,org] of [['firm',company],['otherFirm',company2]]){
    put('careerTestActors/'+id(who),{role:'employer',synthetic:true,companyId:org});
    put('careerCompanies/'+org,{verified:true,synthetic:true,name:'Organizace '+who});
  }
  put('careerOpportunities/'+offerId,{companyId:company,company:'Fiktivní provoz',offer:normalizeOffer(demoOpportunities[0]),active:true,version:1});
  await batch.commit();
});
after(async()=>{await Promise.all(clientApps.map(deleteApp));if(app)await admin.deleteApp(app);});
const raw=(who,path)=>getDocFromServer(doc(clients[who],path));
const release='set-'+run,setId='karty-'+run;
const fixture={title:'Seminář s argumentací',subject:'Metodologie',duration:30,policy:'after-own',stages:['A','E'],format:'written',competencies:'Práce s důkazy',
  cards:[0,1].map(n=>({title:'Karta '+n,cases:[{title:'Posouzení závěru',story:'Dva žáci pozorovali stejný výsledek odlišnou metodou.',questions:['Co ověříte?'],change:'Později přibyl jiný vzorek.',samples:[{kind:'training',text:'Cvičný výrok ke srovnání.'}],reviewed:true}]}))};
const key={cards:fixture.cards.map(()=>({cases:[{solution:'SOUKROMY-KLIC-'+run,rationale:'Doložená odpověď.'}]}))};

test('a pinned case version, individual feedback and a portable portfolio across independent authenticated accounts',async()=>{
  await schoolCall('teacher','writeSet',{setId,version:0,set:fixture,key});
  await assert.rejects(schoolCall('teacher','writeSet',{setId,version:0,set:fixture,key}),{code:'aborted'});
  assert.equal((await schoolCall('teacher','readSet',{setId})).key.cards[0].cases[0].solution,key.cards[0].cases[0].solution);
  await denied(schoolCall('student','readSet',{setId}));
  for(const who of ['student','peer','director','otherTeacher'])await denied(raw(who,'users/'+teacherId+'/caseBank/'+setId+'/solutions/1'));
  await schoolCall('teacher','publish',{setId,version:1,releaseId:release,approved:true});
  const revised={...fixture,title:'Druhá verze'};await schoolCall('teacher','writeSet',{setId,set:revised,version:1,key});
  const open=()=>schoolCall('student','open',{releaseId:release});
  const a=await open(),b=await open();assert.equal(a.card.title,b.card.title);assert.equal(a.configuration.title,fixture.title);
  assert.equal(a.card.cases[0].change,'');assert.deepEqual(a.card.cases[0].samples,[]);
  assert.doesNotMatch(JSON.stringify(a),/SOUKROMY-KLIC|jiný vzorek/);
  await denied(schoolCall('other','open',{releaseId:release}));
  await denied(schoolCall('otherTeacher','reviews',{releaseId:release}));
  const frozen=await schoolCall('student','freeze',{releaseId:release,version:a.work.version,kind:'initial',caseKey:'c0',value:'Nejprve posoudím oba postupy.'});
  assert.equal(frozen.card.cases[0].change,fixture.cards[0].cases[0].change);
  await assert.rejects(schoolCall('student','freeze',{releaseId:release,version:frozen.work.version,kind:'initial',caseKey:'c0',value:'Jiné znění.'}),{code:'invalid-argument'});
  const draft={answers:{c0:{facts:'Dvě pozorování',decision:'Porovnám výběr vzorku.',defense:'Skupiny zvolily jiné metody.',questionAnswers:['Doložím zdroj.']}}};
  const saved=await schoolCall('student','saveWork',{releaseId:release,version:frozen.work.version,draft});
  assert.deepEqual((await schoolCall('teacher','reviews',{releaseId:release})).rows,[]);
  await denied(raw('teacher',room+'/caseReleases/'+release+'/work/'+uid));await denied(raw('peer',room+'/caseReleases/'+release+'/work/'+uid));
  const deadline=(await open()).work.deadline;
  const extension={releaseId:release,student:uid,minutes:15,requestId:randomUUID()};
  assert.equal((await schoolCall('teacher','extend',extension)).deadline,deadline+900000);
  assert.equal((await schoolCall('teacher','extend',extension)).deadline,deadline+900000);
  await schoolCall('student','submit',{releaseId:release,version:saved.work.version,draft});
  const grading=await schoolCall('teacher','readReview',{releaseId:release,student:uid});
  assert.equal(grading.submission.draft.answers.c0.defense,draft.answers.c0.defense);
  assert.equal(grading.key.cases[0].solution,key.cards[0].cases[0].solution);
  const review={releaseId:release,student:uid,version:grading.submission.version,decision:'accepted',scores:{evidence:1,argument:3,transfer:2,accuracy:2},skills:['research-data'],feedback:'Porovnání je zdůvodněné. Upřesněte zdroj.'};
  await denied(schoolCall('student','assess',review));await schoolCall('teacher','assess',review);
  assert.equal((await schoolCall('teacher','reviewHistory',{releaseId:release,student:uid})).history.length,2);
  assert.deepEqual((await schoolCall('student','wallet')).records,[]);
  const w=await schoolCall('student','walletAdd',{releaseId:release});
  assert.equal((await schoolCall('student','walletAdd',{releaseId:release})).id,w.id);
  const portfolio=(await schoolCall('student','wallet')).records[0];
  assert.equal(portfolio.card.cases[0].questions[0],'Co ověříte?');assert.equal(portfolio.proofs[0].skillId,'research-data');assert.equal(portfolio.proofs[0].basis,'course');assert.doesNotMatch(JSON.stringify(portfolio),/SOUKROMY-KLIC/);
  await denied(raw('director','users/'+uid+'/caseWallet/'+w.id));
  assert.equal((await schoolCall('peer','wallet')).records.length,0);
  assert.deepEqual(await schoolCall('director','schoolLiteracy'),{students:null,needs:null});
  await denied(schoolCall('teacher','schoolLiteracy'));
  await schoolCall('teacher','withdraw',{releaseId:release});await assert.rejects(open());
  assert.equal((await schoolCall('student','wallet')).records[0].review.feedback,review.feedback);
});

test('the AI phase, oral observation, expert review and academic approvals are enforced by the service',async()=>{
  const single={...fixture,format:'oral',policy:'stages',stages:['A','D','E'],aiStages:['D'],cards:[fixture.cards[0]]};
  const setId='audit-'+run,releaseId='audit-'+run;
  await schoolCall('teacher','writeSet',{setId,version:0,set:single});
  await schoolCall('teacher','publish',{setId,version:1,releaseId,approved:true});
  let response=await schoolCall('peer','open',{releaseId});
  response=await schoolCall('peer','freeze',{releaseId,version:response.work.version,kind:'initial',caseKey:'c0',value:'Zdůvodněný prvotní návrh.'});
  const model={releaseId,version:response.work.version,kind:'models',caseKey:'c0',value:[{tool:'Testovací ruční záznam',date:'2026-01-15',prompt:'Posuďte tvrzení.',text:'Původní text fixture.'}]};
  await assert.rejects(schoolCall('peer','freeze',{...model,stage:'B'}));
  await schoolCall('peer','freeze',{...model,stage:'D'});
  const xr={...single,cards:[{...single.cards[0],cases:[{...single.cards[0].cases[0],xr:{environment:'hotel'},expertReviewed:false}]}]};
  await schoolCall('teacher','writeSet',{setId,version:1,set:xr});
  await assert.rejects(schoolCall('teacher','publish',{setId,version:2,releaseId:releaseId+'x',approved:true}),{code:'invalid-argument'});
  const academic={...fixture,institutionId:school,frameworkId:'faculty',frameworkVersion:1,criterionIds:['method'],partnerId:'company-case'};
  await schoolCall('teacher','writeSet',{setId,version:2,set:academic});
  const publish=()=>schoolCall('teacher','publish',{setId,version:3,releaseId:releaseId+'u',approved:true});
  await denied(publish());
  await db.doc(base+'/partnerOffers/company-case').set({status:'approved',title:'Seminární projekt',body:'Porovnání dat',date:'2026-12-01'});
  await denied(publish());
  await db.doc(base+'/academicFrameworks/faculty/revisions/1').set({audience:'learner',criteria:[{id:'method'}]});
  await publish();assert.equal((await schoolCall('teacher','approvedProjects')).projects[0].id,'company-case');
  const oral={...fixture,format:'oral',policy:'none',stages:['E'],cards:[{title:'Ústní obhajoba',cases:[{title:'Metoda',story:'Obhajte volbu podkladu.',questions:['Jaký?'],reviewed:true}]}]};
  const oralId='oral-'+run;await schoolCall('teacher','writeSet',{setId:oralId,version:0,set:oral});
  await schoolCall('teacher','publish',{setId:oralId,releaseId:oralId,version:1,approved:true});
  const exam=await schoolCall('peer','open',{releaseId:oralId});
  await schoolCall('peer','submit',{releaseId:oralId,version:exam.work.version,draft:{answers:{c0:{decision:'Pramen',defense:'Jde o původní data.',questionAnswers:['Primární.']}}}});
  const assess={releaseId:oralId,student:id('peer'),version:1,decision:'accepted',scores:{evidence:2,argument:2,transfer:2,accuracy:2},feedback:'Pozorováno.'};
  await assert.rejects(schoolCall('teacher','assess',assess),{code:'invalid-argument'});
  await schoolCall('teacher','assess',{...assess,oralRecord:'Student na doplňující otázku na místě vysvětlil výběr vzorku.'});
});

test('only synthetic adults can activate comparisons and share explicitly selected information with a specific employer',async()=>{
  const person=id('adult'),address='ukazka@example.invalid',secret='Osobní nepovolený text';
  await denied(career('student','dashboard'));await denied(career('minor','dashboard'));
  const preferences={prefs:{skills:['reservations'],regions:['prague']},frequency:'weekly',identity:{name:'Modelová Osoba',email:address},active:true,activateConsent:true};
  await assert.rejects(career('adult','preferences',{...preferences,version:0,activateConsent:false}));
  await career('adult','preferences',{...preferences,version:0});
  const wallet={title:'Modelový doklad',subject:'Cvičení',criteria:'Popsat postup',issuer:'Modelová škola',issuedAt:100,source:'Hodnocení',draft:{secret}};
  await db.doc('users/'+person+'/caseWallet/sample').set(wallet);
  const {id:pair}=await career('adult','interest',{offerId,consent:true,skills:[]});
  const listing=await career('firm','dashboard');assert.doesNotMatch(JSON.stringify(listing),new RegExp(person+'|Modelová Osoba|example.invalid|'+secret));
  assert.equal(listing.introductions[0].id,pair);
  const contact=()=>career('firm','contact',{id:pair});
  await denied(contact());await denied(career('otherFirm','mutual',{id:pair}));
  for(const path of ['careerPrivate/'+person+'/identity/contact','careerPairSecrets/'+pair,'users/'+person+'/caseWallet/sample'])await denied(raw('firm',path));
  await career('firm','mutual',{id:pair});await denied(contact());
  const consent={id:pair,companyId:company,fields:['email'],walletIds:['sample'],days:1,consent:true};
  await assert.rejects(career('adult','consent',{...consent,companyId:company2}));
  await career('adult','consent',consent);
  const shared=await contact();assert.deepEqual(shared.contact,{email:address});assert.equal(shared.selected.length,1);assert.doesNotMatch(JSON.stringify(shared),new RegExp(secret));
  await denied(career('otherFirm','contact',{id:pair}));await denied(raw('firm','careerShares/'+pair));
  await career('adult','consent',{...consent,walletIds:[]});
  const limited=await contact();assert.notEqual(limited.scopeVersion,shared.scopeVersion);assert.deepEqual(limited.selected,[]);
  await db.doc('careerShares/'+pair).update({expires:1});await denied(contact());
  const path='careerPrivate/'+person+'/settings/preferences';await db.doc(path).update({nextCheck:1});
  assert.equal((await career('adult','scheduled')).checked,true);assert.equal((await career('adult','scheduled')).checked,false);
  const privateSnapshot=await db.doc('careerPrivate/'+person+'/recommendations/1').get();assert.ok(privateSnapshot.exists);await denied(raw('firm',privateSnapshot.ref.path));
  let current=(await career('adult','dashboard')).settings;
  await career('adult','preferences',{...preferences,active:false,version:current.version});
  assert.deepEqual((await career('firm','dashboard')).introductions,[]);
  current=(await career('adult','dashboard')).settings;
  await career('adult','preferences',{...preferences,version:current.version});await denied(contact());
  current=(await career('adult','dashboard')).settings;
  await career('adult','block',{companyId:company,version:current.version});
  assert(!(await career('adult','dashboard')).offers.some(row=>row.offer.companyId===company));
  await denied(career('adult','interest',{offerId,consent:true,skills:[]}));
});

test('an adult student chooses which course evidence can inform a career comparison',async()=>{
  const actor=id('peer'),skill=demoOpportunities[0].requiredSkills[0];
  await db.doc('careerTestActors/'+actor).set({role:'candidate',adult:true,synthetic:true});
  await db.doc('users/'+actor+'/caseWallet/lesson').set({title:'Školní nácvik',subject:'Praktická výuka',criteria:'Zadaný výkon',issuer:'Modelový vyučující',issuedAt:1,source:'Simulace',
    proofs:[{skillId:skill,status:'current',verifiedByIssuer:true,basis:'simulated',performance:'simulated',issuerId:school,evidenceId:'lesson',criteriaId:'rubric',issuedAt:'2026-01-10'}]});
  const data={version:0,prefs:{skills:[]},identity:{},frequency:'manual',active:true,activateConsent:true};
  await career('peer','preferences',data);
  const basis=async()=>((await career('peer','dashboard')).offers.find(x=>x.offer.id===offerId)).comparison.skills.find(x=>x.id===skill).basis;
  assert.equal(await basis(),'unknown');
  await career('peer','preferences',{...data,version:1,evidenceIds:['lesson']});assert.equal(await basis(),'simulated');
  assert.equal((await career('firm','dashboard')).introductions.length,0);
  await career('peer','preferences',{...data,version:2,evidenceIds:[]});assert.equal(await basis(),'unknown');
});

test('an invited independent model adult enrols once and has no access to a school, peers or companies',async()=>{
  const uid='guest-'+run,invite='invitation-'+run,ref='careerPilotInvites/'+invite;
  await db.doc(ref).set({synthetic:true,remaining:1});
  const request=(who,action,fields)=>runStudioCommand({auth:{uid:who,token:{role:''}},data:{action,...fields}},db,'talent');
  const data={invite,synthetic:true,adult:true};
  await denied(request(uid,'enroll',{...data,adult:false}));await denied(request(uid,'dashboard',{}));
  await request(uid,'enroll',data);await request(uid,'enroll',data);
  assert.equal((await db.doc(ref).get()).get('remaining'),0);
  assert.equal((await request(uid,'dashboard',{})).role,'candidate');
  await denied(request(uid+'other','enroll',data));await denied(schoolCall('teacher','licence',{scope:'employer'}));
  await denied(runStudioCommand({auth:{uid,token:{}},data:{action:'classes',school}},db,'case'));
});

test('a sandbox licence is tenant-specific and repeats of the same accepted quote produce one model receipt',async()=>{
  await db.doc('pilotLicenceScopes/institution_'+school).set({synthetic:true,currency:'CZK',version:0});
  const info={scope:'institution'};
  await denied(schoolCall('teacher','licence',info));await denied(schoolCall('student','licence',info));
  assert.equal((await schoolCall('director','licence',info)).version,0);
  const request={...info,plan:'university',seats:12,seatPrice:25,basePrice:110,requestId:randomUUID(),version:0,testConfirmation:true};
  await assert.rejects(schoolCall('director','licenceIssue',{...request,testConfirmation:false}));
  let receipt=await schoolCall('director','licenceIssue',request);assert.equal(receipt.receipt.total,410);
  assert.equal((await schoolCall('director','licenceIssue',request)).receipt.id,receipt.receipt.id);
  await assert.rejects(schoolCall('director','licenceIssue',{...request,seats:15}));
  assert.equal((await schoolCall('director','licence',info)).receipts.length,1);
  await denied(raw('student','pilotLicenceScopes/institution_'+school+'/receipts/'+request.requestId));
  await denied(schoolCall('director','licence',{scope:'employer'}));
  await denied(schoolCall('firm','licence',{scope:'employer'}));
});

test('authorized optional generation validates source and budget and returns a cached result without calling a live provider',async()=>{
  const teacher=id('teacher'),idSet='ai-'+run;
  await schoolCall('teacher','writeSet',{setId:idSet,version:0,set:fixture});
  await db.doc('studioAgentGrants/'+teacher).set({enabled:true});
  const excerpt='Záznam uvádí dvě skupiny a rozdílné podmínky.',payload={requestId:randomUUID(),setId:idSet,version:1,excerpt,sourceTitle:'Školní podklad',consent:true};
  let calls=0;
  const sample=async()=>{calls++;return JSON.stringify({title:'Podmínky',story:'Skupiny řeší problém.',quote:'dvě skupiny',questions:['Kdo?','Proč?','Jak?']});};
  const generate=(who,data,enabled)=>generateCaseRequest({auth:token(who),data},db,enabled,sample);
  await assert.rejects(generate('teacher',payload,false));await denied(generate('student',payload,true));
  await assert.rejects(generate('teacher',{...payload,consent:false},true));
  const result=await generate('teacher',payload,true);assert.match(result.sources[0],/dvě skupiny/);assert.deepEqual(await generate('teacher',payload,true),result);assert.equal(calls,1);
  await assert.rejects(generate('teacher',{...payload,requestId:randomUUID(),excerpt:'Jiný podklad.'},true));
});
