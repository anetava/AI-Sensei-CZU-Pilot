export const LESSON = Object.freeze({
    id: 'overovani-zdroju',
    title: 'Jak ověřit tvrzení AI',
    subject: 'AI a práce se zdroji',
    objective: 'Porovnáte tvrzení s původními údaji a vyberete závěr, který odpovídá číslům.',
    durationMinutes: 5,
});

// Modelové údaje jsou součástí výukové situace a nepocházejí ze studentských účtů.
const exam = {
    title: 'Výsledky dvou skupin u zkoušky',
    caption: 'Modelový výkaz školy. Každý měsíc skládala zkoušku jiná skupina. Dobrovolná příprava byla dostupná až v listopadu.',
    measure: 'uspělo',
    rows: [['Říjen', 10, 20], ['Listopad', 15, 20]],
};
const workshop = {
    title: 'Odevzdané projekty po kurzu',
    caption: 'Modelový výkaz agentury. V každém běhu pracovala jiná skupina. Údaj o odevzdání je zapsán u všech účastníků.',
    measure: 'odevzdalo',
    rows: [['Jarní běh', 8, 20], ['Podzimní běh', 12, 40]],
};
const diagnostic = {
    label: 'Výběr zdroje',
    title: 'Který podklad si vyžádáte?',
    scenario: 'AI připravila zprávu pro vedení školy. Máte před sebou jedinou větu a máte rozhodnout, zda ji lze zveřejnit.',
    quote: '„Po zavedení dobrovolné přípravy stoupla úspěšnost u zkoušky na dvojnásobek.“',
    options: ['Další vysvětlení od stejného asistenta.', 'Původní výkaz s počtem zkoušených a úspěšných v obou skupinách.', 'Obrázek prezentace, ve které je stejná věta.'],
    feedback: ['Další odpověď může převzít stejný omyl. V původním výkazu můžete zkontrolovat čitatele i jmenovatele. V dalším kroku si to vyzkoušíte.', 'Z původního výkazu můžete úspěšnost nezávisle přepočítat. Teď posuďte také to, co výsledky vypovídají o přípravě.', 'Prezentace opakuje závěr a vynechává výchozí čísla. V původním výkazu můžete porovnat stejně definované podíly. V dalším kroku si je přepočítáte.'],
    correct: 1,
};
const guided = {
    label: 'Výpočet s oporou',
    title: 'O kolik procentních bodů se úspěšnost liší?',
    scenario: 'Nejprve vydělte počet úspěšných počtem zkoušených v každé skupině. Potom menší procento odečtěte od většího. V grafu můžete přepínat mezi počty a podíly.',
    exhibit: exam,
    options: ['O 5 procentních bodů.', 'O 50 procentních bodů.', 'O 25 procentních bodů.'],
    feedback: ['Pět je rozdíl v počtu lidí. Přepněte graf na podíly a odečtěte obě procenta.', 'O 50 % vzrostl původní podíl relativně. Rozdíl v procentních bodech získáte prostým odečtením 75 − 50.', 'Přesně. Úspěšnost byla 10/20 = 50 % a 15/20 = 75 %. Rozdíl činí 25 procentních bodů.'],
    correct: 2,
};
const challenge = {
    label: 'Interpretace výsledků',
    title: 'Co výkaz skutečně dokládá?',
    scenario: 'Máte původní čísla ze školního výkazu. Při výběru závěru zohledněte také to, kdo v obou měsících zkoušku skládal.',
    exhibit: exam,
    options: ['Ve druhé skupině byla úspěšnost o 25 procentních bodů vyšší. Vliv přípravy z těchto údajů neurčíme.', 'Příprava zvýšila šanci každého účastníka na úspěch o polovinu.', 'Původní větu můžeme potvrdit. V listopadu uspělo dvakrát více zkoušených.'],
    feedback: ['Ano. Výkaz potvrzuje rozdíl 50 % a 75 %. Skupiny se lišily a výkaz neříká, kdo se přípravy účastnil.', 'Údaje popisují dvě různé skupiny. O účasti jednotlivců na přípravě ani o dalších rozdílech mezi skupinami nic nevíme.', 'Dvojnásobek deseti je dvacet. Přečtěte oba řádky v grafu a rozlište popis výsledků od vysvětlení jejich příčiny.'],
    correct: 0,
};
const transfer = {
    label: 'Samostatné ověření',
    title: 'Kterou větu dáte do výroční zprávy?',
    scenario: 'Vzdělávací agentura tvrdí, že na podzim odevzdala projekt větší část účastníků. Ověřte tvrzení na nových údajích.',
    exhibit: workshop,
    options: ['Podíl odevzdaných projektů stoupl o polovinu, protože 12 je o polovinu více než 8.', 'Na podzim projekt odevzdalo více lidí, ale jejich podíl klesl ze 40 % na 30 %.', 'Podíl odevzdaných projektů zůstal stejný, protože na podzim byl kurz větší.'],
    feedback: ['Počet vzrostl, ale podzimní skupina měla dvakrát více lidí. Vypočítejte zvlášť 8/20 a 12/40.', 'Přesně. Absolutní počet stoupl o čtyři. Podíl ve větší skupině přitom klesl o deset procentních bodů.', 'Velikost skupiny sama výsledek neurčuje. V jarním běhu odpovídá 8 z 20 čtyřiceti procentům. Spočítejte podzimní podíl.'],
    correct: 1,
};

function emptyProgress() {
    return { version: 1, lessonId: LESSON.id, page: 0, answers: [[], [], []] };
}
function pathFor(progress) {
    return progress.answers[0][0] === diagnostic.correct ? 'challenge' : 'guided';
}
function questionFor(page, progress) {
    if (page === 0) return diagnostic;
    if (page === 1) return pathFor(progress) === 'challenge' ? challenge : guided;
    return transfer;
}
function canAdvance(progress) {
    if (progress.page >= 3) return false;
    const attempts = progress.answers[progress.page];
    if (progress.page === 0) return attempts.length === 1;
    return attempts.includes(questionFor(progress.page, progress).correct);
}
export function answerQuestion(progress, option) {
    if (progress.page >= 3 || canAdvance(progress) || !Number.isInteger(option) || option < 0 || option > 2) return progress;
    const attempts = progress.answers[progress.page];
    if (attempts.includes(option)) return progress;
    const answers = progress.answers.map((row, i) => i === progress.page ? [...row, option] : row);
    return { ...progress, answers };
}
export function advanceLesson(progress) {
    return canAdvance(progress) ? { ...progress, page: progress.page + 1 } : progress;
}
// Replay stored choices so partial / older snapshots cannot skip learning steps or inflate scores.
export function restoreProgress(saved) {
    let progress = emptyProgress();
    if (!saved || saved.lessonId !== LESSON.id || saved.version !== 1 || !Array.isArray(saved.answers) ||
        !Number.isInteger(saved.page) || saved.page < 0 || saved.page > 3) return progress;
    for (let page = 0; page <= Math.min(saved.page, 2); page++) {
        if (!Array.isArray(saved.answers[page])) break;
        for (const option of saved.answers[page].slice(0, 3)) progress = answerQuestion(progress, option);
        if (page === saved.page || !canAdvance(progress)) break;
        progress = advanceLesson(progress);
    }
    return progress;
}
export function lessonResult(progress) {
    if (progress.page !== 3) return null;
    const correct = progress.answers.filter((row, index) => row[0] === questionFor(index, progress).correct).length;
    return { lessonId: LESSON.id, completed: true, score: Math.round(100 * correct / 3), path: pathFor(progress), correct, total: 3 };
}
function percentage(count, total) {
    return Math.round(100 * count / total);
}
function evidenceFigure(exhibit, mode) {
    const showRates = mode === 'rate';
    // On the counts view, scale both bars against the larger cohort for an honest visual comparison.
    const max = showRates ? 100 : Math.max(...exhibit.rows.map(row => row[2]));
    return `<figure class="al-evidence">
        <figcaption><strong>${exhibit.title}</strong><span>${exhibit.caption}</span></figcaption>
        <div class="al-switch" role="group" aria-label="Zobrazení výkazu">
            <button type="button" data-mode="count" aria-pressed="${!showRates}">Počty</button>
            <button type="button" data-mode="rate" aria-pressed="${showRates}">Podíly</button>
        </div>
        <div class="al-chart">${exhibit.rows.map(([label, count, total]) => {
            const rate = percentage(count, total);
            return `<div class="al-series"><div><span>${label}</span><strong>${showRates ? `${rate} %` : `${count} z ${total}`}</strong></div>
                <progress aria-label="${label}" aria-valuetext="${count} z ${total} ${exhibit.measure}, ${rate} %" max="${max}" value="${showRates ? rate : count}"></progress></div>`;
        }).join('')}</div></figure>`;
}

const workedExample = `<details class="al-film"><summary>Jak spočítat rozdíl podílů <span>Video · 18 s</span></summary>
    <video controls playsinline preload="none" width="854" height="480" aria-label="Výpočet rozdílu podílů na příkladu dvou skupin. Video s českými titulky bez zvuku.">
        <source src="./podily.webm" type="video/webm">Celý postup najdete v textovém přepisu pod videem.
    </video>
    <details class="al-transcript"><summary>Textový přepis videa</summary>
        <ol><li>Ve skupině A dokončilo úkol 6 z 10 účastníků. Podíl je 6 ÷ 10 × 100 = 60 %.</li>
        <li>Ve skupině B dokončilo úkol 8 z 10 účastníků. Podíl je 8 ÷ 10 × 100 = 80 %.</li>
        <li>Podíl ve skupině B je vyšší o 80 − 60 = 20 procentních bodů.</li></ol></details></details>`;

// The host owns authentication and persistence. Mounting a restored completion never posts a new result.
export function mountLesson(container, { progress: saved, onProgress, onComplete } = {}) {
    let progress = restoreProgress(saved);
    let mode = 'count';
    let narration = null;
    let disposed = false;
    const view = container.ownerDocument.defaultView;
    const speech = view.speechSynthesis;
    const voice = () => speech?.getVoices().find(v => v.localService && /^cs(?:[-_]|$)/i.test(v.lang));
    const root = container.ownerDocument.createElement('section');
    root.className = 'ante-lesson';
    root.setAttribute('aria-label', LESSON.title);
    container.replaceChildren(root);
    function updateAudio() {
        const button = root.querySelector('[data-audio]');
        if (!button) return;
        button.hidden = !(view.SpeechSynthesisUtterance && voice());
        button.textContent = narration ? 'Zastavit poslech' : 'Přečíst nahlas';
    }
    function stopAudio() {
        if (!narration) return;
        narration = null;
        speech.cancel();
        updateAudio();
    }
    function toggleAudio() {
        if (narration) return stopAudio();
        const localVoice = voice();
        if (!localVoice || !view.SpeechSynthesisUtterance || progress.page >= 3) return;
        const q = questionFor(progress.page, progress);
        const exhibit = q.exhibit;
        const text = [q.title, q.scenario, q.quote, exhibit?.caption,
            ...(exhibit?.rows || []).map(([label, count, total]) => `${label}. ${count} z ${total} ${exhibit.measure}.`),
            ...q.options.map((option, i) => `Možnost ${i + 1}. ${option}`), root.querySelector('.al-feedback')?.textContent].filter(Boolean).join(' ');
        const utterance = new view.SpeechSynthesisUtterance(text);
        utterance.voice = localVoice;
        utterance.lang = localVoice.lang;
        utterance.onend = utterance.onerror = () => {
            if (narration !== utterance) return;
            narration = null;
            updateAudio();
        };
        narration = utterance;
        updateAudio();
        speech.speak(utterance);
    }
    function render() {
        const result = lessonResult(progress);
        if (result) {
            root.innerHTML = `<div class="al-complete"><p class="al-kicker">Lekce dokončena</p><h2 tabindex="-1">Jak ověřit tvrzení AI</h2>
                <p>Prověřili jste dva modelové výkazy. V druhém výkazu odevzdalo projekt více lidí, přesto jejich podíl klesl.</p>
                <p><strong>${result.correct} ze 3</strong> správně na první pokus. Prošli jste ${result.path === 'guided' ? 'výpočtem s oporou' : 'interpretací výsledků'}.</p>
                <h3>Pro příští práci s AI</h3><ol><li>Vyžádejte si původní zdroj.</li><li>Zkontrolujte, vůči čemu se počítá podíl.</li><li>Oddělte popis výsledku od vysvětlení příčiny.</li></ol></div>`;
            return;
        }
        const q = questionFor(progress.page, progress);
        const attempts = progress.answers[progress.page];
        const last = attempts.at(-1);
        const ready = canAdvance(progress);
        const feedback = last === undefined ? '' : `<div class="al-feedback" tabindex="-1"><strong>${last === q.correct ? 'Správně.' : progress.page === 0 ? 'Podívejte se do výkazu.' : 'Zkuste jiný závěr.'}</strong><p>${q.feedback[last]}</p></div>`;
        // All interpolated copy is authored above. Learner-supplied values are normalized numbers and enums.
        root.innerHTML = `<div class="al-top"><p class="al-kicker">${q.label} · ${progress.page + 1} ze 3</p><button class="al-audio" data-audio type="button" hidden>Přečíst nahlas</button></div>
            <h2 tabindex="-1">${q.title}</h2><p class="al-scenario">${q.scenario}</p>
            ${q.quote ? `<blockquote>${q.quote}</blockquote>` : ''}
            ${q.exhibit ? `<div class="al-exhibit">${evidenceFigure(q.exhibit, mode)}</div>` : ''}
            ${q === guided || (q === transfer && last !== undefined && !ready) ? workedExample : ''}
            <form><fieldset><legend class="al-sr-only">${q.title}</legend>${q.options.map((option, i) => `<label class="al-option${attempts.includes(i) ? ' al-used' : ''}">
                <input type="radio" name="choice" value="${i}" required ${ready || attempts.includes(i) ? 'disabled' : ''} ${i === last && ready ? 'checked' : ''}><span>${option}</span></label>`).join('')}</fieldset>
                ${feedback}
                <button class="al-primary" type="${ready ? 'button' : 'submit'}" ${ready ? 'data-next' : ''}>${ready ? (progress.page === 2 ? 'Dokončit lekci' : 'Pokračovat') : 'Vyhodnotit odpověď'}</button></form>`;
        updateAudio();
    }
    function persist(next, focus) {
        if (next === progress) return;
        stopAudio();
        progress = next;
        render();
        root.querySelector(focus)?.focus();
        onProgress?.(structuredClone(progress));
        const result = lessonResult(progress);
        if (result) onComplete?.(result);
    }
    function handleClick(event) {
        const button = event.target.closest('button');
        if (!button) return;
        if (button.hasAttribute('data-audio')) toggleAudio();
        if (button.hasAttribute('data-next')) { mode = 'count'; persist(advanceLesson(progress), 'h2'); }
        if (button.hasAttribute('data-mode')) {
            mode = button.dataset.mode;
            root.querySelector('.al-exhibit').innerHTML = evidenceFigure(questionFor(progress.page, progress).exhibit, mode);
            root.querySelector(`[data-mode="${mode}"]`).focus();
        }
    }
    function handleSubmit(event) {
        event.preventDefault();
        const selected = root.querySelector('input:checked:not(:disabled)');
        if (selected) persist(answerQuestion(progress, Number(selected.value)), '.al-feedback');
    }
    root.addEventListener('click', handleClick);
    root.addEventListener('submit', handleSubmit);
    speech?.addEventListener('voiceschanged', updateAudio);
    render();
    return function dispose() {
        if (disposed) return;
        disposed = true;
        stopAudio();
        speech?.removeEventListener('voiceschanged', updateAudio);
        root.removeEventListener('click', handleClick);
        root.removeEventListener('submit', handleSubmit);
        root.remove();
    };
}
