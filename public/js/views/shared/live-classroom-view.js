import { LitElement, html, css, nothing } from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import { Localized } from '../../utils/localization-mixin.js';
import { auth } from '../../firebase-init.js';
import { answerPoll, classroomHost, closePoll, openPoll, ownedClassrooms, watchCurrent, watchHistory, watchRound } from '../../services/class-polls.js';

const copy = {
    cs: {
        title:'Živá učebna', intro:'Ověřte porozumění jednou otázkou pro celou třídu.', studentTitle:'Živá otázka', select:'Třída',
        loading:'Načítám hlasování…', noClass:'Nejprve vytvořte svou třídu v části Moje třídy.', waiting:'Učitel zatím neotevřel otázku.',
        question:'Otázka pro třídu', option:'Možnost', optional:'nepovinná', start:'Otevřít hlasování', close:'Uzavřít hlasování', open:'Otevřeno', closed:'Uzavřeno',
        count:'Počet odpovědí', newQuestion:'Další otázka', results:'Výsledky hlasování', notice:'Učitel vidí pouze součty. Dokud je hlasování otevřené, můžete volbu změnit.',
        pick:'Vyberte odpověď', saved:'Vaše uložená odpověď', noAnswer:'Neodpověděli jste.', failed:'Hlasování se nepodařilo načíst. Ověřte připojení a přístup ke třídě.',
        writeFailed:'Změnu se nepodařilo uložit. Zkontrolujte připojení a stav otázky.', invalid:'Napište otázku a dvě až čtyři různé možnosti.', retry:'Načíst znovu', recent:'Poslední otázky', current:'Aktuální otázka', activity:'Své žáky odkažte na Moje třídy a detail této třídy.',
        last:'Předchozí výsledky', none:'Zatím nikdo neodpověděl.', historyBack:'Zpět k aktuální otázce', busy:'Ukládám…', label:'Výsledek'
    },
    en: {
        title:'Live classroom', intro:'Check the whole class’s understanding with one question.', studentTitle:'Live question', select:'Class',
        loading:'Loading poll…', noClass:'Create your first class in My classes.', waiting:'Your teacher has not opened a question yet.',
        question:'Question for the class', option:'Option', optional:'optional', start:'Open poll', close:'Close poll', open:'Open', closed:'Closed',
        count:'Responses', newQuestion:'Next question', results:'Poll results', notice:'Your teacher sees totals only. You can change your choice while the poll is open.',
        pick:'Choose your answer', saved:'Your saved answer', noAnswer:'You did not answer.', failed:'Could not load the poll. Check your connection and class access.',
        writeFailed:'Could not save your change. Check your connection and the question status.', invalid:'Enter a question and two to four different choices.', retry:'Reload', recent:'Recent questions', current:'Current question', activity:'Ask learners to open this class in My classes.',
        last:'Previous results', none:'No responses yet.', historyBack:'Back to current question', busy:'Saving…', label:'Result'
    }
};

export class LiveClassroomView extends Localized(LitElement) {
    static properties = {
        audience: {}, groupId: {}, teacherId: {}, classes: {state:true}, phase: {state:true}, selected: {state:true},
        latest: {state:true}, recent: {state:true}, record: {state:true}, answer: {state:true}, pastId: {state:true},
        working: {state:true}, problem: {state:true}
    };
    static styles = css`
        :host { display:block; color:#192237; font:inherit; }
        *, *::before, *::after { box-sizing:border-box }
        main { max-width:52rem; margin:0 auto 2rem; }
        h1,h2,h3,p {margin:0} h1 {font-size:clamp(1.7rem,4vw,2.25rem);letter-spacing:-.04em}
        h2 {font-size:1.3rem;letter-spacing:-.025em} h3,legend {font-weight:700;font-size:1rem}
        p {line-height:1.5} .subtle {color:#46556e}
        .card {display:grid;gap:1rem;border:1px solid #dfe4eb;border-radius:12px;padding:clamp(1rem,3vw,1.5rem);background:white;margin-top:1rem}
        .row {display:flex;align-items:center;justify-content:space-between;gap:.8rem;flex-wrap:wrap}
        label {display:grid;gap:.35rem;font-weight:600} select,input,textarea,button {font:inherit}
        input,select,textarea {width:100%;padding:.55rem .65rem;color:inherit;background:white;border:1px solid #aeb8c9;border-radius:6px} textarea {resize:vertical;min-height:4rem}
        button {cursor:pointer;min-height:2.6rem;border:1px solid #aeb8c9;background:white;border-radius:7px;color:inherit;padding:.45rem .8rem}
        button:focus-visible,select:focus-visible,textarea:focus-visible,input:focus-visible {outline:3px solid #6366f1;outline-offset:2px}
        button:disabled {opacity:.55;cursor:default} .primary,button[aria-pressed=true] {color:white;background:#4338ca;border-color:#4338ca} .action {justify-self:start}
        fieldset {border:0;margin:0;padding:0;min-width:0} .options {display:grid;gap:.6rem} .options button {text-align:start}
        .status {font-size:.875rem; font-weight:700;color:#354767} .numbers {display:grid;gap:.65rem}
        .bar {height:.45rem;border-radius:.3rem;accent-color:#4f46e5;width:100%;display:block}
        .notice {background:#f4f5ff;border-radius:7px;padding:.65rem .85rem}
        .error {color:#9e2f26}.class-choice {max-width:27rem}
    `;
    constructor() {
        super();
        this.audience = 'student';
        this.classes = [];
        this.recent = [];
        this.phase = 'loading';
        this.selected = '';
        this.working = false;
        this.watchers = [];
        this.generation = 0;
    }
    get txt() { return this._currentLang === 'en' ? copy.en : copy.cs; }
    get teacher() { return this.audience === 'teacher'; }
    connectedCallback() {
        super.connectedCallback();
        if (this.hasUpdated) this.activate();
    }
    updated(changed) {
        if (changed.has('audience') || changed.has('groupId') || changed.has('teacherId')) this.activate();
    }
    disconnectedCallback() { this.reset(); super.disconnectedCallback(); }
    reset() {
        this.generation++;
        this.stopRound?.();
        this.stopRound = null;
        this.watchers.splice(0).forEach(stop => stop());
        this.latest = null; this.recent = []; this.pastId = null; this.record = null; this.answer = null;
        this.problem = null; this.working = false; this.phase = 'loading';
    }
    async activate() {
        this.reset();
        const generation = this.generation;
        try {
            if (this.teacher) {
                this.classes = await ownedClassrooms();
                if (generation !== this.generation) return;
                if (!this.classes.length) { this.phase = 'no-class'; return; }
                this.selected = this.classes.some(c => c.id === this.selected) ? this.selected : this.classes[0].id;
            }
            this.connect(this.teacher ? this.selected : this.groupId, this.teacher ? auth.currentUser.uid : this.teacherId);
        } catch { if (generation === this.generation) this.phase = 'failed'; }
    }
    connect(groupId, teacherId) {
        this.reset();
        if (!groupId || !teacherId) { this.phase = 'failed'; return; }
        this.selected = groupId;
        this.host = classroomHost(groupId, teacherId);
        const generation = this.generation;
        const fail = () => { if (generation === this.generation) this.phase = 'failed'; };
        this.watchers.push(watchCurrent(this.host, id => {
            if (generation !== this.generation) return;
            if (this.latest === id && this.phase !== 'loading') return;
            this.latest = id;
            if (!this.pastId) this.showRound(id);
        }, fail));
        if (this.teacher) this.watchers.push(watchHistory(this.host, list => {
            if (generation === this.generation) this.recent = list;
        }, fail));
    }
    showRound(id) {
        this.stopRound?.();
        const generation = this.generation;
        this.record = null; this.answer = null;
        if (!id) { this.phase = 'ready'; return; }
        this.phase = 'loading';
        const current = () => generation === this.generation && id === (this.pastId || this.latest);
        this.stopRound = watchRound(this.host, id, this.teacher,
            value => { if (current()) { this.record = value; this.phase = value ? 'ready' : 'failed'; } },
            value => { if (current()) this.answer = value; },
            () => { if (current()) this.phase = 'failed'; });
    }
    async perform(operation) {
        if (this.working) return;
        const generation = this.generation;
        this.working = true; this.problem = null;
        try { await operation(); }
        catch (e) { if (generation === this.generation) this.problem = e.message === 'invalid-question' ? 'invalid' : 'writeFailed'; }
        finally { if (generation === this.generation) this.working = false; }
    }
    start(event) {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        return this.perform(() => openPoll(this.host, data.get('question'), data.getAll('choice')));
    }
    form() {
        const c = this.txt;
        return html`<form class="card" @submit=${this.start}>
          ${this.latest ? html`<h2>${c.newQuestion}</h2>` : nothing}
          <label>${c.question}<textarea part="writing-field" name="question" required maxlength="240"></textarea></label>
          ${[1,2,3,4].map(i => html`<label>${c.option} ${i} ${i > 2 ? '('+c.optional+')' : ''}<input part="short-field" name="choice" ?required=${i<=2} maxlength="100"></label>`)}
          <button type="submit" class="primary action" ?disabled=${this.working}>${c.start}</button></form>`;
    }
    result() {
        const c = this.txt;
        if (!this.answer) return html`<p>${c.loading}</p>`;
        const counts = this.record.choices.map((_label,i) => this.answer['c' + i]);
        const total = counts.reduce((a,b) => a+b, 0);
        return html`<div class="numbers" aria-live="polite">
            <h3>${c.results}</h3><span>${c.count} · ${total}</span>
            ${!total ? html`<p class="subtle">${c.none}</p>` : nothing}
            ${this.record.choices.map((label,i) => html`<div><div class="row"><span>${label}</span><b>${counts[i]}</b></div>
                <progress class="bar" aria-label=${label} value=${counts[i]} max=${Math.max(1,total)}></progress></div>`)}</div>`;
    }
    poll() {
        const c = this.txt, isOpen = this.record.status === 'open';
        return html`<section class="card">
          <div class="row"><span class="status">${this.pastId ? c.last : c.current}</span><span class="status">${isOpen ? c.open : c.closed}</span></div>
          <h2>${this.record.question}</h2>
          ${this.teacher ? html`${this.result()}
             ${isOpen ? html`<button class="action" ?disabled=${this.working} @click=${() => this.perform(() => closePoll(this.host, this.latest))}>${c.close}</button>` : nothing}`
            : html`<p class="subtle">${c.notice}</p>
              ${isOpen ? html`<fieldset><legend>${c.pick}</legend><div class="options">
                ${this.record.choices.map((label,i) => html`<button type="button" aria-pressed=${String(this.answer?.choice === i)}
                  ?disabled=${this.working} @click=${() => this.perform(() => answerPoll(this.host, this.latest, i))}>${label}</button>`)}</div></fieldset>` : nothing}
              <p role="status">${this.answer ? c.saved + ' · ' + this.record.choices[this.answer.choice] : (isOpen ? '' : c.noAnswer)}</p>`}
          ${this.pastId ? html`<button class="action" @click=${() => { this.pastId = null; this.showRound(this.latest); }}>${c.historyBack}</button>` : nothing}
        </section>`;
    }
    render() {
        const c = this.txt;
        const old = this.recent.filter(row => row.id !== this.latest && row.status === 'closed');
        return html`<main aria-busy=${String(this.working)}>
            ${this.teacher ? html`<h1>${c.title}</h1><p class="subtle">${c.intro}</p>
              ${this.classes.length ? html`<div class="card"><label class="class-choice">${c.select}<select
                @change=${e => this.connect(e.target.value, auth.currentUser.uid)}>
                ${this.classes.map(row => html`<option value=${row.id} ?selected=${row.id === this.selected}>${row.name}</option>`)}</select></label><p class="subtle">${c.activity}</p></div>` : nothing}`
            : html`<h2>${c.studentTitle}</h2>`}
            ${this.phase === 'loading' ? html`<p role="status" class="card">${c.loading}</p>` : nothing}
            ${this.phase === 'no-class' ? html`<p class="card">${c.noClass}</p>` : nothing}
            ${this.phase === 'failed' ? html`<div class="card error" role="alert">${c.failed}<button class="action" @click=${this.activate}>${c.retry}</button></div>` : nothing}
            ${this.phase === 'ready' ? html`${this.record ? this.poll() : !this.teacher ? html`<p class="card">${c.waiting}</p>` : nothing}
              ${this.teacher && !this.pastId && this.record?.status !== 'open' ? this.form() : nothing}` : nothing}
            ${this.problem ? html`<p class="notice error" role="alert">${c[this.problem]}</p>` : nothing}
            ${this.teacher && old.length ? html`<section class="card"><h2>${c.recent}</h2><div class="options">${old.map(row => html`<button @click=${() => { this.pastId = row.id; this.showRound(row.id); }}>${row.question}</button>`)}</div></section>` : nothing}
        </main>`;
    }
}
customElements.define('live-classroom-view', LiveClassroomView);
