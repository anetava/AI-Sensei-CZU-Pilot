import assert from 'node:assert/strict';
import test from 'node:test';
import { careerCatalog, careerSkillId, compareOpportunity, demoOpportunities, employerPreview,
  normalizeOffer, normalizePreferences, relatedQualifications, reviewOfferWording, skillUris } from '../public/js/career/domain.mjs';

const at = '2026-12-12';
const offer = {id:'test',title:'Modelové pracoviště',type:'internship',sector:'hospitality',region:'prague',mode:'onsite',
  pay:{amount:200,currency:'CZK',unit:'hour'},accommodation:'yes',requiredSkills:['reservations'],preferredSkills:['complaints']};
const byKey = (result,key) => result.criteria.find(row => row.key === key);
const proof = (changes={}) => ({skillId:'reservations',basis:'course',issuerId:'test-issuer',
  evidenceId:'internal-evidence',criteriaId:'rubric-3',status:'current',issuedAt:'2026-11-28',verifiedByIssuer:true,...changes});

test('catalogue normalisation accepts verified ESCO identifiers and only the selected typed data', () => {
  for (const [id,uri] of Object.entries(skillUris)) {
    assert(Object.hasOwn(careerCatalog.skills,id));
    assert.equal(careerSkillId(uri),id);
    assert.equal(careerSkillId(uri.replace('http:','https:')),id);
  }
  assert.equal(careerSkillId('https://example.invalid/unknown'),null);
  const input = {skills:['reservations',skillUris.reservations],name:'Soukromá osoba',birthDate:'2008-07-14',
    preferences:'Vlastní soukromá poznámka',verifiedByIssuer:true,privatePortfolio:'Soukromá reflexe'};
  const normal = normalizePreferences(input);
  assert.deepEqual(normal.skills,['reservations']);
  assert.deepEqual(normal,normalizePreferences(normal));
  for (const key of ['name','birthDate','preferences','verifiedByIssuer','privatePortfolio']) assert(!(key in normal));
  assert.throws(() => normalizePreferences({regions:['constructor']}));
  assert.throws(() => normalizePreferences({skills:[{id:'reservations',verifiedByIssuer:true}]}));
  assert.throws(() => normalizePreferences({availableFrom:'2026-02-31'}));
  assert.throws(() => normalizeOffer({pay:{amount:Infinity,currency:'CZK',unit:'hour'}}));
  assert.equal(relatedQualifications.orders.code,'65-008-H');
});

test('the two sides keep missing data, unmet conditions and flexible preferences distinct', () => {
  const result = compareOpportunity({types:['internship'],sectors:['gastronomy'],regions:['austria'],modes:[],
    minimumPay:{amount:210,currency:'CZK',unit:'hour'},strict:['regions','pay','modes'],accommodation:'needed',
    availableFrom:'2026-12-15'}, {...offer,startsOn:'2026-12-15'});
  assert.equal(byKey(result,'types').status,'match');
  assert.equal(byKey(result,'sectors').status,'flexible');
  assert.equal(byKey(result,'regions').status,'unmet');
  assert.equal(byKey(result,'modes').status,'unknown');
  assert.equal(byKey(result,'pay').status,'unmet');
  assert.equal(byKey(result,'accommodation').status,'match');
  assert.equal(byKey(result,'start').status,'match');
  assert.equal('score' in result,false);
  assert.equal('rejected' in result,false);
  assert.equal(result.skills.length,2);
  assert.equal(result.skills[0].basis,'unknown');
  assert(result.nextSteps.some(action => action.includes('doklad')));
  const alternative = compareOpportunity({regions:['other-cz'],minimumPay:{amount:0,currency:'EUR',unit:'month'}},
    {...offer,region:'other-cz',accommodation:'unknown'});
  assert.equal(byKey(alternative,'pay').status,'unknown');
  assert.equal(byKey(alternative,'regions').status,'unknown');
  assert.equal(byKey(alternative,'accommodation').status,'unspecified');
  assert.equal(byKey(compareOpportunity({accommodation:'needed'},{...offer,accommodation:'no'}),'accommodation').status,'unmet');
  assert.equal(byKey(compareOpportunity({accommodation:'preferred'},{...offer,accommodation:'no'}),'accommodation').status,'flexible');
  assert.equal(byKey(compareOpportunity({strict:['start'],availableFrom:'2027-01-02'},{...offer,startsOn:'2027-01-01'}),'start').status,'unmet');
});

test('issuer evidence has scope, a validity interval and present criteria; simulations and courses keep their meaning', () => {
  const pref = {skills:['reservations'],proofs:[proof({basis:'verified'})]};
  const basis = (proofs) => compareOpportunity(pref,offer,proofs,at).skills[0].basis;
  assert.equal(basis([]),'declared');
  for (const invalid of [
    {issuedAt:'2027-01-01'},{expiresAt:'2026-12-11'},{expiresAt:'2026-02-30'},
    {verifiedByIssuer:false},{status:'revoked'},{criteriaId:''},{evidenceId:''},
    {basis:'demonstrated'},{skillId:'spoof'},{skillId:'spreadsheets'},
  ]) assert.equal(basis([proof(invalid)]),'declared');
  assert.equal(basis([proof({skillId:skillUris.reservations,expiresAt:at})]),'course');
  assert.equal(basis([proof({basis:'demonstrated',performance:'simulated'})]),'simulated');
  assert.equal(basis([proof({basis:'verified',performance:'simulated'})]),'simulated');
  assert.equal(basis([proof(),proof({basis:'demonstrated',performance:'real'})]),'demonstrated');
  assert.equal(basis([proof({basis:'verified'}),proof()]),'verified');
});

test('employer preview requires selected job-relevant skills and drops raw identity and all free text', () => {
  const result = compareOpportunity({skills:['orders','feedback','reservations']},{...offer,
    requiredSkills:['reservations','orders','research-data','spreadsheets'],preferredSkills:['orders']});
  assert.equal(result.skills.length,4);
  assert.equal(result.skills.filter(row => row.id==='orders').length,1);
  assert.deepEqual(employerPreview(result),{skills:[]});
  assert.deepEqual(employerPreview(result,['feedback']),{skills:[]});
  const injected = {...result,identity:{name:'Never expose'},criteria:[{detail:'Never expose'}],
    skills:result.skills.map(row => ({...row,label:'Never expose',detail:'Never expose',school:'Never expose'}))};
  const summary = employerPreview(injected,['orders','research-data','spreadsheets',skillUris.reservations]);
  assert.equal(summary.skills.length,3);
  assert(!JSON.stringify(summary).includes('Never expose'));
  assert(summary.skills.every(row => Object.keys(row).sort().join() === 'basis,basisLabel,id,label'));
  assert.deepEqual(employerPreview({skills:[{id:'orders',basis:['declared']},{id:'constructor',basis:'verified'}]},['orders']),{skills:[]});
});

test('synthetic opportunities cover school, university and work; offer labels do not influence a comparison', () => {
  assert.equal(new Set(demoOpportunities.map(row => row.id)).size,demoOpportunities.length);
  assert(new Set(demoOpportunities.map(row => row.type)).size >= 3);
  for (const row of demoOpportunities) assert.deepEqual(normalizeOffer(normalizeOffer(row)),normalizeOffer(row));
  assert.deepEqual(compareOpportunity({},offer,[],at),compareOpportunity({nationality:'sk'},{...offer,title:'Hledáme pouze ženy'},[],at));
  assert.equal(reviewOfferWording('Práce v češtině s hosty hotelu.').length,0);
  assert.equal(reviewOfferWording('Pro tento seminář používáme pouze český jazyk.').length,0);
  assert.equal(reviewOfferWording('Na tuto pozici hledáme pouze Češky.').length,1);
  assert(reviewOfferWording('Pouze ženy bez dětí, věk do 30 let.').length >= 2);
});
