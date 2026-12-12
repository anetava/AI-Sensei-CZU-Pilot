import '../../components/module-guide.js';
import {supportJourneys} from '../../shared/journeys/support.mjs';
// public/js/views/professor/professor-interactions-view.js
import { LitElement, html } from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import { collection, doc, updateDoc, query, where, orderBy, onSnapshot, Timestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { httpsCallable } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-functions.js";
import * as firebaseInit from '../../firebase-init.js';
import { showToast } from '../../utils/utils.js';
import { Localized } from '../../utils/localization-mixin.js';

let sendMessageToStudentCallable = null;

export class ProfessorInteractionsView extends Localized(LitElement) {
    static properties = {
        _conversations: { state: true, type: Array },
        _selectedStudentId: { state: true, type: String },
        _selectedStudentName: { state: true, type: String },
        _messages: { state: true, type: Array },
        _isLoadingConversations: { state: true, type: Boolean },
        _isLoadingMessages: { state: true, type: Boolean },
        _isSending: { state: true, type: Boolean },
        _searchTerm: { state: true, type: String }, // Pre vyhľadávanie
    };

    constructor() {
        super();
        this._conversations = [];
        this._selectedStudentId = null;
        this._selectedStudentName = null;
        this._messages = [];
        this._isLoadingConversations = true;
        this._isLoadingMessages = false;
        this._isSending = false;
        this._searchTerm = '';

        this.messagesUnsubscribe = null;
        this.rosterUnsubscribe = null;
        this.inboxUnsubscribes = [];

        if (!sendMessageToStudentCallable) {
            if (!firebaseInit.functions) throw new Error("Firebase Functions not initialized.");
            sendMessageToStudentCallable = httpsCallable(firebaseInit.functions, 'sendMessageToStudent');
        }
    }

    createRenderRoot() { return this; }

    connectedCallback() {
        super.connectedCallback();
        this._listenForConversations();
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        this.rosterUnsubscribe?.();
        this.inboxUnsubscribes.forEach(stop => stop());
        if (this.messagesUnsubscribe) this.messagesUnsubscribe();
    }

    _listenForConversations() {
        this._isLoadingConversations = true;
        const uid = firebaseInit.auth.currentUser?.uid;
        if (!uid) { this._isLoadingConversations = false; return; }
        let lastRoster;
        const rooms = query(collection(firebaseInit.db, 'groups'), where('ownerId', '==', uid));
        const failed = () => {
            this._isLoadingConversations = false;
            showToast(this.t('interactions.load_error_conversations'), true);
        };
        this.rosterUnsubscribe = onSnapshot(rooms, snapshot => {
            const ids = [...new Set(snapshot.docs.flatMap(room => room.get('studentIds') || room.get('students') || []))].sort();
            const key = JSON.stringify(ids);
            if (key === lastRoster) return;
            lastRoster = key;
            this.inboxUnsubscribes.forEach(stop => stop());
            this.inboxUnsubscribes = [];
            this._conversations = [];
            if (!ids.includes(this._selectedStudentId)) {
                this.messagesUnsubscribe?.();
                this._selectedStudentId = null;
                this._messages = [];
            }
            this._isLoadingConversations = Boolean(ids.length);
            const batches = new Map();
            for (let offset = 0; offset < ids.length; offset += 30) {
                const inbox = query(collection(firebaseInit.db, 'conversations'), where('__name__', 'in', ids.slice(offset, offset + 30)));
                this.inboxUnsubscribes.push(onSnapshot(inbox, rows => {
                    if (lastRoster !== key) return;
                    batches.set(offset, rows.docs.map(record => ({...record.data(), studentId: record.id})));
                    this._conversations = [...batches.values()].flat().sort((a,b) =>
                        (b.lastMessageTimestamp?.toMillis?.() || 0) - (a.lastMessageTimestamp?.toMillis?.() || 0));
                    this._isLoadingConversations = false;
                }, failed));
            }
        }, failed);
    }

    _selectConversation(studentId, studentName) {
        if (this._selectedStudentId === studentId) return;

        this._selectedStudentId = studentId;
        this._selectedStudentName = studentName;
        const composer = this.querySelector('#chat-input');
        if (composer) composer.value = '';
        this._messages = [];
        this._isLoadingMessages = true;

        updateDoc(doc(firebaseInit.db, "conversations", studentId), { professorHasUnread: false }).catch(() => showToast(this.t('interactions.load_error_messages'), true));

        if (this.messagesUnsubscribe) this.messagesUnsubscribe();

        const messagesQuery = query(collection(firebaseInit.db, "conversations", studentId, "messages"), orderBy("timestamp"));
        this.messagesUnsubscribe = onSnapshot(messagesQuery, (querySnapshot) => {
            if (this._selectedStudentId !== studentId) return;
            this._messages = querySnapshot.docs.map(doc => ({id: doc.id, ...doc.data()}))
                .filter(row => row.type !== 'ai' && row.sender !== 'ai');
            this._isLoadingMessages = false;
             this.updateComplete.then(() => {
                 const container = this.querySelector('#messages-container');
                 if (container) container.scrollTop = container.scrollHeight;
             });
        }, (error) => {
             console.error("Error fetching messages:", error);
             showToast(this.t('interactions.load_error_messages'), true);
             this._isLoadingMessages = false;
        });
    }

    async _handleSend() {
        const chatInput = this.querySelector('#chat-input');
        const text = chatInput?.value.trim();
        const studentId = this._selectedStudentId;
        if (!text || !this._selectedStudentId || this._isSending) return;

        this._isSending = true;
        try {
            await sendMessageToStudentCallable({studentId, text});
            if (this._selectedStudentId === studentId && chatInput.value.trim() === text) chatInput.value = '';
        } catch (error) {
            console.error("Error sending message:", error);
            showToast(`${this.t('interactions.send_error')}: ${error.message}`, true);
        } finally {
            this._isSending = false;
             setTimeout(() => chatInput?.focus(), 50);
        }
    }

    _handleKeyPress(e) {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            this._handleSend();
        }
    }

    _handleAiReply() {
        const chatInput = this.querySelector('#chat-input');
        chatInput.setRangeText(this.t('interactions.ai_draft_text'), chatInput.selectionStart, chatInput.selectionEnd, 'end');
        chatInput.focus();
    }

    _formatTimestamp(timestamp) {
        if (!timestamp) return '';
        const date = (timestamp instanceof Timestamp) ? timestamp.toDate() : new Date(timestamp);
        return date.toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' });
    }

    // Pomocná funkcia pre farbu avatara (ako u študentov)
     _getAvatarColor(id) {
        const colors = ['bg-red-500', 'bg-orange-500', 'bg-amber-500', 'bg-yellow-500', 'bg-lime-500', 'bg-green-500', 'bg-emerald-500', 'bg-teal-500', 'bg-cyan-500', 'bg-sky-500', 'bg-blue-500', 'bg-indigo-500', 'bg-violet-500', 'bg-purple-500', 'bg-fuchsia-500', 'bg-pink-500', 'bg-rose-500'];
        let hash = 0; for (let i = 0; i < id.length; i++) { hash = id.charCodeAt(i) + ((hash << 5) - hash); }
        const index = Math.abs(hash % colors.length);
        return colors[index];
    }

    // Handler pre vyhľadávanie konverzácií
    _handleSearchInput(e) {
        this._searchTerm = e.target.value.toLowerCase();
    }

    // Filtrované konverzácie
    get _filteredConversations() {
        if (!this._searchTerm) {
            return this._conversations;
        }
        return this._conversations.filter(conv =>
            (conv.studentName?.toLowerCase() || '').includes(this._searchTerm)
        );
    }

    // --- Renderovacie Metódy ---

    // === ZMENENÁ METÓDA - Renderovanie Karty Konverzácie ===
    renderConversationCard(conv) {
        const isSelected = this._selectedStudentId === conv.studentId;
        const bgClass = isSelected ? 'bg-slate-200 border-l-4 border-green-600' : 'bg-white hover:bg-slate-50 border-l-4 border-transparent';
        const initials = (conv.studentName || '?').split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
        const avatarBgColor = this._getAvatarColor(conv.studentId);
        const lastMessagePreview = (conv.lastMessage || "").substring(0, 40) + (conv.lastMessage?.length > 40 ? '...' : '');

        return html`
            <button type="button" class="conversation-card w-full text-left border-b border-slate-100 cursor-pointer transition-colors ${bgClass}"
                 @click=${() => this._selectConversation(conv.studentId, conv.studentName)}>
                 <div class="p-4 flex items-center space-x-3">
                    <div class="flex-shrink-0 w-10 h-10 rounded-full flex items-center justify-center text-white font-medium text-sm ${avatarBgColor}">
                        ${initials}
                    </div>
                    <div class="flex-grow min-w-0">
                         <p class="font-semibold text-sm text-slate-800 truncate">${conv.studentName}</p>
                         <p class="text-xs ${conv.professorHasUnread && !isSelected ? 'text-green-600 font-bold' : 'text-slate-500'} truncate" title="${conv.lastMessage || ''}">
                            ${lastMessagePreview || html`<i>${this.t('interactions.no_messages')}</i>`}
                         </p>
                     </div>
                     ${conv.professorHasUnread && !isSelected ? html`
                        <div class="flex-shrink-0 w-2.5 h-2.5 bg-green-500 rounded-full" title="${this.t('interactions.new_message')}"></div>
                     ` : ''}
                 </div>
            </button>
        `;
    }
    // === KONIEC ZMENENEJ METÓDY ===


    renderMessage(msg) {
        const sender = msg.sender === 'professor' || msg.senderId === 'professor' || msg.senderId === firebaseInit.auth.currentUser?.uid ? 'prof' : 'student';
        const justifyClass = sender === 'prof' ? 'justify-end' : 'justify-start';
        const bubbleClass = sender === 'prof' ? 'bg-gradient-to-br from-green-600 to-green-800 text-white shadow-md' : 'bg-white shadow-md border border-slate-100';
        const time = this._formatTimestamp(msg.timestamp);

        return html`
            <div class="flex ${justifyClass} group" .key=${msg.id}>
                 <div class="max-w-xl">
                    <div class="px-4 py-2 rounded-xl ${bubbleClass}">
                        ${msg.text}
                    </div>
                     <p class="text-xs text-slate-400 mt-1 px-1 ${sender === 'prof' ? 'text-right' : 'text-left'} opacity-0 group-hover:opacity-100 transition-opacity">
                         ${time}
                     </p>
                 </div>
            </div>
        `;
    }

    renderChatWindow() {
        if (!this._selectedStudentId) {
            return html`<div class="flex-grow flex items-center justify-center text-slate-400 p-4 text-center">${this.t('interactions.select_conversation')}</div>`;
        }

        return html`
            <header class="p-4 border-b border-slate-200 flex items-center space-x-3 bg-white flex-shrink-0">
                <h3 class="font-bold text-slate-800">${this._selectedStudentName}</h3>
            </header>
            <div id="messages-container" class="flex-grow p-4 overflow-y-auto space-y-2">
                ${this._isLoadingMessages ? html`<p class="text-slate-400">${this.t('common.loading')}</p>` : this._messages.map(msg => this.renderMessage(msg))}
            </div>
            <footer class="p-4 bg-white border-t border-slate-200 flex-shrink-0">
                <div class="relative">
                    <textarea id="chat-input" aria-label=${this.t('interactions.reply_placeholder')} placeholder="${this.t('interactions.reply_placeholder')}"
                              class="w-full bg-slate-100 border-transparent rounded-lg p-3 pr-28 focus:ring-2 focus:ring-green-500 resize-y" rows="4"
                              @keypress=${this._handleKeyPress} ?disabled=${this._isSending}></textarea>
                    <button @click=${this._handleAiReply} ?disabled=${this._isSending} aria-label=${this.t('interactions.ai_suggestion_btn')} class="absolute right-14 top-1/2 -translate-y-1/2 p-2 text-slate-500 hover:text-amber-700 disabled:opacity-50" title="${this.t('interactions.ai_suggestion_btn')}">✨</button>
                    <button @click=${this._handleSend} ?disabled=${this._isSending} aria-label=${this.t('interactions.send_btn')} class="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-slate-500 hover:text-green-700 disabled:opacity-50" title="${this.t('interactions.send_btn')}">
                         ${this._isSending ? html`<div class="spinner-small border-slate-500"></div>` : html`<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon></svg>`}
                    </button>
                </div>
            </footer>
        `;
    }

    render() {
        const filteredConversations = this._filteredConversations;
        let conversationContent;

        if (this._isLoadingConversations) {
            conversationContent = html`<p class="p-4 text-slate-400">${this.t('interactions.loading') || this.t('common.loading')}</p>`;
        } else if (this._conversations.length === 0) {
            conversationContent = html`<p class="p-4 text-slate-400">${this.t('interactions.no_conversations')}</p>`;
        } else if (filteredConversations.length === 0) {
             conversationContent = html`<p class="p-4 text-slate-400">${this.t('interactions.no_results')}</p>`;
        } else {
             // === ZMENA: Renderujeme karty ===
            conversationContent = filteredConversations.map(conv => this.renderConversationCard(conv));
            // =============================
        }

        const last = this._messages.at(-1);
        const sent = last && (last.sender === 'professor' || last.senderId === firebaseInit.auth.currentUser?.uid);
        const step = !this._selectedStudentId ? 'select' : sent ? 'sent' : 'reply';
        return html`
            <section class="w-full min-w-0">
            <ante-module-guide .guide=${supportJourneys.interactions} .step=${step} audience="teacher"></ante-module-guide>
            <div class="flex flex-col md:flex-row border border-slate-200 rounded-xl overflow-hidden" style="min-height:28rem">
            <aside data-tour="interactions-start" class="w-full md:w-1/3 border-r border-slate-200 flex flex-col bg-white"> <header class="p-4 border-b border-slate-200 flex-shrink-0">
                     <h2 class="font-bold text-slate-800 mb-3">${this.t('interactions.title')}</h2>
                     <input type="search"
                           placeholder="${this.t('interactions.search_placeholder')}"
                           .value=${this._searchTerm}
                           @input=${this._handleSearchInput}
                           class="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-1 focus:ring-green-500 focus:border-transparent"
                     >
                </header>
                <div id="conversations-list" class="overflow-y-auto flex-grow">
                    ${conversationContent}
                </div>
            </aside>
            <main id="chat-window" class="w-full md:w-2/3 flex flex-col bg-slate-50">
                ${this.renderChatWindow()}
            </main></div></section>
        `;
    }
}

customElements.define('professor-interactions-view', ProfessorInteractionsView);
