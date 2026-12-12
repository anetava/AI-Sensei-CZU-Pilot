import assert from 'node:assert/strict';
import test from 'node:test';
import {
  activeStages, aiAllowedIn, auditPolicy, evidenceCheck, needsInitial, publicSamples,
  readFrozen, safeSourceUrl, validateAuditCheckpoint, validateAuditDraft,
} from '../public/js/case-studio/audit-model.mjs';

const oneCase = {title:'Výpočet pro seminář',questions:['Který údaj potřebujete ověřit?']};
const model = {tool:'Nástroj použitý ve výuce',model:'',date:'2026-02-28',prompt:'Popište svůj postup.',text:'Pro dvě skupiny vždy stačí dvojnásobek pomůcek.'};
const initial = 'Nejprve porovnám počet společných sad a počet účastníků.';
const evidence = {type:'calculation',title:'Vlastní přepočet',locator:'Rozpis pomůcek, řádek 2',checkedAt:'2026-02-28',
  method:'Rozliším pevnou zásobu a proměnnou část.',units:'kusy',excerpt:'4 společné sady plus 7 kusů.',
  meaning:'Společné sady se ve druhé skupině znovu využijí.'};
const answer = {facts:'Seminář má dvě skupiny.',questionAnswers:['Počet pomůcek pro obě skupiny.'],
  claims:[{text:'Množství se vždy zdvojnásobí.',kind:'assumption',verdict:'partial',reason:'Platí jen pro část zásoby.',evidence:[evidence]}],
  models:[model],decision:'Zůstanu u čtyř společných sad.',defense:'Při opakovaném využití se tato část nesčítá.',
  reflection:'Zkontroloval/a jsem, co se skutečně mění.',transfer:'U více směn nejprve porovnám termíny.'};

test('before-own and transfer gates use the independent first response and do not accept mutable copies', () => {
  const config = {policy:'after-own'};
  const draft = {answers:{c0:{...answer,initial}}};
  assert.ok(needsInitial(config,oneCase));
  assert.ok(needsInitial({policy:'allowed'},{hasChange:true}));
  assert.ok(needsInitial({policy:'none'},{change:'Druhá skupina přijde zároveň.'}));
  assert.equal(validateAuditDraft(draft,config,[oneCase],{}).length,2);
  assert.deepEqual(validateAuditDraft(draft,config,[oneCase],{initial:{c0:initial},models:{c0:[model]}}),[]);
  assert.deepEqual(readFrozen({initial:Object.create({c0:initial})},'c0'),{initial:undefined,models:undefined});
});

test('six pedagogical modes, assigned stages and blind supplied originals remain distinguishable', () => {
  for (const id of ['allowed','stages','assistant','audit','after-own','none']) assert.equal(auditPolicy({policy:id}),id);
  assert.equal(auditPolicy({policy:'unknown'}),'none');
  assert.equal(aiAllowedIn({policy:'none'},'B'),false);
  assert.equal(aiAllowedIn({policy:'stages',aiStages:['D']},'B'),false);
  assert.equal(aiAllowedIn({policy:'stages',aiStages:['D']},'D'),true);
  assert.deepEqual(activeStages({policy:'none',stages:['B','E']}),[['E','Rozhodnutí a obhajoba']]);
  assert.equal(activeStages({stages:['invalid']})[0][0],'E');
  assert.deepEqual(publicSamples({samples:[{kind:'training',text:'Didaktický výrok'},{kind:'unknown',text:'Neurčený text'}]}),[{kind:'training',text:'Didaktický výrok'}]);
  const onlySchool = {answers:{c0:{...answer,models:[]}}};
  assert.match(validateAuditDraft(onlySchool,{policy:'audit'},[{...oneCase,samples:[{kind:'training',text:'Výukový výrok.'}]}],{})[0],/skutečný výstup/);
  assert.deepEqual(validateAuditDraft(onlySchool,{policy:'allowed'},[{...oneCase,samples:[{kind:'training',text:'Výukový výrok.'}]}],{}),[]);
  const multiple = {...oneCase,samples:[{kind:'source',text:'Uchovaný výstup.'},{kind:'training',text:'Výukový výrok.'}]};
  assert.match(validateAuditDraft(onlySchool,{policy:'audit'},[multiple],{})[0],/Porovnejte/);
});

test('provenance validation accepts only explicit responses with real calendar dates and bounds', () => {
  assert.deepEqual(validateAuditCheckpoint('models',[model]),[]);
  for (const date of ['2026-02-29','2026-13-01','February 2026','']) {
    assert.ok(validateAuditCheckpoint('models',[{...model,date}]).length);
  }
  assert.deepEqual(validateAuditCheckpoint('models',[{...model,date:'2024-02-29'}]),[]);
  assert.ok(validateAuditCheckpoint('models',[{text:'Chybí původ.'}]).length);
  assert.ok(validateAuditCheckpoint('models',Array(4).fill(model)).length);
  assert.ok(validateAuditCheckpoint('initial','   ').length);
  assert.ok(validateAuditCheckpoint('initial','x'.repeat(4001)).length);
  assert.ok(validateAuditCheckpoint('models',[{...model,text:'x'.repeat(16001)}]).length);
});

test('evidence completeness, checkable dates and human subject judgment remain distinct', () => {
  const law = {...evidence,type:'law',url:'https://e-sbirka.gov.cz/sb/2006/262',asOf:'2026-03-01',effectiveFrom:'2026-04-01'};
  const check=evidenceCheck(law);
  assert.deepEqual(check.issues,[]);
  assert.match(check.warnings[0],/po rozhodném datu/);
  assert.deepEqual(Object.keys(check).sort(),['issues','warnings']);
  assert.ok(evidenceCheck({...law,asOf:undefined}).issues.length);
  assert.ok(evidenceCheck({...evidence,units:''}).issues.length);
  assert.ok(evidenceCheck({type:'source',url:'https://example.org'}).issues.length >= 4);
  const paper={...evidence,type:'publication',author:'Výzkumný tým',published:'2025',doi:'10.1234/abc.1'};
  assert.deepEqual(evidenceCheck(paper).issues,[]);
  assert.ok(evidenceCheck({...paper,doi:'doi vymyšlené'}).issues.length);
  assert.equal(safeSourceUrl('javascript:alert(1)'),null);
  assert.equal(safeSourceUrl('https://student:secret@example.test/x'),null);
  assert.equal(safeSourceUrl('https://example.test/x'),'https://example.test/x');
});

test('all assigned cases count, unanswered subquestions and unrelated checkpoints cannot complete a card', () => {
  const card=[oneCase,{title:'Případ druhé skupiny',questions:['První otázka','Druhá otázka']}];
  const config={policy:'none',stages:['E']};
  const solo = {...answer,models:[]};
  let issues=validateAuditDraft({answers:{c0:solo,c1:{...solo,questionAnswers:['Jen první odpověď']}}},config,card,{});
  assert.equal(issues.length,1);
  assert.match(issues[0],/Případ 2.*otázky/);
  issues=validateAuditDraft({answers:{c0:answer}},{policy:'after-own'},[oneCase],{initial:{c1:initial},models:{c1:[model]}});
  assert.ok(issues.some(s=>s.includes('prvotní')));
  const xr={scene:'hotel',configuration:'Dvě trasy',checks:'Byly průchozí',reflection:'Vyzkoušel/a jsem změnu.',nextStep:'Změním polohu dalšího objektu.'};
  const scenario=[{...oneCase,xr:{environment:'hotel'}}];
  assert.match(validateAuditDraft({answers:{c0:{...solo,xrResult:xr}}},config,scenario,{})[0],/simulace/);
  assert.deepEqual(validateAuditDraft({answers:{c0:solo}},config,scenario,{xr:{c0:{result:xr}}}),[]);
  assert.match(validateAuditDraft({answers:{c0:answer}},config,[oneCase],{})[0],/nepovolují/);
});

test('a claim cannot cite a model response or teaching excerpt outside the assignment', () => {
  const withOrigin = index => ({...answer,claims:answer.claims.map(claim=>({...claim,origin:'model-'+index}))});
  const records = {initial:{c0:initial},models:{c0:[model]}};
  assert.deepEqual(validateAuditDraft({answers:{c0:withOrigin(0)}},{policy:'after-own'},[oneCase],records),[]);
  assert.match(validateAuditDraft({answers:{c0:withOrigin(2)}},{policy:'after-own'},[oneCase],records)[0],/dostupný původní text/);
});
