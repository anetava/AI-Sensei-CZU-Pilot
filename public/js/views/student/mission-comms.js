import { LitElement, html } from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import { collection, query, where, orderBy, onSnapshot, addDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { httpsCallable } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-functions.js";
import { showToast } from '../../utils/utils.js';
import { renderLessonMarkdown } from '../../utils/lesson-markdown.mjs';
import { translationService } from '../../utils/translation-service.js';
import * as firebaseInit from '../../firebase-init.js';

export class MissionComms extends LitElement {

    static get properties() {
        return {
            lessonId: { type: String },
            currentUserData: { type: Object },
            role: { type: String }, // MANDATORY: Student's Role in the mission
            topic: { type: String }, // Mission Topic (for context)
            missionStarted: { type: Boolean },

            chatHistory: { type: Array, state: true },
            chatUnsubscribe: { type: Object },
            _isHistoryLoaded: { type: Boolean, state: true },
            _historyFailed: { type: Boolean, state: true }
        };
    }

    constructor() {
        super();
        this.lessonId = null;
        this.currentUserData = null;
        this.role = null;
        this.topic = null;
        this.missionStarted = false;

        this.chatHistory = [];
        this.chatUnsubscribe = null;
        this._isHistoryLoaded = false;
        this._historyFailed = false;
        this._thread = null;
        this._pendingBriefings = new Set();
    }

    createRenderRoot() {
        return this;
    }

    connectedCallback() {
        super.connectedCallback();
        if (this.currentUserData?.id && this.lessonId) {
            this._loadChatHistory();
        }
        this._langUnsubscribe = translationService.subscribe(() => this.requestUpdate());
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        this._thread = null;
        this.chatUnsubscribe?.();
        this.chatUnsubscribe = null;
        if (this._langUnsubscribe) {
            this._langUnsubscribe();
        }
    }

    updated(changedProperties) {
        if (changedProperties.has('currentUserData') || changedProperties.has('lessonId')) {
            this._loadChatHistory();
        }

        // Ready-First Protocol: Trigger Mission Kickstart
        if (this.missionStarted && this.role) {
            this._checkAndTriggerKickstart();
        }
    }

    render() {
        // Enforce Identity
        if (!this.currentUserData || !this.currentUserData.id) {
            return html`
                <div class="flex items-center justify-center h-full bg-slate-900 text-red-500 font-mono">
                    ⚠️ ${translationService.t('mission.comms.sign_in')}
                </div>
            `;
        }

        return html`
            <div class="bg-slate-900 rounded-xl flex flex-col h-full border border-slate-700 overflow-hidden shadow-inner">
                <!-- Terminal Header -->
                <div class="bg-slate-800 p-3 border-b border-slate-700 flex items-center justify-between shadow-md z-10">
                    <div class="flex items-center gap-3">
                        <div class="w-3 h-3 rounded-full bg-red-500 animate-pulse"></div>
                        <h3 class="font-mono text-emerald-400 font-bold tracking-widest text-sm">
                            ${translationService.t('mission.comms.title')}
                        </h3>
                    </div>
                    <div class="text-xs font-mono text-slate-500">
                        ${translationService.t('mission.dashboard.role_label')}: ${this.role || translationService.t('mission.dashboard.no_role')}
                    </div>
                </div>

                <!-- Chat History Area -->
                <div id="mission-chat-history" class="flex-grow overflow-y-auto p-4 space-y-4 bg-slate-900 scroll-smooth custom-scrollbar">
                    ${this._renderChatHistory()}
                </div>

                <!-- Input Area -->
                <div class="bg-slate-800 p-3 border-t border-slate-700">
                    <div class="flex items-center gap-2 bg-slate-900 rounded-lg border border-slate-700 px-3 py-2 focus-within:border-emerald-500 transition-colors">
                        <span class="text-emerald-500 font-mono text-lg">></span>
                        <input
                            type="text"
                            id="mission-chat-input"
                            placeholder="${translationService.t('mission.chat_placeholder')}"
                            class="flex-grow bg-transparent text-slate-200 placeholder-slate-600 focus:outline-none font-mono text-sm"
                            autocomplete="off"
                            @keypress=${this._handleKeypress}
                        >
                        <button
                            @click=${this._sendMessage}
                            aria-label="${translationService.t('interactions.send_btn')}"
                            class="text-emerald-500 hover:text-emerald-400 p-1 transition-colors"
                        >
                            <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 5l7 7-7 7M5 5l7 7-7 7"></path></svg>
                        </button>
                    </div>
                </div>
            </div>
        `;
    }

    _renderChatHistory() {
        if (this.chatHistory.length === 0) {
            let status = translationService.t('mission.comms.loading');
            if (this._historyFailed) status = translationService.t('mission.comms.load_failed');
            else if (this._isHistoryLoaded) status = translationService.t('mission.comms.empty');
            return html`
                <div class="flex flex-col items-center justify-center h-full text-slate-600 font-mono text-xs opacity-50">
                    <p>${status}</p>
                </div>
            `;
        }
        return this.chatHistory.map(msg => this._renderChatMessage(msg));
    }

    _renderChatMessage(data) {
        const isUser = data.sender === 'student';
        const isSystem = data.sender === 'system' || data.sender === 'system-error';
        const text = typeof data.text === 'string' ? data.text : '';

        if (isSystem) {
            const notice = data.sender === 'system-error' && text.startsWith('TRANSMISSION ERROR:')
                ? translationService.t('mission.comms.reply_failed') : text;
            return html`
                <div class="flex justify-center my-2">
                    <div class="bg-red-900/20 text-red-400 text-xs font-mono px-3 py-1 rounded border border-red-900/50">
                        ⚠ ${translationService.t('mission.comms.notice')}: ${notice}
                    </div>
                </div>
            `;
        }

        if (data.sender === 'ai-typing') {
             return html`
                <div class="flex items-start gap-3">
                    <div class="w-8 h-8 rounded bg-slate-800 border border-slate-600 flex items-center justify-center text-emerald-500 text-xs font-mono">AI</div>
                    <div class="bg-slate-800 text-emerald-500/50 p-3 rounded-lg rounded-tl-none text-sm font-mono border border-slate-700 animate-pulse">
                        ${translationService.t('mission.comms.typing')}
                    </div>
                </div>
            `;
        }

        const alignClass = isUser ? 'justify-end' : 'justify-start';
        const bubbleClass = isUser
            ? 'bg-emerald-900/30 text-emerald-100 border-emerald-800/50 rounded-tr-none'
            : 'bg-slate-800 text-slate-300 border-slate-600 rounded-tl-none';

        // Older versions saved these status strings as AI replies.
        const legacyError = data.sender === 'ai' && (text === 'NO RESPONSE' || text === 'NO DATA RECEIVED' || text.startsWith('CONNECTION ERROR:'));
        const messageText = legacyError ? translationService.t('mission.comms.reply_failed') : text;
        const senderLabel = isUser ? translationService.t('mission.comms.you') : translationService.t('mission.comms.assistant');
        const labelClass = isUser ? 'text-right' : 'text-left';

        // Format timestamp
        let timeStr = '';
        if (data.timestamp) {
             try {
                const date = (data.timestamp.toDate) ? data.timestamp.toDate() : new Date(data.timestamp);
                timeStr = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            } catch (e) {}
        }

        return html`
            <div class="flex w-full ${alignClass} mb-2 group">
                ${!isUser ? html`
                    <div class="w-8 h-8 rounded bg-slate-800 border border-slate-600 flex-shrink-0 flex items-center justify-center text-emerald-500 text-xs font-mono mr-2">AI</div>
                ` : ''}

                <div class="max-w-[85%] flex flex-col ${isUser ? 'items-end' : 'items-start'}">
                    <div class="text-[10px] font-mono text-slate-500 mb-1 ${labelClass} uppercase tracking-wider flex gap-2">
                        <span>${senderLabel}</span>
                        <span>${timeStr}</span>
                    </div>
                    <div class="p-3 rounded-lg text-sm font-mono border ${bubbleClass} shadow-sm leading-relaxed whitespace-pre-wrap">
                        ${isUser ? text : renderLessonMarkdown(messageText)}
                    </div>
                </div>

                ${isUser ? html`
                    <div class="w-8 h-8 rounded bg-emerald-900/20 border border-emerald-800/50 flex-shrink-0 flex items-center justify-center text-emerald-500 text-xs font-mono ml-2">${translationService.t('mission.comms.you')}</div>
                ` : ''}
            </div>
        `;
    }

    _isOpen(thread) {
        return Boolean(thread && this._thread === thread && this.lessonId === thread.lessonId
            && this.currentUserData?.id === thread.studentId);
    }

    _loadChatHistory() {
        const studentId = this.currentUserData?.id;
        const lessonId = this.lessonId;
        if (this._isOpen(this._thread)) return;

        this._thread = null;
        this.chatUnsubscribe?.();
        this.chatUnsubscribe = null;
        this.chatHistory = [];
        this._isHistoryLoaded = false;
        this._historyFailed = false;
        if (!studentId || !lessonId) return;

        const messages = collection(firebaseInit.db, `conversations/${studentId}/messages`);
        const thread = { studentId, lessonId, messages, briefingRequested: false };
        this._thread = thread;
        try {
            const q = query(messages, where('lessonId', '==', lessonId), where('type', '==', 'mission'), orderBy('timestamp', 'asc'));
            this.chatUnsubscribe = onSnapshot(q, async snapshot => {
                if (!this._isOpen(thread)) return;
                this.chatHistory = snapshot.docs.map(record => record.data());
                this._historyFailed = false;
                this._isHistoryLoaded = true;

                await this.updateComplete;
                if (!this._isOpen(thread)) return;
                const history = this.querySelector('#mission-chat-history');
                if (history) history.scrollTop = history.scrollHeight;
            }, error => {
                if (!this._isOpen(thread)) return;
                console.error('Mission Comms Error:', error);
                this._historyFailed = true;
            });
        } catch (error) {
            console.error('Mission Comms Load Error:', error);
            this._historyFailed = true;
        }
    }

    _handleKeypress(e) {
        if (e.key === 'Enter') {
            this._sendMessage();
        }
    }

    async _checkAndTriggerKickstart() {
        const thread = this._thread;
        const role = this.role;
        if (!this._isOpen(thread) || !role || !this._isHistoryLoaded || this.chatHistory.length || thread.briefingRequested) return;
        const key = JSON.stringify([thread.studentId, thread.lessonId]);
        if (this._pendingBriefings.has(key)) return;

        thread.briefingRequested = true;
        this._pendingBriefings.add(key);
        const prompt = `SYSTEM_EVENT: Agent has connected. Role: ${role}. Mission: ${this.topic || 'Unknown'}. INITIATE BRIEFING immediately.`;
        try {
            await this._requestReply(thread, role, prompt);
        } catch (error) {
            console.error('Mission Kickstart Failed:', error);
        } finally {
            this._pendingBriefings.delete(key);
        }
    }

    async _requestReply(thread, role, question) {
        if (firebaseInit.auth.currentUser?.uid !== thread.studentId) return;
        const indicator = { sender: 'ai-typing' };
        if (this._isOpen(thread)) this.chatHistory = [...this.chatHistory, indicator];
        try {
            let text;
            let sender = 'ai';
            try {
                const ask = httpsCallable(firebaseInit.functions, 'getAiAssistantResponse');
                const { data } = await ask({ lessonId: thread.lessonId, role, userQuestion: question, mode: 'simulation' });
                if (!data?.error && data?.answer) text = data.answer;
            } catch (error) {
                console.error('Mission Comms AI Error:', error);
            }
            if (!text) {
                sender = 'system-error';
                text = translationService.t('mission.comms.reply_failed');
            }
            if (firebaseInit.auth.currentUser?.uid !== thread.studentId) return;
            await addDoc(thread.messages, { lessonId: thread.lessonId, text, sender, type: 'mission', timestamp: serverTimestamp() });
        } finally {
            if (this._isOpen(thread)) this.chatHistory = this.chatHistory.filter(message => message !== indicator);
        }
    }

    async _sendMessage() {
        const thread = this._thread;
        const role = this.role;
        if (!this._isOpen(thread) || firebaseInit.auth.currentUser?.uid !== thread.studentId) {
            showToast(translationService.t('mission.comms.sign_in'), 'error');
            return;
        }
        const input = this.querySelector('#mission-chat-input');
        const text = input?.value.trim();
        if (!text) return;
        input.value = '';
        try {
            await addDoc(thread.messages, { lessonId: thread.lessonId, text, sender: 'student', type: 'mission', timestamp: serverTimestamp() });
            await this._requestReply(thread, role, text);
        } catch (error) {
            console.error('Error sending message:', error);
            if (this._isOpen(thread)) showToast(translationService.t('mission.comms.send_failed'), 'error');
        }
    }
}

customElements.define('mission-comms', MissionComms);
