import { LitElement, html, nothing } from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import '../../components/module-guide.js';
import { professionalJourneys } from '../../shared/journeys/professional.mjs';
import { repeat } from 'https://cdn.jsdelivr.net/npm/lit-html@3.3.3/directives/repeat.js';
import { inductionMilestones, inductionSources } from '../../shared/teacher-induction.mjs';
import { competencyGroups, competencyLevels, frameworkSources } from '../../shared/teacher-competencies.mjs';

const planId = 'start-plan';
const planTitle = 'Individuální adaptační plán';
const statuses = ['V plánu', 'Pracuji na kroku', 'Reflektováno'];
const frameworks = [...new Set(competencyGroups.map(group => group.framework))];

function sourceList(sources) {
    return html`<details class="growth-note">
        <summary>Metodické zdroje</summary>
        <div class="growth-sources">${sources.map(source =>
            html`<a href=${source.url} target="_blank" rel="noopener noreferrer">${source.title}</a>`
        )}</div>
    </details>`;
}

function textField(label, name, value, options = {}) {
    return html`<label>${label}<input name=${name} type=${options.type || 'text'} maxlength=${options.max || 4000}
        .value=${value || ''} ?required=${Boolean(options.required)}></label>`;
}

function notesField(label, name, value, required = false) {
    return html`<label>${label}<textarea name=${name} rows="4" maxlength="4000"
        .value=${value || ''} ?required=${required}></textarea></label>`;
}

function selectField(label, name, value, choices) {
    return html`<label>${label}<select name=${name} aria-label=${label}>
        ${choices.map(text => html`<option value=${text} ?selected=${value === text}>${text || 'Zatím neurčeno'}</option>`)}
    </select></label>`;
}

class GrowthPlan extends LitElement {
    static properties = {
        view: { type: String }, records: { attribute: false }, pairs: { attribute: false },
        uid: { type: String }, people: { attribute: false }, busy: { type: Boolean },
        _milestone: { state: true }, _group: { state: true }, _skill: { state: true },
    };

    constructor() {
        super();
        this.view = 'start';
        this.records = [];
        this.pairs = [];
        this.people = [];
        this.busy = false;
        this._milestone = planId;
        this._group = competencyGroups[0].id;
        this._skill = competencyGroups[0].items[0].id;
        this._drafts = new Map();
    }

    createRenderRoot() { return this; }

    willUpdate(changed) {
        if (changed.has('uid')) this._drafts.clear();
        if (changed.has('records')) {
            for (const [id, draft] of this._drafts) {
                if (!draft.submitted) continue;
                const row = this.records?.find(record => record.id === id);
                if (row && row.version > draft.version && row.title === draft.title &&
                    Object.entries(draft.fields).every(([key, value]) => row.fields?.[key] === value)) {
                    this._drafts.delete(id);
                }
            }
        }
    }

    disconnectedCallback() {
        this._drafts.clear();
        super.disconnectedCallback();
    }

    _remember(form, entry, submit = false) {
        const values = Object.fromEntries(new FormData(form));
        const title = values.title ?? entry.title;
        delete values.title;
        const previous = this._drafts.get(entry.id);
        const draft = {
            title: submit ? title.trim() : title,
            fields: values,
            version: previous?.version ?? entry.version,
            submitted: submit,
        };
        this._drafts.set(entry.id, draft);
        this.requestUpdate();
        return draft;
    }

    _save(event, entry) {
        event.preventDefault();
        if (this.busy) return;
        const form = event.currentTarget;
        const title = form.elements.namedItem('title');
        if (title && !title.value.trim()) {
            title.setCustomValidity('Zapište název.');
            title.reportValidity();
            return;
        }
        const start = form.elements.namedItem('startDate');
        const end = form.elements.namedItem('endDate');
        if (start?.value && end?.value && end.value < start.value) {
            end.setCustomValidity('Konec období musí připadat na den zahájení nebo později.');
            end.reportValidity();
            return;
        }
        const { title: savedTitle, fields, version } = this._remember(form, entry, true);
        this.dispatchEvent(new CustomEvent('growth-save-record', {
            bubbles: true, composed: true, detail: { id: entry.id, type: entry.type, title: savedTitle, fields, version },
        }));
    }

    _edit(event, entry) {
        const form = event.currentTarget;
        form.elements.namedItem('title')?.setCustomValidity('');
        form.elements.namedItem('endDate')?.setCustomValidity('');
        this._remember(form, entry);
    }

    _entry(id, type, title, defaults = {}) {
        const row = this.records?.find(record => record.id === id);
        const draft = this._drafts.get(id);
        const version = row?.version ?? 0;
        return {
            id, type, title: draft?.title ?? row?.title ?? title, version,
            fields: { ...defaults, ...(row?.fields || {}), ...(draft?.fields || {}) },
            conflict: Boolean(draft && draft.version !== version),
            key: id + '/' + (draft?.version ?? version),
        };
    }

    _form(entry, content, saveLabel) {
        return repeat([entry], item => item.key, () => html`<form class="growth-form" data-record-id=${entry.id}
            @input=${event => this._edit(event, entry)} @change=${event => this._edit(event, entry)}
            @submit=${event => this._save(event, entry)}>
            <fieldset ?disabled=${this.busy} class="growth-fields">${content}</fieldset>
            ${entry.conflict ? html`<div role="alert" class="growth-note">Existuje novější uložená verze. Zkopírujte si vlastní změny, které chcete zachovat.
                <button class="growth-secondary" type="button" @click=${() => { this._drafts.delete(entry.id); this.requestUpdate(); }}>
                    Načíst uloženou verzi
                </button></div>` : nothing}
            <div class="growth-actions">
                <button class="growth-primary" type="submit" ?disabled=${this.busy || entry.conflict}>${saveLabel}</button>
                ${this._drafts.has(entry.id) && !this.busy ? html`<span class="growth-meta">Neuložené změny</span>` : nothing}
            </div>
        </form>`);
    }

    _planForm() {
        const entry = this._entry(planId, 'profile', planTitle);
        const f = entry.fields;
        const pair = this.pairs?.find(item => this.uid && item.teacherId === this.uid && item.kind === 'induction');
        const person = pair && this.people?.find(item => (item.uid || item.id) === pair.mentorId);
        return html`<h3>${planTitle}</h3>
            <p>${person?.displayName ? 'Uvádějící učitel podle přiřazení školy: ' + person.displayName :
                pair ? 'Škola vám přiřadila uvádějícího učitele. Společné záznamy otevřete v mentoringu.' :
                    'Uvádějícího učitele určuje škola. Přiřazení a společné schůzky najdete v mentoringu.'}</p>
            ${this._form(entry, html`
                ${textField('Název mého plánu', 'title', entry.title, { required: true, max: 200 })}
                ${textField('Předmět, obor nebo pracoviště', 'subject', f.subject)}
                ${textField('Začátek období ověřený školou', 'startDate', f.startDate, { type: 'date' })}
                ${textField('Konec období ověřený školou', 'endDate', f.endDate, { type: 'date' })}
                ${notesField('Co už ve výuce zvládám a kde potřebuji podporu', 'baseline', f.baseline)}
                ${notesField('Můj profesní cíl a poznávací znak pokroku', 'goal', f.goal)}
                ${notesField('Domluvená podpora a způsob společného plánování', 'support', f.support)}
            `, 'Uložit adaptační plán')}`;
    }

    _milestoneForm(milestone) {
        const entry = this._entry('start-' + milestone.id, 'milestone', milestone.title,
            { period: milestone.period, action: milestone.action, expectedEvidence: milestone.evidence, status: statuses[0] });
        const f = entry.fields;
        return html`<h3>${milestone.title}</h3>${this._form(entry, html`
            ${textField('Název kroku', 'title', entry.title, { required: true, max: 200 })}
            ${textField('Období podle mého plánu', 'period', f.period)}
            ${textField('Dohodnutý termín', 'dueDate', f.dueDate, { type: 'date' })}
            ${selectField('Můj stav kroku', 'status', f.status, statuses)}
            ${notesField('Co chci udělat', 'action', f.action)}
            ${notesField('Jaký doklad chci získat', 'expectedEvidence', f.expectedEvidence)}
            ${notesField('Doklad z uskutečněné činnosti', 'evidence', f.evidence)}
            ${notesField('Moje reflexe', 'reflection', f.reflection, f.status === 'Reflektováno')}
            ${notesField('Další domluvený krok', 'nextStep', f.nextStep)}
        `, 'Uložit adaptační krok')}`;
    }

    _start() {
        const selected = inductionMilestones.find(item => item.id === this._milestone);
        const record = selected && this._entry('start-' + selected.id, 'milestone', selected.title);
        const step = !selected ? 'plan' : record.fields.evidence || record.fields.status === 'Reflektováno' ? 'reflect' : 'milestone';
        return html`<ante-module-guide .guide=${professionalJourneys.start} .step=${step} audience="teacher"></ante-module-guide>
        <section class="growth-section">
            <h2>Adaptační období</h2>
            <p>Upravte šablonu podle oboru, pracoviště a potřeb, které jste dohodli s uvádějícím učitelem. Termíny a průběh ověřuje škola podle skutečného pracovního poměru a případných přerušení.</p>
            <label>Část adaptačního plánu<select aria-label="Část adaptačního plánu" .disabled=${this.busy} @change=${event => { this._milestone = event.target.value; }}>
                <option value=${planId} ?selected=${!selected}>${planTitle}</option>
                ${inductionMilestones.map(item => html`<option value=${item.id} ?selected=${selected?.id === item.id}>
                    ${item.period} · ${item.title}
                </option>`)}
            </select></label>
            ${selected ? this._milestoneForm(selected) : this._planForm()}
            ${sourceList(inductionSources)}
        </section>`;
    }

    _chooseGroup(group) {
        this._group = group.id;
        this._skill = group.items[0].id;
    }

    _skills() {
        const group = competencyGroups.find(item => item.id === this._group);
        const item = group.items.find(skill => skill.id === this._skill);
        const isMinistry = group.framework === 'KRAAU';
        const entry = this._entry('skill-' + item.id, 'competency', item.title);
        const f = entry.fields;
        return html`<ante-module-guide .guide=${professionalJourneys.skills} .step=${entry.version || this._drafts.has(entry.id) ? 'record' : 'choose'} audience="teacher"></ante-module-guide>
        <section class="growth-section">
            <h2>Mapa profesních kompetencí</h2>
            <div class="growth-fields">
                <label>Rámec<select aria-label="Rámec" .disabled=${this.busy} @change=${event =>
                    this._chooseGroup(competencyGroups.find(candidate => candidate.framework === event.target.value))}>
                    ${frameworks.map(name => html`<option ?selected=${name === group.framework}>${name}</option>`)}
                </select></label>
                <label>Oblast<select aria-label="Oblast" .disabled=${this.busy} @change=${event =>
                    this._chooseGroup(competencyGroups.find(candidate => candidate.id === event.target.value))}>
                    ${competencyGroups.filter(candidate => candidate.framework === group.framework).map(candidate =>
                        html`<option value=${candidate.id} ?selected=${candidate.id === group.id}>${candidate.title}</option>`)}
                </select></label>
                <label>Kompetence<select aria-label="Kompetence" .disabled=${this.busy} @change=${event => { this._skill = event.target.value; }}>
                    ${group.items.map(skill => html`<option value=${skill.id} ?selected=${skill.id === item.id}>${skill.title}</option>`)}
                </select></label>
            </div>
            <h3>${isMinistry ? item.id.slice('kraau-'.length) + ' · ' : ''}${item.title}</h3>
            ${item.sourceUrl ? html`<a href=${item.sourceUrl} target="_blank" rel="noopener noreferrer">Popis kompetence a úrovní v rámci MŠMT</a>` : nothing}
            ${group.framework === 'Školní návrh' ? html`<p class="growth-note">Tuto položku navrhuje ANTE pro vlastní práci školy v odborném výcviku.</p>` : nothing}
            ${this._form(entry, html`
                ${isMinistry ? selectField('Moje volba popisu úrovně KRAAU', 'level', f.level || '', ['', ...competencyLevels]) :
                    textField('Jak vlastními slovy popisuji svou úroveň', 'level', f.level)}
                ${notesField('Moje sebehodnocení', 'reflection', f.reflection)}
                ${notesField('Konkrétní doklad z mé výuky', 'evidence', f.evidence)}
                ${notesField('Zpětná vazba, kterou si chci poznamenat', 'feedback', f.feedback)}
                ${notesField('Co vyzkouším příště', 'nextStep', f.nextStep)}
            `, 'Uložit sebehodnocení')}
            ${sourceList(frameworkSources)}
        </section>`;
    }

    render() {
        return this.view === 'skills' ? this._skills() : this._start();
    }
}

customElements.define('growth-plan', GrowthPlan);
