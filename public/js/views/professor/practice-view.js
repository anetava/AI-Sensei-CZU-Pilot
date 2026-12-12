import '../../photo-workshop/archive.js';
import '../../photo-workshop/workshop.js';
import { liveGuide, photoJourney } from '../../shared/journeys/practice.mjs';
import {workshopNavigation} from '../../photo-workshop/workspace-navigation.js';
import {takeAuthoringIntent} from '../../shared/teaching-composition.mjs';
import {practicalResult} from '../../photo-workshop/legacy-photo.js';
import {repeat} from 'https://cdn.jsdelivr.net/npm/lit-html@3.3.3/directives/repeat.js';
import { LitElement, html } from "https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js";
import { ProfessorDataService } from "../../services/professor-data-service.js";
import { collection, query, where, onSnapshot, orderBy, getDocs, doc, runTransaction, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { db } from "../../firebase-init.js";
import { SUBMISSION_STATUS, SUBMISSION_OUTCOME } from "../../shared-constants.js";
import { Localized } from '../../utils/localization-mixin.js';

export class PracticeView extends Localized(LitElement) {
    static properties = {
        groups: { type: Array },
        panel: {state:true}, photoIntent: {state:true},
        groupsLoading: { state: true },
        groupsFailed: { state: true },
        selectedGroupId: { type: String },
        activeSession: { type: Object },
        students: { type: Array },
        submissions: { type: Object }, // Map: studentId -> submission
        activeTask: { type: String },
        isRecording: { type: Boolean },
        hasSpeechSupport: { state: true },
        saveStatus: { type: String }
    };

    createRenderRoot() { return this; }

    constructor() {
        super();
        this.dataService = new ProfessorDataService();
        this.panel='photo';
        this.groups = [];
        this.groupsLoading = true;
        this.groupsFailed = false;
        this.selectedGroupId = null;
        this.activeSession = null;
        this.students = [];
        this.submissions = {};
        this.activeTask = "";
        this.isRecording = false;
        this.hasSpeechSupport = false;
        this.saveStatus = 'Synced';
        this._unsubscribeSession = null;
        this._unsubscribeSubmissions = null;
        this._debounceTimer = null;
    }

    async firstUpdated() {
        this.hasSpeechSupport = 'SpeechRecognition' in window || 'webkitSpeechRecognition' in window;
        this.photoIntent=takeAuthoringIntent(this.dataService.auth.currentUser?.uid,'practice');
        await this._fetchGroups();
    }

    disconnectedCallback() {
        clearTimeout(this._debounceTimer); this.recognition?.abort();
        super.disconnectedCallback();
        if (this._unsubscribeSession) this._unsubscribeSession();
        if (this._unsubscribeSubmissions) this._unsubscribeSubmissions();
    }

    async _fetchGroups() {
        const actor = this.dataService.auth.currentUser?.uid;
        this.groupsLoading = true;
        this.groupsFailed = false;
        try {
            if (!db || !actor) throw new Error('missing-user');
            const groups = await getDocs(query(collection(db, 'groups'), where('ownerId', '==', actor)));
            if (!this.isConnected || this.dataService.auth.currentUser?.uid !== actor) return;
            this.groups = groups.docs.map(row => ({ ...row.data(), id: row.id }));
            const [,area,encoded]=location.hash.slice(1).split('/');
            let groupId='';
            try {groupId=decodeURIComponent(encoded||'');} catch {groupId='';}
            const requested=this.groups.find(g=>g.id===groupId);
            if(requested && ['photo','live','archive'].includes(area))this.panel=area;
            if(requested || this.groups.length===1)this._selectGroup((requested||this.groups[0]).id);
        } catch {
            if (this.isConnected) this.groupsFailed = true;
        } finally {
            if (this.isConnected) this.groupsLoading = false;
        }
    }

    async _selectGroup(groupId) {
        clearTimeout(this._debounceTimer);
        this.recognition?.abort();
        this._unsubscribeSession?.(); this._unsubscribeSubmissions?.();
        this.selectedGroupId = groupId; this.activeSession=null; this.submissions={}; this.students=[];
        this.activeTask=""; this.saveStatus="Synced";
        if (!groupId) return;
        const students=await this.dataService.getStudentsByGroup(groupId);
        if (!this.isConnected || this.selectedGroupId!==groupId) return;
        this.students=students;

        this.activeTask = "";

        if (this._unsubscribeSession) this._unsubscribeSession();

        const sessionsRef = collection(db, 'practical_sessions');
        const q = query(sessionsRef, where('groupId', '==', groupId), where('status', '==', 'active'), orderBy('startTime', 'desc'));

        this._unsubscribeSession = onSnapshot(q, (snapshot) => {
            if (!this.isConnected || this.selectedGroupId!==groupId) return;
            if (!snapshot.empty) {
                const doc = snapshot.docs[0];
                const changed=this.activeSession?.id!==doc.id;
                this.activeSession = { id: doc.id, ...doc.data() };
                if (changed || this.saveStatus==='Synced') this.activeTask=this.activeSession.task || "";
                this._listenForSubmissions(this.activeSession.id);
            } else {
                this.activeSession = null;
                this.submissions = {};
            }
        });
    }

    _listenForSubmissions(sessionId) {
        if (this._unsubscribeSubmissions) this._unsubscribeSubmissions();

        const q = query(collection(db, 'practical_submissions'), where('sessionId', '==', sessionId));
        this._unsubscribeSubmissions = onSnapshot(q, (snapshot) => {
            if (!this.isConnected || this.activeSession?.id!==sessionId) return;
            const subs = {};
            snapshot.forEach(doc => {
                const data = doc.data();
                const last=subs[data.studentId];
                if (!last || (data.submittedAt?.toMillis?.()??0)>=(last.submittedAt?.toMillis?.()??0))
                    subs[data.studentId] = { id: doc.id, ...data };
            });
            this.submissions = subs;
            this.requestUpdate();
        });
    }

    async _createSession() {
        if (!this.selectedGroupId) return;
        await this.dataService.createPracticalSession(this.selectedGroupId, this.activeTask);
    }

    async _endSession() {
        if (!this.activeSession) return;
        await this.dataService.endPracticalSession(this.activeSession.id);
    }

    async _updateTask() {
        if (!this.activeSession) return;
        this.saveStatus = 'Saving...';
        const id=this.activeSession.id, text=this.activeTask;
        try {
            await this.dataService.updateActiveTask(id,text);
            if (this.activeSession?.id===id && this.activeTask===text) this.saveStatus='Synced';
        } catch { if(this.activeSession?.id===id) this.saveStatus='Failed'; }
    }

    _handleInput(e) {
        if (this._debounceTimer) clearTimeout(this._debounceTimer);

        const newValue = e.target.value;
        this.activeTask = newValue;
        this.saveStatus = 'Typing...';

        const sessionId=this.activeSession?.id;

        this._debounceTimer = setTimeout(() => {
             if (sessionId && sessionId===this.activeSession?.id) this._triggerAutoSave();
        }, 1000);
    }

    async _triggerAutoSave() {
        console.log(`%c[Tracepoint A] View Layer: Auto-Save Triggered`, "color: blue; font-weight: bold");
        await this._updateTask();
    }

    async _handleManualSave() {
        console.log(`%c[Tracepoint A] View Layer: Manual Save Triggered`, "color: blue; font-weight: bold");
        if (this._debounceTimer) clearTimeout(this._debounceTimer);
        await this._updateTask();
    }

    _handleVoiceInput() {
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SpeechRecognition) {
            alert("Váš prohlížeč nepodporuje hlasové zadávání.");
            return;
        }

        if (this.isRecording) {
            if (this.recognition) this.recognition.stop();
            return;
        }

        this.recognition = new SpeechRecognition();
        this.recognition.lang = 'cs-CZ';
        this.recognition.continuous = false;
        this.recognition.interimResults = false;

        this.recognition.onstart = () => {
            this.isRecording = true;
        };

        this.recognition.onend = () => {
            this.isRecording = false;
        };

        this.recognition.onresult = (event) => {
            const transcript = event.results[0][0].transcript;
            const current = this.activeTask ? this.activeTask.trim() + " " : "";
            this.activeTask = current + transcript;
            this._updateTask();
        };

        try {
            this.recognition.start();
        } catch (e) {
            console.error("Speech recognition start failed", e);
            this.isRecording = false;
        }
    }

    async _reviewWork(event, row) {
        event.preventDefault();
        const form=event.currentTarget, values=new FormData(form), grade=values.get('grade'), feedback=values.get('feedback').trim();
        if (!feedback || !['A','B','C','D','F'].includes(grade)) return;
        const id=row.sessionId, ref=doc(db,'practical_submissions',row.id);
        const submit=form.querySelector('button'); submit.disabled=true;
        const status=form.querySelector('[role=status]'); status.textContent='';
        try {
            await runTransaction(db,async tx=>{
                const current=(await tx.get(ref)).data();
                if (current?.sessionId!==id || current.studentId!==row.studentId ||
                    current.humanReview?.reviewedAt?.toMillis()!==row.humanReview?.reviewedAt?.toMillis()) throw Error();
                tx.update(ref,{humanReview:{grade,feedback,reviewedAt:serverTimestamp()}});
            });
            status.textContent='Posouzení bylo předáno studentovi.';
        } catch { status.textContent='Posouzení se nepodařilo uložit. Zkontrolujte aktuální verzi.'; }
        finally {submit.disabled=false;}
    }

    render() {
        const initial = photoJourney('teacher', 'select');
        const responses = Object.values(this.submissions).map(practicalResult);
        const hasPendingStudent = this.students.some(student => !this.submissions[student.id]);
        const liveStep = !this.activeSession ? 'set' : responses.some(row => row.status !== SUBMISSION_STATUS.EVALUATED)
            ? 'review' : responses.length && !hasPendingStudent ? 'read' : 'capture';
        return html`
            <div data-tour="practice-start" class="w-full p-4 md:p-6 space-y-6">
                <div class="flex flex-col md:flex-row justify-between items-center gap-4">
                    <h1 data-tour="practice-title" class="text-3xl font-extrabold text-slate-900 tracking-tight">Odborný výcvik</h1>
                    <div class="relative">
                        <select aria-label="Třída pro odborný výcvik" @change="${e => this._selectGroup(e.target.value)}" class="appearance-none bg-white border border-slate-300 text-slate-700 py-2 px-4 pr-8 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent font-medium">
                            <option value="">Vyberte třídu</option>
                            ${this.groups.map(g => html`<option value="${g.id}" ?selected="${this.selectedGroupId === g.id}">${g.name}</option>`)}
                        </select>
                        <div class="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2 text-slate-500">
                            <svg class="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path></svg>
                        </div>
                    </div>
                </div>

                ${this.selectedGroupId ? html`
                    ${workshopNavigation('teacher',this.panel,id=>{this.panel=id;},this._currentLang)}
                    <section tabindex="-1" data-practice-section="photo" ?hidden=${this.panel!=='photo'}><photo-workshop .groupId=${this.selectedGroupId} .host=${this.dataService.auth.currentUser?.uid} .teacher=${true}
                      .intent=${this.photoIntent} @practice-intent-used=${()=>{this.photoIntent=null;}}></photo-workshop></section>
                    <section tabindex="-1" data-practice-section="live" class="space-y-4" ?hidden=${this.panel!=='live'}>
                        <ante-module-guide .guide=${liveGuide} .step=${liveStep} audience="teacher"></ante-module-guide>
                        ${this._renderSessionControl()}
                    </section>
                    <section tabindex="-1" data-practice-section="archive" ?hidden=${this.panel!=='archive'}>
                        <training-archive .groupId=${this.selectedGroupId} .teacher=${true} .students=${this.students} .review=${s=>this._renderReview(s)}></training-archive>
                    </section>` : html`
                    <ante-module-guide .guide=${initial.guide} .step=${initial.step} audience="teacher"></ante-module-guide>
                    ${this.groupsLoading ? html`<p>${this.t('common.loading')}</p>` : this.groupsFailed ? html`
                        <p role="alert">Třídy se nepodařilo načíst. <button class="underline" @click=${this._fetchGroups}>Načíst znovu</button></p>`
                        : this.groups.length ? html`<p class="text-slate-700">Pro zahájení výcviku vyberte třídu z nabídky nahoře.</p>`
                        : html`<p class="text-slate-700">Nejprve si založte třídu.
                            <a class="font-semibold text-indigo-800 underline" href="#classes">Otevřít správu tříd</a></p>`}
                `}
            </div>
        `;
    }

    _renderSessionControl() {
        const saved = this.saveStatus === 'Synced';
        const saving = this.saveStatus === 'Saving...';
        const saveLabel = !this.activeSession ? (this.activeTask ? this.t('teaching_practice.unsaved') : '') : this.saveStatus==='Failed' ? this.t('common.save_failed') : saved ? this.t('common.saved') : saving ? this.t('common.saving') : this.t('teaching_practice.unsaved');
        const inputArea = html`
            <div class="flex gap-3 items-start">
                <textarea
                    class="flex-1 p-4 border border-slate-200 rounded-xl min-h-[120px] text-base focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-y transition-shadow shadow-sm"
                    .value="${this.activeTask}"
                    @input="${this._handleInput}"
                    placeholder="${this._hasSpeechSupport() ? "Zadejte úkol pro studenty..." : "Zadejte úkol (Hlasové zadávání není podporováno)"}"
                ></textarea>
                ${this.hasSpeechSupport ? html`
                <button
                    class="flex-shrink-0 p-4 rounded-xl transition-all shadow-sm ${this.isRecording ? 'bg-red-500 text-white animate-pulse' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}"
                    @click="${this._handleVoiceInput}"
                    title="${this.isRecording ? 'Zastavit nahrávání' : 'Diktovat úkol'}"
                >
                    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/></svg>
                </button>
                ` : ''}
            </div>
            <div class="flex justify-between items-center mt-3">
                 <div role="status" class="text-sm font-medium transition-colors flex items-center gap-2 ${saved ? 'text-green-600' : saving ? 'text-amber-500' : 'text-slate-500'}">
                    ${saved ? html`<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"></path></svg>` : ''}
                    ${saveLabel}
                 </div>
                 <button class="text-sm font-medium text-blue-600 hover:text-blue-800 disabled:opacity-50 disabled:cursor-not-allowed px-3 py-1 rounded hover:bg-blue-50 transition-colors" ?disabled="${!this.activeSession || saved || saving}" @click="${this._handleManualSave}">Uložit nyní</button>
            </div>
        `;

        if (!this.activeSession) {
            return html`
                <div class="bg-white rounded-2xl shadow-sm border border-slate-200 p-8 mb-8" data-tour="practice-session-control">
                    <h2 class="text-2xl font-bold text-slate-800 mb-6">Nový výcvik</h2>
                    ${inputArea}
                    <div class="mt-8 text-center">
                        <button class="bg-blue-600 text-white font-bold py-3 px-8 rounded-xl hover:bg-blue-700 shadow-lg shadow-blue-500/30 transition-all transform active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed" ?disabled="${!this.activeTask || !this.activeTask.trim()}" @click="${this._createSession}">
                            Zahájit výcvik
                        </button>
                    </div>
                </div>
            `;
        }

        return html`
            <div class="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 mb-8 ring-1 ring-blue-100" data-tour="practice-session-control">
                <div class="flex justify-between items-center mb-6">
                    <div class="flex items-center gap-3">
                        <span class="relative flex h-3 w-3">
                          <span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                          <span class="relative inline-flex rounded-full h-3 w-3 bg-green-500"></span>
                        </span>
                        <h2 class="text-xl font-bold text-slate-800">Probíhá výcvik</h2>
                    </div>
                    <button class="bg-red-50 text-red-600 hover:bg-red-100 font-semibold py-2 px-4 rounded-lg transition-colors border border-red-200" @click="${this._endSession}">
                        Ukončit výcvik
                    </button>
                </div>
                ${inputArea}
            </div>

            <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6" data-tour="practice-student-grid">
                ${this.students.map(student => this._renderStudentCard(student))}
            </div>
        `;
    }

    _hasSpeechSupport() {
        return 'SpeechRecognition' in window || 'webkitSpeechRecognition' in window;
    }

    _renderReview(sub) {
        return repeat([sub],s=>s.id,s=>html`<details class="p-4 bg-slate-50"><summary class="font-semibold">Ruční posouzení</summary>
                    <form class="space-y-2" @submit=${e=>this._reviewWork(e,s)}>
                    <label class="block">Známka učitele<select required name="grade" class="block border p-2"><option value="">Vyberte známku</option>
                    ${['A','B','C','D','F'].map(g=>html`<option value=${g} ?selected=${s.humanReview?.grade===g}>${g}</option>`)}</select></label>
                    <label class="block">Zpětná vazba učitele<textarea required maxlength="2000" name="feedback" class="block w-full border p-2" .value=${s.humanReview?.feedback||''}></textarea></label>
                    <button class="font-semibold text-indigo-700">Předat hodnocení studentovi</button><p role="status"></p></form></details>`);
    }

    _renderStudentCard(student) {
        const sub = practicalResult(this.submissions[student.id]);

        let statusBadge = html`<span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-800">Čeká se</span>`;
        let cardBorder = "border-slate-200";
        let cardBg = "bg-white";

        if (sub) {
            if (sub.status === SUBMISSION_STATUS.EVALUATED) {
                if (sub.result === SUBMISSION_OUTCOME.FAIL) {
                    statusBadge = html`<span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800">Neprošlo</span>`;
                    cardBorder = "border-red-200";
                    cardBg = "bg-red-50/50";
                } else {
                    statusBadge = html`<span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">Splněno</span>`;
                    cardBorder = "border-green-200";
                    cardBg = "bg-green-50/50";
                }
            } else if (sub.status === SUBMISSION_STATUS.ERROR) {
                statusBadge = html`<span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800">Chyba</span>`;
                cardBorder = "border-red-300";
            } else {
                statusBadge = html`<span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-yellow-100 text-yellow-800 animate-pulse">Zpracovává se</span>`;
                cardBorder = "border-yellow-200";
                cardBg = "bg-yellow-50/50";
            }
        }

        return html`
            <div class="group relative flex flex-col ${cardBg} border ${cardBorder} rounded-2xl shadow-sm hover:shadow-md transition-all duration-200 overflow-hidden">
                <!-- Header -->
                <div class="p-4 border-b ${cardBorder} flex justify-between items-center bg-white/50 backdrop-blur-sm">
                    <h3 class="font-bold text-slate-900 truncate" title="${student.name}">${student.name}</h3>
                    ${statusBadge}
                </div>

                <!-- Body -->
                <div class="p-4 flex-1">
                    ${sub ? html`
                        <practical-photo .path=${sub.storagePath} .legacyUrl=${sub.imageUrl} label="Odevzdaná práce"></practical-photo>
                        ${sub.status === SUBMISSION_STATUS.EVALUATED ? html`
                            <div class="mt-4">
                                <div class="flex items-center justify-between mb-2">
                                    <span class="text-xs font-bold text-slate-500 uppercase tracking-wide">${sub.humanReview?'Hodnocení učitele':'Hodnocení AI'}</span>
                                    <span class="text-lg font-bold ${sub.result === SUBMISSION_OUTCOME.FAIL ? 'text-red-600' : 'text-blue-600'}">${sub.grade}</span>
                                </div>
                                <p class="text-sm text-slate-600 bg-white/50 p-2 rounded-lg border border-slate-100">${sub.feedback}</p>
                            </div>
                        ` : sub.status === SUBMISSION_STATUS.ERROR ? html`
                            <div class="mt-4 text-red-500 text-sm bg-red-50 p-2 rounded-lg border border-red-100">
                                <strong>Chyba:</strong> ${sub.error}
                            </div>
                        ` : html`
                            <div class="mt-4 flex items-center gap-2 text-blue-600 text-sm bg-blue-50 p-2 rounded-lg border border-blue-100">
                                <svg class="animate-spin h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>
                                Odevzdáno k posouzení
                            </div>
                        `}
                    ` : html`
                        <div class="h-48 flex items-center justify-center text-slate-300 border-2 border-dashed border-slate-200 rounded-lg">
                            <div class="text-center">
                                <svg class="mx-auto h-8 w-8 text-slate-300" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                                <span class="block mt-1 text-sm">Čeká na odevzdání</span>
                            </div>
                        </div>
                    `}
                </div>

                <!-- Footer (Actions) -->
                ${sub ? html`
                ${this._renderReview(sub)}
                ` : ''}
            </div>
        `;
    }
}
customElements.define('practice-view', PracticeView);
