// The school evaluates the argument. These checks cover record structure, not subject accuracy.
export const auditStageOptions = [
  ['A','Pochopení problému'], ['B','Práce s AI'], ['C','Rozbor tvrzení'],
  ['D','Odborné důkazy'], ['E','Rozhodnutí a obhajoba'], ['F','Reflexe a přenos'],
];

export const auditPolicyOptions = [
  ['allowed','AI je povolena'], ['stages','AI pouze ve vybraných etapách'],
  ['assistant','AI jako pomocník'], ['audit','Povinný audit odpovědi AI'],
  ['after-own','AI až po vlastním návrhu'], ['none','Samostatná práce bez AI'],
];

export const verdictOptions = [
  ['supported','Správné'], ['partial','Částečně správné'],
  ['wrong','Nesprávné'], ['uncertain','Nelze spolehlivě rozhodnout'],
];

export const claimKindOptions = [
  ['fact','Ověřitelné tvrzení'], ['assumption','Předpoklad'], ['opinion','Názor nebo interpretace'],
];

export const evidenceOptions = [
  ['source','Odborný zdroj'], ['law','Právní předpis'], ['publication','Vědecká publikace'],
  ['history','Historický pramen'], ['calculation','Vlastní výpočet nebo důkaz'],
  ['experiment','Měření nebo experiment'], ['practice','Doklad praktického výkonu'],
  ['search','Záznam hledání při nedostatku důkazů'],
];

export const maxModels = 3;
export const maxClaims = 8;
export const maxEvidence = 4;
export const auditCaseKey = index => 'c' + index;
export const hasText = value => typeof value === 'string' && value.trim().length > 0;
const validOption = (options,value) => options.some(([id]) => id === value);
const array = value => Array.isArray(value) ? value : [];
const owns = (object,key) => object != null && typeof object === 'object' && Object.hasOwn(object,key);

export function auditPolicy(configuration = {}) {
  const selected = configuration.aiPolicy ?? configuration.policy ?? 'allowed';
  return validOption(auditPolicyOptions,selected) ? selected : 'none';
}

export function needsInitial(configuration = {}, item = {}) {
  return auditPolicy(configuration) === 'after-own' || configuration.requireInitial === true ||
    item.hasChange === true || hasText(item.change) || hasText(item.transfer);
}

export function activeStages(configuration = {}, item = {}) {
  const selection = new Set(array(configuration.stages ?? auditStageOptions.map(([id]) => id)));
  if (needsInitial(configuration,item)) selection.add('A');
  if (auditPolicy(configuration) === 'none') selection.delete('B');
  if (auditPolicy(configuration) === 'audit') for (const id of ['B','C','D','E']) selection.add(id);
  const stages = auditStageOptions.filter(([id]) => selection.has(id));
  return stages.length ? stages : auditStageOptions.filter(([id]) => id==='E');
}

export function aiAllowedIn(configuration = {}, stage) {
  const policy = auditPolicy(configuration);
  if (policy === 'none') return false;
  return policy === 'stages' ? array(configuration.aiStages).includes(stage) : stage === 'B';
}

export function readFrozen(frozen,caseKey) {
  return {
    initial:owns(frozen?.initial,caseKey) ? frozen.initial[caseKey] : undefined,
    models:owns(frozen?.models,caseKey) ? frozen.models[caseKey] : undefined,
  };
}

export function safeSourceUrl(text) {
  if (!hasText(text)) return null;
  try {
    const url = new URL(text.trim());
    return ['https:','http:'].includes(url.protocol) && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}

function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value+'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0,10) === value;
}

export function validateAuditCheckpoint(kind, value) {
  if (kind === 'initial') return hasText(value) && value.length <= 4000 ? [] : ['Zapište vlastní prvotní návrh v rozsahu do 4 000 znaků.'];
  if (kind !== 'models') return ['Tento druh záznamu nelze potvrdit.'];
  if (!Array.isArray(value) || !value.length || value.length > maxModels) return ['Vyberte jednu až tři skutečné odpovědi.'];
  const issues = [];
  value.forEach((entry,index) => {
    const model = entry || {};
    const ref = 'Odpověď '+(index+1);
    if (!hasText(model.tool) || model.tool.length > 200) issues.push(ref+' vyžaduje název použitého nástroje.');
    if (!validDate(model.date)) issues.push(ref+' vyžaduje platné datum získání odpovědi.');
    if (!hasText(model.prompt) || model.prompt.length > 4000) issues.push(ref+' vyžaduje skutečně zadaný dotaz do 4 000 znaků.');
    if (!hasText(model.text) || model.text.length > 16000) issues.push(ref+' vyžaduje původní odpověď do 16 000 znaků.');
    if (model.model != null && (typeof model.model !== 'string' || model.model.length > 160)) issues.push(ref+' má neplatný název modelu.');
  });
  return issues;
}

export function evidenceCheck(record = {}) {
  const issues = [];
  const type = record.type || 'source';
  if (!validOption(evidenceOptions,type)) issues.push('Vyberte druh důkazu.');
  if (!hasText(record.title)) issues.push('Uveďte identifikaci zdroje, práce nebo měření.');
  if (!hasText(record.locator)) issues.push('Doplňte přesné místo ve zdroji nebo identifikátor pozorování.');
  if (!hasText(record.excerpt)) issues.push('Zaznamenejte konkrétní pasáž, údaj nebo výsledek.');
  if (!hasText(record.meaning)) issues.push('Vysvětlete vztah tohoto podkladu k tvrzení.');
  if (!validDate(record.checkedAt)) issues.push('Uveďte skutečné datum kontroly.');
  if (hasText(record.url) && !safeSourceUrl(record.url)) issues.push('Odkaz musí mít úplnou adresu HTTP nebo HTTPS.');
  if (type === 'law') {
    if (!safeSourceUrl(record.url)) issues.push('Připojte přesnou adresu použitého znění předpisu.');
    if (!validDate(record.asOf)) issues.push('Uveďte rozhodné datum případu.');
    if (!validDate(record.effectiveFrom)) issues.push('Uveďte počátek účinnosti použitého znění.');
  }
  if (type === 'publication') {
    if (!hasText(record.author) || !hasText(record.published)) issues.push('Uveďte autora nebo organizaci a rok vydání publikace.');
    if (hasText(record.doi) && !/^(?:https?:\/\/doi\.org\/)?10\.\d{4,9}\/\S+$/i.test(record.doi.trim())) issues.push('Zkontrolujte zápis DOI.');
  }
  if (['publication','experiment','calculation','practice'].includes(type) && !hasText(record.method)) issues.push('Popište postup, metodu nebo jednotlivé kroky.');
  if (['experiment','calculation'].includes(type) && !hasText(record.units)) issues.push('Doplňte jednotky nebo zdůvodněte bezrozměrný výsledek.');
  const warnings = [];
  if (type === 'law' && validDate(record.asOf) && validDate(record.effectiveFrom) && record.effectiveFrom > record.asOf) {
    warnings.push('Zadaná účinnost začíná po rozhodném datu. Ověřte použití tohoto znění na případ.');
  }
  return {issues,warnings};
}

export function publicSamples(item = {}) {
  return array(item.samples).filter(sample => sample && hasText(sample.text) && ['training','source'].includes(sample.kind));
}

export function validateAuditDraft(draft, configuration = {}, cases = [], frozen = {}) {
  const allIssues = [];
  if (!Array.isArray(cases) || !cases.length) return ['K této práci chybí přiřazená karta.'];
  const policy = auditPolicy(configuration);
  for (const [index,item] of array(cases).entries()) {
    const key = auditCaseKey(index);
    const answer = draft?.answers?.[key] || {};
    const checkpoint = readFrozen(frozen,key);
    const stages = new Set(activeStages(configuration,item).map(([id]) => id));
    const claims = array(answer.claims);
    const models = array(checkpoint.models);
    const samples = publicSamples(item);
    const prefix = 'Případ '+(index+1)+' · ';
    const issue = text => allIssues.push(prefix+text);
    if (stages.has('A')) {
      if (!hasText(answer.facts)) issue('Zapište podstatné informace případu.');
      if (needsInitial(configuration,item) && validateAuditCheckpoint('initial',checkpoint.initial).length) issue('Potvrďte prvotní návrh.');
    }
    const modelStages = [...stages].some(stage=>aiAllowedIn(configuration,stage));
    if (!modelStages && (array(answer.models).length || models.length)) issue('Pravidla této karty nepovolují vkládání vlastních odpovědí AI.');
    if (policy !== 'none') {
      if (array(answer.models).length && !models.length) issue('Potvrďte původní vložené odpovědi.');
      if (models.length) validateAuditCheckpoint('models',models).forEach(issue);
      if (policy === 'audit' && !models.length && !samples.some(s=>s.kind==='source')) issue('Povinný audit vyžaduje původní odpověď AI. Vložte a potvrďte skutečný výstup.');
      if (stages.has('B') && (models.length+samples.length > 1) && !hasText(answer.comparison)) issue('Porovnejte alespoň jeden konkrétní rozdíl mezi odpověďmi.');
    }
    if ((stages.has('C') || stages.has('D')) && (!claims.length || claims.length > maxClaims)) issue('Vyberte jedno až osm konkrétních tvrzení.');
    if (stages.has('C') || stages.has('D')) claims.forEach((value,i) => {
      const claim = value || {};
      const note = 'Tvrzení '+(i+1)+'. ';
      if (!hasText(claim.text)) issue(note+'Zapište přesné znění.');
      if (claim.origin && claim.origin !== 'case') {
        const origins = new Set([...samples.map((_s,j)=>'sample-'+j),...models.map((_m,j)=>'model-'+j)]);
        if (!origins.has(claim.origin)) issue(note+'Uveďte dostupný původní text tvrzení.');
      }
      if (stages.has('C')) {
        if (!validOption(claimKindOptions,claim.kind)) issue(note+'Určete druh tvrzení.');
        if (!validOption(verdictOptions,claim.verdict) || !hasText(claim.reason)) issue(note+'Vyberte závěr a zdůvodněte jej.');
      }
      if (stages.has('D')) {
        const evidence = array(claim.evidence);
        if (!evidence.length || evidence.length > maxEvidence) issue(note+'Připojte jeden až čtyři důkazní záznamy.');
        evidence.forEach((record,j) => evidenceCheck(record || {}).issues.forEach(message =>
          issue(note+'Podklad '+(j+1)+'. '+message)));
      }
    });
    if (stages.has('E')) {
      if (!hasText(answer.decision) || !hasText(answer.defense)) issue('Uveďte vlastní rozhodnutí a jeho obhajobu.');
    }
    if (item.xr || configuration.xr) {
      const saved = frozen?.xr?.[key];
      const result = saved?.result || saved;
      if (!['scene','configuration','checks','reflection','nextStep'].every(k => hasText(result?.[k]))) issue('Uložte výsledek přiřazené prostorové simulace.');
    }
    const questions = array(item.questions);
    if (questions.some((_question,i) => !hasText(answer.questionAnswers?.[i]))) issue('Odpovězte na všechny otázky této kazuistiky.');
    if (stages.has('F') && (!hasText(answer.reflection) || !hasText(answer.transfer))) issue('Doplňte reflexi i postup pro další situaci.');
  }
  return allIssues;
}
