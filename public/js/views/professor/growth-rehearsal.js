import { LitElement, html, nothing } from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import '../../components/module-guide.js';
import { professionalJourneys } from '../../shared/journeys/professional.mjs';
import {
    observationMediaAvailable, observationRecord, attachObservationMedia,
    openObservationMedia, removeObservationMedia,
} from '../../services/observation-media.js';

// Each reply belongs to an explicit teaching choice. Typed answers are quoted only.
const scenes = {
    formative: ['Žák', 'Dopsal jsem celkovou cenu. Je moje kalkulace už správně?',
        'Podívám se na cenu za porci. Ještě jsem neuvedl, pro kolik lidí počítám.',
        'U kávy vidím, jak jste postupoval/a. U pečiva nevím, který údaj mám použít.'],
    demonstration: ['Žák', 'Díval jsem se na ukázku, ale podle čeho poznám, který návrh vybrat?',
        'V objednávce si můžu označit počet hostů a požadavek na menu. Co pak porovnám?',
        'První rozhodnutí jsem při vaší ukázce viděl. Můžu vyzkoušet jiné zadání sám?'],
    inclusion: ['Žák', 'Z tabulky nedokážu vyčíst, kterým spojem mám jet.',
        'Vím, kdy mám přijet. Pomůže mi nakreslit si přestup na časovou osu?',
        'Podle vašeho příkladu jsem našel příjezd. Kde si ověřím délku přestupu?'],
    project: ['Žák', 'Naše skupina připravila návrh akce. Můžeme ho odevzdat?',
        'Zkontrolovali jsme cenu. Ještě neumíme doložit, kolik účastníků pojmeme.',
        'Rozumím tomu jednomu řádku rozpočtu. Jak si máme rozdělit opravu zbytku?'],
    digital: ['Žák', 'Nástroj AI mi nabídl přesný počet návštěvníků. Můžu ho dát do zprávy?',
        'V odpovědi chybí období. Mám najít původní tabulku a zkontrolovat ho?',
        'U vaší ukázky vidím původ údaje. Co udělám, když se zdroje neshodnou?'],
    mentoring: ['Kolega', 'Dal jsem třídě otázku, hned jsem si ale odpověděl sám.',
        'V příští hodině bych chtěl počkat na druhý návrh. Jak si ověřím, že jsem to opravdu zkusil?',
        'Tu jednu formulaci bych si mohl nacvičit. Po čem se mám při opakování dívat?'],
    'lesson-study': ['Kolegyně', 'Zdálo se mi, že skupina zadání rozuměla. Co se vyplatí při dalším pozorování zapisovat?',
        'Můžu si poznamenat první řešení a důvod, který k němu skupina uvedla.',
        'U té ukázky rozlišuji popis od výkladu. Jak zachytíme dvě různé odpovědi?'],
    'academic-evidence': ['Studující', 'Odborný článek má DOI. Mohu tedy převzít závěr navržený AI do diskuse diplomové práce?',
        'Umím ukázat konkrétní část metodiky. Kterou část tvrzení mám porovnat s tím, co studie opravdu měřila?',
        'U Vašeho příkladu už rozlišuji autorskou interpretaci od naměřeného údaje. Co se mění při přenosu do jiného oboru?'],
    placement: ['Žák', 'Na stáži nám to ukazovali jinak. Který postup mám vysvětlit třídě?',
        'V popisu zakázky najdu podmínky, které byly na pracovišti jiné. Mám je uvést?',
        'Jeden příklad z praxe už mám. Jak ho srovnám s naším školním zadáním?'],
};

const initialDraft = () => ({ opening: '', follow: '', choice: 'question', exchange: null, reflection: '', nextStep: '', notes: [] });
const timestamp = seconds => Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
const fieldsClass = 'via-fields space-y-3';
const sectionClass = 'space-y-4';
const exampleClass = 'border-l-4 border-indigo-400 pl-4';

export class GrowthRehearsal extends LitElement {
    static properties = {
        path: { attribute: false },
        attempts: { attribute: false },
        uid: { attribute: false },
        goalId: { attribute: false },
        initialMode: { attribute: false },
        saving: { type: Boolean },
        _mode: { state: true },
        _error: { state: true },
        _compareId: { state: true },
    };

    constructor() {
        super();
        this.path = null;
        this.attempts = [];
        this.saving = false;
        this._reset();
    }

    createRenderRoot() { return this; }

    _reset() {
        this._releaseMedia();
        this._mode = this.initialMode === 'recording' ? 'recording' : 'simulation';
        this._drafts = { simulation: initialDraft(), recording: initialDraft() };
        this._permission = false;
        this._recordKind = '';
        this._note = '';
        this._markedTime = null;
        this._discard = false;
        this._compareId = '';
        this._error = '';
    }

    _releaseMedia() {
        if (this._mediaUrl) URL.revokeObjectURL(this._mediaUrl);
        this._mediaUrl = '';
        this._localFile = null;
        this._mediaReady = false;
        this._mediaError = '';
    }

    willUpdate(changed) {
        if (changed.has('uid') || changed.has('initialMode') || (changed.has('path') && changed.get('path')?.id !== this.path?.id)) this._reset();
    }

    disconnectedCallback() {
        this._reset();
        super.disconnectedCallback();
    }

    get _draft() { return this._drafts[this._mode]; }
    get _scene() { return scenes[this.path?.id] || scenes.formative; }
    get _performance() { return this._mode === 'simulation' ? 'simulated' : this._recordKind; }

    _switchMode(event) {
        this._mode = event.target.value;
        this._compareId = '';
        this._error = '';
    }

    _field(key, label, rows = 3) {
        return html`<label class="block">${label}
            <textarea name=${key} rows=${rows} maxlength="1000" .value=${this._draft[key]}
                @input=${e => { this._draft[key] = e.target.value; this.requestUpdate(); }}></textarea>
        </label>`;
    }

    _respond() {
        const draft = this._draft;
        if (!draft.opening.trim()) {
            this._error = 'Napište první větu, kterou byste v této situaci řekli.';
            this.querySelector('[name="opening"]')?.focus();
            return;
        }
        draft.exchange = { opening: draft.opening.trim(), reply: this._scene[draft.choice === 'question' ? 2 : 3] };
        this._error = '';
        this.requestUpdate();
        this.updateComplete.then(() => this.querySelector('[name="follow"]')?.focus());
    }

    _simulation() {
        const [speaker, opening] = this._scene;
        const draft = this._draft;
        return html`<p>${this.path.rehearsal}</p>
            <p class=${exampleClass}><strong>${speaker}</strong><br>${opening}</p>
            ${draft.exchange ? html`
                <p><strong>Vaše první věta</strong><br>${draft.exchange.opening}</p>
                <p class=${exampleClass}><strong>${speaker} odpovídá</strong><br>${draft.exchange.reply}</p>
                <p>Vraťte se ke svým slovům „${draft.exchange.opening}“. Který konkrétní údaj z odpovědi teď využijete?</p>
                ${this._field('follow', 'Vaše navazující věta')}
                <button class="via-quiet" type="button" @click=${() => { draft.exchange = null; this.requestUpdate(); }}>Upravit první krok</button>
            ` : html`
                <label class="block">Jak povedete první krok?
                    <select name="approach" .value=${draft.choice} @change=${e => { draft.choice = e.target.value; }}>
                        <option value="question">Zeptám se na postup nebo vodítko</option>
                        <option value="model">Předvedu jeden krok na příkladu</option>
                    </select>
                </label>
                ${this._field('opening', 'Co přesně řeknete?')}
                <p>Poté se zobrazí připravená replika podle zvoleného postupu.</p>
                <button class="via-primary" type="button" @click=${this._respond}>Zobrazit odpověď v nácviku</button>
            `}`;
    }

    _openFile(event) {
        const file = event.target.files?.[0];
        if (!file || !this._permission) return;
        if (!/^(audio|video)\//.test(file.type)) {
            this._error = 'Vyberte soubor se zvukem nebo videem v podporovaném formátu.';
            event.target.value = '';
            return;
        }
        this._releaseMedia();
        this._isVideo = file.type.startsWith('video/');
        this._localFile = file;
        this._mediaUrl = URL.createObjectURL(file);
        this._error = '';
        this.requestUpdate();
    }

    _mediaStatus(event) {
        if (event.currentTarget.getAttribute('src') !== this._mediaUrl) return;
        this._mediaReady = event.type === 'loadedmetadata';
        this._mediaError = this._mediaReady ? '' : 'Prohlížeč tento záznam nedokáže přehrát. Zkuste soubor v jiném formátu.';
        this.requestUpdate();
    }

    _markMoment() {
        const player = this.querySelector('video, audio');
        if (!this._mediaReady || !player || !Number.isFinite(player.currentTime)) return;
        player.pause();
        this._markedTime = Math.floor(player.currentTime);
        this.requestUpdate();
        this.updateComplete.then(() => this.querySelector('[name="observation"]')?.focus());
    }

    _annotationText(notes) {
        return notes.map(note => `[${timestamp(note.seconds)}] ${note.text}`).join('\n');
    }

    _addNote() {
        const text = this._note.trim();
        if (this._markedTime === null || !text) {
            this._error = 'Označte okamžik v přehrávači a popište, co lze skutečně vidět nebo slyšet.';
            return;
        }
        const updated = [...this._draft.notes, { seconds: this._markedTime, text }].sort((a, b) => a.seconds - b.seconds);
        if (this._annotationText(updated).length > 4000) {
            this._error = 'Součet poznámek přesahuje 4 000 znaků. Zkraťte popis nebo odeberte některou poznámku.';
            return;
        }
        this._draft.notes = updated;
        this._note = '';
        this._markedTime = null;
        this._error = '';
        this.requestUpdate();
    }

    _clearRecording() {
        this._releaseMedia();
        this._drafts.recording = initialDraft();
        this._recordKind = '';
        this._note = '';
        this._markedTime = null;
        this._discard = false;
        this._compareId = '';
        this._error = '';
        this.requestUpdate();
    }

    _recording() {
        const draft = this._draft;
        return html`<p>Vyberte vlastní oprávněně pořízený záznam. Soubor se přehraje ve vašem zařízení. Uložením pokusu předáte jen vybraný text a časové značky.
            ${observationMediaAvailable(this.uid) ? 'Samotný soubor můžete k uloženému pokusu připojit samostatně.' : 'V této ukázce zůstává soubor na zařízení.'}</p>
            <label class="block">Odkud záznam pochází?
                <select name="performance" .value=${this._recordKind} @change=${e => { this._recordKind = e.target.value; this._compareId = ''; this.requestUpdate(); }}>
                    <option value="">Vyberte druh záznamu</option>
                    <option value="simulated">Nácvik pedagogické situace</option>
                    <option value="observed">Skutečná výuka</option>
                </select>
            </label>
            ${this._mediaUrl ? html`
                ${this._isVideo ? html`<video class="w-full rounded-xl" controls preload="metadata" playsinline
                    src=${this._mediaUrl} @loadedmetadata=${this._mediaStatus} @error=${this._mediaStatus}></video>` :
                    html`<audio class="w-full" controls preload="metadata" src=${this._mediaUrl}
                        @loadedmetadata=${this._mediaStatus} @error=${this._mediaStatus}></audio>`}
                ${this._mediaError ? html`<p role="alert">${this._mediaError}</p>` : nothing}
                <button class="via-quiet" type="button" ?disabled=${!this._mediaReady} @click=${this._markMoment}>Označit tento okamžik</button>
                ${this._markedTime === null ? nothing : html`
                    <label class="block">Co jste v čase ${timestamp(this._markedTime)} zaznamenali?
                        <textarea name="observation" maxlength="700" rows="3" .value=${this._note}
                            @input=${e => { this._note = e.target.value; }}></textarea>
                    </label>
                    <button class="via-quiet" type="button" @click=${this._addNote}>Přidat pozorování</button>
                `}
                ${draft.notes.length ? html`<ol aria-label="Časová pozorování" class="space-y-2">
                    ${draft.notes.map(note => html`<li><strong>${timestamp(note.seconds)}</strong> · ${note.text}
                        <button class="ante-quiet" type="button" aria-label=${'Odebrat pozorování v čase ' + timestamp(note.seconds)}
                            @click=${() => { draft.notes = draft.notes.filter(n => n !== note); this.requestUpdate(); }}>Odebrat</button>
                    </li>`)}
                </ol>
                <p>V čase ${timestamp(draft.notes[0].seconds)} jste zaznamenali „${draft.notes[0].text}“. Při reflexi uveďte, které další jednání na tento okamžik navázalo.</p>` : nothing}
                ${this._discard ? html`<p>Uzavřením záznamu zahodíte rozepsané poznámky tohoto pokusu.</p>
                    <button class="via-quiet" type="button" @click=${this._clearRecording}>Zahodit rozepsaný rozbor</button>
                    <button class="via-quiet" type="button" @click=${() => { this._discard = false; this.requestUpdate(); }}>Pokračovat v rozboru</button>` :
                    html`<button class="via-quiet" type="button" @click=${() => { this._discard = true; this.requestUpdate(); }}>Zavřít záznam</button>`}
            ` : html`<label class="block"><input type="checkbox" .checked=${this._permission}
                    @change=${e => { this._permission = e.target.checked; this.requestUpdate(); }}> Mám oprávnění použít tento záznam k vlastní reflexi.</label>
                <label class="block">Video nebo zvuk z vašeho zařízení
                    <input type="file" accept="audio/*,video/*" ?disabled=${!this._permission || !this._recordKind} @change=${this._openFile}>
                </label>`}
        `;
    }

    _attemptFields() {
        const draft = this._draft;
        const simulation = this._mode === 'simulation';
        const observations = simulation && draft.exchange
            ? `Připravená reakce (${this._scene[0]}): ${draft.exchange.reply}`
            : this._annotationText(draft.notes);
        const response = simulation && draft.exchange
            ? `První věta: ${draft.exchange.opening}\nNavazující věta: ${draft.follow.trim()}` : '';
        return {
            performance: this._performance, prompt: simulation ? this._scene[1] : this.path.check,
            response, observations, reflection: draft.reflection.trim(), pathId: this.path.id, nextStep: draft.nextStep.trim(),
        };
    }

    _save() {
        if (this.saving) return;
        const simulation = this._mode === 'simulation';
        const fields = this._attemptFields();
        if (simulation && !(this._draft.exchange && this._draft.follow.trim())) {
            this._error = 'Dokončete rozhovor dvěma vlastními větami.';
        } else if (!simulation && !(this._mediaUrl && this._recordKind && fields.observations)) {
            this._error = 'Pro uložení rozboru vyberte druh záznamu a přidejte časové pozorování.';
        } else if (!simulation && this._note.trim()) {
            this._error = 'Rozepsané pozorování přidejte k záznamu, nebo jeho text odstraňte.';
        } else if (!(fields.reflection && fields.nextStep)) {
            this._error = 'Doplňte vlastní reflexi a jeden další krok.';
        } else if (!Object.values(fields).every(value => typeof value === 'string' && value.length <= 4000)) {
            this._error = 'Jedna část pokusu přesahuje 4 000 znaků. Zkraťte ji a zkuste uložení znovu.';
        } else {
            this._error = '';
            this.dispatchEvent(new CustomEvent('growth-save-attempt', {
                bubbles: true, composed: true,
                detail: { title: (fields.performance === 'simulated' ? 'Nácvik · ' : 'Pozorování výuky · ') + this.path.title, fields },
            }));
        }
    }

    _comparison() {
        const previous = (this.attempts || []).filter(row => row.fields?.pathId === this.path.id && row.fields?.performance === this._performance);
        if (!previous.length) return nothing;
        const selected = previous.find(row => row.id === this._compareId);
        return html`<section class=${sectionClass} aria-label="Srovnání vlastních pokusů">
            <label class="block">Porovnat s uloženým pokusem
                <select name="comparison" .value=${this._compareId} @change=${e => { this._compareId = e.target.value; }}>
                    <option value="">Vyberte dřívější pokus</option>
                    ${previous.map(row => html`<option value=${row.id}>${row.title} · ${row.fields.reflection?.slice(0, 60)}</option>`)}
                </select>
            </label>
            ${selected ? html`<div class=${exampleClass}>
                <p><strong>Dřívější pokus</strong><br>${selected.fields.response || selected.fields.observations}</p>
                <p><strong>Tehdejší další krok</strong><br>${selected.fields.nextStep}</p>
                <p>Ve vlastní reflexi porovnejte tento doklad s aktuálním pokusem. Kterou změnu umíte ukázat přímo na jejich znění?</p>
            </div>` : nothing}
        </section>`;
    }

    _guide(saved) {
        const recording = this._mode === 'recording';
        const guide = recording ? professionalJourneys.recording : professionalJourneys.training;
        const step = recording
            ? saved ? 'done' : this._draft.notes.length ? 'reflect' : this._mediaUrl ? 'mark' : 'open'
            : saved ? 'apply' : this._draft.follow.trim() ? 'save' : this._draft.exchange ? 'respond' : 'try';
        const current = saved ? {...guide,example:{kind:'live',title:saved.title,rows:[
            {label:'Vlastní reflexe',value:saved.fields.reflection},{label:'Další krok',value:saved.fields.nextStep},
        ]}} : guide;
        return html`<ante-module-guide .guide=${current} .step=${step} audience="teacher"></ante-module-guide>`;
    }

    render() {
        if (!this.path) return nothing;
        const fields = this._attemptFields();
        const saved = (this.attempts || []).find(row => (row.fields?.goalId || '') === (this.goalId || '') &&
            Object.entries(fields).every(([key, value]) => row.fields?.[key] === value));
        return html`<style>
            growth-rehearsal { display: block; min-width: 0; overflow-wrap: anywhere; }
            growth-rehearsal .via-fields { grid-template-columns: minmax(0, 1fr); }
            growth-rehearsal label { min-width: 0; }
            growth-rehearsal select { display: block; width: 100%; max-width: 100%; margin-top: .35rem; padding: .65rem; border: 1px solid var(--studio-rule); border-radius: .65rem; }
            growth-rehearsal .via-fields input[type="checkbox"] { width: auto; margin: 0 .4rem 0 0; vertical-align: middle; }
            growth-rehearsal .via-fields button { justify-self: start; }
            growth-rehearsal audio, growth-rehearsal video { max-width: 100%; }
        </style><section class="space-y-5" aria-label="Microteaching a pozorování výuky">
            <h2 class="text-xl font-bold">Nácvik a pozorování výuky</h2>
            <label class="block">S čím chcete pracovat?
                <select name="rehearsal-mode" .value=${this._mode} @change=${this._switchMode}>
                    <option value="simulation">Krátký pedagogický nácvik</option>
                    <option value="recording">Rozbor vlastního videa nebo zvuku</option>
                </select>
            </label>
            ${this._guide(saved)}
            <div class=${fieldsClass}>
                ${this._mode === 'simulation' ? this._simulation() : this._recording()}
                <p><strong>Na co se při reflexi zaměřit</strong><br>${this.path.check}</p>
                ${this._comparison()}
                ${this._field('reflection', 'Vlastní reflexe nad konkrétním dokladem')}
                ${this._field('nextStep', 'Co vyzkoušíte při příští příležitosti?', 2)}
            </div>
            ${this._error ? html`<p role="alert">${this._error}</p>` : nothing}
            ${saved ? html`<p role="status">Tento pokus je uložený ve vašem profesním rozvoji.</p>
                <button type="button" class="via-quiet" @click=${() => {
                    if (this._mode === 'recording') this._clearRecording();
                    else this._drafts.simulation = initialDraft();
                    this._compareId = saved.id;
                    this._error = '';
                    this.requestUpdate();
                }}>Začít další pokus</button>` :
                html`<button type="button" class="via-primary" ?disabled=${this.saving} @click=${this._save}>Uložit pokus do mého rozvoje</button>`}
            ${observationMediaAvailable(this.uid) ? html`<growth-private-recording .uid=${this.uid} .attempts=${this.attempts}
                .matchedId=${saved?.id || ''} .localFile=${this._mode === 'recording' ? this._localFile : null}></growth-private-recording>` : nothing}
        </section>`;
    }
}

customElements.define('growth-rehearsal', GrowthRehearsal);

class PrivateRecording extends LitElement {
    static properties = {
        uid: { attribute: false }, attempts: { attribute: false }, matchedId: { attribute: false }, localFile: { attribute: false },
        _selected: { state: true }, _busy: { state: true }, _message: { state: true },
    };
    constructor() {
        super();
        this._selected = '';
        this._scope = 0;
        this._clear();
    }
    createRenderRoot() { return this; }
    _closePlayer() {
        if (this._playerUrl) URL.revokeObjectURL(this._playerUrl);
        this._playerUrl = '';
    }
    _clear() {
        this._scope++;
        this._closePlayer();
        this._file = null;
        this._agreed = false;
        this._confirmDelete = false;
        this._busy = false;
        this._message = '';
    }
    disconnectedCallback() { this._clear(); super.disconnectedCallback(); }
    willUpdate(changed) {
        if (changed.has('uid')) this._selected = '';
        if (changed.has('matchedId') && this.matchedId) this._selected = this.matchedId;
        if (changed.has('_selected') || changed.has('uid')) this._clear();
        if (changed.has('localFile')) this._agreed = false;
        if (this._selected && !this._row()) { this._selected = ''; this._clear(); }
        if (this._row()?.fields.mediaStatus !== 'ready') this._closePlayer();
    }
    _row() { return (this.attempts || []).find(r => r.type === 'rehearsal' && r.id === this._selected); }
    _fileToUpload() { return this._file || (this._selected === this.matchedId ? this.localFile : null); }
    _stored(row) {
        this.dispatchEvent(new CustomEvent('growth-media-changed', { bubbles:true, composed:true, detail:row }));
    }
    async _perform(action) {
        const uid = this.uid, record = this._row(), scope = this._scope;
        if (!record || this._busy || !observationMediaAvailable(uid)) return;
        const current = () => this.isConnected && this.uid === uid && observationMediaAvailable(uid) && this._scope === scope;
        this._busy = true;
        this._message = '';
        try {
            if (action === 'attach') {
                const file = this._fileToUpload();
                if (!this._agreed || !file) return;
                const stored = await attachObservationMedia(uid, record.id, file);
                if (current()) { this._stored(stored); this._file = null; this._agreed = false; this._message = 'Nahrávka je soukromě uložená.'; }
            } else if (action === 'open') {
                const blob = await openObservationMedia(uid, record.id);
                if (current()) { this._closePlayer(); this._playerUrl = URL.createObjectURL(blob); this._isVideo = blob.type.startsWith('video/'); }
            } else if (action === 'delete' && this._confirmDelete) {
                this._closePlayer();
                const stored = await removeObservationMedia(uid, record.id, record.fields.mediaHash);
                if (current()) { this._stored(stored); this._confirmDelete = false; this._message = 'Nahrávka byla odebrána. Text pokusu zůstává uložený.'; }
            }
        } catch (error) {
            if (current()) {
                this._message = error.code?.startsWith('storage/') ? 'Operaci s úložištěm se nepodařilo dokončit. Zkuste ji znovu.' : String(error.message || 'Operaci se nepodařilo dokončit.');
                try { const latest = await observationRecord(uid, record.id); if (current()) this._stored(latest); } catch { /* The user can retry after access returns. */ }
            }
        } finally { if (current()) { this._busy = false; this.requestUpdate(); } }
    }
    render() {
        if (!observationMediaAvailable(this.uid) || !this.attempts?.length) return nothing;
        const row = this._row(), state = row?.fields.mediaStatus, file = this._fileToUpload();
        return html`<section class="growth-section" aria-label="Soukromá příloha pokusu">
            <h3>Soukromá nahrávka k uloženému pokusu</h3>
            <label>Vyberte uložený pokus
                <select .value=${this._selected} ?disabled=${this._busy} @change=${e => { this._selected = e.target.value; this._clear(); }}>
                    <option value="">Vyberte pokus</option>
                    ${this.attempts.map(row => html`<option value=${row.id}>${row.title} · ${row.fields.reflection?.slice(0, 60)}</option>`)}
                </select>
            </label>
            ${row && (!state || state === 'pending') ? html`
                ${state === 'pending' ? html`<p>Čeká dokončení přiložení. Vyberte stejný soubor, nebo přiložení zrušte.</p>` : nothing}
                <p>Nahrávka bude dostupná jen ve vašem přihlášeném účtu. Největší povolená velikost je 16 MiB.</p>
                <label>Soubor k soukromému uložení
                    <input type="file" accept="audio/*,video/*" ?disabled=${this._busy}
                        @change=${e => { this._file = e.target.files?.[0] || null; this._agreed = false; this.requestUpdate(); }}>
                </label>
                ${file ? html`<p>Vybraný soubor · ${file.name}</p>` : nothing}
                <label><input type="checkbox" .checked=${this._agreed} ?disabled=${this._busy || !file}
                    @change=${e => { this._agreed = e.target.checked; this.requestUpdate(); }}>
                    Mám oprávnění k uložení tohoto záznamu ve školním úložišti a chci jej soukromě připojit.</label>
                <button type="button" class="growth-primary" ?disabled=${this._busy || !file || !this._agreed} @click=${() => this._perform('attach')}>Soukromě připojit nahrávku</button>` : nothing}
            ${state === 'ready' ? html`
                ${this._playerUrl ? html`
                    ${this._isVideo ? html`<video controls playsinline src=${this._playerUrl}></video>` : html`<audio controls src=${this._playerUrl}></audio>`}
                    <button class="growth-secondary" type="button" @click=${() => { this._closePlayer(); this.requestUpdate(); }}>Zavřít přehrávač</button>` :
                    html`<button class="growth-secondary" type="button" ?disabled=${this._busy} @click=${() => this._perform('open')}>Přehrát soukromou nahrávku</button>`}
            ` : nothing}
            ${state ? html`${this._confirmDelete ? html`<p>Odebráním natrvalo smažete soubor ze školního úložiště. Text pokusu zůstane ve vašich záznamech.</p>
                <button class="growth-secondary" type="button" ?disabled=${this._busy} @click=${() => this._perform('delete')}>Potvrdit odebrání nahrávky</button>
                <button class="growth-secondary" type="button" @click=${() => { this._confirmDelete = false; this.requestUpdate(); }}>Zpět</button>` :
                html`<button class="growth-secondary" type="button" ?disabled=${this._busy} @click=${() => { this._confirmDelete = true; this.requestUpdate(); }}>
                    ${state === 'deleting' ? 'Dokončit odebrání nahrávky' : 'Odebrat soukromou nahrávku'}</button>`}` : nothing}
            ${this._busy || this._message ? html`<p role="status">${this._busy ? 'Pracuji se soukromým úložištěm…' : this._message}</p>` : nothing}
        </section>`;
    }
}
customElements.define('growth-private-recording', PrivateRecording);
