import { LitElement, html, nothing } from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import '../../case-studio/school-summary.js';
import '../../case-studio/licence.js';
import { supportTopics } from '../../services/professional-growth.js';
import '../../components/module-guide.js';
import { leadershipJourneys } from '../../shared/journeys/professional.mjs';
import './university-frameworks.js';

const sections = { decisions:'K rozhodnutí', learning:'Výuka a odborný výcvik', plans:'Plány kvality', support:'Metodická podpora', pairs:'Mentorské dvojice', offers:'Partnerské stáže', frameworks:'Kompetenční rámce' };
const planStates = { planned: 'Naplánováno', active: 'Probíhá', reviewed: 'Vyhodnoceno' };
const offerStates = { proposed: 'Čeká na posouzení', approved: 'Schváleno pro učitele', declined: 'Neschváleno' };
const criteria = {
    'Plánování výuky': 'Příprava spojuje výukový cíl s konkrétním úkolem a dokladem o jeho zvládnutí.',
    'Výukové metody': 'Učitelé zdůvodní volbu postupu a z práce ve třídě doloží, jak žáci na postup reagovali.',
    'Formativní hodnocení': 'Žáci dostanou konkrétní zpětnou vazbu a příležitost podle ní dopracovat úkol.',
    'Odborný výcvik': 'Praktická úloha obsahuje názornou ukázku, kritérium výsledku a prostor pro samostatnou práci.',
    'Spolupráce týmu': 'Společná příprava má dohodnutý cíl a tým se vrací k dokladu z realizované výuky.',
    'Profesní rozvoj': 'Učitelé mohou zvolený postup vyzkoušet ve výuce a dobrovolně sdílet poznatky s kolegy.',
    'Podpora žáků': 'Žák zná způsob, jak požádat o pomoc, a dostává srozumitelný další krok.',
    'Digitální vzdělávání': 'Digitální nástroj má vymezený vzdělávací účel a dostupnou alternativu pro žáka.',
    'Spolupráce se zaměstnavateli': 'Škola a pracoviště si předem potvrdí vzdělávací přínos spolupráce a společně ho vyhodnotí.',
    'Bezpečnost prostředí': 'Odpovědná osoba ověřuje potřebné organizační podklady a eviduje dohodnutá opatření.'
};
const collator = new Intl.Collator('cs', { sensitivity: 'base' });
const sortLabel = (rows, key) => [...rows].sort((a, b) => collator.compare(a[key] || '', b[key] || ''));
const newPlan = () => ({ id: crypto.randomUUID(), version: 0, title: '', criterion: '', action: '', due: '', evidence: '', status: 'planned' });
const dateLabel = value => {
    const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || '');
    return parts ? Number(parts[3]) + '. ' + Number(parts[2]) + '. ' + parts[1] : 'Termín neurčen';
};

function visibleSummary(raw) {
    if (!raw || !Array.isArray(raw.topics) || !Number.isInteger(raw.threshold) || raw.threshold < 5)
        throw Error('Souhrn nemá ověřitelné údaje o ochranné hranici.');
    const topics = raw.topics.filter(row => row && Object.hasOwn(supportTopics, row.topic)
        && Number.isSafeInteger(row.count) && row.count >= raw.threshold);
    return { threshold: raw.threshold, topics: [...topics].sort((a, b) => b.count - a.count || collator.compare(supportTopics[a.topic], supportTopics[b.topic])) };
}

const isCount = value => Number.isSafeInteger(value) && value >= 0;
const activityMeasures = {
    classes: 'Evidované třídy školy', publishedAssignments: 'Zveřejněná zadání v institucionálních třídách',
    photoAssignments: 'Fotografická zadání v propojených skupinách'
};
const workMeasures = {
    contributors: 'Přispívající žáci', submitted: 'Evidovaná odevzdání', reviewed: 'Posouzené práce',
    revisions: 'Práce vrácené k dopracování', reflections: 'Doložené reflexe'
};
function visibleLearning(raw) {
    if (!raw || !Object.keys(activityMeasures).every(key => isCount(raw[key])) || !Number.isSafeInteger(raw.threshold) || raw.threshold < 5)
        throw Error('Školní evidence neobsahuje ověřené počty.');
    const { classes, publishedAssignments, photoAssignments, threshold } = raw;
    let outcome = null;
    if (raw.outcome && isCount(raw.outcome.contributors) && raw.outcome.contributors >= threshold
        && isCount(raw.outcome.submitted) && raw.outcome.submitted >= raw.outcome.contributors) {
        const { contributors, submitted } = raw.outcome;
        outcome = { contributors, submitted };
        for (const key of ['reviewed', 'revisions', 'reflections']) {
            const count = raw.outcome[key];
            outcome[key] = count === 0 || (isCount(count) && count >= threshold) ? count : null;
        }
    }
    const scope = typeof raw.scope === 'string' && raw.scope.trim() ? raw.scope : 'Podkladem jsou třídy této instituce, zveřejněná třídní zadání a fotografická zadání skupin propojených se školou.';
    return { classes, publishedAssignments, photoAssignments, threshold, outcome, scope };
}

class GrowthLeadership extends LitElement {
    static properties = {
        uid: { attribute: false }, api: { attribute: false }, school: { attribute: false },
        _tab: { state: true }, _pages: { state: true }, _busy: { state: true }, _errors: { state: true },
        _message: { state: true }, _saving: { state: true }, _draft: { state: true },
        _kind: { state: true }, _mentee: { state: true }, _mentor: { state: true }, _confirmEnd: { state: true },
        _question: { state: true }, _answerType: { state: true }, _printRows: { state: true }
    };

    constructor() {
        super();
        this._tab = 'decisions';
        this._context = null;
        this._reset();
    }
    createRenderRoot() { return this; }

    _reset() {
        this._pages = {};
        this._busy = {};
        this._errors = {};
        this._reads = {};
        this._saving = '';
        this._message = {};
        this._draft = null;
        this._offerFocus = '';
        this._kind = 'induction';
        this._mentee = '';
        this._mentor = '';
        this._confirmEnd = null;
        this._question = '';
        this._answerType = '';
        this._printRows = [];
    }
    connectedCallback() {
        super.connectedCallback();
        this.requestUpdate();
    }
    disconnectedCallback() {
        this._context = null;
        super.disconnectedCallback();
    }
    willUpdate() {
        if (this._current(this._context)) return;
        this._reset();
        this._context = this.uid && this.api && this.school?.role === 'admin'
            ? { uid: this.uid, api: this.api, school: this.school, id: this.school.id } : null;
        if (this._context) this._load(this._tab);
    }
    _current(context) {
        return Boolean(context && this.isConnected && this._context === context && this.uid === context.uid
            && this.api === context.api && this.school?.id === context.id && this.school?.role === 'admin');
    }

    async _load(tab) {
        if (tab === 'frameworks') return;
        if (tab === 'decisions') {
            await Promise.all(['plans','offers','support'].map(section => this._load(section)));
            return;
        }
        const scope = this._context;
        if (!this._current(scope)) return;
        const ticket = this._reads[tab] = (this._reads[tab] || 0) + 1;
        this._busy = { ...this._busy, [tab]: true };
        this._errors = { ...this._errors, [tab]: '' };
        const { school, api } = scope;
        try {
            let result;
            if (tab === 'support') result = visibleSummary(await api.supportSummary(school));
            if (tab === 'learning') result = visibleLearning(await api.learningSummary(school));
            if (tab === 'plans') result = sortLabel(await api.plans(school), 'title');
            if (tab === 'offers') result = sortLabel(await api.offers(school), 'title');
            if (tab === 'pairs') {
                const [people, pairs] = await Promise.all([api.people(school), api.pairs(school)]);
                result = { people: sortLabel(people, 'displayName'), pairs };
            }
            if (this._current(scope) && this._reads[tab] === ticket) this._pages = { ...this._pages, [tab]: result };
        } catch (error) {
            if (this._current(scope) && this._reads[tab] === ticket) {
                this._pages = { ...this._pages, [tab]: undefined };
                const code = String(error?.code || '').split('/').pop();
                const reason = code === 'resource-exhausted' ? 'Rozsah školy překročil limit přehledu. Dílčí počty se nezobrazují.'
                    : code === 'permission-denied' ? 'K této evidenci nemá účet oprávnění. Přístup může ověřit správce instituce.'
                    : 'Údaje se nepodařilo načíst. Zkontrolujte připojení a přístup ke škole.';
                this._errors = { ...this._errors, [tab]: reason };
            }
        } finally {
            if (this._current(scope) && this._reads[tab] === ticket) this._busy = { ...this._busy, [tab]: false };
        }
    }

    _select(tab) {
        this._tab = tab;
        this._offerFocus = '';
        this._confirmEnd = null;
        if (!this._busy[tab]) this._load(tab);
    }
    async _change(tab, write, success, after) {
        const scope = this._context;
        if (!this._current(scope) || this._saving) return;
        this._saving = tab;
        this._message = { ...this._message, [tab]: null };
        try {
            await write(scope.api, scope.school);
            if (!this._current(scope)) return;
            after?.();
            this._message = { ...this._message, [tab]: { text: success } };
            await this._load(tab);
        } catch (error) {
            if (!this._current(scope)) return;
            const provisional = (error?.message || '').startsWith('Záznam byl mezitím změněn');
            const reason = provisional
                ? 'Záznam se mezitím změnil. Obnovte přehled a porovnejte svůj návrh s poslední uloženou verzí.'
                : 'Změna se neuložila. Ověřte připojení a oprávnění, případně obnovte přehled.';
            this._message = { ...this._message, [tab]: { text: reason, error: true } };
        } finally {
            if (this._current(scope)) this._saving = '';
        }
    }

    _lookUp(e) {
        e.preventDefault();
        const q = this._question.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase();
        if (!q) return;
        const intents = [
            ['unsupported', /bozp|bezpecnost|\bsvp\b|kompetenc|zvlad|rocnik|pricin|odmen|kvalit[a-y] ucitel|vykon jednotliv|kter[yi] (ucitel|zak)|\bkdo\b/],
            ['offers', /staz|partner|zamestnavatel/],
            ['plans', /plan|priorit|termin kontroly/],
            ['pairs', /mentor|uvadejic|provazejic/],
            ['support', /podpor|vzdelava|metodick|skoleni/],
            ['learning', /vyuk|vycvik|zadani|odevzda|dopracova|trid|fotograf|reflex.*zak/]
        ];
        this._answerType = intents.find(([, match]) => match.test(q))?.[0] || 'unsupported';
        if (this._answerType !== 'unsupported' && !this._busy[this._answerType]) this._load(this._answerType);
    }
    _answer() {
        const kind = this._answerType;
        if (!kind) return nothing;
        if (kind === 'unsupported') return html`<p class="growth-note" role="status">Pro tento dotaz zde chybějí ověřitelné podklady. Můžete se ptát na metodickou podporu, plány, mentory, stáže nebo doložené aktivity výuky.</p>`;
        if (this._busy[kind]) return html`<p role="status">Načítám podklady k dotazu…</p>`;
        if (this._errors[kind]) return html`<p class="growth-error" role="alert">Podklady k dotazu jsou momentálně nedostupné.</p>`;
        const data = this._pages[kind];
        if (!data) return nothing;
        let answer;
        if (kind === 'support') answer = data.topics.length
            ? 'Za celou školu lze podle dobrovolných žádostí nabídnout podporu v těchto tématech: ' + data.topics.map(r => supportTopics[r.topic] + ' (' + r.count + ')').join(', ') + '.'
            : 'Z dobrovolných žádostí školy zatím nevychází žádné téma se zveřejnitelným počtem.';
        if (kind === 'plans') answer = 'V evidenci rozvoje školy jsou tyto počty plánů podle stavu: ' +
            Object.entries(planStates).map(([k, v]) => v + ' (' + data.filter(x => x.status === k).length + ')').join(', ') + '.';
        if (kind === 'offers') answer = 'Z ' + data.length + ' evidovaných nabídek partnerských pracovišť čeká na posouzení ' +
            data.filter(x => x.status === 'proposed').length + '.';
        if (kind === 'pairs') answer = 'Školní evidence obsahuje ' + data.pairs.filter(x => x.kind === 'induction').length +
            ' přiřazení v adaptaci a ' + data.pairs.filter(x => x.kind === 'placement').length + ' přiřazení na praxi studentů učitelství.';
        if (kind === 'learning') answer = 'Evidované třídy: ' + data.classes + '. Zveřejněná zadání v institucionálních třídách: ' +
            data.publishedAssignments + '. Fotografická zadání v propojených skupinách: ' + data.photoAssignments + '. ' +
            (data.outcome ? 'Počet evidovaných odevzdání: ' + data.outcome.submitted + '. Přispívající žáci: ' + data.outcome.contributors + '.'
                : 'Souhrn prací žáků je dostupný od ' + data.threshold + ' různých přispívajících žáků.');
        return html`<div class="growth-prompt" role="status"><p>${answer}</p>
            ${kind === 'support' ? html`<p class="growth-meta">Podkladem jsou žádosti za celou instituci. Pod hranicí ${data.threshold} učitelů se téma nezobrazuje. Členění podle oboru není dostupné.</p>`
                : html`<p class="growth-meta">Zdrojem je školní evidence v části ${sections[kind]}. Počty zachycují pouze vložené záznamy.</p><button type="button" class="growth-secondary" @click=${() => this._select(kind)}>Otevřít podklady</button>`}</div>`;
    }
    _support(summary) {
        return html`<section class="growth-section"><h2>O jakou podporu učitelé požádali?</h2>
            <p class="growth-note">Zdrojem jsou dobrovolné žádosti učitelů této školy. Téma se zobrazí od ${summary.threshold} různých učitelů. Z počtů nelze určit potřeby všech vyučujících ani jednotlivých oborů.</p>
            ${summary.topics.length ? html`<ul class="growth-list">${summary.topics.map(row => html`<li><h3>${supportTopics[row.topic]}</h3>
                <p>Počet žádajících učitelů: <strong>${row.count}</strong></p><button class="growth-secondary" @click=${() => this._startSupportPlan(row.topic)} ?disabled=${!!this._draft || !!this._saving}>Připravit rozvojový plán</button></li>`)}</ul>`
                : html`<p>Žádné téma zatím nedosáhlo hranice pro zobrazení.</p>`}
            </section>`;
    }
    _startSupportPlan(topic) {
        if (this._draft || this._saving) return;
        this._draft = { ...newPlan(), title: 'Metodická podpora · ' + supportTopics[topic] };
        this._select('plans');
    }

    _decisions() {
        const plans = (this._pages.plans || []).filter(row => row.status !== 'reviewed')
            .sort((a,b) => (a.due || '9999').localeCompare(b.due || '9999') || collator.compare(a.title,b.title));
        const offers = (this._pages.offers || []).filter(row => row.status === 'proposed');
        const topics = this._pages.support?.topics || [];
        const row = (title,context,action,run,blocked=false) => html`<li><div><strong>${title}</strong><p>${context}</p></div>
            <button type="button" class="growth-secondary" @click=${run} ?disabled=${!!this._saving || blocked}>${action}</button></li>`;
        const section = (key,title,view,empty) => html`<section><h3>${title}</h3>
            ${this._errors[key] ? html`<p role="alert">${this._errors[key]} <button type="button" class="growth-secondary" @click=${()=>this._load(key)}>Načíst znovu</button></p>`
                : this._busy[key] ? html`<p role="status">Načítám školní evidenci…</p>` : view.length ? html`<ul>${view}</ul>` : html`<p>${empty}</p>`}</section>`;
        return html`<section class="school-agenda" aria-label="Rozhodnutí vedení"><style>
            .school-agenda{border-top:2px solid var(--studio-ink,#282628);margin-block:1.5rem;padding-top:1rem}
            .school-agenda h2{font-size:clamp(1.65rem,3.8vw,3rem);line-height:1.1;letter-spacing:-.045em;font-weight:650;margin:0 0 1.65rem}
            .school-agenda section{display:grid;grid-template-columns:minmax(9rem,1fr) minmax(0,3fr);gap:1rem;border-top:1px solid var(--studio-rule,#d5cfcc);padding:1rem 0 1.3rem}
            .school-agenda section h3{margin:0;color:var(--studio-deep,#782d43);font-size:1.02rem}.school-agenda p{color:var(--studio-muted,#605b59);margin:.2rem 0}
            .school-agenda ul{padding:0;margin:0;list-style:none}.school-agenda li{display:flex;align-items:start;gap:1rem;justify-content:space-between;padding:0 0 .65rem}
            .school-agenda li+li{padding-top:.6rem;border-top:1px solid var(--studio-rule,#d5cfcc)}.school-agenda button{flex:none}
            @media(max-width:650px){.school-agenda section{grid-template-columns:1fr;gap:.45rem}.school-agenda li{flex-wrap:wrap}}
            </style><h2>Co potřebuje rozhodnutí školy</h2>
            ${section('offers','Partnerská pracoviště',offers.slice(0,3).map(offer=>row(offer.title,
                offer.date?dateLabel(offer.date)+' · Nabídka čeká na schválení.':'Nabídka čeká na schválení.',
                'Posoudit nabídku',()=>{this._select('offers');this._offerFocus=offer.id;})), 'Aktuálně žádná nabídka nečeká na posouzení.')}
            ${section('plans','Kontroly plánů',plans.slice(0,3).map(plan=>row(plan.title,dateLabel(plan.due)+' · '+planStates[plan.status],
                'Otevřít plán',()=>{this._select('plans');this._draft ||= {...plan};},this._draft && this._draft.id!==plan.id)), 'Škola nemá otevřený rozvojový plán.')}
            ${section('support','Žádosti o podporu',topics.slice(0,2).map(topic=>row(supportTopics[topic.topic],
                'O podporu v tomto tématu požádalo '+topic.count+' učitelů.','Připravit opatření',()=>this._startSupportPlan(topic.topic),!!this._draft)),
                'Zatím žádné téma nedosáhlo hranice pro zveřejnění.')}
        </section>`;
    }

    _planForm() {
        const d = this._draft;
        const current = this._pages.plans?.find(x => x.id === d.id);
        const stale = current && d.version !== current.version;
        return html`<form class="growth-form growth-section" @submit=${this._savePlan}>
            <h2>${d.version ? 'Upravit rozvojový plán' : 'Nový rozvojový plán'}</h2>
            ${stale ? html`<div class="growth-note"><h3>Novější uložená verze</h3>${this._planBody(current)}
                <button class="growth-secondary" type="button" @click=${() => { this._draft = { ...d, version: current.version }; }}>Použít můj návrh jako další verzi</button></div>` : nothing}
            <fieldset class="growth-form" ?disabled=${this._saving === 'plans'}>
            <label>Název priority<input name="title" maxlength="200" required .value=${d.title} @input=${e => { d.title = e.target.value; }}></label>
            <label>Náměty školy pro hodnoticí kritérium<select name="template" @change=${e => { if (Object.hasOwn(criteria,e.target.value)) this._draft = { ...d, criterion: criteria[e.target.value] }; }}>
              <option value="">Vlastní kritérium</option>${Object.keys(criteria).map(key => html`<option value=${key}>${key}</option>`)}</select></label>
            <label>Hodnoticí kritérium<textarea name="criterion" maxlength="4000" required .value=${d.criterion} @input=${e => { d.criterion = e.target.value; }}></textarea></label>
            <label>Akce a indikátor výsledku<textarea name="action" maxlength="4000" required .value=${d.action} @input=${e => { d.action = e.target.value; }}></textarea></label>
            <div class="growth-fields"><label>Termín kontroly<input name="due" type="date" .value=${d.due} @input=${e => { d.due = e.target.value; }}></label>
            <label>Stav plánu<select name="status" @change=${e => { d.status = e.target.value; }}>
            ${Object.entries(planStates).map(([id,label]) => html`<option value=${id} ?selected=${d.status === id}>${label}</option>`)}</select></label></div>
            <label>Doklady a zjištění<textarea name="evidence" maxlength="4000" .value=${d.evidence} @input=${e => { d.evidence = e.target.value; }}></textarea></label>
            <div class="growth-actions"><button class="growth-primary" ?disabled=${!!this._saving || stale}>Uložit plán</button>
                <button type="button" class="growth-secondary" ?disabled=${!!this._saving} @click=${() => { this._draft = null; }}>Zavřít bez uložení</button></div></fieldset></form>`;
    }
    _savePlan(e) {
        e.preventDefault();
        const d = this._draft;
        const fields = { title: d.title.trim(), criterion: d.criterion.trim(), action: d.action.trim(), evidence: d.evidence.trim(), due: d.due, status: d.status };
        if (!fields.title || !fields.criterion || !fields.action) {
            this._message = { ...this._message, plans: { error: true, text: 'Doplňte název, hodnoticí kritérium a konkrétní akci.' } };
            return;
        }
        this._change('plans', (api, school) => api.savePlan(school, d.id, d.version, fields),
            'Rozvojový plán byl uložen.', () => { this._draft = null; });
    }
    _planBody(row) {
        return html`<p class="growth-meta">${planStates[row.status] || 'Neznámý stav'} · ${dateLabel(row.due)}</p>
           <p><strong>Kritérium</strong><br>${row.criterion}</p><p><strong>Akce a indikátor</strong><br>${row.action}</p>
           <p><strong>Doklady a zjištění</strong><br>${row.evidence || 'Zatím bez záznamu.'}</p>`;
    }
    async _openPrint(rows) {
        this._printRows = [...rows];
        await this.updateComplete;
        this.querySelector('dialog.growth-print')?.showModal();
    }
    _plans(rows) {
        return html`<section class="growth-section"><h2>Vlastní hodnocení školy</h2>
            <p>Ke každé prioritě zaznamenejte kritérium, krok ve výuce a ukazatel, podle kterého tým posoudí výsledek.</p>
            <div class="growth-actions"><button class="growth-primary" ?disabled=${!!this._draft || !!this._saving}
                @click=${() => { this._draft = newPlan(); }}>Nový plán</button>
                ${rows.length ? html`<button class="growth-secondary" @click=${() => this._openPrint(rows)}>Exportovat plány</button>` : nothing}</div>
            ${rows.length ? html`<ul class="growth-list">${rows.map(row => html`<li><h3>${row.title}</h3>${this._planBody(row)}
                <button class="growth-secondary" aria-label=${'Upravit plán ' + row.title} ?disabled=${!!this._draft || !!this._saving}
                    @click=${() => { this._draft = { ...row }; }}>Upravit plán</button></li>`)}</ul>`
                : html`<p class="growth-meta">Škola zatím nezaznamenala žádný rozvojový plán.</p>`}
            <p class="growth-meta">Plány slouží jako pracovní podklad pro vlastní hodnocení školy.</p>
            </section>`;
    }

    _pairs({ people, pairs }) {
        const names = new Map(people.map(person => [person.id, person.displayName || person.id]));
        const assigned = new Set(pairs.map(p => p.teacherId));
        const firstRole = this._kind === 'placement' ? 'student' : 'teacher';
        const first = people.filter(p => p.role === firstRole && !assigned.has(p.id));
        const second = people.filter(p => p.role === 'teacher' && p.id !== this._mentee);
        const valid = first.some(p => p.id === this._mentee) && second.some(p => p.id === this._mentor);
        const options = (rows, selected) => rows.map(p => html`<option value=${p.id} ?selected=${p.id === selected}>${p.displayName || p.id}</option>`);
        return html`<div class="growth-layout"><section class="growth-section"><h2>Aktivní přiřazení</h2>
            ${pairs.length ? html`<ul class="growth-list">${pairs.map(p => html`<li><h3>${names.get(p.teacherId) || 'Osoba s ukončeným členstvím'}</h3>
                <p>${p.kind === 'placement' ? 'Provázející učitel na pedagogické praxi' : 'Uvádějící učitel v adaptačním období'} · ${names.get(p.mentorId) || 'Osoba s ukončeným členstvím'}</p>
                ${this._confirmEnd?.teacherId === p.teacherId && this._confirmEnd.mentorId === p.mentorId && this._confirmEnd.kind === p.kind ? html`<p>Ukončením tohoto přiřazení mentor ztratí přístup ke společným záznamům dvojice.</p>
                    <div class="growth-actions"><button class="growth-secondary" ?disabled=${!!this._saving} @click=${() => this._change('pairs', (api, school) => api.finishPair(school, p), 'Přiřazení bylo ukončeno.', () => { this._confirmEnd = null; })}>Potvrdit ukončení</button>
                    <button class="growth-secondary" @click=${() => { this._confirmEnd = null; }}>Zpět</button></div>` :
                    html`<button class="growth-secondary" ?disabled=${!!this._saving} @click=${() => { this._confirmEnd = p; }}>Ukončit přiřazení</button>`}</li>`)}</ul>`
               : html`<p>Škola zatím nepřiřadila žádného mentora.</p>`}</section>
            <form class="growth-form growth-section" @submit=${e => {
                e.preventDefault();
                if (valid) this._change('pairs', (api, school) => api.assign(school, this._mentee, this._mentor, this._kind),
                    'Mentorská dvojice byla uložena.', () => { this._mentee = ''; this._mentor = ''; });
            }}><h2>Přiřadit mentora</h2><label>Účel spolupráce<select name="kind" ?disabled=${!!this._saving} @change=${e => { this._kind = e.target.value; this._mentee = ''; this._mentor = ''; }}>
                <option value="induction" ?selected=${this._kind === 'induction'}>Adaptace začínajícího učitele</option>
                <option value="placement" ?selected=${this._kind === 'placement'}>Pedagogická praxe studenta učitelství</option></select></label>
            <label>${firstRole === 'teacher' ? 'Začínající učitel' : 'Student učitelství na praxi'}<select name="mentee" required ?disabled=${!!this._saving}
                @change=${e => { this._mentee = e.target.value; this._mentor = ''; }}>
                <option value="" ?selected=${!this._mentee}>Vyberte osobu</option>${options(first, this._mentee)}</select></label>
            <label>${firstRole === 'teacher' ? 'Uvádějící učitel' : 'Provázející učitel'}<select name="mentor" required ?disabled=${!!this._saving} @change=${e => { this._mentor = e.target.value; }}>
                <option value="" ?selected=${!this._mentor}>Vyberte učitele</option>${options(second, this._mentor)}</select></label>
            <p class="growth-meta">${firstRole === 'teacher' ? 'Uvádějící učitel provází začínajícího kolegu adaptačním obdobím.' : 'Provázející učitel podporuje studenta učitelství během pedagogické praxe. Způsobilost a zařazení na praxi ověřuje škola.'}</p>
            <div class="growth-actions"><button class="growth-primary" ?disabled=${!valid || !!this._saving}>Uložit přiřazení</button></div></form></div>`;
    }

    _learning(data) {
        const metrics = (rows, counts) => html`<dl class="growth-list">${Object.entries(rows).map(([key,label]) =>
            html`<div class="growth-item"><dt>${label}</dt><dd><strong>${counts[key] === null ? 'Skryto' : counts[key]}</strong></dd></div>`)}</dl>`;
        return html`<div class="growth-layout"><section class="growth-section"><h2>Doložené výukové aktivity</h2>
            <p class="growth-meta">${data.scope}</p>
            ${metrics(activityMeasures, data)}</section>
            <section class="growth-section"><h2>Odevzdávání a zpětná vazba</h2>
            ${data.outcome ? html`${metrics(workMeasures, data.outcome)}
                <p class="growth-meta">Nula znamená, že mezi ověřenými odevzdáními není žádný odpovídající záznam. Hodnota „Skryto“ chrání údaj s méně než ${data.threshold} přispívajícími žáky.</p>` :
                html`<p class="growth-note">Souhrn je dostupný od ${data.threshold} různých přispívajících žáků. Pro tuto školu zatím není možné počty prací zveřejnit.</p>`}
            </section></div>
            <p class="growth-note">Přehled zachycuje činnosti zapsané v ANTE. Naplnění ŠVP, zvládnutí konkrétní dovednosti a splnění povinností BOZP vyžadují další doklady. Z počtů nelze určit příčinu výsledku.</p>`;
    }

    _offers(rows) {
        const visible=this._offerFocus ? rows.filter(row=>row.id===this._offerFocus) : rows;
        return html`<section class="growth-section"><h2>Nabídky partnerských pracovišť</h2>
            <p>Posuďte přínos nabídky pro výuku. Schválené nabídky se zpřístupní pedagogům této školy.</p>
            ${this._offerFocus ? html`<button type="button" class="growth-secondary" @click=${()=>{this._offerFocus='';this.requestUpdate();}}>Zobrazit všechny nabídky</button>` : nothing}
            ${visible.length ? html`<ul class="growth-list">${visible.map(row => html`<li><h3>${row.title}</h3>
                <p class="growth-meta">${offerStates[row.status] || 'Neznámý stav'} · ${dateLabel(row.date)}</p><p>${row.body}</p>
                <div class="growth-actions">${['approved','declined'].filter(s => s !== row.status).map(s =>
                    html`<button class=${s === 'approved' ? 'growth-primary' : 'growth-secondary'} ?disabled=${!!this._saving}
                        @click=${() => this._change('offers', (api, school) => api.reviewOffer(school, row, s), 'Stav nabídky byl uložen.')}>
                        ${s === 'approved' ? 'Schválit nabídku' : row.status === 'approved' ? 'Stáhnout schválení' : 'Neschválit nabídku'}</button>`)}</div></li>`)}</ul>`
                : html`<p class="growth-meta">Partnerská pracoviště zatím nepředložila žádnou nabídku.</p>`}</section>`;
    }

    _guide(tab, data) {
        let step;
        switch(tab) {
            case 'support': step = data?.topics.length ? 'plan' : 'read'; break;
            case 'plans': step = !this._draft ? 'choose' : this._draft.version ? 'evaluate' : 'write'; break;
            case 'pairs': step = this._mentee && this._mentor ? 'confirm' : 'choose'; break;
            case 'offers': step = data?.some(row=>row.status==='proposed') ? 'decide' : 'read'; break;
            case 'learning': step = data?.outcome ? 'read' : 'scope'; break;
            default: return nothing;
        }
        return html`<ante-module-guide .guide=${leadershipJourneys[tab]} .step=${step} audience="teacher"></ante-module-guide>`;
    }

    render() {
        if (!this.uid || !this.api || this.school?.role !== 'admin') return html`<p role="status">Pro přístup je nutné oprávnění vedení této školy.</p>`;
        const tab = this._tab, data = this._pages[tab], status = this._message[tab];
        return html`<div class="growth-workspace">
            <header><p class="growth-meta">${this.school.name}</p><h1 class="growth-title">Vedení školy</h1></header>
            <label class="school-area-choice">Oblast práce<select .value=${tab} @change=${e=>this._select(e.target.value)}>
                ${Object.entries(sections).map(([id,label])=>html`<option value=${id} ?selected=${id===tab}>${label}</option>`)}</select></label>
            <nav class="growth-tabs school-areas" aria-label="Oblasti vedení školy">${Object.entries(sections).map(([id,label]) =>
                html`<button type="button" aria-current=${id === tab ? 'page' : nothing} @click=${() => this._select(id)}>${label}</button>`)}</nav>
            ${this._guide(tab,data)}
            ${tab==='decisions' ? this._decisions() : nothing}
            ${tab === 'support' ? html`<form class="growth-form growth-section" @submit=${this._lookUp}><label>Dotaz nad školní evidencí
                <input type="search" maxlength="250" required placeholder="Jakou metodickou podporu učitelé žádají?"
                    .value=${this._question} @input=${e => { this._question = e.target.value; this._answerType = ''; }}></label>
                <div class="growth-actions"><button class="growth-secondary">Vyhledat v evidenci</button></div>${this._answer()}</form>` : nothing}
            ${status ? html`<p role=${status.error ? 'alert' : 'status'} class=${status.error ? 'growth-error' : 'growth-status'}>${status.text}</p>` : nothing}
            ${this._errors[tab] ? html`<p class="growth-error" role="alert">${this._errors[tab]}</p>` : nothing}
            ${tab === 'plans' && this._draft ? this._planForm() : nothing}
            ${this._busy[tab] ? html`<p role="status">Načítám podklady školy…</p>` : nothing}
            ${!data ? nothing : tab === 'support' ? this._support(data) : tab === 'plans' ? this._plans(data) : tab === 'pairs' ? this._pairs(data) : tab === 'learning' ? this._learning(data) : this._offers(data)}
            ${tab === 'frameworks' ? html`<university-frameworks manage .school=${this.school} .uid=${this.uid}></university-frameworks>` :
                html`<div class="growth-actions"><button class="growth-secondary" ?disabled=${this._busy[tab] || !!this._saving}
                @click=${() => this._load(tab)}>Obnovit přehled</button></div>`}
            <dialog class="growth-print" aria-label="Rozvojové plány k tisku" @close=${() => { this._printRows = []; }}>
                <h1>Rozvojové plány školy</h1><p>${this.school.name}</p>
                ${this._printRows.map(row => html`<article class="growth-record"><h2>${row.title}</h2>${this._planBody(row)}</article>`)}
                <div class="growth-actions"><button type="button" @click=${() => window.print()}>Tisk / uložit PDF</button>
                <button type="button" @click=${e => e.currentTarget.closest('dialog').close()}>Zavřít náhled</button></div></dialog>
         </div>`;
    }
}
customElements.define('growth-leadership', GrowthLeadership);
