export const caseKinds = [
  ['case', 'Případová karta'], ['exam', 'Zkoušková karta'], ['decision', 'Rozhodovací karta'],
  ['problem', 'Odborný problém'], ['calculation', 'Výpočtová karta'], ['argument', 'Argumentace'],
  ['project', 'Projektová výzva'], ['discussion', 'Diskusní karta'], ['competency', 'Kompetenční úloha'],
  ['audit', 'Audit odpovědi AI'], ['error', 'Rozbor správnosti tvrzení'],
];

export const teacherFields = {
  solution: 'Referenční řešení', rationale: 'Odborné zdůvodnění', alternatives: 'Další přijatelné řešení',
  errors: 'Typické chyby', rubric: 'Hodnoticí kritéria a bodování', defense: 'Doplňující otázky k obhajobě',
  sourceNote: 'Zdroje pro hodnotitele a rozhodné znění',
};

export const limits = Object.freeze({cards:20,cases:8,questions:8});
const questions = [
  'Co víte ze zadání a který údaj ještě potřebujete?',
  'Jaký důkaz podporuje váš postup? Uveďte přesné místo ve zdroji.',
  'Jak rozhodnete a jak svůj závěr obhájíte?',
  'Jaké jiné vysvětlení nebo řešení připadá v úvahu?',
  'Za jaké podmínky byste své rozhodnutí změnili?',
  'Jak si můžete výsledek ověřit nezávisle?',
  'Jaká nejistota zůstává po ověření?',
  'Jak byste postup použili v jiné situaci?',
];

const arrayOf = (length, make) => Array.from({length}, (_,i) => make(i));
function checkedCount(value, max) {
  const count = Number(value);
  if (!Number.isInteger(count) || count < 1 || count > max) throw Error('Počet musí být celé číslo od 1 do '+max+'.');
  return count;
}
export function blankCase(questionCount = 3) {
  return {title:'',story:'',questions:questions.slice(0,checkedCount(questionCount,limits.questions)),hint:'',sources:[]};
}
const blankKey = () => Object.fromEntries(Object.keys(teacherFields).map(id => [id,'']));
export function blankTeacherKey(set) {
  return {cards:(set?.cards || []).map(card => ({cases:card.cases.map(blankKey)}))};
}
export function createCaseSet({cardCount = 10, caseCount = 4, questionCount = 3, ...fields} = {}) {
  const size = checkedCount(cardCount,limits.cards), cases = checkedCount(caseCount,limits.cases);
  return {
    title:'',subject:'',topic:'',audience:'',objectives:'',competencies:'',difficulty:'Střední',duration:45,
    allowedSources:'',policy:'audit',stages:['A','B','C','D','E','F'],aiStages:['B'],blind:false,hints:true,
    format:'written',kind:'case',
    cards:arrayOf(size,index => ({title:'Karta '+(index+1),cases:arrayOf(cases,()=>blankCase(questionCount))})),
    ...fields,
  };
}
export function alignTeacherKey(set, key) {
  return {cards:set.cards.map((card,i) => ({cases:card.cases.map((_,j) => ({...blankKey(),...key?.cards?.[i]?.cases?.[j]}))}))};
}
export function resizeSet(set, key, cardCount, caseCount, questionCount) {
  const nc = checkedCount(cardCount,limits.cards), ns = checkedCount(caseCount,limits.cases), nq = checkedCount(questionCount,limits.questions);
  const cards = arrayOf(nc,ci => {
    const card = set.cards[ci] || {title:'Karta '+(ci+1),cases:[]};
    return {...card,cases:arrayOf(ns,si => {
      const row = card.cases[si] || blankCase(nq);
      if (row.questions.length === nq) return row;
      return {...row,reviewed:false,questions:arrayOf(nq,qi=>row.questions[qi] ?? questions[qi])};
    })};
  });
  const result = {...set,cards};
  return {set:result,key:key ? alignTeacherKey(result,key) : null};
}
export function reducesSet(set, cardCount, caseCount, questionCount) {
  return set.cards.length > cardCount || set.cards.slice(0,cardCount).some(card =>
    card.cases.length > caseCount || card.cases.slice(0,caseCount).some(row=>row.questions.length > questionCount));
}
export function caseVariant(set, row, source, variant = 0) {
  const topic = String(set.topic || set.subject || '').trim();
  if (!topic) throw Error('Nejdříve zadejte téma nebo předmět.');
  const variants = [
    {title:'Rozdílné závěry',story:'Dva členové týmu pracují se stejným podkladem. První doporučuje podle něj rovnou rozhodnout. Druhý chce před rozhodnutím ověřit ještě jeden údaj.',
      transfer:'Do rozhodování vstoupil nový zdroj, který podporuje opačný závěr. Určete, co u něj ověříte přednostně.'},
    {title:'Chybějící podmínka',story:'Tým má vybrat postup, přestože u podkladu není jasné, za jakých podmínek vznikl. Musíte rozlišit, co lze rozhodnout nyní a co vyžaduje doplnění.',
      transfer:'Původní podklad byl připraven pro jiné podmínky. Uveďte, které části původního řešení si ponecháte.'},
    {title:'Rozhodnutí mezi postupy',story:'Dvě skupiny navrhly odlišný postup. Jedna vychází z doloženého příkladu, druhá ze zkušenosti s podobným problémem. Máte připravit odůvodněné doporučení.',
      transfer:'Ověření jedné původní domněnky dopadlo jinak, než jste očekávali. Obhajte nebo změňte svou volbu.'},
  ];
  const index = ((variant % variants.length)+variants.length)%variants.length;
  const v=variants[index];
  const prompt = [...questions];
  if (set.kind === 'calculation') prompt.splice(0,3,'Které hodnoty a jednotky budete potřebovat?', 'Zapište výpočet a ověřte jeho jednotky.', 'Jak by změna vstupní hodnoty ovlivnila výsledek?');
  else if (['audit','error'].includes(set.kind)) prompt.splice(0,3,'Které tvrzení v odpovědi lze ověřit?', 'Jaký přesný odborný doklad podporuje nebo vyvrací toto tvrzení?', 'Jaké vlastní rozhodnutí z něj vyvodíte a s jakým omezením?');
  return {
    ...blankCase(row.questions?.length || 3),title:v.title+' · '+topic,
    story:'Pracujete na úloze z oblasti „'+topic+'“. '+v.story+(source ? '\n\nPodklad k posouzení\n'+source : ''),
    questions:prompt.slice(0,row.questions?.length || 3),change:v.transfer,variant:index,reviewed:false,
    sources:row.sources || [],
  };
}
export function sourceURL(value, origin = 'https://ante.invalid') {
  if (typeof value !== 'string' || !value.trim() || /[\u0000-\u001f\\]/.test(value)) return '';
  const src=value.trim();
  if (!/^https:\/\//i.test(src) && !/^\/(?!\/)/.test(src)) return '';
  try {
    const url=new URL(src,origin);
    return url.username || url.password ? '' : src;
  } catch { return ''; }
}
export function localPicture(media) {
  const src=typeof media==='string'?media.trim():'';
  return /^\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\.(?:webp|png|jpe?g)$/.test(src) ? src : '';
}
const present = value => typeof value === 'string' && value.trim().length > 0;
export function publicationProblems(set, key = null, privateKeys = false) {
  if (!set || !Array.isArray(set.cards) || set.cards.length === 0 || set.cards.length > limits.cards) return ['Zvolte 1 až 20 karet.'];
  const issues=[];
  if (!present(set.title)) issues.push('Doplňte název sady.');
  if (!present(set.subject)) issues.push('Doplňte předmět.');
  if (!Array.isArray(set.stages) || !set.stages.length) issues.push('Zvolte alespoň jednu etapu řešení.');
  if ((set.policy || set.aiPolicy)==='stages' && !set.aiStages?.some(stage=>set.stages?.includes(stage))) issues.push('Vyberte alespoň jednu aktivní etapu, ve které je AI povolená.');
  for (const [ci,card] of set.cards.entries()) {
    if (!present(card.title)) issues.push('Doplňte název karty '+(ci+1)+'.');
    if (!Array.isArray(card.cases) || !card.cases.length || card.cases.length>limits.cases) { issues.push('Karta '+(ci+1)+' musí mít 1 až 8 kazuistik.'); continue; }
    for (const [si,row] of card.cases.entries()) {
      const label='Karta '+(ci+1)+', případ '+(si+1)+' — ';
      const missing=[];
      if (!present(row.title)) missing.push('název');
      if (!present(row.story)) missing.push('zadání');
      if (!Array.isArray(row.questions) || !row.questions.length || row.questions.length>limits.questions || !row.questions.every(present)) missing.push('znění otázek');
      if (row.media && !localPicture(row.media)) missing.push('platná cesta ke schválené fotografii kabinetu');
      if (row.samples?.some(sample=>!present(sample?.text))) missing.push('text všech podkladových výroků');
      if (row.media && !present(row.mediaAlt)) missing.push('slovní popis přílohy');
      if (row.xr && row.expertReviewed !== true) missing.push('schválení prostorového cvičení odborníkem');
      if (privateKeys) {
        const solution=key?.cards?.[ci]?.cases?.[si];
        if (!present(solution?.solution) && !present(solution?.alternatives)) missing.push('referenční řešení nebo přípustné varianty');
        if (!present(solution?.rubric)) missing.push('kritéria hodnocení');
      }
      if (missing.length) issues.push(label+missing.join(', ')+'.');
    }
  }
  return issues;
}
