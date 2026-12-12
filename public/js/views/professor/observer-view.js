import { LitElement, html } from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import { httpsCallable } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-functions.js";
import { auth, functions } from "../../firebase-init.js";
import { Localized } from '../../utils/localization-mixin.js';
import '../../components/module-guide.js';
import { professionalJourneys } from '../../shared/journeys/professional.mjs';

export class ObserverView extends Localized(LitElement) {
    static properties = {
        isRecording: { type: Boolean },
        starting: { state: true },
        isProcessing: { type: Boolean },
        result: { type: Object },
        elapsedTime: { type: Number },
        error: { type: String },
        embedded: { type: Boolean }
    };

    constructor() {
        super();
        this.isRecording = false;
        this.isProcessing = false;
        this.result = null;
        this.elapsedTime = 0;
        this.error = null;
        this.embedded = false;
        this._timerInterval = null;
        this._mediaRecorder = null;
        this._capture = null;
        this.MAX_RECORDING_TIME = 180; // 3 minutes
    }

    createRenderRoot() { return this; }

    disconnectedCallback() {
        super.disconnectedCallback();
        this._capture = null;
        this._stopTimer();
        if (this._mediaRecorder?.state === 'recording') this._mediaRecorder.stop();
        this._mediaRecorder = null;
        this.starting = false;
        this.isRecording = false;
        this.isProcessing = false;
    }

    _activeCapture(capture) {
        return this.isConnected && this._capture === capture && auth.currentUser?.uid === capture.uid;
    }

    async _startRecording() {
        if (!functions?.app || !auth.currentUser || this.starting || this.isRecording || this.isProcessing) return;
        const capture = {uid:auth.currentUser.uid};
        this._capture = capture;
        this.starting = true;
        this.error = null;
        this.result = null;
        let stream;
        try {
            stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            if (!this._activeCapture(capture)) {
                stream.getTracks().forEach(track => track.stop());
                return;
            }
            const recorder = new MediaRecorder(stream);
            this._mediaRecorder = recorder;
            const chunks = [];
            recorder.ondataavailable = event => {
                if (event.data.size > 0) chunks.push(event.data);
            };
            recorder.onstop = () => {
                stream.getTracks().forEach(track => track.stop());
                if (this._activeCapture(capture)) this._processRecording(capture, new Blob(chunks, {type:recorder.mimeType}));
            };
            recorder.start();
            this.isRecording = true;
            this._startTimer();
        } catch {
            stream?.getTracks().forEach(track => track.stop());
            if (this._activeCapture(capture)) this.error = this.t('observer.mic_error');
        } finally {
            if (this._capture === capture) this.starting = false;
        }
    }

    _stopRecording() {
        if (this._mediaRecorder && this.isRecording) {
            this._mediaRecorder.stop();
            this.isRecording = false;
            this._stopTimer();
        }
    }

    _startTimer() {
        this.elapsedTime = 0;
        this._timerInterval = setInterval(() => {
            this.elapsedTime++;
            if (this.elapsedTime >= this.MAX_RECORDING_TIME) {
                this._stopRecording();
            }
        }, 1000);
    }

    _stopTimer() {
        if (this._timerInterval) {
            clearInterval(this._timerInterval);
            this._timerInterval = null;
        }
    }

    _formatTime(seconds) {
        const mins = Math.floor(seconds / 60);
        const secs = seconds % 60;
        return `${mins}:${secs.toString().padStart(2, '0')}`;
    }

    async _processRecording(capture, blob) {
        this.isProcessing = true;
        try {
            const dataUrl = await new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => resolve(reader.result);
                reader.onerror = () => reject(reader.error);
                reader.readAsDataURL(blob);
            });
            if (!this._activeCapture(capture)) return;
            const analyze = httpsCallable(functions, 'analyzeClassroomAudio');
            const response = await analyze({audioData: dataUrl.split(',')[1], mimeType: blob.type.split(';')[0], language: this._currentLang});
            if (this._activeCapture(capture)) this.result = response.data;
        } catch {
            if (this._activeCapture(capture)) this.error = this.t('observer.analysis_failed');
        } finally {
            if (this._capture === capture) this.isProcessing = false;
        }
    }

    render() {
        return html`
            <div data-tour="observer-start" class="growth-workspace">
                <!-- Header -->
                ${!this.embedded ? html`
                <header class="space-y-2">
                    <h1 class="text-3xl font-extrabold text-slate-900">${this.t('observer.title')}</h1>
                </header>
                ` : ''}
                <ante-module-guide .guide=${professionalJourneys.observer}
                    .step=${this.result || this.isProcessing ? 'interpret' : this.isRecording || this.starting ? 'record' : 'prepare'} audience="teacher"></ante-module-guide>

                <!-- Main Action Area -->
                <div class="flex flex-col items-center justify-center p-12 bg-white rounded-3xl shadow-sm border border-slate-100 space-y-8">

                    ${!functions?.app ? html`<p role="status">${this.t('observer.cloud_required')}</p>
                        ${!this.embedded ? html`<a class="growth-secondary" href="#adaptio/training/recording">${this.t('observer.manual_open')}</a>` : ''}` : this.isProcessing ? html`
                        <div class="flex flex-col items-center animate-pulse space-y-4">
                            <div class="w-20 h-20 bg-indigo-100 rounded-full flex items-center justify-center">
                                <svg class="w-10 h-10 text-indigo-600 animate-spin" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>
                            </div>
                            <span class="text-lg font-medium text-slate-700">${this.t('observer.processing')}</span>
                        </div>
                    ` : html`
                        <!-- Timer -->
                        <div class="text-6xl font-mono font-bold tracking-tighter ${this.isRecording ? 'text-red-500' : 'text-slate-800'}">
                            ${this._formatTime(this.elapsedTime)}
                        </div>

                        <!-- Button -->
                        <button type="button" ?disabled=${this.starting}
                            aria-label="${this.isRecording ? this.t('observer.stop') : this.t('observer.start')}"
                            @click="${this.isRecording ? this._stopRecording : this._startRecording}"
                            class="group relative flex items-center justify-center w-24 h-24 rounded-full transition-all duration-300 focus:outline-none focus:ring-4 focus:ring-offset-2 focus:ring-indigo-500 ${this.isRecording ? 'bg-red-500 hover:bg-red-600 shadow-red-200' : 'bg-indigo-600 hover:bg-indigo-700 shadow-indigo-200'} shadow-xl"
                        >
                            ${this.isRecording ? html`
                                <div class="w-8 h-8 bg-white rounded-md"></div>
                            ` : html`
                                <svg class="w-10 h-10 text-white translate-x-1" fill="currentColor" viewBox="0 0 20 20"><path d="M4 4l12 6-12 6z"/></svg>
                            `}

                            ${this.isRecording ? html`
                                <span class="absolute w-full h-full rounded-full border-4 border-red-500 animate-ping opacity-20"></span>
                            ` : ''}
                        </button>

                        <div class="text-sm text-slate-500 font-medium uppercase tracking-wide">
                            ${this.isRecording ? this.t('observer.recording') : this.t('observer.ready')}
                        </div>
                    `}

                    ${this.error ? html`
                        <div class="text-red-500 bg-red-50 px-4 py-2 rounded-lg text-sm font-medium">
                            ${this.error}
                        </div>
                    ` : ''}
                </div>

                <!-- Results Area -->
                ${this.result ? this._renderResult() : ''}
            </div>
        `;
    }

    _renderResult() {
        const { talkRatio, observedSequence, methodology, suggestions } = this.result;

        const teacherPct = talkRatio?.teacher;
        const studentPct = talkRatio?.student;
        const hasRatio = [teacherPct, studentPct].every(n => Number.isFinite(n) && n >= 0 && n <= 100)
            && Math.abs(teacherPct + studentPct - 100) < 0.01;

        return html`
            <div class="grid grid-cols-1 md:grid-cols-2 gap-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                <!-- Talk Ratio Card -->
                <div class="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
                    <h3 class="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
                        <span class="text-xl">🗣️</span> ${this.t('observer.talk_ratio')}
                    </h3>
                    ${hasRatio ? html`<div class="relative h-8 bg-slate-100 rounded-full overflow-hidden flex font-bold text-xs text-white">
                        <div style="width: ${teacherPct}%" class="bg-indigo-500 flex items-center justify-center transition-all duration-1000">
                            ${teacherPct > 10 ? `${this.t('observer.teacher')} ${teacherPct} %` : ''}
                        </div>
                        <div style="width: ${studentPct}%" class="bg-emerald-500 flex items-center justify-center transition-all duration-1000">
                            ${studentPct > 10 ? `${this.t('observer.students')} ${studentPct} %` : ''}
                        </div>
                    </div>
                    <div class="flex justify-between mt-2 text-sm text-slate-500">
                        <span>${this.t('observer.teacher')}: ${teacherPct} %</span>
                        <span>${this.t('observer.students')}: ${studentPct} %</span>
                    </div>` : html`<p>${this.t('observer.insufficient_evidence')}</p>`}
                </div>

                <!-- Audible classroom interactions -->
                <div class="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
                    <h3 class="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
                        ${this.t('observer.turn_sequence')}
                    </h3>
                    <div class="text-2xl font-medium text-indigo-900">
                        ${observedSequence?.length ? observedSequence.join(' → ') : this.t('observer.insufficient_evidence')}
                    </div>
                </div>

                <!-- Methodology Card -->
                <div class="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 md:col-span-2">
                    <h3 class="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
                        <span class="text-xl">🎓</span> ${this.t('observer.methods')}
                    </h3>
                    <div class="flex flex-wrap gap-2">
                        ${(methodology || []).map(m => html`
                            <span class="px-3 py-1 bg-blue-50 text-blue-700 rounded-full text-sm font-medium border border-blue-100">
                                ${m}
                            </span>
                        `)}
                    </div>
                </div>

                <!-- Suggestions Card -->
                <div class="bg-gradient-to-br from-indigo-50 to-white p-6 rounded-2xl shadow-sm border border-indigo-100 md:col-span-2">
                    <h3 class="text-lg font-bold text-indigo-900 mb-4 flex items-center gap-2">
                        <span class="text-xl">💡</span> ${this.t('observer.suggestions')}
                    </h3>
                    <ul class="space-y-3">
                        ${(suggestions || []).map(s => html`
                            <li class="flex items-start gap-3 text-indigo-800">
                                <svg class="w-5 h-5 text-indigo-500 mt-0.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>
                                <span>${s}</span>
                            </li>
                        `)}
                    </ul>
                </div>
            </div>
        `;
    }
}
customElements.define('observer-view', ObserverView);
