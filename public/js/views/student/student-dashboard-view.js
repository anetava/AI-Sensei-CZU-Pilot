import '../../components/module-guide.js';
import {supportJourneys} from '../../shared/journeys/support.mjs';
import {isUpcomingLesson} from '../../shared/journeys/lessons.mjs';
import { auth, functions } from '../../firebase-init.js';
import '../../components/guide-bot.js';
import { watchStudentLessons } from '../../services/student-lesson-feed.js';
import { signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { httpsCallable } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-functions.js";
import { LitElement, html, nothing } from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import { showToast } from '../../utils/utils.js';
import { translationService } from '../../utils/translation-service.js';
import { permissionService } from '../../utils/permission-service.js';
import { Localized } from '../../utils/localization-mixin.js';

import '../../case-studio/studio.js';
import './student-classes-view.js';
import './student-lesson-list.js';
import './student-lesson-detail.js';
import './student-class-detail.js';
import './student-practice-view.js';
import { studentAlertLabels } from './student-alerts-view.js';
import { validAlertSegment } from '../../services/student-alerts.js';
import { decisionLabLabel } from '../shared/decision-lab-view.js';
import '../../views/professor/pedagogical-practice/pedagogical-practice-view.js';

class StudentDashboard extends Localized(LitElement) {
    static properties = {
        user: { type: Object },
        studentData: { type: Object },
        lastLesson: { type: Object },
        _visibleLessons: {state:true},
        currentView: { type: String },
        selectedLessonId: { type: String },
        noticeTarget: { attribute: false },
        selectedClassId: { type: String },
        isSidebarOpen: { type: Boolean },
        isJoinModalOpen: { type: Boolean },
        joinCode: { type: String },
        joinError: { type: String },
        isJoining: { type: Boolean }
    };

    constructor() {
        super();
        this.user = null;
        this.studentData = null;
        this.lastLesson = null;
        this._visibleLessons = null;
        this.currentView = 'dashboard';
        this.selectedLessonId = null;
        this.selectedClassId = null;
        this.isSidebarOpen = false;
        this.isJoinModalOpen = false;
        this.joinCode = '';
        this.joinError = '';
        this.isJoining = false;
        this._unsubLesson = null;
        this._boundHandleHashChange = this._handleHashChange.bind(this);
    }

    createRenderRoot() {
        return this;
    }

    connectedCallback() {
        super.connectedCallback();
        if (this.hasUpdated) this._initData();
        window.addEventListener('hashchange', this._boundHandleHashChange);
        // Handle initial hash
        setTimeout(() => this._handleHashChange(), 0);
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        if (this._unsubLesson) this._unsubLesson();
        permissionService.dispose();
        window.removeEventListener('hashchange', this._boundHandleHashChange);
    }

    _handleHashChange() {
        const hash = location.hash;
        const path = hash.replace(/^#/, '').split('/');
        const parts = path.slice(1).map(value => {
            try { const id=decodeURIComponent(value); return validAlertSegment(id) ? id : ''; }
            catch { return ''; }
        });
        this.noticeTarget = null;
        this.selectedClassId = null;
        this.selectedLessonId = null;
        if (hash === '#practice-portfolio') { this.currentView = 'pedagogical-practice'; return; }
        if (path[0] !== 'student') { this.currentView = 'dashboard'; return; }
        const [view,id,action,lesson] = parts;
        if (view === 'practice-photo') {
            this.currentView = parts.length === 3 && id && action ? 'practice' : 'alerts';
            if (this.currentView === 'practice') this.noticeTarget = {groupId:id,taskId:action};
        } else if (view === 'class' && id && parts.length === 4 && action === 'lesson' && lesson) {
            this.selectedClassId = id; this.selectedLessonId = lesson; this.currentView = 'lessons';
        } else if (view === 'class' && id && parts.length === 2) {
            this.selectedClassId = id; this.currentView = 'classes';
        } else if (view === 'lesson' && id && parts.length === 2) {
            this.selectedLessonId = id; this.currentView = 'lessons';
        } else {
            this.currentView = parts.length === 1 && ['lessons','classes','alerts','cases','practice','profile','decision-lab','pedagogical-practice'].includes(view) ? view : 'dashboard';
        }
    }

    updated(changedProperties) {
        if (changedProperties.has('currentView') || changedProperties.has('selectedLessonId') || changedProperties.has('selectedClassId')) {
            this.querySelector('main')?.scrollTo(0,0);
        }
        if (changedProperties.has('user')) {
            this._initData();
        }
        if ((changedProperties.has('_visibleLessons') || changedProperties.has('selectedLessonId')) && this.selectedLessonId && this._visibleLessons && !this._visibleLessons.has(this.selectedLessonId)) {
            location.replace('#student/lessons');
        }
    }

    _initData() {
        this._unsubLesson?.();
        this.studentData = null;
        this.lastLesson = null;
        this._visibleLessons = null;
        if (!this.user || !this.isConnected) return;
        permissionService.init(this.user);
        this._unsubLesson = watchStudentLessons(this.user.uid, {
            profile: data => { this.studentData = data; },
            reset: () => { this.lastLesson = null; this._visibleLessons = null; },
            ready: lessons => { this._visibleLessons = new Set(lessons.map(row=>row.id)); this.lastLesson = lessons.find(row=>!isUpcomingLesson(row)) || null; },
            error: err => { this.lastLesson = null; this._visibleLessons = new Set(); console.warn('Could not load student lessons', err); }
        });
    }

    render() {
        if (!this.user) return html`<div>${this.t('common.loading')}</div>`;

        return html`
            <div class="h-full overflow-hidden bg-slate-50 flex relative">
                <!-- Desktop Sidebar (Hidden on Mobile) -->
                <nav class="hidden md:flex flex-col fixed inset-y-0 left-0 w-64 bg-white border-r border-slate-200 z-50">
                    <div class="flex flex-col h-full">
                        <div class="p-6 border-b border-slate-200">
                            <h1 class="text-xl font-bold text-slate-900 flex items-center gap-2">
                                <span class="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center text-white text-lg" aria-hidden="true">A</span>
                                <span>${this.t('common.app_name') || 'ANTE Studio'}</span>
                            </h1>
                            <p class="text-sm text-slate-500 mt-1">${this.t('student.portal_title')}</p>
                        </div>

                        <div class="flex-1 overflow-y-auto py-6 px-3">
                            <div class="space-y-1">
                                ${this.renderNavItem('dashboard', this.t('student.overview') || 'Přehled', 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6')}
                                ${this.renderNavItem('lessons', this.t('student.my_lessons') || 'Moje lekce', 'M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253')}
                                ${this.renderNavItem('classes', this.t('student.my_classes') || 'Moje třídy', 'M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4')}
                                ${this.renderNavItem('cases', this.t('studio.studentCases'), 'M4 4h15v15H4z M8 9h7m-7 4h7')}
                                ${this.renderNavItem('decision-lab', decisionLabLabel(translationService.currentLanguage), 'M4 5h6v5H4z M14 14h6v5h-6z M7 10v6h7 M10 7h7v7')}
                                ${this.renderNavItem('alerts', studentAlertLabels(translationService.currentLanguage).title, 'M18 8a6 6 0 00-12 0c0 6-2 8-3 9h18c-1-1-3-3-3-9 M10 20a2 2 0 004 0')}
                                ${this.renderNavItem('practice', this.t('student.practice') || 'Odborný výcvik', 'M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10')}
                                ${this.renderNavItem('profile', this.t('header.profile'), 'M5 21a7 7 0 0 1 14 0 M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8')}
                                ${this.renderNavItem('pedagogical-practice', 'Praxe', 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4')}
                            </div>
                        </div>

                        <div class="p-4 border-t border-slate-200">
                            <div class="flex items-center gap-3 mb-4 px-2">
                                <div class="w-8 h-8 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-700 font-bold">
                                    ${this.user.email[0].toUpperCase()}
                                </div>
                                <div class="flex-1 min-w-0">
                                    <p class="text-sm font-medium text-slate-900 truncate">${this.user.email}</p>
                                    <p class="text-xs text-slate-500">${this.t('student.role_label')}</p>
                                </div>
                            </div>
                            <ante-theme-switch></ante-theme-switch>
                            <button @click="${this.handleLogout}" class="w-full flex items-center gap-2 px-3 py-2 text-sm text-slate-600 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors active:scale-95 transform duration-200">
                                <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"></path>
                                </svg>
                                ${this.t('auth.logout')}
                            </button>
                        </div>
                    </div>
                </nav>

                <!-- Mobile Bottom Navigation (Visible on Mobile) -->
                <nav class="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-slate-200 z-[60] pb-safe">
                    <div class="flex justify-around items-center h-16">
                        ${this.renderMobileNavItem('dashboard', 'Přehled', 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6')}
                        ${this.renderMobileNavItem('classes', 'Třídy', 'M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4')}
                        ${this.renderMobileNavItem('lessons', 'Lekce', 'M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253')}
                        ${this.renderMobileNavItem('practice', 'Výcvik', 'M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10')}
                        ${this.renderMobileNavItem('pedagogical-practice', 'Praxe', 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4')}
                        ${this.renderMobileNavItem('profile', 'Profil', 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z')}
                    </div>
                </nav>

                <main class="flex-1 md:ml-64 h-full overflow-y-auto pb-24 md:pb-0">
                    <div data-student-workspace=${this.currentView} class=${this.currentView === 'cases' ? 'p-4 md:p-6 w-full' : 'p-6 md:p-8 max-w-7xl mx-auto'}>
                        <div class="md:hidden mb-4 flex flex-wrap items-center justify-between gap-2 font-bold text-indigo-900"><span>${this.t('common.app_name') || 'ANTE Studio'}</span>
                            <a class="rounded-lg px-3 py-2 text-indigo-700" href="#student/cases">${this.t('studio.studentCases')}</a>
                            <a class="rounded-lg px-3 py-2 text-indigo-700" href="#student/alerts" aria-current=${this.currentView === 'alerts' ? 'page' : nothing}>${studentAlertLabels(translationService.currentLanguage).title}</a>
                            <ante-theme-switch></ante-theme-switch></div>
                        ${this._supportGuide()}
                        ${this.renderContent()}
                    </div>
                </main>

                ${this.isJoinModalOpen ? this.renderJoinClassModal() : ''}

                <guide-bot
                    .userRole=${'student'}
                    .currentView=${this.currentView}
                    .contextData=${this.lastLesson}
                ></guide-bot>
            </div>
        `;
    }

    renderJoinClassModal() {
        return html`
            <div class="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/50 backdrop-blur-sm px-4" @click="${(e) => { if(e.target === e.currentTarget) this._closeJoinClassModal(); }}">
                <div class="bg-white rounded-3xl shadow-xl w-full max-w-md overflow-hidden animate-fade-in-up p-8 text-center relative">

                    <button @click="${this._closeJoinClassModal}" class="absolute top-4 right-4 text-slate-400 hover:text-slate-600 transition-colors p-2 active:scale-95 transform duration-200">
                         <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg>
                    </button>

                    <div class="w-16 h-16 bg-indigo-50 text-indigo-600 rounded-2xl flex items-center justify-center text-4xl mx-auto mb-4">
                        <svg aria-hidden="true" width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M3 19V5h13v14z M7 9h5m-5 4h3m8 0h5m-2.5-2.5v5"/></svg>
                    </div>

                    <h3 class="text-2xl font-bold text-slate-900 mb-2">${this.t('student.join_class')}</h3>
                    <p class="text-slate-500 mb-6">${this.t('student.enter_code')}</p>

                    <div class="mb-6">
                        <input
                            type="text"
                            .value="${this.joinCode}"
                            @input="${(e) => { this.joinCode = e.target.value; this.joinError = ''; }}"
                            @keypress="${(e) => e.key === 'Enter' && this._submitJoinClass()}"
                            placeholder="CODE"
                            class="w-full px-4 py-4 border-2 border-slate-200 rounded-2xl focus:ring-4 focus:ring-indigo-100 focus:border-indigo-500 outline-none transition-all text-center text-3xl font-bold tracking-[0.5em] uppercase placeholder:text-slate-300 placeholder:tracking-normal"
                            maxlength="6"
                        >
                        ${this.joinError ? html`<p class="text-red-500 text-sm mt-2 font-medium bg-red-50 py-1 rounded-lg">${this.joinError}</p>` : ''}
                    </div>

                    <div class="flex justify-center gap-3">
                        <button
                            @click="${() => this._submitJoinClass()}"
                            ?disabled="${this.isJoining || !this.joinCode}"
                            class="w-full px-6 py-4 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-transform active:scale-95 duration-200 font-bold text-lg flex items-center justify-center gap-2 shadow-lg shadow-indigo-200"
                        >
                            ${this.isJoining ? html`<div class="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>` : ''}
                            ${this.t('student.join_btn')}
                        </button>
                    </div>
                </div>
            </div>
        `;
    }

    _closeJoinClassModal() {
        this.isJoinModalOpen = false;
        this.joinCode = '';
        this.joinError = '';
        this.isJoining = false;
    }

    async _submitJoinClass() {
        if (!this.joinCode) {
            showToast(this.t('student.enter_code'), true);
            return;
        }

        this.isJoining = true;
        this.joinError = '';

        try {
            const joinClass = httpsCallable(functions, 'joinClass');
            const result = await joinClass({ joinCode: this.joinCode });

            // Backend now returns { success: boolean, error?: string, groupName?: string }
            if (result.data.success) {
                this._closeJoinClassModal();
                // Success alert
                alert(`${this.t('student.join_success')} ${result.data.groupName}!`);
            } else {
                // Handle controlled failure
                const errorMessage = result.data.error || this.t('student.join_error');
                this.joinError = errorMessage;
                console.error("Error joining class (controlled):", errorMessage);
            }
            
        } catch (error) {
            console.error("Error joining class:", error);
            this.joinError = error.message || this.t('student.join_error');
        } finally {
            this.isJoining = false;
        }
    }

    _openStudentView(id) {
        location.hash = 'student/' + id;
    }

    _lessonHref(id,group) {
        return group ? '#student/class/'+encodeURIComponent(group)+'/lesson/'+encodeURIComponent(id) : '#student/lesson/'+encodeURIComponent(id);
    }

    _supportGuide() {
        const key = this.currentView === 'classes' ? (this.selectedClassId ? 'student-class-detail' : 'student-classes')
                  : this.currentView === 'profile' ? 'student-account-profile' : this.currentView === 'alerts' ? 'student-alerts' : '';
        if (!key) return nothing;
        const guide = supportJourneys[key];
        const step = key === 'student-classes' && this.studentData?.memberOfGroups?.length ? 'open' : guide.steps[0].id;
        return html`<ante-module-guide .guide=${guide} .step=${step} audience="student" compact></ante-module-guide>`;
    }

    renderNavItem(id, label, iconPath) {
        const isActive = this.currentView === id;
        return html`
            <button
                aria-current=${isActive ? 'page' : nothing}
                @click="${() => {
                    this._openStudentView(id);
                }}"
                class="w-full flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-lg transition-all duration-200 active:scale-95 transform ${
                    isActive
                    ? 'bg-indigo-50 text-indigo-700'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }"
            >
                <svg class="w-5 h-5 ${isActive ? 'text-indigo-600' : 'text-slate-400'}" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="${iconPath}"></path>
                </svg>
                ${label}
            </button>
        `;
    }

    renderMobileNavItem(id, label, iconPath) {
        const isActive = this.currentView === id;
        return html`
            <button
                aria-current=${isActive ? 'page' : nothing}
                @click="${() => {
                    this._openStudentView(id);
                }}"
                class="flex flex-col items-center justify-center w-full h-full space-y-1 active:scale-90 transition-transform duration-200"
            >
                <div class="${isActive ? 'text-indigo-600' : 'text-slate-400'}">
                    <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="${iconPath}"></path>
                    </svg>
                </div>
                <span class="text-[10px] font-medium ${isActive ? 'text-indigo-600' : 'text-slate-500'}">${label}</span>
            </button>
        `;
    }

    renderContent() {
        switch (this.currentView) {
            case 'cases':
                return html`<case-studio-view role="student"></case-studio-view>`;
            case 'lessons':
                if (this.selectedLessonId) {
                    if (!this._visibleLessons?.has(this.selectedLessonId)) return html`<p role="status">${this.t('common.loading')}</p>`;
                    return html`
                        <student-lesson-detail
                            .lessonId="${this.selectedLessonId}"
                            .studentId="${this.user.uid}"
                            @back-to-list=${() => { location.hash=this.selectedClassId ? 'student/class/'+encodeURIComponent(this.selectedClassId) : 'student/lessons'; }}>
                        </student-lesson-detail>
                    `;
                }
                return html`
                    <student-lesson-list
                        .user="${this.user}"
                        @lesson-selected="${(e) => {
                            location.hash=this._lessonHref(e.detail.lessonId);
                        }}">
                    </student-lesson-list>
                `;
            case 'classes':
                if (this.selectedClassId) {
                    return html`
                        <student-class-detail
                            .groupId="${this.selectedClassId}"
                            .studentId="${this.user.uid}"
                            @back-to-classes=${() => this._openStudentView('classes')}
                            @lesson-selected="${(e) => {
                                location.hash=this._lessonHref(e.detail.lessonId,this.selectedClassId);
                            }}">
                        </student-class-detail>
                    `;
                }
                return html`
                    <student-classes-view
                        .user="${this.user}"
                        @request-join-class="${(e) => this.isJoinModalOpen = true}"
                        @class-selected="${(e) => {
                            location.hash='student/class/'+encodeURIComponent(e.detail.groupId);
                        }}">
                    </student-classes-view>
                `;
            case 'alerts':
                return html`<student-alerts-view .uid=${this.user.uid}></student-alerts-view>`;
            case 'decision-lab':
                return html`<decision-lab-view></decision-lab-view>`;
            case 'practice':
                if (this.noticeTarget) return html`<a class="inline-flex mb-4 font-semibold text-indigo-700" href="#student/alerts">${studentAlertLabels(translationService.currentLanguage).back}</a>
                    <student-practice-view .noticeTarget=${this.noticeTarget}></student-practice-view>`;
                return html`<a href="#student/decision-lab" @click=${()=>{this.currentView='decision-lab';}} class="inline-flex mb-4 font-semibold text-indigo-700">${decisionLabLabel(translationService.currentLanguage)} →</a><student-practice-view></student-practice-view>`;
            case 'pedagogical-practice':
                return html`<pedagogical-practice-view .studentId="${this.user.uid}"></pedagogical-practice-view>`;
            case 'profile':
                return html`
                    <div class="animate-fade-in-up space-y-6">
                        <h2 class="text-2xl font-bold text-slate-900">Můj profil</h2>

                        <div class="bg-white rounded-3xl p-8 shadow-sm border border-slate-100 flex flex-col items-center text-center">
                            <div class="w-24 h-24 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-700 font-bold text-3xl mb-4">
                                ${this.user.email[0].toUpperCase()}
                            </div>
                            <h3 class="text-xl font-bold text-slate-900">${this.user.email}</h3>
                            <p class="text-slate-500 mb-6">${this.t('student.role_label')}</p>

                            <ante-theme-switch></ante-theme-switch>
                            <button @click="${this.handleLogout}" class="w-full max-w-sm flex items-center justify-center gap-2 px-6 py-4 bg-red-50 text-red-600 hover:bg-red-100 rounded-xl transition-all font-bold active:scale-95 transform duration-200">
                                <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"></path>
                                </svg>
                                ${this.t('auth.logout')}
                            </button>
                        </div>

                        ${typeof __ANTE_LOCAL_PREVIEW__ !== 'undefined' && __ANTE_LOCAL_PREVIEW__ ? html`<section class="study-consult"><h3>${this.t('workbench.shared_thread')}</h3><p>${this.t('workbench.permissions_scope')}</p><chat-panel type="professor" .lessonId=${'general'} .currentUserData=${{...this.studentData,id:this.user.uid}}></chat-panel></section>` : nothing}
                        <div class="bg-white rounded-3xl p-6 shadow-sm border border-slate-100">
                            <h3 class="font-bold text-slate-900 mb-4">Statistiky</h3>
                            <div class="flex items-center gap-4">
                                <div class="bg-orange-100 p-3 rounded-xl text-orange-600" aria-hidden="true">▥</div>
                                <div>
                                    <p class="text-sm text-slate-500">Dní v řadě</p>
                                    <p class="font-bold text-slate-900 text-lg">${this.studentData?.streak || 0}</p>
                                </div>
                            </div>
                        </div>
                    </div>
                `;
            case 'dashboard':
            default:
                return html`<section class="study-home">
                    <div class="workbench-mast"><div class="workbench-identity"><h2>${this.t('workbench.home_student')}</h2><p>${this.user.displayName || this.user.email}</p></div></div>
                    ${this.lastLesson ? html`<a data-lesson-card="hero" class="study-next" href=${this._lessonHref(this.lastLesson.id)}>
                        <div><p class="study-kicker">${this.t('workbench.next')} · ${this.lastLesson.subject || this.t('studio.lessons')}</p>
                        <h3>${this.lastLesson.title || this.lastLesson.topic || this.t('common.no_topic')}</h3>
                        ${this.lastLesson.subtitle ? html`<p class="study-description">${this.lastLesson.subtitle}</p>` : nothing}
                        <span class="study-open">${this.t('student.start_resume')} →</span></div>
                        <img src="/ante-classroom.webp" alt=""></a>` : html`<div class="study-blank"><h3>${this.t('workbench.student_links.empty')}</h3><p>${this.t('workbench.student_links.empty_help')}</p><a href="#student/lessons">${this.t('student.my_lessons')} →</a></div>`}
                    <div class="study-links">
                        <a href="#student/lessons"><strong>${this.t('student.my_lessons')}</strong><span>${this.t('workbench.student_links.materials')}</span></a>
                        <a href="#student/practice"><strong>${this.t('student.practice')}</strong><span>${this.t('workbench.student_links.practice')}</span></a>
                        <a href="#student/cases"><strong>${this.t('studio.studentCases')}</strong><span>${this.t('workbench.student_links.cases')}</span></a>
                        <a href="#student/alerts"><strong>${studentAlertLabels(translationService.currentLanguage).title}</strong><span>${this.t('workbench.student_links.alerts')}</span></a>
                        <a href="#student/classes"><strong>${this.t('student.my_classes')}</strong><span>${this.t('workbench.student_links.classes')}</span></a>
                        <button type="button" @click=${()=>this.isJoinModalOpen=true}><strong>${this.t('student.join_class')}</strong><span>${this.t('student.enter_code')}</span></button>
                    </div>
                </section>`;
        }
    }

    async handleLogout() {
        try {
            sessionStorage.removeItem('userRole');
            await signOut(auth);
            window.location.reload();
        } catch (error) {
            console.error('Logout failed:', error);
        }
    }
}

customElements.define('student-dashboard', StudentDashboard);

export function initStudentApp(user) {
    const app = document.createElement('student-dashboard');
    app.user = user;

    const container = document.getElementById('role-content-wrapper');
    if (container) {
        container.innerHTML = '';
        container.appendChild(app);
    }
}
