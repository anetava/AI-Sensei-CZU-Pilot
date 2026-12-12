// This catalogue describes jobs. The comparison never takes identity or school records as input.
export const careerCatalog = Object.freeze({
  types: Object.freeze({internship:'Stáž',placement:'Odborná praxe',trainee:'Trainee program',graduate:'Absolventská pozice','part-time':'Brigáda',project:'Odborný projekt',mentoring:'Mentoring',thesis:'Závěrečná práce',reskilling:'Rekvalifikace',job:'Zaměstnání'}),
  sectors: Object.freeze({hospitality:'Hotelnictví',gastronomy:'Gastronomie',research:'Výzkum',education:'Vzdělávání',business:'Podnikové služby',technology:'Technologie'}),
  regions: Object.freeze({prague:'Praha','central-bohemia':'Středočeský kraj','south-moravia':'Jihomoravský kraj','other-cz':'Jiné místo v ČR',austria:'Rakousko',slovakia:'Slovensko'}),
  modes: Object.freeze({onsite:'Na pracovišti',hybrid:'Kombinovaně',remote:'Na dálku'}),
  skills: Object.freeze({reservations:'Zpracování rezervací',complaints:'Vyřizování stížností zákazníků',orders:'Přijetí objednávky pokrmů a nápojů',spreadsheets:'Práce s tabulkovým procesorem',collaboration:'Digitální spolupráce','research-data':'Správa výzkumných dat','research-reports':'Příprava vědeckých zpráv',feedback:'Poskytování konstruktivní zpětné vazby'}),
});

const skillConceptIds = Object.freeze({
  reservations:'936a42f0-a586-4595-9e47-ca93210761fd',
  complaints:'28d715e3-3e5b-4fb6-8dd2-4be4919c8587',
  orders:'704bed2c-737a-4585-b840-1d28bbcab9b4',
  spreadsheets:'1973c966-f236-40c9-b2d4-5d71a89019be',
  collaboration:'2b34a99f-9813-4c91-9509-b6b9b8c3132e',
  'research-data':'08b04e53-ed25-41a2-9f90-0b9cd939ba3d',
  'research-reports':'99fc129e-360c-4174-9553-5c666a64a395',
  feedback:'b9bb1f03-15e2-4079-943e-7e483b21725b',
});
export const escoVersion = '1.2.1';
export const skillUris = Object.freeze(Object.fromEntries(
  Object.entries(skillConceptIds).map(([skill,uuid]) => [skill,'http://data.europa.eu/esco/skill/'+uuid])
));
const skillByUri = new Map(Object.entries(skillUris).map(([skill,uri]) => [uri,skill]));
export function careerSkillId(value) {
  if (typeof value !== 'string') return null;
  if (Object.hasOwn(careerCatalog.skills,value)) return value;
  return skillByUri.get(value.replace(/^https:\/\/data\.europa\.eu\//,'http://data.europa.eu/')) || null;
}

// Links to the Czech expert assessment standards. A related standard does not award a qualification.
export const relatedQualifications = Object.freeze({
  reservations:{code:'65-033-M',name:'Recepční v hotelovém provozu',url:'https://www.narodnikvalifikace.cz/kvalifikace-673'},
  complaints:{code:'65-033-M',name:'Recepční v hotelovém provozu',url:'https://www.narodnikvalifikace.cz/kvalifikace-673'},
  orders:{code:'65-008-H',name:'Číšník/servírka',url:'https://www.narodnikvalifikace.cz/kvalifikace-14'},
});

const dimensions = [
  ['types','type','Druh příležitosti'], ['sectors','sector','Obor'],
  ['regions','region','Oblast pracoviště'], ['modes','mode','Způsob práce'],
];
const strictOptions = Object.freeze({types:true,sectors:true,regions:true,modes:true,pay:true,start:true});
const basisLabels = Object.freeze({
  declared:'Vlastní vyjádření', course:'Absolvované vzdělávání', simulated:'Doložený nácvik v simulaci',
  demonstrated:'Doložený praktický výkon', verified:'Dovednost potvrzená vydavatelem', unknown:'Bez sdíleného dokladu',
});
const basisDetails = {
  declared:'Dovednost uvádíte sami. Potvrzení další osobou není k porovnání připojeno.',
  course:'Oprávněný vydavatel potvrdil absolvování vzdělávání. Praktický výkon tím zatím doložený není.',
  simulated:'Záznam je z výukové simulace. Pro práci na skutečném pracovišti lze domluvit další ověření.',
  demonstrated:'Oprávněný hodnotitel zaznamenal konkrétní výkon podle kritérií.',
  verified:'Oprávněný vydavatel potvrdil tuto dovednost podle uvedených kritérií.',
  unknown:'Pro tuto položku nemáme podklad. Vaši skutečnou dovednost z toho nelze určit.',
};

function enumValue(value,choices,label) {
  if (value == null || value === '') return null;
  if (typeof value !== 'string' || !Object.hasOwn(choices,value)) throw Error('Neplatná hodnota pro ' + label + '.');
  return value;
}
function selection(value, choices, label) {
  if (value == null) return [];
  if (!Array.isArray(value) || value.length > 64) throw Error('Zkontrolujte výběr pro ' + label + '.');
  return [...new Set(value.map(item => {
    const id = choices === careerCatalog.skills ? careerSkillId(item) : enumValue(item,choices,label);
    if (!id) throw Error('Nepodporovaná položka pro ' + label + '.');
    return id;
  }))];
}
function money(value) {
  if (value == null) return null;
  if (!Number.isFinite(value.amount) || value.amount < 0 ||
      !['CZK','EUR'].includes(value.currency) || !['hour','month'].includes(value.unit)) {
    throw Error('Zkontrolujte nezápornou hrubou částku, měnu a období odměny.');
  }
  return {amount:value.amount,currency:value.currency,unit:value.unit};
}
export function normalizePreferences(raw = {}) {
  const values = {};
  for (const [key,,label] of dimensions) values[key] = selection(raw[key],careerCatalog[key],label);
  return {...values,strict:selection(raw.strict,strictOptions,'nezbytné podmínky'),
    skills:selection(raw.skills,careerCatalog.skills,'vlastní dovednosti'),minimumPay:money(raw.minimumPay),
    availableFrom:optionalDay(raw.availableFrom),
    accommodation:enumValue(raw.accommodation,{unspecified:true,needed:true,preferred:true},'ubytování') || 'unspecified'};
}
export function normalizeOffer(raw = {}) {
  const values = {};
  for (const [key,field,label] of dimensions) values[field] = enumValue(raw[field],careerCatalog[key],label);
  const requiredSkills = selection(raw.requiredSkills,careerCatalog.skills,'požadované dovednosti');
  const preferredSkills = selection(raw.preferredSkills,careerCatalog.skills,'vítané dovednosti')
    .filter(skill => !requiredSkills.includes(skill));
  return {id:typeof raw.id === 'string' ? raw.id.trim().slice(0,128) : '',title:typeof raw.title === 'string' ? raw.title.trim().slice(0,160) : '',
    ...values,pay:money(raw.pay),startsOn:optionalDay(raw.startsOn),
    accommodation:enumValue(raw.accommodation,{yes:true,no:true,unknown:true},'ubytování') || 'unknown',
    requiredSkills,preferredSkills};
}
const statusDetails = {
  match:'Nabídka odpovídá zadané podmínce.',
  unmet:'Nabídka se liší od Vaší nezbytné podmínky. Další postup volíte Vy.',
  flexible:'Nabídka se liší od Vaší preference, o které chcete jednat.',
  unknown:'Údaje pro spolehlivé porovnání chybějí.',
  unspecified:'Tuto podmínku jste nezadali.',
};
function criterion(key,label,required,comparison,known) {
  let status = 'unknown';
  if (!known && !required) status = 'unspecified';
  else if (comparison === true) status = 'match';
  else if (comparison === false) status = required ? 'unmet' : 'flexible';
  return {key,label,required,status,detail:statusDetails[status]};
}

const proofKinds = ['course','simulated','demonstrated','verified'];
function validDay(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const stamp = Date.parse(value + 'T00:00:00Z');
  return Number.isFinite(stamp) && new Date(stamp).toISOString().slice(0,10) === value;
}
function optionalDay(value) {
  if (value == null || value === '') return null;
  if (!validDay(value)) throw Error('Zadejte platné datum ve formátu RRRR-MM-DD.');
  return value;
}
const isId = value => typeof value === 'string' && value.trim().length > 0;
function acceptedEvidence(proofs,asOf) {
  const available = new Map();
  // proofs must have been authorised and resolved by the issuer service for this purpose.
  for (const proof of Array.isArray(proofs) ? proofs : []) {
    const id = careerSkillId(proof?.skillId);
    if (!id || proof.status !== 'current' || proof.verifiedByIssuer !== true ||
        !proofKinds.includes(proof.basis) || !isId(proof.issuerId) || !isId(proof.evidenceId) || !isId(proof.criteriaId) ||
        !validDay(proof.issuedAt) || proof.issuedAt > asOf ||
        (proof.expiresAt != null && (!validDay(proof.expiresAt) || proof.expiresAt < asOf))) continue;
    const basis = proof.performance === 'simulated' ? 'simulated' : proof.basis;
    if (basis === 'demonstrated' && !['real','observed'].includes(proof.performance)) continue;
    if (proofKinds.indexOf(basis) > proofKinds.indexOf(available.get(id))) available.set(id,basis);
  }
  return available;
}
export function compareOpportunity(rawPreferences,rawOffer,proofs = [],asOf = new Date().toISOString().slice(0,10)) {
  if (!validDay(asOf)) throw Error('Zkontrolujte datum porovnání.');
  const prefs = normalizePreferences(rawPreferences), offer = normalizeOffer(rawOffer);
  const criteria = dimensions.map(([key,field,label]) => {
    const preferences = prefs[key];
    const canCompare = preferences.length > 0 && Boolean(offer[field]);
    // The catch-all region contains multiple places and cannot establish geographic agreement.
    const unspecifiedRegion = key === 'regions' && offer[field] === 'other-cz' && preferences.includes('other-cz');
    const agrees = canCompare && !unspecifiedRegion ? preferences.includes(offer[field]) : null;
    return criterion(key,label,prefs.strict.includes(key),agrees,preferences.length > 0);
  });
  const a = prefs.minimumPay, b = offer.pay;
  const pay = a && b && a.unit === b.unit && a.currency === b.currency ? b.amount >= a.amount : null;
  const payResult = criterion('pay','Hrubá odměna',prefs.strict.includes('pay'),pay,Boolean(a));
  if (a && b && (a.unit !== b.unit || a.currency !== b.currency)) payResult.detail = 'Částky mají jinou měnu nebo období. Sjednejte srovnatelné podmínky.';
  criteria.push(payResult);
  const wantsRoom = prefs.accommodation !== 'unspecified';
  const room = wantsRoom && offer.accommodation !== 'unknown' ? offer.accommodation === 'yes' : null;
  criteria.push(criterion('accommodation','Ubytování',prefs.accommodation === 'needed',room,wantsRoom));
  const start = prefs.availableFrom && offer.startsOn ? prefs.availableFrom <= offer.startsOn : null;
  criteria.push(criterion('start','Možný nástup',prefs.strict.includes('start'),start,Boolean(prefs.availableFrom)));

  const evidence = acceptedEvidence(proofs,asOf);
  const skills = [...offer.requiredSkills,...offer.preferredSkills].map(id => {
    const basis = evidence.get(id) || (prefs.skills.includes(id) ? 'declared' : 'unknown');
    return {id,label:careerCatalog.skills[id],required:offer.requiredSkills.includes(id),basis,basisLabel:basisLabels[basis],detail:basisDetails[basis]};
  });
  const nextSteps = [];
  if (criteria.some(row => row.status === 'unmet')) nextSteps.push('Posuďte, o kterých nezbytných podmínkách má smysl s pracovištěm jednat.');
  if (criteria.some(row => row.status === 'unknown')) nextSteps.push('Doplňte chybějící údaje nebo si vyžádejte upřesnění nabídky.');
  const skill = skills.find(row => row.required && ['unknown','declared','course','simulated'].includes(row.basis));
  if (skill) nextSteps.push('Pro dovednost „' + skill.label + '“ můžete vybrat doklad nebo si domluvit praktické ověření.');
  if (!nextSteps.length) nextSteps.push('Zvažte pracovní náplň a rozhodněte se, zda chcete vyjádřit zájem.');
  return {criteria,skills,nextSteps};
}

// Only a small, explicitly approved subset of this opportunity's requirements may be disclosed.
// The backend must enforce activation, employer, block, age and live consent before sharing.
export function employerPreview(result,approvedSkillIds = []) {
  const approved = new Set((Array.isArray(approvedSkillIds) ? approvedSkillIds : []).map(careerSkillId).filter(Boolean));
  const disclosed = new Map();
  for (const row of Array.isArray(result?.skills) ? result.skills : []) {
    const id = careerSkillId(row?.id);
    if (id && approved.has(id) && typeof row.basis === 'string' && Object.hasOwn(basisLabels,row.basis) && !disclosed.has(id)) {
      disclosed.set(id,{id,label:careerCatalog.skills[id],basis:row.basis,basisLabel:basisLabels[row.basis]});
    }
    if (disclosed.size === 3) break;
  }
  return {skills:[...disclosed.values()]};
}

// These Czech wording checks prompt a human editor. Personal attributes never enter the comparison.
export function reviewOfferWording(text) {
  if (typeof text !== 'string') return [];
  const sample = text.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
  const rules = [
    [/\b(?:pouze|jen|vylucne)\s+(?:muze|zeny|muz|zena|muzi|cechy)\b/.test(sample) ||
      /(?:pouze|jen|výlučně)\s+češky(?=$|[\s,.!?])/iu.test(text.normalize('NFC')),
      'Požadavek vymezuje uchazeče pohlavím či původem. Popište činnost, kterou má člověk zvládnout.'],
    [/\b(?:vek(?:u|ova hranice)?\s*(?:do|nad|pod|od)\s*\d{1,2}|mladsi nez \d{1,2}|starsi nez \d{1,2})\b/.test(sample),
      'Číselná věková podmínka vyžaduje doložený důvod a lidské posouzení.'],
    [/\b(?:bezdetn(?:y|a|e|i)|bez deti|rodil(?:y|a) (?:cech|ceska))\b/.test(sample),
      'Prověřte požadavek na rodinné poměry nebo původ. Ke zveřejnění připravte profesně odůvodněné kritérium.'],
  ];
  return rules.filter(([applies]) => applies).map(([,message]) => message);
}

export const demoOpportunities = [
  {id:'horizont-recepce',title:'Modelová stáž na hotelové recepci',type:'internship',sector:'hospitality',region:'prague',mode:'onsite',pay:null,accommodation:'no',requiredSkills:['reservations'],preferredSkills:['complaints']},
  {id:'horizont-obsluha',title:'Modelová brigáda v obsluze hostů',type:'part-time',sector:'gastronomy',region:'central-bohemia',mode:'onsite',pay:{amount:190,currency:'CZK',unit:'hour'},accommodation:'yes',requiredSkills:['orders'],preferredSkills:['complaints']},
  {id:'horizont-projekt',title:'Seminární projekt nad otevřenými daty',type:'project',sector:'research',region:'south-moravia',mode:'hybrid',pay:null,accommodation:'unknown',requiredSkills:['research-data','spreadsheets'],preferredSkills:['research-reports']},
  {id:'horizont-trainee',title:'Modelový trainee program v provozní analytice',type:'trainee',sector:'business',region:'prague',mode:'hybrid',pay:{amount:36500,currency:'CZK',unit:'month'},accommodation:'unknown',requiredSkills:['spreadsheets'],preferredSkills:['collaboration']},
];
