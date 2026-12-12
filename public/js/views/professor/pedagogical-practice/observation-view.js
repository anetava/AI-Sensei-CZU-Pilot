import { LitElement, html, nothing } from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import { Localized } from '../../../utils/localization-mixin.js';
import { PracticeService } from '../../../services/practice-service.js';
import { TIMELINE_EVENT_TYPES, OBSERVATION_QUESTIONS } from '../../../shared-constants.js';
import { auth } from '../../../firebase-init.js';
import { observationGuide, observedDurations, practicePercent } from '../../../shared/journeys/practice.mjs';

export class ObservationView extends Localized(LitElement) {
    static properties = {
        isRecording: { type: Boolean },
        record: { attribute: false },
        busy: { state: true },
        writeError: { state: true },
        currentSession: { type: Object },
        elapsedTime: { type: String },
        // Internal state for stats
        stats: { type: Object },
        studentId: { type: String }
    };

    constructor() {
        super();
        this.practiceService = new PracticeService();
        this.isRecording = false;
        this.currentSession = null;
        this.elapsedTime = "00:00";
        this.timerInterval = null;
        this.stats = { teacher: 0, student: 0 };
    }

    createRenderRoot() { return this; }

    willUpdate(changed) {
        if (!changed.has('record') || !this.record) return;
        const owner = this.studentId || auth.currentUser?.uid;
        if (this.record.studentId !== owner || this.record.type !== 'observation') return;
        this._stopTimer();
        this.currentSession = this.record;
        this._failedNotes = {};
        this.isRecording = this.record.status === 'recording';
        this._calculateStats();
        if (this.isRecording) this._startTimer();
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        this._stopTimer();
    }

    async _startObservation() {
        if (this.busy || !auth.currentUser) return;
        this.busy = true;
        this.writeError = false;
        try {
            const data = {
                startTime: Date.now(),
                status: 'recording',
                questions: {}, // Initialize answers
                studentId: this.studentId || auth.currentUser?.uid
            };
            const id = await this.practiceService.createObservation(data);
            if (!this.isConnected || (this.studentId || auth.currentUser?.uid) !== data.studentId) return;
            this.currentSession = { id, ...data, timeline: [] };
            this._failedNotes = {};
            this.elapsedTime = '00:00';
            this.isRecording = true;
            this._startTimer();
        } catch (e) {
            console.error("Failed to start observation", e);
            this.writeError = true;
        } finally { this.busy = false; }
    }

    _startTimer() {
        if (this.timerInterval) clearInterval(this.timerInterval);
        const start = this.currentSession.startTime;
        this.timerInterval = setInterval(() => {
            const now = Date.now();
            const diff = Math.floor((now - start) / 1000);
            const m = Math.floor(diff / 60).toString().padStart(2, '0');
            const s = (diff % 60).toString().padStart(2, '0');
            this.elapsedTime = `${m}:${s}`;
        }, 1000);
    }

    _stopTimer() {
        if (this.timerInterval) {
            clearInterval(this.timerInterval);
            this.timerInterval = null;
        }
    }

    async _finishObservation() {
        if (this.busy || !this.currentSession) return;
        this.busy = true;
        if (await this._updateSession({ status: 'finished', endTime: Date.now() })) {
            this._stopTimer();
            this.isRecording = false;
            this._calculateStats();
        }
        this.busy = false;
    }

    async _logEvent(type) {
        if (this.busy || !this.currentSession || !this.isRecording) return;
        this.busy = true;
        this.writeError = false;
        try {
            const event = await this.practiceService.logTimelineEvent(this.currentSession.id, type);
            // Update local state
            this.currentSession = {
                ...this.currentSession,
                timeline: [...(this.currentSession.timeline || []), event]
            };
            this._calculateStats(); // Update stats in real-time if needed
        } catch (e) {
            this.writeError = true;
        } finally { this.busy = false; }
    }

    async _updateSession(updates) {
        const record = this.currentSession;
        if (!record?.id) return false;
        const owner = auth.currentUser?.uid;
        if (!owner || record.studentId !== (this.studentId || owner)) return false;
        this.writeError = false;
        // Preserve the most recent text locally while Firestore acknowledges successive edits.
        const save = async () => {
            if (auth.currentUser?.uid !== owner) return false;
            try {
                await this.practiceService.updateObservation(record.id, updates);
                if (this.currentSession?.id === record.id) {
                    if (updates.status) this.currentSession = { ...this.currentSession, status: updates.status, endTime: updates.endTime };
                    for (const key of Object.keys(updates)) delete this._failedNotes?.[key];
                    this.writeError = Boolean(Object.keys(this._failedNotes || {}).length);
                }
                return true;
            } catch {
                if (this.currentSession?.id === record.id) {
                    if (!updates.status) this._failedNotes = { ...this._failedNotes, ...updates };
                    this.writeError = true;
                }
                return false;
            }
        };
        this._pending = (this._pending || Promise.resolve()).then(save);
        return this._pending;
    }

    _handleQuestionChange(key, value) {
        if (!this.currentSession) return;
        const questions = { ...this.currentSession.questions, [key]: value };
        this.currentSession = { ...this.currentSession, questions };
        this._updateSession({ ['questions.' + key]: value });
    }

    _updateEventNote(index, note) {
        if (!this.currentSession) return;
        const timeline = [...this.currentSession.timeline];
        timeline[index] = { ...timeline[index], note };
        this.currentSession = { ...this.currentSession, timeline };
        this._updateSession({ timeline });
    }

    async flushPending() {
        await this._pending;
        // Only retry fields changed in this editor; another tab may have updated other questions.
        const patch = this._failedNotes || {};
        return Object.keys(patch).length ? this._updateSession({ ...patch }) : true;
    }

    async _saveNotes(openPortfolio) {
        if (this.busy || !this.currentSession) return;
        this.busy = true;
        const saved = await this.flushPending();
        this.busy = false;
        if (saved && openPortfolio && this.isConnected) {
            this.dispatchEvent(new CustomEvent('practice-open', { bubbles: true, detail: { tab: 'portfolio' } }));
        }
    }

    _calculateStats() {
        if (!this.currentSession) return;
        const times = observedDurations(this.currentSession, this.isRecording ? Date.now() : null);
        this.stats = {
            teacher: practicePercent(times, 'teacher'),
            student: practicePercent(times, 'student'),
            other: practicePercent(times, 'other'),
        };
    }

    render() {
        const step = this.isRecording ? 'observe' : this.currentSession ? 'interpret' : 'start';
        return html`<div class="space-y-4">
            <ante-module-guide .guide=${observationGuide} .step=${step} audience=${this.studentId ? 'student' : 'teacher'}></ante-module-guide>
            ${this.writeError ? html`<p role="alert" class="text-red-700">${this.t('common.save_failed')}</p>` : nothing}
            ${this.isRecording ? this._renderLiveLogger() : this.currentSession ? this._renderDetailView() : html`
                <div data-tour="observation-start">
                    <button ?disabled=${this.busy} @click=${this._startObservation}
                        class="rounded-xl bg-indigo-600 text-white px-6 py-3 font-semibold hover:bg-indigo-700">${this.t('observation.new_btn')}</button>
                </div>`}
        </div>`;
    }

    _renderLiveLogger() {
        return html`
            <div class="flex flex-col h-full bg-slate-50 p-4 gap-4">
                <!-- Header / Timer -->
                <div class="bg-white p-4 rounded-xl shadow-sm border border-slate-200 flex justify-between items-center">
                    <div class="flex items-center gap-2">
                        <div class="w-3 h-3 rounded-full bg-red-500 animate-pulse"></div>
                        <span class="font-bold text-red-600">${this.t('observation.status.recording')}</span>
                    </div>
                    <div class="text-4xl font-mono font-bold text-slate-800">
                        ${this.elapsedTime}
                    </div>
                    <button
                        ?disabled=${this.busy} @click="${this._finishObservation}"
                        class="text-slate-500 hover:text-slate-700 font-medium">
                        ${this.t('common.done')} ⏹
                    </button>
                </div>

                <!-- Activity Buttons -->
                <div class="grid grid-cols-1 md:grid-cols-3 gap-4 flex-1">
                    <button
                        ?disabled=${this.busy} @click="${() => this._logEvent(TIMELINE_EVENT_TYPES.TEACHER_ACTIVITY)}"
                        class="bg-red-50 hover:bg-red-100 border-2 border-red-200 rounded-xl p-6 flex flex-col items-center justify-center gap-4 transition-all active:scale-95 group">
                        <span class="text-xl font-bold text-red-800">${this.t('observation.btn.teacher_activity')}</span>
                    </button>

                    <button
                        ?disabled=${this.busy} @click="${() => this._logEvent(TIMELINE_EVENT_TYPES.STUDENT_ACTIVITY)}"
                        class="bg-green-50 hover:bg-green-100 border-2 border-green-200 rounded-xl p-6 flex flex-col items-center justify-center gap-4 transition-all active:scale-95 group">
                        <span class="text-xl font-bold text-green-800">${this.t('observation.btn.student_activity')}</span>
                    </button>

                    <button
                        ?disabled=${this.busy} @click="${() => this._logEvent(TIMELINE_EVENT_TYPES.ADMIN)}"
                        class="bg-slate-50 hover:bg-slate-100 border-2 border-slate-200 rounded-xl p-6 flex flex-col items-center justify-center gap-4 transition-all active:scale-95 group">
                        <span class="text-xl font-bold text-slate-800">${this.t('observation.btn.admin')}</span>
                    </button>
                </div>
            </div>
        `;
    }

    _renderDetailView() {
        return html`
            <div class="w-full">
                <div class="w-full space-y-6">
                    <!-- Header -->
                    <div class="flex flex-wrap gap-3 justify-between items-center">
                        <h2 class="text-2xl font-bold text-slate-800">${this.t('observation.detail_title')}</h2>
                        <div class="flex flex-wrap gap-2">
                             <button
                                @click="${async () => { if (await this.flushPending()) this.currentSession = null; }}"
                                class="text-slate-500 hover:text-slate-700 px-4 py-2">
                                ${this.t('common.back')}
                            </button>
                            <button
                                ?disabled=${this.busy} @click="${() => this._saveNotes(false)}"
                                class="bg-indigo-600 text-white px-4 py-2 rounded-lg hover:bg-indigo-700 shadow-sm flex items-center gap-2">
                                ${this.t('observation.save_btn')}
                            </button>
                            <button type="button" ?disabled=${this.busy} class="rounded-lg border px-4 py-2 font-semibold text-indigo-800"
                                @click=${() => this._saveNotes(true)}>Přejít do portfolia</button>
                        </div>
                    </div>

                    <!-- Chart -->
                    <div class="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
                        <h3 class="font-bold text-slate-700 mb-4">${this.t('observation.chart.title')}</h3>
                        <div class="flex h-8 w-full rounded-full overflow-hidden bg-slate-100 mb-2">
                            <div style="width: ${this.stats.teacher}%" class="bg-red-500 h-full transition-all duration-500"></div>
                            <div style="width: ${this.stats.student}%" class="bg-green-500 h-full transition-all duration-500"></div>
                            <div style="width: ${this.stats.other}%" class="bg-slate-300 h-full transition-all duration-500"></div>
                        </div>
                        <div class="flex flex-wrap gap-4 text-sm">
                            <div class="flex items-center gap-2">
                                <div class="w-3 h-3 rounded-full bg-red-500"></div>
                                <span>${this.t('observation.chart.teacher')} (${this.stats.teacher}%)</span>
                            </div>
                            <div class="flex items-center gap-2">
                                <div class="w-3 h-3 rounded-full bg-green-500"></div>
                                <span>${this.t('observation.chart.student')} (${this.stats.student}%)</span>
                            </div>
                            <div class="flex items-center gap-2">
                                <div class="w-3 h-3 rounded-full bg-slate-400"></div>
                                <span>${this.t('common.other')} (${this.stats.other || 0}%)</span>
                            </div>
                        </div>
                    </div>

                    <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
                        <!-- Form -->
                        <div class="space-y-4">
                            <h3 class="font-bold text-slate-700 text-lg">${this.t('observation.questions.title')}</h3>
                            ${OBSERVATION_QUESTIONS.map(key => html`
                                <div class="bg-white p-4 rounded-xl shadow-sm border border-slate-200">
                                    <label for=${"observation-question-" + key} class="block text-sm font-medium text-slate-700 mb-2">
                                        ${this.t(`observation.questions.${key}`)}
                                    </label>
                                    <textarea id=${"observation-question-" + key}
                                        .value="${this.currentSession.questions?.[key] || ''}"
                                        @input="${(e) => this._handleQuestionChange(key, e.target.value)}"
                                        class="w-full rounded-lg border-slate-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 min-h-[140px] p-3"
                                        placeholder="..."></textarea>
                                </div>
                            `)}
                        </div>

                        <!-- Timeline -->
                        <div class="space-y-4">
                            <h3 class="font-bold text-slate-700 text-lg">${this.t('observation.timeline.title')}</h3>
                            <div class="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                                <div class="divide-y divide-slate-100">
                                    ${this.currentSession.timeline?.map((event, index) => {
                                        const date = new Date(event.timestamp);
                                        const time = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

                                        let icon = '⚪';
                                        let color = 'text-slate-600';
                                        if (event.type === TIMELINE_EVENT_TYPES.TEACHER_ACTIVITY) { icon = '🔴'; color = 'text-red-600'; }
                                        if (event.type === TIMELINE_EVENT_TYPES.STUDENT_ACTIVITY) { icon = '🟢'; color = 'text-green-600'; }

                                        return html`
                                            <div class="p-4 hover:bg-slate-50 transition-colors">
                                                <div class="flex items-start gap-3">
                                                    <div class="text-2xl">${icon}</div>
                                                    <div class="flex-1 min-w-0">
                                                        <div class="flex justify-between items-baseline mb-1">
                                                            <span class="font-medium ${color} truncate">
                                                                ${this.t(`observation.btn.${event.type}`, this.t('common.other'))}
                                                            </span>
                                                            <span class="text-xs text-slate-400 font-mono">${time}</span>
                                                        </div>
                                                        <input
                                                            type="text"
                                                            .value="${event.note || ''}"
                                                            @change="${(e) => this._updateEventNote(index, e.target.value)}"
                                                            class="w-full text-sm border-0 border-b border-transparent bg-transparent hover:border-slate-300 focus:border-indigo-500 focus:ring-0 px-0 py-1 transition-colors placeholder-slate-300"
                                                            placeholder="${this.t('observation.timeline.note_placeholder')}">
                                                    </div>
                                                </div>
                                            </div>
                                        `;
                                    })}
                                    ${(!this.currentSession.timeline || this.currentSession.timeline.length === 0) ? html`
                                        <div class="p-8 text-center text-slate-400 italic">
                                            Žádné události
                                        </div>
                                    ` : nothing}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }
}
customElements.define('observation-view', ObservationView);
