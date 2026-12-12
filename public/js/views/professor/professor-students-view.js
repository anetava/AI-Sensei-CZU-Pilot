import {watchRosterDocuments} from '../../services/learner-roster.js';
// public/js/views/professor/professor-students-view.js
import { LitElement, html } from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import { collection, query, where, onSnapshot } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import * as firebaseInit from '../../firebase-init.js';
import { showToast } from '../../utils/utils.js';
import { Localized } from '../../utils/localization-mixin.js';

export class ProfessorStudentsView extends Localized(LitElement) {
    static properties = {
        _students: { state: true, type: Array },
        _isLoading: { state: true, type: Boolean },
        _searchTerm: { state: true, type: String },
    };

    constructor() {
        super();
        this._students = [];
        this._isLoading = true;
        this._searchTerm = '';
        this._unsubscribeListeners = [];
    }

    createRenderRoot() { return this; }

    connectedCallback() {
        super.connectedCallback();
        this._initializeListeners();
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        this._unsubscribeListeners.forEach(item => item.unsub());
    }

    _watchStudents(ids) {
        this._unsubscribeByIds('students');
        this._students = [];
        this._isLoading = Boolean(ids.length);
        const unsub = watchRosterDocuments(firebaseInit.db, 'students', ids, rows => {
            this._students = rows;
            this._isLoading = false;
        }, () => showToast(this.t('students_view.fetch_batch_error'), true));
        this._unsubscribeListeners.push({id:'students', unsub});
    }

    _unsubscribeByIds(id) {
        const newUnsubscribes = [];
        this._unsubscribeListeners.forEach(item => {
            if (item.id === id) {
                item.unsub();
            } else {
                newUnsubscribes.push(item);
            }
        });
        this._unsubscribeListeners = newUnsubscribes;
    }

    _initializeListeners() {
        this._isLoading = true;
        const currentUser = firebaseInit.auth.currentUser;
        if (!currentUser) return;

        const groupsQuery = query(collection(firebaseInit.db, 'groups'), where("ownerId", "==", currentUser.uid));

        const unsubGroups = onSnapshot(groupsQuery, (groupsSnapshot) => {
            this._unsubscribeByIds('legacy-roster');
            const groups = groupsSnapshot.docs;
            const registered = groups.flatMap(group => group.get('studentIds') || group.get('students') || []);
            const oldRooms = groups.filter(group => !Array.isArray(group.get('studentIds')) && !Array.isArray(group.get('students')));
            const priorMembers = new Map();
            const render = () => this._watchStudents([...new Set([...registered, ...[...priorMembers.values()].flat()])]);
            render();
            for (const room of oldRooms) {
                const members = query(collection(firebaseInit.db, 'users'), where('memberOfGroups','array-contains',room.id));
                const unsubscribe = onSnapshot(members, found => {
                    priorMembers.set(room.id, found.docs.map(member => member.id));
                    render();
                }, () => showToast(this.t('students_view.fetch_batch_error'), true));
                this._unsubscribeListeners.push({id:'legacy-roster', unsub:unsubscribe});
            }
        }, (error) => {
            console.error("Error fetching professor's groups:", error);
            showToast(this.t('students_view.fetch_groups_error'), true);
            this._isLoading = false;
        });
        this._unsubscribeListeners.push({ id: 'groups', unsub: unsubGroups });
    }

    _navigateToProfile(studentId, tab = 'overview') {
        this.dispatchEvent(new CustomEvent('navigate', {
            detail: {view: 'student-profile', id: studentId, tab},
            bubbles: true,
            composed: true
        }));
    }

    _handleSearchInput(e) {
        this._searchTerm = e.target.value.toLowerCase();
    }

    get _filteredStudents() {
        if (!this._searchTerm) {
            return this._students;
        }
        return this._students.filter(student =>
            (student.name?.toLowerCase() || '').includes(this._searchTerm) ||
            (student.email?.toLowerCase() || '').includes(this._searchTerm)
        );
    }

    renderStudentCard(student) {
        const initials = (student.name || '?').split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();

        const name = student.name || this.t('students_view.name_missing');
        return html`<li class="roster-row">
            <span class="roster-initials" aria-hidden="true">${initials}</span>
            <div class="roster-identity">
                <button type="button" class="roster-name" @click=${() => this._navigateToProfile(student.id)}>${name}</button>
                <span>${student.email}</span>
            </div>
            ${student.telegramChatId ? html`<small class="roster-connection">${this.t('students_view.telegram_connected')}</small>` : ''}
            <button type="button" class="roster-message" title=${this.t('students_view.chat_tooltip')}
                aria-label=${this.t('students_view.chat_tooltip')+' · '+name} @click=${() => this._navigateToProfile(student.id,'chat')}>
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M3 5h18v12H9l-5 4v-4H3z M7 9h10m-10 4h6"/></svg>
            </button></li>`;
    }

    render() {
        const filteredStudents = this._filteredStudents;
        let content;

        if (this._isLoading) {
            content = html`
                <div class="flex justify-center items-center h-64 col-span-full">
                    <div class="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600"></div>
                </div>`;
        } else if (this._students.length === 0) {
            content = html`
                <div class="col-span-full text-center p-12 bg-white rounded-3xl border border-slate-100">
                    <div class="inline-flex items-center justify-center w-16 h-16 bg-slate-100 rounded-full mb-4 text-slate-400">
                        <svg class="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z"></path></svg>
                    </div>
                    <p class="text-slate-500 font-medium">${this.t('students_view.none_registered')}</p>
                </div>
            `;
        } else if (filteredStudents.length === 0) {
             content = html`
                <div class="col-span-full text-center p-12">
                    <p class="text-slate-500">${this.t('students_view.no_results')}</p>
                </div>
             `;
        } else {
            content = html`
                <ul class="roster-list">
                    ${filteredStudents.map(student => this.renderStudentCard(student))}
                </ul>`;
        }

        return html`
            <div data-tour="students-start" class="h-full flex flex-col bg-slate-50">
                <header class="bg-white p-6 border-b border-slate-200" data-tour="students-header">
                    <div>
                        <h1 data-tour="students-title" class="text-3xl font-extrabold text-slate-800 tracking-tight">${this.t('students_view.title')}</h1>
                        <p class="text-slate-500 mt-1 font-medium">${this.t('students_view.subtitle')}</p>
                    </div>
                </header>

                <div class="flex-grow overflow-y-auto p-6">
                    <div class="space-y-8">

                        <!-- Search Bar (Floating) -->
                        <div class="sticky top-0 z-10 -mt-2 mb-8 pt-2" data-tour="students-search">
                             <div class="relative max-w-2xl mx-auto">
                                <div class="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                                    <svg class="h-5 w-5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"></path></svg>
                                </div>
                                <input type="search" aria-label="${this.t('students_view.search_placeholder')}"
                                       placeholder="${this.t('students_view.search_placeholder')}"
                                       .value=${this._searchTerm}
                                       @input=${this._handleSearchInput}
                                       class="block w-full pl-12 pr-4 py-4 bg-white/90 backdrop-blur-md border border-slate-200 text-slate-700 placeholder-slate-400 rounded-full shadow-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all"
                                >
                             </div>
                        </div>

                        <div id="students-list-container" data-tour="students-list">
                            ${content}
                        </div>
                    </div>
                </div>
            </div>
        `;
    }
}

customElements.define('professor-students-view', ProfessorStudentsView);
