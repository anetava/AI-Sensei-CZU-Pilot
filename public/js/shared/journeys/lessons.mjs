import {assessmentPayload} from '../assessment-document.mjs';
import {studyText, podcastTranscript, readablePost, youtubeVideoId} from '../../utils/lesson-materials.mjs';

// The lesson draft and the delivered study page use the same print-like typography.
export const lessonDocumentCss = `
    .lesson-document {line-height:1.65;overflow-wrap:anywhere;}
    .lesson-document :is(p,ul,ol,blockquote,table) {margin:0 0 .85em;}
    .lesson-document :is(h1,h2,h3,h4) {font-weight:730;line-height:1.28;margin:1.05em 0 .45em;letter-spacing:-.02em;color:inherit;}
    .lesson-document :first-child {margin-block-start:0;}
    .lesson-document h1 {font-size:1.65em;}
    .lesson-document h2 {font-size:1.35em;}
    .lesson-document h3 {font-size:1.12em;}
    .lesson-document ul,.lesson-document ol {padding-inline-start:1.5em;}
    .lesson-document ul {list-style:disc;}
    .lesson-document ol {list-style:decimal;}
    .lesson-document li+li {margin-top:.22em;}
    .lesson-document strong {font-weight:730;}
    .lesson-document a {text-decoration:underline;text-underline-offset:.15em;}
    .lesson-document img {height:auto;max-width:100%;}
    .lesson-document table {border-collapse:collapse;display:block;max-width:100%;overflow-x:auto;}
    .lesson-document th,.lesson-document td {padding:.4em .65em;border:1px solid #bbb5c3;}
    .lesson-document pre {white-space:pre-wrap;}
`;

const example = {
    title: 'Kam mizí voda po dešti?',
    rows: [
        {label: 'Zadání', value: 'Za 10 minut se do písku vsáklo 80 ml vody a do jílu 20 ml. Porovnejte oba vzorky.'},
        {label: 'Ukázka zdůvodnění', value: 'Do písku se vsáklo o 60 ml více. Za stejný čas tedy propustil více vody.'}
    ]
};

const editorSteps = [
    {id: 'draft', label: 'Založit koncept', task: 'Pojmenujte lekci a popište, co má student zvládnout.'},
    {id: 'content', label: 'Připravit obsah', task: 'Otevřete materiál a napište zadání. Ve studovně student uvidí text přesně podle vaší přípravy.'},
    {id: 'assign', label: 'Vybrat třídu', task: 'V přiřazení zaškrtněte třídu, pro kterou lekci připravujete.'},
    {id: 'publish', label: 'Zveřejnit', task: 'Zkontrolujte obsah a přepněte koncept na publikovanou lekci.'}
];

export function lessonStart(lesson) {
    const raw = lesson && Object.hasOwn(lesson, 'availableFrom') ? lesson.availableFrom : lesson?.availableAt;
    if (!raw) return null;
    const date = typeof raw.toDate === 'function' ? raw.toDate() : new Date(raw);
    if (!Number.isFinite(date.getTime())) return null;
    // Older planners opened a lesson for the entire local calendar day.
    if (!Object.hasOwn(lesson, 'availableFrom')) date.setHours(0, 0, 0, 0);
    return date;
}

export function lessonDateLabel(lesson) {
    const date = lessonStart(lesson);
    if (!date) return '';
    const format = {day:'numeric', month:'long', year:'numeric'};
    if (lesson.availableFrom) Object.assign(format, {hour:'2-digit', minute:'2-digit'});
    return date.toLocaleString('cs-CZ', format);
}

export function isUpcomingLesson(lesson, now = new Date()) {
    const starts = lessonStart(lesson);
    return Boolean(starts && starts > now);
}

function excerpt(value) {
    const text = typeof value === 'string' ? value.trim() : '';
    return text.length > 200 ? text.slice(0, 199).trimEnd() + '…' : text;
}

function cardExample(lesson) {
    const title = excerpt(lesson?.title), topic = excerpt(lesson?.topic), subject = excerpt(lesson?.subject);
    const text = excerpt(studyText(lesson?.text_content ?? lesson?.content));
    if (![title, topic, subject, text].some(Boolean)) return example;
    return {
        kind: 'live', label: 'Z vaší lekce', title: title || 'Dosud bez názvu',
        rows: [
            ...(subject ? [{label:'Předmět',value:subject}] : []),
            ...(topic ? [{label:'Popis na kartě',value:topic}] : []),
            ...(text ? [{label:'Úryvek ve studovně',value:text}] : [])
        ],
        note: !text ? 'Studijní text můžete doplnit po otevření editoru.' : undefined
    };
}

export function lessonWizardGuide(selectedType, lesson) {
    const expedition = selectedType === 'expedition';
    const preview = expedition && !lesson.title ? {
        title:'Kudy vést školní naučnou stezku?',
        rows:[{label:'Projekt',value:'Tým prozkoumá dvě trasy a navrhne jednu z nich.'},{label:'Výstup',value:'Návrh trasy s důkazy a společným doporučením.'}]
    } : cardExample(lesson);
    if (expedition && preview.kind === 'live') preview.note = 'Po vytvoření doplníte projekt v editoru.';
    return {
        id:'lesson-wizard', title:'Nový modul',
        teacher:'Vyberete formát a založíte koncept. Standardní lekce se otevře v Editoru lekcí, expedice v editoru projektu.',
        learner: expedition ? 'Po zpřístupnění projektu otevře ve své třídě projektovou práci.' : 'Zveřejněnou lekci najde v nabídce Moje lekce.',
        steps:[
            {id:'format',label:'Vybrat formát',task:'Zvolte standardní lekci pro samostatné studium nebo expedici pro projektovou práci.'},
            {id:'details',label:'Zadat téma',task:expedition ? 'Zadejte téma projektu, čas a náročnost.' : 'Pojmenujte lekci a popište, čemu se bude student věnovat.'},
            {id:'create',label:'Otevřít editor',task:'Zkontrolujte název a vytvořte koncept. V editoru doplníte obsah.'}
        ],
        example:preview
    };
}

export function lessonEditorGuide(lesson, groups = []) {
    const assigned = (Array.isArray(lesson?.assignedToGroups) ? lesson.assignedToGroups : []).map(String);
    const names = groups.filter(group => assigned.includes(String(group.id))).map(group => group.name);
    const when = lessonDateLabel(lesson);
    const destination = names.length ? names.join(', ') : 'vybrané třídy';
    return {
        id:'lesson-editor',title:'Editor lekcí',
        teacher:'Připravíte materiály a rozhodnete, které třídě je zveřejníte.',
        learner: !lesson?.isPublished || !assigned.length
            ? 'Lekce se objeví v nabídce Moje lekce po přiřazení třídě a zveřejnění.'
            : 'V nabídce Moje lekce ji najdou studenti třídy ' + destination + (when ? '. Termín v plánovači je ' + when + '.' : '.'),
        steps:lesson?.isPublished && assigned.length
            ? [...editorSteps.slice(0, -1), {id:'publish',label:'Zveřejněná lekce',task:'Změny v materiálech se po uložení projeví ve zveřejněné lekci.'}]
            : editorSteps,
        example:cardExample(lesson)
    };
}

export const libraryGuide = {
    id:'lesson-library', title:'Knihovna lekcí',
    teacher:'Otevřete vlastní přípravu a pokračujte v editoru. Lekce jsou uspořádané podle předmětů.',
    learner:'Ve své nabídce Moje lekce vidí zveřejněné lekce přiřazené jeho třídě.',
    steps:[
        {id:'choose',label:'Najít přípravu',task:'Vyberte předmět a otevřete kartu požadované lekce.'},
        {id:'edit',label:'Dokončit v editoru',task:'Zkontrolujte zadání, přiřazení třídě a stav zveřejnění.'}
    ],
    example
};

export const plannerGuide = {
    id:'lesson-planner', title:'Plánovač',
    teacher:'Umístíte připravenou lekci do kalendáře. Třídu a stav zveřejnění spravujete v editoru.',
    learner:'U zveřejněné lekce ve své třídě vidí termín na kartě v nabídce Moje lekce.',
    steps:[
        {id:'schedule',label:'Zvolit datum',task:'Vyberte lekci, zadejte datum a čas a uložte termín. Na počítači můžete lekci také přetáhnout na den v kalendáři.'},
        {id:'check',label:'Ověřit přiřazení',task:'Otevřete lekci a ověřte, že má vybranou třídu a je zveřejněná.'}
    ],
    example:{title:'Kam mizí voda po dešti?', rows:[{label:'V kalendáři',value:'Úterý · práce se dvěma vzorky vody'},{label:'Na kartě studenta',value:'Název lekce a datum otevření'}]}
};

export const studentListGuide = {
    id:'student-lessons', title:'Moje lekce',
    teacher:'Přiřadí vaší třídě zveřejněnou lekci a může pro ni určit termín.',
    learner:'Vyberete lekci podle předmětu. Na její kartě zjistíte, kdy ji lze otevřít.',
    steps:[
        {id:'select',label:'Vybrat lekci',task:'U dostupné lekce zvolte Otevřít lekci. U budoucí lekce najdete čas otevření.'},
        {id:'work',label:'Zpracovat materiál',task:'Ve studovně přečtěte text. Kvízy nebo další aktivity najdete v záložkách, které učitel připravil.'}
    ],
    example
};

const materialActions = {
    text:'Napište zadání a vedle něj si přečtěte přesný náhled studovny.',
    presentation:'Připravte snímky. Student jimi prochází vlastním tempem.',
    quiz:'Připravte otázky s možnostmi pro průběžné procvičení.',
    test:'Sestavte test a nastavte správné odpovědi pro vyhodnocení.',
    post:'Napište krátký příspěvek, který student otevře a přečte.',
    video:'Vložte odkaz na YouTube. Student uvidí přehrávač ve studovně.',
    audio:'Připravte rozhovor, který si student může přečíst jako přepis.',
    comic:'Sestavte panely s popisem a dialogem pro čtení v pořadí.',
    flashcards:'Spárujte otázky s odpověďmi pro oboustranné kartičky.',
    mindmap:'Propojte hlavní pojmy do mapy, kterou student prozkoumá.',
    whiteboard:'Otevřete plátno pro kreslení a práci s objekty.',
    mission:'Připravte role a situaci, ve které bude student rozhodovat.'
};
export const materialTypes = Object.keys(materialActions);
export const materialAction = type => materialActions[type];

const studyActions = {
    study:'Projděte studijní materiály. Po prostudování potvrďte dokončení.',
    podcast:'Poslechněte si nahrávku nebo si přečtěte přepis. Poté potvrďte dokončení.',
    presentation:'Projděte snímky v pořadí a na konci potvrďte prostudování.',
    post:'Přečtěte si příspěvek od učitele a označte jej jako přečtený.',
    flashcards:'Zkuste si vybavit odpověď, potom otočte kartičku a porovnejte svůj odhad.',
    mindmap:'Projděte pojmy a vazby v mapě. Na konci potvrďte prostudování.',
    comic:'Přečtěte si jednotlivé panely, potom potvrďte dokončení.',
    quiz:'Vyberte odpovědi v kvízu a dokončete vyhodnocení.',
    test:'Vypracujte otázky testu a odešlete odpovědi.',
    'method-scenario':'Projděte zadání učitele a uložte výstup v příslušném kroku scénáře.',
    whiteboard:'Prohlédněte si nákres a poznámky, které na tabuli připravil učitel.',
    'ai-assistant':'Položte otázku k lekci, pokud má vaše škola připojeného asistenta.'
};

const materialExamples = {
    text:['Studijní text','Zadání','Porovnejte, kolik vody se za 10 minut vsáklo do písku a do jílu.'],
    presentation:['Prezentace','Snímek','Dva vzorky za stejný čas · písek 80 ml, jíl 20 ml.'],
    quiz:['Kvíz','Otázka k procvičení','Který údaj potřebujete pro porovnání rychlosti vsakování?'],
    test:['Závěrečný test','Testová otázka','Oba vzorky jsme měřili 10 minut. Jaký je rozdíl mezi 80 a 20 ml?'],
    post:['Příspěvek','Text příspěvku','Ve školní zahradě jsme porovnali dva vzorky půdy. Podívejte se, jak se liší při dešti.'],
    video:['Video','Úkol k ukázce','Při sledování porovnejte hladinu vody v obou odměrkách.'],
    audio:['Podcast','Ukázka přepisu','Moderátor — Proč jsme pro oba vzorky odměřili stejné množství vody?'],
    comic:['Komiks','Panel s dialogem','První panel · Dvě nádoby. „Do každé nalijeme stejné množství vody.“'],
    flashcards:['Kartičky','Přední strana','Co musí být při porovnání dvou vzorků stejné?'],
    mindmap:['Myšlenková mapa','Vazba v mapě','Vlastnosti půdy → propustnost → měření objemu vody'],
    whiteboard:['Tabule','Nákres','Dvě označené nádoby, společná časová osa a odměřené objemy.'],
    mission:['Mise','Zadání role','Jako zpravodaj týmu porovnejte dvě naměřené hodnoty a zdůvodněte doporučení.'],
    'method-scenario':['Výukový scénář','Výstup kroku','Zapište pozorování a jednou větou ho podložte naměřenými hodnotami.'],
    'ai-assistant':['Asistent','Otázka k lekci','Jak ověřím, že jsem při porovnání vzorků zachoval stejné podmínky?']
};

function materialExample(type) {
    const [title,label,value] = materialExamples[type] || materialExamples.text;
    return {title, rows:[{label,value}]};
}

export function lessonPayload(raw) {
    if (typeof raw !== 'string' || !/^\s*[[{]/.test(raw)) return raw;
    try { return JSON.parse(raw); } catch { return raw; }
}

function firstItem(raw, key) {
    const data = lessonPayload(raw);
    const items = Array.isArray(data) ? data : data?.[key];
    return Array.isArray(items) ? items[0] : null;
}

export function hasMaterial(lesson, type) {
    switch (type) {
        case 'text': return Boolean(studyText(lesson.text_content ?? lesson.content).trim());
        case 'presentation': return Boolean(firstItem(lesson.presentation ?? lesson.presentationData, 'slides'));
        case 'quiz':
        case 'test': return Boolean(firstItem(assessmentPayload(lesson,type), 'questions'));
        case 'post': return Boolean(readablePost(lesson.social_post || lesson.postContent || lesson.post?.content));
        case 'video': return Boolean(youtubeVideoId(lesson.videoUrl ?? lesson.youtube_link));
        case 'audio': return Boolean(podcastTranscript(lesson.podcast_script) || lesson.podcast_audio_path || lesson.podcast_audio_url);
        case 'comic': return Boolean(firstItem(lesson.comic_script ?? lesson.comic, 'panels'));
        case 'flashcards': return Boolean(firstItem(lesson.flashcards, 'cards'));
        case 'mindmap': return Boolean(typeof lesson.mindmap === 'string' ? lesson.mindmap.trim() : lesson.mindmap);
        case 'mission': return Boolean(lesson.mission_config?.active);
        // The whiteboard has its own document and is opened separately from the lesson.
        default: return false;
    }
}

function preparedSample(lesson, type) {
    const [title,label] = materialExamples[type];
    let value;
    switch (type) {
        case 'presentation': value = firstItem(lesson?.presentation ?? lesson?.presentationData, 'slides')?.title; break;
        case 'quiz':
        case 'test': {
            const question = firstItem(assessmentPayload(lesson||{},type), 'questions');
            value = question?.question_text || question?.question;
            break;
        }
        case 'post': value = readablePost(lesson?.social_post || lesson?.postContent)?.content; break;
        case 'audio': value = podcastTranscript(lesson?.podcast_script); break;
        case 'comic': {
            const panel = firstItem(lesson?.comic_script ?? lesson?.comic, 'panels');
            value = panel?.dialogue || panel?.description;
            break;
        }
        case 'flashcards': {
            const card = firstItem(lesson?.flashcards, 'cards');
            value = card?.front || card?.question || card?.term;
            break;
        }
        case 'mission': value = lesson?.mission_config?.roles?.[0]?.description; break;
        case 'video': {
            const url = lesson?.videoUrl ?? lesson?.youtube_link;
            if (youtubeVideoId(url)) return {kind:'live',label:'Z vaší lekce', title, rows:[{label:'Video ve studovně',value:url}]};
            break;
        }
    }
    return excerpt(value) ? {kind:'live',label:'Z vaší lekce', title, rows:[{label,value:excerpt(value)}]} : materialExample(type);
}

export function materialGuide(lesson, type) {
    const [title] = materialExamples[type];
    const tab = {text:'study', audio:'podcast', video:'study'}[type] || type;
    const publish = lesson?.isPublished && lesson.assignedToGroups?.length;
    return {
        id:'material-' + type, title:'Editor lekcí · ' + title,
        teacher:materialActions[type], learner:studyActions[tab] || 'V otevřené misi pracuje s přidělenou rolí.',
        steps:[
            {id:'prepare',label:'Připravit materiál',task:'Zpracujte obsah pro lekci „' + (lesson?.title || 'Nová lekce') + '“.'},
            {id:'share',label:'Zpřístupnit třídě',task:publish ? 'Lekce je zveřejněná přiřazené třídě.' : 'Vraťte se k lekci, přiřaďte ji třídě a zveřejněte.'}
        ],
        example:preparedSample(lesson, type)
    };
}

export function studentLessonGuide(lesson, tab) {
    const type = {study:'text', podcast:'audio'}[tab?.id] || tab?.id;
    return {
        id:'student-lesson-' + (tab?.id || 'open'),title:'Moje lekce · ' + (lesson.title || 'Lekce'),
        teacher:'Vybral studijní materiály a aktivity pro tuto lekci.',
        learner:'Mezi připravenými materiály můžete přecházet pomocí záložek.',
        steps:[
            {id:'open',label:'Otevřít lekci',task:'Vyberte dostupný materiál z nabídky Moje lekce.'},
            {id:'activity',label:tab?.label || 'Studovat',task:studyActions[tab?.id] || 'Otevřete záložku s materiálem.'}
        ],
        example:materialExample(type)
    };
}
