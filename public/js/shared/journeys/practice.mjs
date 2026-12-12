const result = {
    title: 'Kontrola porce před výdejem',
    rows: [
        { label: 'Na snímku', value: 'Označil jsem prostřední misku. Z fotografie samotné její hmotnost neurčím.' },
        { label: 'Navržený úkon', value: 'Vytáruji prázdnou misku, zvážím porci a porovnám ji s předepsanými 120 g.' },
        { label: 'Po připomínce učitele', value: 'Doplnil jsem tárování. Učitel potvrdil splnění a příště stejným postupem zkontroluji další porci.' },
    ],
};
const photo = { src: '/case-kitchen-portions.webp', alt: 'Tři misky s jablečným kompotem, mísa a prázdná stolní váha.' };

const photoSteps = [
    { id: 'set', label: 'Zadání', task: 'Vyberte třídu a otevřete nové fotografické zadání.' },
    { id: 'work', label: 'Rozbor snímku', task: 'Žák označí místo, popíše pozorování a zdůvodní další úkon.' },
    { id: 'review', label: 'Posouzení', task: 'Učitel přečte odpověď, doplní připomínku a rozhodne o splnění.' },
    { id: 'reflect', label: 'Reflexe', task: 'Žák může po hodnocení zapsat, co příště udělá stejně nebo jinak.' },
];

const phases = {
    select: ['set', 'Vyberte třídu, které chcete zadat rozbor fotografie.', 'S kódem od učitele se připojte ke třídě v přehledu svých tříd.'],
    empty: ['set', 'Otevřete nové zadání. Připravte fotografii a otázku ke konkrétnímu pracovnímu úkonu.', 'Ve vybrané třídě zatím není fotografie. Zadání se zde objeví po zveřejnění učitelem.'],
    compose: ['set', 'Přidejte vlastní snímek nebo použijte vzor. Popište fotografii, napište otázku a zadejte úlohu třídě.'],
    ready: ['set', 'Fotografie je připravená. Zkontrolujte její popis, napište otázku ke snímku a potvrďte zadání třídě.'],
    work: ['work', 'Třída má zadání k dispozici. Po odevzdání zde můžete otevřít odpověď konkrétního žáka.', 'Přečtěte si zadání, označte místo na snímku a popište, co vidíte a jak budete postupovat. Odpověď odešlete učiteli.'],
    submitted: ['review', 'Porovnejte označené místo a návrh úkonu se zadáním. Napište zpětnou vazbu a potvrďte splnění nebo vraťte odpověď k dopracování.', 'Odpověď má učitel. Jeho připomínka se zobrazí u tohoto pokusu.'],
    revise: ['work', 'Vybraná odpověď byla vrácena. Po dalším odevzdání ji zde můžete znovu posoudit.', 'Přečtěte si připomínku u předchozího pokusu, upravte svůj rozbor a znovu jej odešlete.'],
    accepted: ['reflect', 'Splnění je potvrzené. Pokud žák připojí reflexi, uvidíte ji u jeho odpovědi.', 'Učitel potvrdil splnění. Můžete mu napsat, co si z jeho připomínky odnášíte.'],
    reflected: ['reflect', 'U vybrané odpovědi si můžete přečíst žákovu reflexi i předchozí pokusy.', 'Vaši reflexi vidí učitel. Pokud ji chcete upřesnit, upravte text a uložte změnu.'],
    closed: ['work', 'Příjem odpovědí je uzavřený. Pokud má třída ještě pracovat, znovu otevřete zadání.', 'Příjem odpovědí je uzavřený. O případné znovuotevření požádejte učitele.'],
    closedReview: ['review', 'Příjem je uzavřený. Můžete potvrdit splnění, nebo nejprve znovu otevřít zadání pro dopracování.', 'Vaše odpověď je odevzdaná a čeká na posouzení učitele.'],
};

export function photoPhase(task, response) {
    if (response?.state === 'accepted') return response.reflection ? 'reflected' : 'accepted';
    if (response?.state === 'submitted') return task.closed ? 'closedReview' : 'submitted';
    if (task.closed) return 'closed';
    return response?.state === 'revise' ? 'revise' : 'work';
}

export function photoJourney(audience, phase, hasPreparation = false, response = null) {
    const [step, teacherTask, studentTask] = phases[phase];
    const task = audience === 'teacher' ? teacherTask : hasPreparation && phase === 'work'
        ? 'Odpovězte na přípravnou otázku. Označte místo na snímku, vysvětlete svůj další úkon a odešlete odpověď učiteli.'
        : studentTask;
    let example = ['select', 'empty', 'compose', 'ready'].includes(phase) ? { ...result, media: photo } : result;
    if (response && ['submitted', 'revise', 'accepted'].includes(response.state)) {
        const status = { submitted: 'Odevzdaný rozbor', revise: 'Vráceno k dopracování', accepted: 'Splnění potvrzeno' };
        example = {
            kind: 'live',
            label: audience === 'teacher' ? 'Odevzdaná práce vybraného žáka' : 'Vaše odevzdaná práce',
            title: status[response.state] + (response.attempt ? ' · pokus ' + response.attempt : ''),
            rows: [
                { label: 'Pozorování', value: response.observation },
                { label: 'Navržený úkon', value: response.action },
                { label: 'Komentář učitele', value: response.feedback },
            ].filter(item => typeof item.value === 'string' && item.value.trim()),
        };
    }
    return {
        step,
        guide: {
            id: 'workshop-photo', title: 'Rozbor fotografie učitele',
            teacher: 'Připraví snímek z oboru, zadá otázku třídě a posoudí navržený pracovní postup.',
            learner: 'Označí detail, vysvětlí další úkon a po hodnocení může doplnit reflexi.',
            steps: photoSteps.map(item => item.id === step ? { ...item, task } : item),
            example,
        },
    };
}

export const liveGuide = {
    id: 'workshop-live', title: 'Fotodokumentace vlastní práce',
    teacher: 'Zahájí výcvik ve třídě, posoudí odevzdanou fotografii a předá žákovi hodnocení.',
    learner: 'Provede zadaný úkon a odevzdá vlastní fotografii. Po hodnocení si může přečíst připomínku.',
    steps: [
        { id: 'set', label: 'Zadání práce', task: 'Učitel zadá konkrétní výrobek či úkon a zahájí výcvik pro třídu.' },
        { id: 'capture', label: 'Práce žáka', task: 'Žák podle zadání provede úkon, vyfotografuje výsledek a nahraje jej do probíhajícího výcviku.' },
        { id: 'review', label: 'Hodnocení', task: 'Učitel otevře ruční posouzení, doplní známku a komentář a předá je žákovi.' },
        { id: 'read', label: 'Výsledek', task: 'Žák si přečte výsledek u své fotografie. Po ukončení výcviku ho najde mezi odevzdanými fotografiemi.' },
    ],
    example: {
        title: 'Kontrola čistopisu technického výkresu',
        rows: [
            { label: 'Zadání učitele', value: 'Vyfotografujte dokončený výkres tak, aby byly čitelné rozměry i měřítko.' },
            { label: 'Odevzdaná práce', value: 'Jeden snímek celého výkresu s kótami a s uvedeným měřítkem 1 : 2.' },
            { label: 'Ruční hodnocení', value: 'B · Rozměry jsou čitelné. Při dalším snímku vyrovnejte list, aby byl čitelný i jeho dolní okraj.' },
        ],
    },
};

export const observationGuide = {
    id: 'practice-observation', title: 'Náslech ve výuce',
    teacher: 'Jako pozorovatel zaznamená do vlastní praxe střídání činností a rozebere konkrétní situaci.',
    learner: 'Při vlastní pedagogické praxi rovněž vede svůj záznam. Pozorovaní žáci nic neodevzdávají.',
    steps: [
        { id: 'start', label: 'Zahájení', task: 'Na začátku sledované výuky založte nový náslech. Tím spustíte časomíru.' },
        { id: 'observe', label: 'Časová osa', task: 'Při změně činnosti vyberte, kdo právě pracuje. Na konci pozorování ukončete záznam.' },
        { id: 'interpret', label: 'Rozbor', task: 'Doplňte k událostem konkrétní pozorování a odpovězte na didaktické otázky. Uložený náslech najdete v portfoliu.' },
    ],
    example: { title: 'Kdo vysvětluje postup?', rows: [
        { label: 'Časová osa', value: '00:00 učitel zadal úlohu. V 02:10 začaly dvojice porovnávat dva postupy.' },
        { label: 'Pozorování', value: 'Tři dvojice vysvětlily postup vlastními slovy. Jedna požádala o příklad.' },
        { label: 'Pro další hodinu', value: 'Před společným řešením si nechám vysvětlit první krok od každé dvojice.' },
    ] },
};

export const microteachingGuide = {
    id: 'practice-microteaching', title: 'Rozbor vlastního výstupu',
    teacher: 'Ve vlastní praxi zaznamená cíl krátkého výstupu a posoudí konkrétní kritéria výuky.',
    learner: 'Studující učitelství rozebere svůj vlastní výstup a využije ho při reflexi v portfoliu.',
    steps: [
        { id: 'start', label: 'Nový rozbor', task: 'Po krátkém výukovém výstupu založte hodnocení.' },
        { id: 'goal', label: 'Cíl výuky', task: 'Napište, co má žák na konci výstupu dokázat. V oddílu cílů můžete prověřit použité sloveso.' },
        { id: 'criteria', label: 'Doklady z výuky', task: 'U příslušných kritérií zvolte hodnocení a přidejte příklad toho, co ve výuce zaznělo nebo vzniklo.' },
        { id: 'portfolio', label: 'Využití v portfoliu', task: 'Můžete doplnit další kritéria nebo přejít do portfolia a zapsat změnu, kterou příště vyzkoušíte.' },
    ],
    example: { title: 'Porovnání dvou řešení zlomku', rows: [
        { label: 'Cíl pro žáka', value: 'Žák porovná dvě řešení a na jednom příkladu zdůvodní, které je správné.' },
        { label: 'Zapojení žáků', value: 'Částečně. Čtyři dvojice pracovaly, svůj výběr vysvětlila jen jedna.' },
        { label: 'Změna pro příště', value: 'Každá dvojice nejdřív napíše jednu větu zdůvodnění. Pak společně vybereme dva různé argumenty.' },
    ] },
};

export const portfolioGuide = {
    id: 'practice-portfolio', title: 'Doklady a reflexe praxe',
    teacher: 'Ve svém portfoliu spojí náslechy a vlastní výstupy se sebehodnocením.',
    learner: 'Studující učitelství ve svém portfoliu doloží pokrok a může si stáhnout výsledek v PDF.',
    steps: [
        { id: 'collect', label: 'Doklady z praxe', task: 'Zaznamenejte náslech nebo vlastní výstup. Při příštím otevření portfolia se sem uložený záznam zahrne.' },
        { id: 'reflect', label: 'Vlastní reflexe', task: 'V sebereflexi popište jednu doloženou změnu a konkrétní další krok. Silné stránky a rezervy můžete rozepsat v analýze SWOT.' },
        { id: 'export', label: 'Export', task: 'Zkontrolujte vlastní zápis. Tlačítkem pro stažení vytvoříte PDF svého portfolia.' },
    ],
    example: { title: 'Od náslechu ke změně vlastní výuky', rows: [
        { label: 'Doklad', value: 'V náslechu jsem sledoval práci dvojic. Ve vlastním výstupu vysvětlila postup pouze jedna.' },
        { label: 'Sebereflexe', value: 'Umím zadat porovnání dvou řešení. Potřebuji ověřit, že přemýšleli i ti, kteří se nepřihlásili.' },
        { label: 'Příští výstup', value: 'Od každé dvojice získám jedno písemné zdůvodnění a dvě vyberu ke společnému rozboru.' },
    ] },
};

export function practiceTime(value) {
    const time = typeof value === 'number' ? value : value?.toMillis?.() ?? value?.seconds * 1000;
    return Number.isFinite(time) ? time : null;
}

// Count only observed intervals; an unfinished observation has no known last interval.
export function observedDurations(record, liveEnd = null) {
    const durations = { teacher: 0, student: 0, other: 0 };
    const events = (Array.isArray(record.timeline) ? record.timeline : [])
        .map(event => ({ type: event?.type, time: practiceTime(event?.timestamp) }))
        .filter(event => event.time !== null)
        .sort((left, right) => left.time - right.time);
    const end = practiceTime(record.endTime) ?? liveEnd;
    for (let index = 0; index < events.length; index++) {
        const { type, time } = events[index];
        const until = events[index + 1]?.time ?? end;
        if (until == null) continue;
        const group = ['teacher_activity', 'teacher_talk'].includes(type) ? 'teacher'
            : ['student_activity', 'student_work', 'group_work'].includes(type) ? 'student' : 'other';
        durations[group] += Math.max(0, until - time);
    }
    return durations;
}

export function practicePercent(durations, group) {
    const total = durations.teacher + durations.student + durations.other;
    return total ? Math.round(durations[group] * 100 / total) : 0;
}

export function focusPracticeSection(host, id) {
    const target = host.querySelector('[data-practice-section="' + id + '"]');
    if (!target) return;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: 'start' });
}
