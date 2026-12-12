import '../../photo-workshop/archive.js';
import '../../photo-workshop/workshop.js';
import { focusPracticeSection, liveGuide, photoJourney } from '../../shared/journeys/practice.mjs';
import {practicalResult} from '../../photo-workshop/legacy-photo.js';
import {repeat} from 'https://cdn.jsdelivr.net/npm/lit-html@3.3.3/directives/repeat.js';
import {studentAlertLabels} from './student-alerts-view.js';
import {photoLabels} from '../../photo-workshop/labels.mjs';
import {translationService} from '../../utils/translation-service.js';
import { Localized } from '../../utils/localization-mixin.js';
import { LitElement, html, nothing } from "https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js";
import { collection, query, where, onSnapshot, addDoc, serverTimestamp, doc, getDoc, getDocs } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { ref, uploadBytes } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-storage.js";
import { db, auth, storage } from "../../firebase-init.js";
import { SUBMISSION_STATUS, SUBMISSION_OUTCOME } from "../../shared-constants.js";
import { compressImage } from "../../utils/image-utils.js";

export class StudentPracticeView extends Localized(LitElement) {
    static properties = {
        activeSession: { type: Object },
        photoGroups: {state:true},
        noticeTarget: {attribute:false},
        photoClass: {state:true},
        groupError: {state:true},
        selectedGroupId: { type: String },
        submission: { type: Object },
        isUploading: { type: Boolean },
        isProcessing: { type: Boolean },
        uploadError: { type: String },
        hasNoGroups: { type: Boolean },
        userGroups: { type: Array }
    };

    createRenderRoot() { return this; }

    constructor() {
        super();
        this.activeSession = null;
        this.selectedGroupId = null;
        this.sessionsMap = new Map();
        this.photoGroups=[];
        this.submission = null;
        this.isUploading = false;
        this.isProcessing = false;
        this.uploadError = null;
        this.hasNoGroups = false;
        this.userGroups = [];
        this._unsubscribeSession = null;
        this._unsubscribeSubmission = null;
        this._sessionListeners = [];
    }

    firstUpdated() {
        this._stopAuth=auth.onAuthStateChanged(user=>{
            this._stopProfile?.();
            this._resetGroups();
            if (!user || !this.isConnected) return;
            this._stopProfile=onSnapshot(doc(db,'users',user.uid), snap=>{
                if (auth.currentUser?.uid!==user.uid || !this.isConnected) return;
                const groups=[...new Set((snap.data()?.memberOfGroups||[]).filter(id=>typeof id==='string' && id))];
                if (this._membership===JSON.stringify(groups)) return;
                this._resetGroups();
                this._membership=JSON.stringify(groups);
                this.userGroups=groups;
                this.hasNoGroups=!groups.length;
                for (const id of groups) this._watchGroup(id,this._epoch);
            },()=>{this._resetGroups();this.groupError=true;});
        });
    }

    _resetGroups() {
        this.retryFor=null;
        this._epoch=Symbol(); this._membership=null; this._seenGroups=new Set();
        this._sessionListeners.forEach(stop=>stop()); this._sessionListeners=[];
        this._unsubscribeSubmission?.(); this._unsubscribeSubmission=null;
        this.sessionsMap.clear(); this.activeSession=null; this.submission=null;
        this.photoGroups=[]; this.userGroups=[]; this.selectedGroupId=null; this.photoClass=null;
        this.hasNoGroups=false; this.groupError=false;
    }

    disconnectedCallback() {
        this._stopAuth?.(); this._stopProfile?.(); this._resetGroups();
        super.disconnectedCallback();
    }

    _watchGroup(id,epoch) {
        let group,signal;
        const update=()=>{
            if(this._epoch!==epoch) return;
            const source=group?.activeSessionId && group.sessionStatus==='active'
                ? {id:group.activeSessionId,task:group.activeTask} :
                group && signal?.activeSessionId && signal.status==='active' ? {id:signal.activeSessionId,task:signal.task} : null;
            if(source) this.sessionsMap.set(id,{...source,groupId:id,groupName:group?.name || 'Třída'});
            else this.sessionsMap.delete(id);
            this._recalculateActiveSession();
        };
        this._sessionListeners.push(onSnapshot(doc(db,'groups',id), snap=>{
            if(this._epoch!==epoch) return;
            this._seenGroups.add(id);
            const data=snap.data();
            group=(data?.studentIds || data?.students || []).includes(auth.currentUser?.uid) ? data : null;
            this.photoGroups=this.photoGroups.filter(g=>g.id!==id);
            if(group?.ownerId) this.photoGroups=[...this.photoGroups,{...group,id}].sort((a,b)=>String(a.name || '').localeCompare(String(b.name || '')));
            if(!this.photoGroups.some(g=>g.id===this.photoClass)) this.photoClass=this.photoGroups[0]?.id;
            update();
        },()=>{if(this._epoch===epoch)this.groupError=true;}));
        this._sessionListeners.push(onSnapshot(doc(db,'groups',id,'live_status','current'), snap=>{
            signal=snap.data(); update();
        },()=>{signal=null;update();}));
    }

    _recalculateActiveSession() {
        const session=this.sessionsMap.get(this.selectedGroupId) || this.sessionsMap.values().next().value || null;
        const changed=this.activeSession?.id!==session?.id;
        this.activeSession=session;
        if(session) this.selectedGroupId=session.groupId;
        if(changed) {
            this._unsubscribeSubmission?.(); this.submission=null;
            if(session) this._checkSubmission(session.id);
        }
        this.requestUpdate();
    }

    _checkSubmission(sessionId) {
        if (this._unsubscribeSubmission) this._unsubscribeSubmission();
        const user = auth.currentUser;
        if (!user) return;

        const q = query(
            collection(db, 'practical_submissions'),
            where('sessionId', '==', sessionId),
            where('studentId', '==', user.uid)
        );

        this._unsubscribeSubmission = onSnapshot(q, (snapshot) => {
            if (!this.isConnected || auth.currentUser?.uid!==user.uid || this.activeSession?.id!==sessionId) return;
            if (!snapshot.empty) {
                const doc = snapshot.docs.reduce((a,b)=>(a.data().submittedAt?.toMillis?.()??0)>(b.data().submittedAt?.toMillis?.()??0)?a:b);
                this.submission = { id: doc.id, ...doc.data() };
            } else {
                this.submission = null;
            }
        });
    }

    async _handleFileUpload(e) {
        const file = e.target.files[0];
        if (!file) return;

        const sessionId=this.activeSession?.id, task=this.activeSession?.task, user=auth.currentUser;
        if (!sessionId || !task?.trim() || !user || this.isProcessing || this.isUploading) return;
        this.isProcessing = true;
        this.uploadError = null;
        let fileToUpload = file;

        try {
            fileToUpload = await compressImage(file);
            if (auth.currentUser?.uid!==user.uid || this.activeSession?.id!==sessionId || !this.isConnected) return;
            this.isProcessing=false;
            this.isUploading=true;
            const timestamp = Date.now();
            const storagePath = `practical_uploads/${sessionId}/${user.uid}_${timestamp}.jpg`;
            const storageRef = ref(storage, storagePath);

            await uploadBytes(storageRef, fileToUpload, {contentType:'image/jpeg'});

            await addDoc(collection(db, 'practical_submissions'), {
                sessionId,
                studentId: user.uid,
                task,
                storagePath: storagePath,
                submittedAt: serverTimestamp(),
                status: SUBMISSION_STATUS.PENDING
            });

        } catch (error) {
            console.error("Upload failed:", error);
            this.uploadError = "Nepodařilo se nahrát fotografii. Zkuste to prosím znovu.";
        } finally {
            this.isProcessing = false;
            this.isUploading = false;
        }
    }

    render() {
        const selected=this.photoGroups.find(g=>g.id===this.photoClass);
        const l=photoLabels(translationService.currentLanguage);
        if (this.noticeTarget) {
            const {groupId, taskId} = this.noticeTarget;
            const room = this.photoGroups.find(g => g.id === groupId);
            const pending = !this._membership || (this.userGroups.includes(groupId) && !this._seenGroups?.has(groupId));
            return room ? html`<student-linked-photo .room=${room} .taskId=${taskId}></student-linked-photo>` :
                html`<p role="status">${!this.groupError && pending ? l.loading : studentAlertLabels(translationService.currentLanguage).missing}</p>`;
        }
        const initial = photoJourney('student', 'select');
        const evaluated = this.submission && practicalResult(this.submission);
        const step = !this.activeSession ? 'set' : !evaluated || this.retryFor === this.submission.id ? 'capture'
            : evaluated.status === SUBMISSION_STATUS.EVALUATED ? 'read' : evaluated.status === SUBMISSION_STATUS.ERROR ? 'capture' : 'review';
        return html`<div class="w-full p-4 md:p-6 space-y-6">
            <h1 class="text-3xl font-extrabold text-slate-900">Odborný výcvik</h1>
            <nav class="flex flex-wrap gap-3" aria-label="Činnosti odborného výcviku">
                ${[['photo', 'Rozbor snímku učitele'], ['live', 'Fotografie mé práce'], ['archive', 'Moje odevzdané práce']].map(([id, label]) => html`
                    <button type="button" class="rounded-xl border bg-white px-4 py-2 font-semibold text-indigo-800"
                        @click=${() => focusPracticeSection(this, id)}>${label}</button>`)}
            </nav>
            ${this.groupError?html`<p role="alert">${l.failed}</p>`:nothing}
            <section tabindex="-1" data-practice-section="photo" class="space-y-3">
            ${selected?html`<label class="block font-semibold">${l.group}<select class="block p-2 rounded-lg border"
                @change=${e=>{this.photoClass=e.target.value;}}>${this.photoGroups.map(g=>html`<option value=${g.id} ?selected=${selected.id===g.id}>${g.name}</option>`)}</select></label>
                <photo-workshop .groupId=${selected.id} .host=${selected.ownerId}></photo-workshop>`
                : this.hasNoGroups ? html`<ante-module-guide .guide=${initial.guide} .step=${initial.step} audience="student"></ante-module-guide>` : nothing}</section>
            <section tabindex="-1" data-practice-section="live" class="space-y-4">
                ${this.activeSession ? html`<ante-module-guide .guide=${liveGuide} .step=${step} audience="student"></ante-module-guide>` : nothing}
                ${this._renderLive()}
            </section>
            <section tabindex="-1" data-practice-section="archive"><training-archive></training-archive></section></div>`;
    }
    _renderLive() {
        if (this.hasNoGroups) {
             return html`
                <div class="w-full">
                    <div class="bg-white rounded-xl border border-slate-200 p-5">
                        <h2 class="text-2xl font-bold text-slate-800 mb-2">Žádná třída</h2>
                        <p class="text-slate-600">Požádejte učitele o kód třídy a zadejte ho v přehledu svých tříd.</p>
                        <a class="mt-2 inline-block font-semibold text-indigo-800 underline" href="#student/classes">Přejít do mých tříd</a>
                    </div>
                </div>
            `;
        }

        if (!this.activeSession) {
            return html`
                <div class="w-full">
                    <div class="bg-white rounded-xl border border-slate-200 p-5">
                        <h2 class="text-2xl font-bold text-slate-800 mb-2">Žádný živý výcvik</h2>
                        <p class="text-slate-600">Živý výcvik zahajuje učitel. Fotografická zadání své třídy najdete výše.</p>
                    </div>
                </div>
            `;
        }

        const activeSessionsList = Array.from(this.sessionsMap.values());

        return html`
            <div class="w-full">

                ${activeSessionsList.length > 1 ? html`
                    <div class="bg-white rounded-2xl shadow-sm border border-slate-200 mb-6 p-2 flex flex-wrap gap-2">
                        ${activeSessionsList.map(session => html`
                            <button
                                @click="${() => { this.selectedGroupId = session.groupId; this._recalculateActiveSession(); }}"
                                class="flex-1 py-2 px-4 rounded-xl text-sm font-bold transition-all ${this.selectedGroupId === session.groupId ? 'bg-blue-600 text-white shadow-md' : 'bg-slate-50 text-slate-600 hover:bg-slate-100'}"
                            >
                                ${session.groupName}
                            </button>
                        `)}
                    </div>
                ` : ''}

                <div class="bg-white rounded-3xl shadow-xl border border-slate-100 overflow-hidden">
                    <div class="bg-slate-900 px-6 py-4">
                        <h1 class="text-lg font-bold text-white flex items-center gap-2">
                            <span class="flex h-3 w-3 relative">
                                <span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75"></span>
                                <span class="relative inline-flex rounded-full h-3 w-3 bg-blue-500"></span>
                            </span>
                            Odborný Výcvik
                            ${activeSessionsList.length > 1 ? html`<span class="ml-auto text-xs font-normal text-slate-400 opacity-80">${this.activeSession.groupName}</span>` : ''}
                        </h1>
                    </div>

                    <div class="p-6 md:p-8">
                        <div class="bg-gradient-to-br from-sky-50 to-blue-50 border border-blue-100 rounded-2xl p-6 mb-8 shadow-inner text-center">
                            <p class="text-sm font-bold text-blue-600 uppercase tracking-wide mb-2">Aktuální Úkol</p>
                            <div class="text-xl md:text-2xl font-medium text-slate-900">
                                ${this.activeSession.task || "Čekejte na zadání úkolu..."}
                            </div>
                        </div>

                        ${this.submission && this.retryFor!==this.submission.id ? this._renderSubmissionStatus() : this._renderUploadForm()}
                    </div>
                </div>
            </div>
        `;
    }

    _renderUploadForm() {
        if (this.isProcessing) {
             return html`
                <div class="flex flex-col items-center py-8">
                    <div class="relative">
                        <div class="w-16 h-16 border-4 border-indigo-100 border-t-indigo-600 rounded-full animate-spin"></div>
                        <div class="absolute top-0 left-0 w-full h-full flex items-center justify-center">
                            <svg class="w-6 h-6 text-indigo-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z"></path><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                        </div>
                    </div>
                    <p class="text-indigo-800 font-bold mt-4 text-lg">Zpracovávám fotku...</p>
                    <p class="text-slate-500 text-sm">Optimalizuji velikost obrázku</p>
                </div>
            `;
        }

        if (this.isUploading) {
            return html`
                <div class="flex flex-col items-center py-8">
                    <div class="relative">
                        <div class="w-16 h-16 border-4 border-blue-100 border-t-blue-600 rounded-full animate-spin"></div>
                        <div class="absolute top-0 left-0 w-full h-full flex items-center justify-center">
                            <svg class="w-6 h-6 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"></path></svg>
                        </div>
                    </div>
                    <p class="text-blue-800 font-bold mt-4 text-lg">Nahrávám fotografii...</p>
                    <p class="text-slate-500 text-sm">Prosím nezavírejte okno</p>
                </div>
            `;
        }

        return html`
            <div class="flex flex-col items-center w-full">
                <!-- Camera Input (Direct Capture) -->
                <input
                    type="file"
                    id="cameraInput"
                    accept="image/*"
                    capture="environment"
                    @change="${this._handleFileUpload}"
                    class="hidden"
                >

                <!-- Gallery Input (File Selection) -->
                <input
                    type="file"
                    id="fileInput"
                    accept="image/*"
                    @change="${this._handleFileUpload}"
                    class="hidden"
                >

                <div class="grid grid-cols-1 gap-4 w-full">
                    <button
                        class="group relative w-full py-4 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white rounded-2xl font-bold text-lg shadow-lg hover:shadow-blue-500/30 transition-all transform active:scale-95 flex items-center justify-center gap-3 disabled:opacity-50 disabled:cursor-not-allowed"
                        ?disabled="${!this.activeSession.task}"
                        @click="${() => this.querySelector('#cameraInput').click()}"
                    >
                        <svg class="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z"></path><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 13a3 3 0 11-6 0 3 3 0 016 0z"></path></svg>
                        Vyfotit
                    </button>

                    <button
                        class="group relative w-full py-4 bg-white border-2 border-slate-200 hover:border-blue-300 hover:bg-blue-50 text-slate-700 hover:text-blue-700 rounded-2xl font-bold text-lg transition-all transform active:scale-95 flex items-center justify-center gap-3 disabled:opacity-50 disabled:cursor-not-allowed"
                        ?disabled="${!this.activeSession.task}"
                        @click="${() => this.querySelector('#fileInput').click()}"
                    >
                        <svg class="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"></path></svg>
                        Vybrat z galerie
                    </button>
                </div>

                <p class="text-sm text-slate-400 mt-6 text-center">
                    Pro splnění úkolu vyfoťte svou práci nebo nahrajte fotku.
                </p>

                ${this.uploadError ? html`<div class="mt-4 p-3 bg-red-50 text-red-600 rounded-lg text-sm font-medium border border-red-100 w-full text-center flex items-center justify-center gap-2"><svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>${this.uploadError}</div>` : ''}
            </div>
        `;
    }

    _renderSubmissionStatus() {
        const s = practicalResult(this.submission);
        let themeClass = "bg-yellow-50 border-yellow-200";
        let titleColor = "text-yellow-800";
        let icon = html`<svg class="w-12 h-12 text-yellow-500 animate-pulse" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>`;
        let statusText = "Odevzdáno k posouzení";
        let isDone = false;
        let isFail = false;

        if (s.status === SUBMISSION_STATUS.EVALUATED) {
            if (s.result === SUBMISSION_OUTCOME.FAIL || s.grade === 'F') {
                themeClass = "bg-red-50 border-red-200";
                titleColor = "text-red-800";
                icon = html`<svg class="w-12 h-12 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>`;
                statusText = "Je třeba opravit";
                isDone = true;
                isFail = true;
            } else {
                themeClass = "bg-green-50 border-green-200";
                titleColor = "text-green-800";
                icon = html`<svg class="w-12 h-12 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>`;
                statusText = "Splněno";
                isDone = true;
            }
        } else if (s.status === SUBMISSION_STATUS.ERROR) {
            themeClass = "bg-red-50 border-red-200";
            titleColor = "text-red-800";
            icon = html`<svg class="w-12 h-12 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>`;
            statusText = "Chyba při zpracování";
            isFail = true;
            isDone = true;
        }

        return html`
            <div class="border-2 ${themeClass} rounded-2xl p-6 text-center transition-all">
                <div class="flex justify-center mb-4">
                    ${icon}
                </div>

                <h2 class="text-2xl font-bold ${titleColor} mb-2">${statusText}</h2>

                <practical-photo .path=${s.storagePath} .legacyUrl=${s.imageUrl} label="Odevzdaná práce"></practical-photo>
                ${isDone ? html`
                    <div class="bg-white rounded-xl border border-slate-100 p-6 shadow-sm text-left">
                        ${s.status === SUBMISSION_STATUS.EVALUATED ? html`
                            <div class="flex items-center justify-between mb-4 border-b border-slate-100 pb-4">
                                <span class="text-sm font-bold text-slate-500 uppercase">Známka</span>
                                <span class="text-3xl font-extrabold ${isFail ? 'text-red-600' : 'text-green-600'}">${s.grade}</span>
                            </div>
                            <div>
                                <h3 class="text-sm font-bold text-slate-900 mb-2 flex items-center gap-2">
                                    <svg class="w-4 h-4 text-blue-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 8h10M7 12h4m1 8l-4-4H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-3l-4 4z"></path></svg>
                                    ${s.humanReview?'Hodnocení učitele':'Hodnocení AI'}
                                </h3>
                                <div class="prose prose-sm text-slate-600 italic bg-slate-50 p-4 rounded-lg border border-slate-100 relative">
                                    <span class="absolute top-2 left-2 text-3xl text-slate-200 leading-none">"</span>
                                    <p class="relative z-10 whitespace-pre-wrap">${s.feedback}</p>
                                    <span class="absolute bottom-[-10px] right-2 text-3xl text-slate-200 leading-none">"</span>
                                </div>
                            </div>
                        ` : html`
                            <p class="text-red-600 font-medium">${s.error || "Nastala neočekávaná chyba."}</p>
                        `}
                    </div>

                    ${isFail ? html`
                        <div class="mt-6">
                            <button
                                @click="${this._handleRetry}"
                                class="w-full py-3 bg-white border-2 border-red-100 text-red-600 hover:bg-red-50 hover:border-red-200 rounded-xl font-bold transition-all flex items-center justify-center gap-2"
                            >
                                <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"></path></svg>
                                Zkusit to znovu
                            </button>
                            <p class="text-xs text-red-400 mt-2">Předchozí pokus zůstane uložen.</p>
                        </div>
                    ` : ''}
                ` : html`
                    <p class="text-slate-500 text-sm mt-4 animate-pulse">Zde se zobrazí zpětná vazba.</p>
                `}
            </div>
        `;
    }

    _handleRetry() {
        this.retryFor=this.submission?.id;
        this.uploadError=null;
        this.requestUpdate();
    }

}
customElements.define('student-practice-view', StudentPracticeView);


// An alert opens the same photo exercise the student uses from the workshop picker.
// Its parent supplies a class only after both membership and the class roster agree.
class StudentLinkedPhoto extends Localized(LitElement) {
    static properties = {room:{attribute:false}, taskId:{}, task:{state:true}, loading:{state:true}, failed:{state:true}};
    createRenderRoot() { return this; }
    willUpdate() {
        const uid=auth.currentUser?.uid, room=this.room;
        const scope=JSON.stringify([uid, room?.id, room?.ownerId, this.taskId]);
        if (scope === this.scope) return;
        this.scope=scope; this.stop?.(); this.task=null; this.loading=true; this.failed=false;
        if (!uid || !room || !this.taskId) return;
        this.ref=doc(db,'groups',room.id,'workshopHosts',room.ownerId,'photos',this.taskId);
        this.stop=onSnapshot(this.ref,snap=>{
            if (this.scope !== scope || auth.currentUser?.uid !== uid) return;
            this.task=snap.exists() ? {...snap.data(), id:snap.id} : null;
            this.loading=false;
        },()=>{ if (this.scope === scope) { this.failed=true; this.task=null; this.loading=false; } });
    }
    disconnectedCallback() { this.stop?.(); this.scope=null; super.disconnectedCallback(); }
    render() {
        if (this.loading) return html`<p role="status">${photoLabels(translationService.currentLanguage).loading}</p>`;
        if (!this.task) return html`<p role="status">${this.failed ? photoLabels(translationService.currentLanguage).failed : studentAlertLabels(translationService.currentLanguage).missing}</p>`;
        return html`<section class="rounded-xl border bg-white p-4"><h2 class="text-xl font-bold">${photoLabels(translationService.currentLanguage).heading}</h2>
            <p>${this.room.title || this.room.name}</p>${repeat([this.task],()=>this.scope,task=>html`<photo-exercise .task=${task} .taskRef=${this.ref} .teacher=${false}></photo-exercise>`)}</section>`;
    }
}
customElements.define('student-linked-photo',StudentLinkedPhoto);
