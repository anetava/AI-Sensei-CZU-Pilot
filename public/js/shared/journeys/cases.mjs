import {localPicture} from '../../case-studio/author-model.mjs';

const text = (value, limit = 170) => {
  const clean = typeof value === 'string' ? value.trim().replace(/\s+/gu, ' ') : '';
  return clean.length <= limit ? clean : clean.slice(0, limit - 1).trimEnd() + '…';
};
const record = (label, value) => ({label, value});
const step = (id, label, task) => ({id, label, task});

const caseExample = {
  title: 'Máme otevřít další výtvarnou dílnu?',
  rows: [
    record('Situace', 'Na úterní dílnu přišlo 18 lidí. V učebně je 24 míst. Pořadatel chce přidat druhý termín.'),
    record('Otázka k obhajobě', 'Co můžete z návštěvnosti určit a jaký údaj potřebujete pro rozhodnutí o dalším termínu?'),
  ],
  note: 'Student odevzdá vlastní rozhodnutí s důkazem. Učitel posoudí, zda důkaz stačí pro závěr.',
};
const seminarExample = {
  title:'Co můžeme vyvodit ze seminárního šetření?',
  rows:[
    record('Výzkumná situace','Skupina dobrovolníků navštěvovala konzultace a měla lepší výsledek v závěrečném úkolu než ostatní.'),
    record('Otázka k obhajobě','Které jiné vysvětlení rozdílu připadá v úvahu a jaká data byste potřebovali pro ověření účinku konzultací?'),
  ],
  note:'Modelový příklad seminární práce spojuje interpretaci dat s omezením výzkumného návrhu.',
};
const assessmentExample = {
  title: 'Jak vypadá použitelná zpětná vazba',
  rows: [
    record('Co je doloženo', 'Výpočet 18 z 24 správně ukazuje obsazenost 75 %.'),
    record('Co má student doplnit', 'Z návštěvnosti nepoznáme počet odmítnutých zájemců. Před doporučením dalšího termínu si vyžádejte čekací listinu.'),
  ],
};

function cardPreview(card, item, title, persisted, university) {
  if (!text(item?.story) && !text(item?.title)) {
    const illustrative = university ? seminarExample : caseExample;
    const reasoning = university
      ? 'Dobrovolníci mohli mít větší motivaci už před konzultacemi. Potřebuji srovnat výchozí výsledky obou skupin a způsob výběru.'
      : 'Obsazeno bylo 18 z 24 míst, tedy 75 %. Pro druhý termín si vyžádám počet odmítnutých zájemců a jejich časové možnosti.';
    return {...illustrative, rows:[...illustrative.rows, record('Ukázka obhajoby',reasoning)]};
  }
  const picture=localPicture(item.media);
  return {
    kind: persisted ? 'live' : 'sample',
    label: persisted ? 'Náhled zadání pro studenta' : 'Ukázka vybrané šablony',
    title: text(item.title || card?.title || title),
    rows: [
      record('Situace', text(item.story) || 'Doplňte situaci, ve které má student rozhodnout.'),
      record('První otázka', text(item.questions?.find(q => text(q))) || 'Doplňte otázku, která vyžaduje obhajobu postupu.'),
    ],
    ...(picture && text(item.mediaAlt) ? {media:{src:picture,alt:text(item.mediaAlt,280)}} : {}),
    ...(persisted ? {note:'Zobrazeno z otevřené karty. Úplné znění najdete v náhledu pro žáka.'} : {}),
  };
}

function submittedExample(work, cardTitle) {
  const answers=Object.values(work?.draft?.answers || {});
  const answer=answers.find(a=>a && (text(a.decision)||text(a.defense)||text(a.reflection)));
  if(!answer)return undefined;
  return {
    kind:'live', label:'Výňatek z odevzdané práce', title:text(cardTitle) || 'Odevzdaná obhajoba',
    rows:[record('Rozhodnutí',text(answer.decision)),record('Obhajoba',text(answer.defense)),record('Reflexe',text(answer.reflection))].filter(row=>row.value),
  };
}

export function teacherCaseGuide({university = false, set, card, item, destination, page = 'library', submission} = {}) {
  const review = page === 'reviews' || page === 'review';
  const reception = page === 'assigned' || review;
  const example = reception ? submittedExample(submission,submission?.cardTitle) || assessmentExample
    : cardPreview(card,item,set?.title,page==='edit',university);
  return {
    id: university ? 'university-case-teacher' : 'case-studio-teacher',
    title: university ? 'Případový seminář' : 'Případová karta',
    teacher: reception
      ? 'Přečtěte si odevzdanou argumentaci, posuďte ji podle čtyř kritérií a napište konkrétní zpětnou vazbu.'
      : university ? 'Propojte případ s výstupem učení v sylabu a určete, čím jej student prokáže.'
        : 'Vyberte skutečné rozhodnutí z oboru, sestavte zadání a určete, čím má student svůj závěr doložit.',
    learner: reception
      ? 'Po vrácení práci dopracuje. Přijatou práci si může přidat do vlastního portfolia.'
      : 'Ve své skupině otevře přidělenou kartu, vyřeší případy a odevzdá vlastní obhajobu.',
    steps:[
      step('choose', 'Vybrat zadání', 'Zvolte výchozí materiál a otevřete pracovní kopii. Uloženou sadu můžete otevřít přímo.'),
      step('author', 'Připravit kartu', 'Popište situaci, formulujte otázku a určete pravidla pro práci se zdroji.'),
      step('release', 'Ověřit a zadat', 'Projděte žákovský náhled všech karet a potvrďte kontrolu před zveřejněním.' + (destination ? ' Zadání obdrží skupina „' + destination + '“.' : ' Vyberte skupinu, která zadání obdrží.')),
      step('collect', 'Převzít práce', page === 'reviews'
        ? 'Otevřete odevzdanou práci. Dokud ji student neodevzdá, jeho rozepsané odpovědi zde neuvidíte.'
        : 'U zadané sady otevřete odevzdané práce své skupiny.'),
      step('assess', 'Posoudit obhajobu', submission?.state === 'accepted'
        ? 'Práce byla přijata. Uložené hodnocení je dostupné studentovi.'
        : submission?.state === 'returned' ? 'Práce byla vrácena. Další krok má student, který ji doplní a znovu odevzdá.'
          : 'Ověřte oporu závěru v důkazech, popište jednu silnou stránku a další krok. Práci přijměte nebo vraťte.'),
    ],
    example,
  };
}

export function learnerCaseGuide({state = 'assigned', wallet = false, entry, work, cardTitle} = {}) {
  const feedback = text(entry?.review?.feedback);
  const example = feedback ? {
    kind:'live', label:'Vaše zpětná vazba', title: text(entry?.title) || 'Posouzení vaší práce',
    rows:[record('Od vyučujícího', feedback)],
  } : submittedExample(work,cardTitle) || caseExample;
  return {
    id:'case-student-handoff', title:wallet ? 'Portfolio případových prací' : 'Vaše případová karta',
    teacher:'Zveřejní zadání pro skupinu. Po odevzdání posoudí vaše rozhodnutí a zdůvodnění.',
    learner:wallet ? 'Vyberte si přijaté práce, které dokládají váš postup. Z portfolia můžete stáhnout záznam s hodnocením.'
      : state === 'returned' ? 'Přečtěte si připomínku vyučujícího, upravte požadovanou část a práci znovu odevzdejte.'
        : state === 'accepted' ? 'Projděte si hodnocení a rozhodněte se, zda chcete výsledek uložit do svého portfolia.'
          : state === 'submitted' ? 'Vaše odpovědi jsou u vyučujícího. Zde si je můžete projít a po posouzení přečíst zpětnou vazbu.'
            : 'Otevřete kartu ve své skupině. Přečtěte si situaci a vyřešte jednotlivé případy.',
    steps:[
      step('open', 'Převzít kartu', 'Vyberte skupinu a otevřete přidělenou kartu. Po otevření zkontrolujte termín.'),
      step('solve', 'Vyřešit případy', 'Odpovězte na otázky všech případů. Vycházejte z podkladů a doložte vlastní rozhodnutí.'),
      step('submit', 'Odevzdat práci', 'Po odevzdání přebírá práci vyučující. Do posouzení jsou odpovědi uzavřené.'),
      step('feedback', 'Projít hodnocení', state === 'returned' ? 'Upravte argumentaci podle připomínky a odešlete práci znovu.' : 'Přečtěte si hodnocení vyučujícího a doporučený další krok.'),
      step('portfolio', 'Uložit doklad', 'Přijatou práci můžete přidat do vlastního portfolia a stáhnout včetně hodnocení.'),
    ],
    example,
  };
}

const auditPhases = {
  A: {task:'Zapište podstatné informace a svůj prvotní návrh.', title:'Co už víme o dílně', rows:[
    record('Zjištění', 'Přišlo 18 lidí a míst bylo 24. Chybí počet lidí na čekací listině.'),
    record('Prvotní návrh', 'Před otevřením druhého termínu zjistím, jestli někdo místo nedostal.')]},
  B: {task:'Přečtěte původní odpověď. Pokud vkládáte vlastní výstup nástroje, zachovejte dotaz a přesné znění odpovědi.', title:'Co zachytit při porovnání', rows:[
    record('Předložený cvičný výrok', '„Kapacita dílny nestačí.“'),
    record('Poznámka k porovnání', 'Výrok mluví o nedostatku míst. Prezenční listina dokládá účast, nikoli počet odmítnutých zájemců.')]},
  C: {task:'Vyberte přesné tvrzení, uveďte jeho původ a zdůvodněte svůj závěr.', title:'Od výroku k ověřitelné otázce', rows:[
    record('Vybrané tvrzení', '„Úterní dílna byla plná.“'),
    record('Posouzení', 'Tvrzení o obsazenosti lze ověřit počtem účastníků a kapacitou učebny.')]},
  D: {task:'Připojte ke tvrzení dohledatelný důkaz. Uveďte, odkud pochází a co skutečně dokládá.', title:'Jak doložit vlastní výpočet', rows:[
    record('Podklad a postup', 'V ukázkové prezenční listině je 18 účastníků. Učebna má 24 míst. Výpočet 18 ÷ 24 = 0,75.'),
    record('Význam důkazu', 'Obsazeno bylo 75 % míst. Počet lidí na čekací listině z výpočtu nezjistíme.')]},
  E: {task:'Odpovězte na otázky, rozhodněte a vysvětlete, proč vás důkazy vedou právě k tomuto řešení.', title:'Rozhodnutí s obhajobou', rows:[
    record('Rozhodnutí', 'Před otevřením druhého termínu zjistím počet odmítnutých zájemců.'),
    record('Obhajoba', 'V úterý zůstalo šest volných míst. Jediné měření nevypovídá o zájmu v jiných dnech.')]},
  F: {task:'Popište, který důkaz ovlivnil váš závěr a jak byste postupovali v jiné situaci.', title:'Co si odnést do další situace', rows:[
    record('Reflexe', 'Zjistil/a jsem, že účast na jediném setkání nestačí pro odhad dlouhodobé poptávky.'),
    record('Přenos', 'Při plánování jiné dílny porovnám více termínů a ověřím i počet nevyřízených přihlášek.')]},
};

function ownExampleRows(active,answer,initial) {
  const claim=answer.claims?.[0] || {}, evidence=claim.evidence?.[0] || {};
  const rows={
    A:[['Zjištění',answer.facts],['Vlastní návrh',initial || answer.initial]],
    B:[['Vaše porovnání',answer.comparison]],
    C:[['Tvrzení',claim.text],['Zdůvodnění',claim.reason]],
    D:[['Podklad',evidence.title],['Co dokládá',evidence.meaning]],
    E:[['Rozhodnutí',answer.decision],['Obhajoba',answer.defense]],
    F:[['Reflexe',answer.reflection],['Přenos',answer.transfer]],
  };
  return rows[active].map(([label,value])=>record(label,text(value))).filter(row=>row.value);
}

export function auditCaseGuide({stages, active, gated, oral, index, total, canEnterModels, readingCount, answer = {}, initial}) {
  const sample = auditPhases[active];
  const own=ownExampleRows(active,answer,initial);
  const example=own.length ? {
    kind:'live', label:'Náhled vašeho výstupu', title:'Váš případ · ' + stages.find(([id])=>id===active)[1],
    rows:[...own,...sample.rows.map(row=>record('Modelová dílna · '+row.label,row.value))],
  } : {title:sample.title, rows:sample.rows, note:'Modelová dílna ukazuje formu práce. Ve své kartě vycházejte z přiděleného případu.'};
  const lastStage=active===stages.at(-1)[0];
  const next=lastStage ? index+1<total
    ? 'Dokončete tuto etapu a přejděte na další případ přidělené karty.'
    : 'Zkontrolujte úplnost všech případů a odevzdejte kartu vyučujícímu.'
    : 'Po vyplnění této etapy pokračujte další dostupnou etapou.';
  const readingTask=readingCount>1 ? 'Přečtěte si zpřístupněné texty a zapište, v čem se jejich tvrzení liší.'
    : readingCount===1 ? 'Přečtěte si předložený text a pokračujte další etapou.'
      : 'K porovnání zatím není přiřazen žádný text. Pokračujte další etapou.';
  return {
    id:'case-audit', title:'Řešení případu ' + (index + 1) + ' z ' + total,
    teacher:'Po odevzdání zkontroluje vaše důkazy a posoudí vlastní obhajobu.',
    learner:gated ? 'Nejprve vypracujte a potvrďte vlastní návrh. Tím zpřístupníte další podklady tohoto případu.'
      : (oral && active==='E' ? 'Připravte opěrné body k ústní obhajobě. ' : '') + next,
    steps:stages.map(([id,label]) => step(id, label, id==='B' && !canEnterModels ? readingTask : auditPhases[id].task)),
    example,
  };
}

export function caseSkillsGuide(competency) {
  return {
    id:'case-competencies', title:'Dovednosti doložené prací',
    teacher:'Vyberte dovednost odpovídající cíli výuky a stanovte, co budete v práci sledovat.',
    learner:'Porovnejte svůj výstup s kritériem a vyhledejte místo, kde svou dovednost dokládáte.',
    steps:[step('criterion','Přečíst kritérium', 'Rozbalte oblast, kterou si chcete procvičit.'),
      step('evidence','Určit doklad','Vyhledejte v popisu úkolu očekávaný výstup a porovnejte ho se svou prací.')],
    example:{title:competency.title, rows:[record('Úloha',competency.task),record('Očekávaný doklad',competency.evidence)]},
  };
}
