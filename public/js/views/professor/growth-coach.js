import { LitElement, html, nothing } from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import { httpsCallable } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-functions.js';
import { auth, functions } from '../../firebase-init.js';
import '../../components/module-guide.js';
import { professionalJourneys } from '../../shared/journeys/professional.mjs';

const perspectives = {
    growth: ['Profesní rozvoj', 'Který jediný projev učení chcete v příští hodině podpořit?', 'Určete konkrétní situaci a doklad, který vám pomůže posoudit změnu.'],
    induction: ['Adaptační období', 'Kterou situaci ze svého prvního roku chcete probrat s uvádějícím učitelem?', 'Přineste jednu přípravu nebo anonymizovanou ukázku a dohodněte si termín návratu k otázce.'],
    mentoring: ['Mentorský rozhovor', 'Co oba účastníci v určitém okamžiku skutečně viděli nebo slyšeli?', 'Připravte otevřenou otázku. Nejdříve dejte prostor pohledu kolegy, potom společně vyberte krok.'],
    instruction: ['Pedagogický nácvik', 'Kterou větu, otázku nebo krátkou ukázku si chcete vyzkoušet ve dvou verzích?', 'Po nácviku vyberte jednu verzi do reálné hodiny. Zaznamenejte konkrétní odezvu žáků.'],
    portfolio: ['Profesní portfolio', 'Který jeden doklad pomůže čtenáři porozumět vašemu rozhodnutí při výuce?', 'Uveďte původ dokladu, co skutečně zachycuje a jaké otázky zatím zůstávají otevřené.'],
    vocational: ['Odborné vyučování', 'Které odborné rozhodnutí by měl žák při praktické ukázce umět zdůvodnit?', 'S kvalifikovaným instruktorem ověřte, jaké místní podmínky a podklady potřebujete pro školní zadání.'],
};
const sourceLabels = { summary: 'Popis', evidence: 'Doklad', reflection: 'Reflexe' };
const localPreview = typeof __ANTE_LOCAL_PREVIEW__ !== 'undefined' && __ANTE_LOCAL_PREVIEW__;

function responseProblem(error) {
    switch (String(error?.code || '').replace(/^functions\//, '')) {
        case 'resource-exhausted': return 'Model dosáhl limitu počtu nebo četnosti požadavků. Rozepsanou reflexi můžete uložit i bez něj.';
        case 'permission-denied':
        case 'failed-precondition': return 'Podklad nebo oprávnění se změnily. Obnovte údaje a před dalším odesláním znovu zkontrolujte úryvek.';
        case 'invalid-argument': return 'Zkontrolujte výběr úryvku a délku otázky.';
        case 'unauthenticated': return 'Přihlášení vypršelo. Pro nové odeslání se znovu přihlaste.';
        default: return 'Ověřitelné doporučení se nepodařilo získat. Otázku a vlastní poznámky máte stále ve formuláři.';
    }
}

export class GrowthCoach extends LitElement {
    static properties = {
        initialAgent: {type:String}, records: { attribute: false }, uid: { attribute: false }, busy: { type: Boolean },
        _access: { state: true }, _pending: { state: true }, _message: { state: true },
    };

    constructor() {
        super();
        this.records = [];
        this.uid = '';
        this.busy = false;
        this._epoch = 0;
        this._accessEpoch = 0;
        this._checkedFor = null;
        this._access = 'checking';
        this._reset();
    }

    createRenderRoot() { return this; }

    _reset() {
        this._epoch++;
        this._agent = 'growth';
        this._recordId = '';
        this._field = '';
        this._snapshot = '';
        this._question = '';
        this._consent = false;
        this._answer = null;
        this._keepAnswer = false;
        this._pending = false;
        this._reflection = '';
        this._nextStep = '';
        this._draftId = null;
        this._message = '';
    }

    disconnectedCallback() {
        this._accessEpoch++;
        this._checkedFor = null;
        this._reset();
        super.disconnectedCallback();
    }

    willUpdate(changed) {
        if (changed.has('uid')) {
            this._reset();
            this._checkedFor = null;
            this._access = 'checking';
            this._accessEpoch++;
            this._awaitingRecords = Boolean(changed.get('uid') && !changed.has('records'));
        }
        if (changed.has('initialAgent') && Object.hasOwn(perspectives,this.initialAgent)) {
            this._agent=this.initialAgent;this._invalidate();
        }
        if (changed.has('records')) {
            this._awaitingRecords = false;
            if (this._recordId && this._snapshot !== this._signature()) {
                this._invalidate();
                this._message = 'Vybraný podklad se změnil. Zkontrolujte jeho aktuální znění.';
            }
        }
    }

    updated() {
        if (this.uid && this._checkedFor !== this.uid) this._checkAccess();
    }

    _current(uid = this.uid) {
        return Boolean(uid && this.isConnected && this.uid === uid && auth?.currentUser?.uid === uid);
    }

    async _checkAccess() {
        const uid = this.uid;
        this._checkedFor = uid;
        const epoch = ++this._accessEpoch;
        if (!this._current(uid) || localPreview || !functions?.app) {
            this._access = 'off';
            return;
        }
        this._access = 'checking';
        try {
            const result = await httpsCallable(functions, 'professionalCoach')({ action: 'availability' });
            if (epoch === this._accessEpoch && this._current(uid)) this._access = result.data?.available === true ? 'on' : 'off';
        } catch {
            if (epoch === this._accessEpoch && this._current(uid)) this._access = 'unknown';
        }
    }

    _eligible() {
        if (!this._current() || this._awaitingRecords) return [];
        return (this.records || []).filter(r => (r.type === 'goal' || r.type === 'evidence') && Number.isInteger(r.version) && r.version > 0);
    }

    _chosen() { return this._eligible().find(r => r.id === this._recordId); }

    _excerpt(record = this._chosen(), field = this._field) {
        if (!Object.hasOwn(sourceLabels, field)) return '';
        const value = record?.fields?.[field];
        return typeof value === 'string' ? value.trim().slice(0, 1600) : '';
    }

    _signature() {
        const record = this._chosen();
        return JSON.stringify([this._agent, this._question.trim(), this._recordId, record?.version, this._field, this._excerpt(record)]);
    }

    _invalidate() {
        this._epoch++;
        this._snapshot = this._signature();
        this._consent = false;
        this._answer = null;
        this._keepAnswer = false;
        this._pending = false;
        this._message = '';
        this.requestUpdate();
    }

    _canSend() {
        return this._current() && this._access === 'on' && !this._pending && this._consent &&
            this._question.trim().length >= 3 && this._question.length <= 700 && this._excerpt().length >= 8;
    }

    async _send() {
        if (!this._canSend()) return;
        const uid = this.uid, record = this._chosen(), source = this._excerpt(record);
        const epoch = ++this._epoch;
        const signature = this._signature();
        const active = () => this._current(uid) && epoch === this._epoch && signature === this._signature();
        this._pending = true;
        this._answer = null;
        this._keepAnswer = false;
        this._message = '';
        try {
            const result = await httpsCallable(functions, 'professionalCoach')({
                action: 'prepare', agent: this._agent, question: this._question.trim(),
                recordId: record.id, source, version: record.version, consent: true,
            });
            if (!active()) return;
            const data = result.data;
            if (data?.agent !== this._agent || typeof data?.quote !== 'string' || data.quote.trim().length < 8 ||
                data.quote.length > 240 || !source.includes(data.quote) ||
                ![data.suggestion, data.check].every(s => typeof s === 'string' && s.trim() && s.length <= 1300)) {
                throw Error('unverified');
            }
            this._answer = { quote: data.quote, suggestion: data.suggestion, check: data.check };
        } catch (error) {
            if (active()) this._message = responseProblem(error);
        } finally {
            if (active()) {
                this._pending = false;
                this._consent = false;
                this.requestUpdate();
            }
        }
    }

    _save() {
        if (!this._current() || this.busy || this._pending) return;
        const reflection = this._reflection.trim(), nextStep = this._nextStep.trim();
        if (!reflection || !nextStep) {
            this._message = 'Doplňte vlastní reflexi i konkrétní další krok.';
            return;
        }
        const include = Boolean(this._keepAnswer && this._answer);
        const fields = { agent: this._agent, question: this._question.trim(), reflection, nextStep, origin: include ? 'model' : 'teacher' };
        if (include) Object.assign(fields, this._answer, { recordId: this._recordId, field: this._field, sourceVersion: String(this._chosen().version) });
        if (Object.values(fields).some(value => typeof value !== 'string' || value.length > 4000)) {
            this._message = 'Jedna část zápisu přesahuje 4 000 znaků. Zkraťte ji a uložení opakujte.';
            return;
        }
        this._draftId ||= crypto.randomUUID();
        this._message = '';
        this.dispatchEvent(new CustomEvent('growth-save-record', { bubbles: true, composed: true,
            detail: { id: this._draftId, type: 'coach', version: 0, title: 'Soukromá reflexe · ' + perspectives[this._agent][0], fields },
        }));
    }

    _cloud() {
        if (this._access === 'checking') return html`<p role="status">Ověřuji dostupnost školního modelu.</p>`;
        if (this._access === 'unknown') return html`<p>Dostupnost školního modelu se nepodařilo ověřit.</p>
            <button type="button" class="growth-secondary" @click=${this._checkAccess}>Znovu ověřit dostupnost</button>`;
        if (this._access !== 'on') return html`<p class="growth-note">Cloudový model je pro tento účet vypnutý. K vlastnímu rozboru můžete využít metodické otázky níže.</p>`;
        const candidates = this._eligible(), record = this._chosen(), source = this._excerpt(record);
        return html`<section aria-label="Příprava dotazu pro školní model" class="growth-form">
            <h3>Konzultace se školním modelem</h3>
            ${candidates.length ? html`
                <label>Vlastní cíl nebo doklad
                    <select name="coach-record" .value=${this._recordId} @change=${e => {
                        this._recordId = e.target.value; this._field = ''; this._invalidate();
                    }}>
                        <option value="">Vyberte jeden záznam</option>
                        ${candidates.map(r => html`<option value=${r.id}>${r.title}</option>`)}
                    </select>
                </label>` : html`<p>Abyste modelu mohli ukázat konkrétní podklad, uložte si v profesním rozvoji vlastní cíl nebo přijměte doklad do portfolia.</p>`}
            ${record ? html`
                <label>Část záznamu k odeslání
                    <select name="coach-field" .value=${this._field} @change=${e => { this._field = e.target.value; this._invalidate(); }}>
                        <option value="">Vyberte část s alespoň osmi znaky</option>
                        ${Object.entries(sourceLabels).filter(([key]) => this._excerpt(record, key).length >= 8)
                            .map(([key,label]) => html`<option value=${key}>${label}</option>`)}
                    </select>
                </label>` : nothing}
            ${source.length >= 8 ? html`
                <p><strong>Přesné znění pro model</strong> · ${source.length} znaků</p>
                <blockquote class="growth-note" style="white-space:pre-wrap;overflow-wrap:anywhere">${source}</blockquote>
                <label><input type="checkbox" name="coach-consent" .checked=${this._consent}
                    @change=${e => { this._consent = e.target.checked; this.requestUpdate(); }}>
                    Souhlasím s odesláním této otázky a zobrazeného úryvku školnímu modelu.</label>
                <button class="growth-primary" type="button" ?disabled=${!this._canSend()} @click=${this._send}>Odeslat vybraný úryvek a otázku</button>
            ` : nothing}
            ${this._pending ? html`<p role="status">Školní model připravuje návrh.</p>` : nothing}
            ${this._answer ? html`<div class="growth-note" aria-live="polite">
                <h3>Návrh školního modelu</h3>
                <p><strong>Citace z vybraného podkladu</strong><br>${this._answer.quote}</p>
                <p><strong>Návrh postupu</strong><br>${this._answer.suggestion}</p>
                <p><strong>Jak návrh ověřit</strong><br>${this._answer.check}</p>
                <label><input type="checkbox" name="coach-keep" .checked=${this._keepAnswer}
                    @change=${e => { this._keepAnswer = e.target.checked; }}> Připojit citaci a návrh modelu k mému soukromému zápisu</label>
            </div>` : nothing}
        </section>`;
    }

    render() {
        if (!this._current()) return html`<p role="status">Pro soukromý rozhovor otevřete kabinet pod svým učitelským účtem.</p>`;
        const saved = this._draftId && !this._awaitingRecords && (this.records || []).some(r => r.type === 'coach' && r.id === this._draftId);
        const guide = html`<ante-module-guide .guide=${professionalJourneys.coach}
            .step=${saved ? 'save' : this._question.trim() ? 'reflect' : 'ask'} audience="teacher"></ante-module-guide>`;
        if (saved) return html`${guide}<p role="status">Reflexe je uložená mezi vašimi soukromými záznamy.</p>
            <button type="button" class="growth-secondary" @click=${() => { this._reset(); this.requestUpdate(); }}>Nová soukromá reflexe</button>`;
        const [title, prompt, action] = perspectives[this._agent];
        return html`${guide}<section class="growth-form" aria-label="Soukromý profesní kouč">
            <h2>Soukromý profesní kouč</h2>
            <label>Zaměření rozhovoru
                <select name="coach-agent" .value=${this._agent} @change=${e => { this._agent = e.target.value; this._invalidate(); }}>
                    ${Object.entries(perspectives).map(([id,[label]])=>html`<option value=${id}>${label}</option>`)}
                </select>
            </label>
            <label>Vaše otázka
                <textarea name="coach-question" rows="3" maxlength="700" .value=${this._question}
                    @input=${e => { this._question = e.target.value; this._invalidate(); }}></textarea>
            </label>
            ${this._cloud()}
            <section aria-label="Metodické otázky ANTE" class="growth-note">
                <h3>Metodické otázky ANTE · ${title}</h3>
                <p>${prompt}</p><p>${action}</p>
            </section>
            <label>Moje reflexe
                <textarea name="coach-reflection" rows="5" maxlength="4000" .value=${this._reflection}
                    @input=${e => { this._reflection = e.target.value; }}></textarea>
            </label>
            <label>Můj další krok
                <textarea name="coach-next" rows="3" maxlength="4000" .value=${this._nextStep}
                    @input=${e => { this._nextStep = e.target.value; }}></textarea>
            </label>
            ${this._message ? html`<p role="alert">${this._message}</p>` : nothing}
            <button class="growth-primary" type="button" ?disabled=${this.busy || this._pending} @click=${this._save}>Uložit otázku a mou reflexi soukromě</button>
        </section>`;
    }
}

customElements.define('growth-coach', GrowthCoach);
