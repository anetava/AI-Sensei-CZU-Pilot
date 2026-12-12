import '../../components/module-guide.js';
import '../../components/module-workbench.js';
import {studioIcon} from '../../components/studio-icon.js';
import {supportJourneys} from '../../shared/journeys/support.mjs';
import {adminGuides} from '../../shared/journeys/school-settings.mjs';
import {isPlatformAdmin} from '../../utils/legacy-access.mjs';
import '../../case-studio/studio.js';
import './teacher-growth.js';
import './growth-toolkit.js';
import { LitElement, html, nothing } from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import { collection, getDocs, query, orderBy, where } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// Importy komponentov
import './professor-header.js';
import './teacher-tools-view.js';
import './agent-studio-view.js';
import '../shared/live-classroom-view.js';
import '../shared/decision-lab-view.js';
import { Localized } from '../../utils/localization-mixin.js';
import './lesson-library.js';
import './timeline-view.js';
import './professor-library-view.js';
import './professor-media-view.js';
import './lesson-editor.js';
import './professor-students-view.js';
import './professor-student-profile-view.js';
import './professor-interactions-view.js';
import './professor-analytics-view.js';
import './admin-user-management-view.js';
import './admin-settings-view.js';
import './admin-dashboard-view.js';
import './practice-view.js';
import './pedagogical-practice/pedagogical-practice-view.js';
import './architect-view.js';
import './observer-view.js';
import './project-editor.js';
import './creation-wizard.js';

// Guide Bot

import './navigation.js'; 

import './professor-dashboard-view.js';
import './professor-class-detail-view.js';
import './professor-classes-view.js';

import { handleLogout } from '../../auth.js';
import * as firebaseInit from '../../firebase-init.js';
import { showToast } from '../../utils/utils.js';

// Import Data Service
import { ProfessorDataService } from '../../services/professor-data-service.js';

export class ProfessorApp extends Localized(LitElement) {
    static properties = {
        _currentView: { state: true, type: String },
        _currentData: { state: true },
        _lessonsData: { state: true, type: Array },
        _sidebarVisible: { state: true, type: Boolean },
    };

    constructor() {
        super();
        this._currentView = 'dashboard';
        this._currentData = null;
        this._lessonsData = [];
        this._sidebarVisible = false;

        // Inicializácia služby
        this.dataService = new ProfessorDataService();
        this._desktop = window.matchMedia('(min-width: 768px)');
        this._onBreakpoint = () => { if (this._desktop.matches) this._closeMenu(); };
    }

    // DÔLEŽITÉ: Používame Light DOM, aby sme sa vyhli problémom s dedením štýlov a accessom
    // Tým pádom this.shadowRoot je null, musíme používať this.querySelector
    createRenderRoot() { return this; }

    connectedCallback() {
        super.connectedCallback();
        // Načítanie lekcií s oneskorením, aby sme mali istotu, že auth je ready
        setTimeout(() => this._fetchLessons(), 500);
        
        this._boundHandleNavigation = this._handleNavigation.bind(this);
        this._boundHandleAddToTimeline = this._handleAddToTimeline.bind(this);
        this._boundHandleHashChange = this._handleHashChange.bind(this);

        this.addEventListener('navigate', this._boundHandleNavigation);
        this._desktop.addEventListener('change', this._onBreakpoint);
        document.addEventListener('add-lesson-to-timeline', this._boundHandleAddToTimeline);
        window.addEventListener('hashchange', this._boundHandleHashChange);
        
        // Globálny listener pre navigáciu
        window.addEventListener('navigate', this._boundHandleNavigation);
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        this.removeEventListener('navigate', this._boundHandleNavigation);
        this._desktop.removeEventListener('change', this._onBreakpoint);
        document.removeEventListener('add-lesson-to-timeline', this._boundHandleAddToTimeline);
        window.removeEventListener('hashchange', this._boundHandleHashChange);
        window.removeEventListener('navigate', this._boundHandleNavigation);
    }

    updated(changed) {
        if (changed.has('_currentView')) this.querySelector('main')?.scrollTo(0,0);
    }

    firstUpdated() {
        const logoutBtn = document.getElementById('logout-btn-nav');
        if (logoutBtn) logoutBtn.addEventListener('click', handleLogout);

        this._handleHashChange();
    }

    async _openMenu() {
        if (this._desktop.matches || this._sidebarVisible) return;
        this._sidebarVisible = true;
        await this.updateComplete;
        const dialog = this.querySelector('#teacher-mobile-menu');
        if (dialog && !dialog.open) dialog.showModal();
    }

    _closeMenu() {
        this.querySelector('#teacher-mobile-menu[open]')?.close();
    }

    async _handleHashChange() {
        this._closeMenu();
        const hash = window.location.hash.slice(1);
        const [view, segment, extra] = hash.split('/');
        const lessonEditor = view === 'editor' || view === 'project-editor';

        const detailView = view === 'class-detail' || view === 'student-profile';
        if (view.startsWith('admin-') && !isPlatformAdmin(firebaseInit.auth.currentUser)) {
            window.location.replace('#dashboard');
            return;
        }
        if (detailView) {
            const fallback = view === 'student-profile' ? 'students' : 'classes';
            let id;
            try { id = decodeURIComponent(segment || ''); } catch { id = ''; }
            if (!id || id.includes('/') || id === '.' || id === '..' || id.length > 1500 ||
                (extra && !(view === 'student-profile' && ['chat','overview','grades','activity'].includes(extra))) || hash.split('/').length > 3) {
                window.location.replace('#' + fallback);
                return;
            }
            const actor = firebaseInit.auth.currentUser?.uid;
            const sameScreen = () => this.isConnected && firebaseInit.auth.currentUser?.uid === actor && location.hash.slice(1) === hash;
            this._currentView = view;
            this._currentData = null;
            try {
                const groups = await getDocs(query(collection(firebaseInit.db,'groups'),where('ownerId','==',actor)));
                if (!sameScreen()) return;
                let visible = view === 'class-detail'
                    ? groups.docs.some(row => row.id === id)
                    : groups.docs.some(row => (row.data().studentIds || row.data().students || []).includes(id));
                // Some older groups record class membership on users only. Read only the teacher's roster.
                if (view === 'student-profile' && !visible) {
                    const owned = groups.docs.map(row=>row.id);
                    for (let index=0; index<owned.length && !visible; index+=10) {
                        const roster = await getDocs(query(collection(firebaseInit.db,'users'),where('memberOfGroups','array-contains-any',owned.slice(index,index+10))));
                        if (!sameScreen()) return;
                        visible = roster.docs.some(row=>row.id === id);
                    }
                }
                if (!visible) { window.location.replace('#'+fallback); return; }
                this._currentData = view === 'class-detail' ? {groupId:id} : {id,tab:extra || 'overview'};
            } catch {
                if (sameScreen()) { showToast(this.t('studio.data_error'),true); window.location.replace('#'+fallback); }
            }
            return;
        }

        if (lessonEditor && segment) {
            let id;
            try {
                id = decodeURIComponent(segment);
            } catch {
                window.location.hash = 'library';
                return;
            }
            if (extra !== undefined || id.includes('/')) {
                window.location.hash = 'library';
                return;
            }
            if (this._currentData?.id !== id) {
                const actor = firebaseInit.auth.currentUser?.uid;
                const lesson = await this.dataService.fetchLessonById(id);
                if (!this.isConnected || window.location.hash.slice(1) !== hash || firebaseInit.auth.currentUser?.uid !== actor) return;
                if (!lesson) {
                    window.location.hash = 'library';
                    return;
                }
                this._currentData = lesson;
            }
            this._currentView = view;
            return;
        }

        if (view) {
            if (view === 'pedagogical-practice') {
                this._currentData = segment === 'portfolio' ? { activeTab: segment } : null;
            } else if (view !== this._currentView || (lessonEditor && this._currentData?.id)) {
                this._currentData = null;
            }
            this._currentView = view;
        } else {
            this._currentView = 'dashboard';
        }
    }

    async _fetchLessons() {
        this._lessonsData = await this.dataService.fetchLessons();
    }

    _handleNavigation(e) {
        this._closeMenu();
        const { view, ...data } = e.detail;
        
        if (!view && e.type === 'navigate') return;
        e.stopPropagation();
        if (view.startsWith('admin-') && !isPlatformAdmin(firebaseInit.auth.currentUser)) return;
        if (view === 'class-detail' || view === 'student-profile') {
            const id = view === 'class-detail' ? data.groupId || data.id : data.id;
            const tab = view === 'student-profile' && ['activity','grades','chat'].includes(data.tab) ? '/' + data.tab : '';
            window.location.hash = id ? view + '/' + encodeURIComponent(id) + tab : (view === 'class-detail' ? 'classes' : 'students');
            return;
        }

        this._currentView = view;
        if (Object.keys(data).length > 0) {
            this._currentData = data;
        } else {
            this._currentData = null;
        }
        

        window.location.hash = ['editor', 'project-editor'].includes(view) && this._currentData?.id ? `${view}/${encodeURIComponent(this._currentData.id)}` : view;
    }

    _handleAddToTimeline(e) {
        const lesson = e.detail;
        this._currentData = lesson;
        this._currentView = 'timeline';
        window.location.hash = 'timeline';
        showToast(`Lekce „${lesson.topic}“ byla přidána do plánovače.`);
    }

    _onAddNewLesson() {
        this._currentData = null;
        this._currentView = 'editor';
        window.location.hash = 'editor';
    }

    _onLessonCreatedOrUpdated(e) {
        // MERGE FIX: Zachovanie ID lekcie pri update
        this._currentData = { ...this._currentData, ...e.detail };
        
        if (this._currentView !== 'editor') {
            this._fetchLessons();
        }
        if (this._currentData.id) {
             const editorHash = '#editor/' + encodeURIComponent(this._currentData.id);
             if (window.location.hash !== editorHash) window.location.hash = editorHash;
        }
    }

    render() {
        return html`
            <div data-tour="app-start" class="flex h-screen bg-slate-50 overflow-hidden">
                <div class="cabinet-rail-slot flex-shrink-0 hidden md:block z-20">
                    <professor-navigation .currentView=${this._currentView}></professor-navigation>
                </div>

                <dialog id="teacher-mobile-menu" aria-label=${this.t('teacher_tools.menu')}
                    class="shadow-xl"
                    @close=${() => { this._sidebarVisible = false; }}>
                    ${this._sidebarVisible ? html`<div class="flex h-full flex-col bg-white">
                        <button type="button" class="p-3 text-indigo-700 font-semibold" @click=${this._closeMenu}>
                            ${this.t('teacher_tools.close_menu')}
                        </button>
                        <div class="flex-1 overflow-hidden">
                            <professor-navigation .currentView=${this._currentView} @click=${e=>{if(e.target.closest('a[href]'))this._closeMenu();}}></professor-navigation>
                        </div>
                    </div>` : nothing}
                </dialog>

                <div class="flex-1 flex flex-col h-full overflow-hidden relative">
                    
                    <professor-header 
                        .record=${this._currentData}
                        .lessons=${this._lessonsData}
                        @studio-lesson-created=${() => this._fetchLessons()}
                        .menuOpen=${this._sidebarVisible}
                        .currentView=${this._currentView}
                        @open-teacher-menu=${this._openMenu}
                        class="flex-shrink-0 z-10 bg-white border-b border-slate-200 shadow-sm">
                    </professor-header>

                    <main data-workspace=${this._currentView} class="flex-1 overflow-y-auto p-6 md:p-8 relative">
                        <div class="cabinet-content">
                            ${['students','media'].includes(this._currentView) ? html`<ante-module-guide .guide=${supportJourneys[this._currentView]} .step=${{students:'find',media:'upload'}[this._currentView]} compact></ante-module-guide>` : nothing}
                            ${Object.hasOwn(adminGuides,this._currentView) && isPlatformAdmin(firebaseInit.auth.currentUser) ? html`<ante-module-guide .guide=${adminGuides[this._currentView]} .step=${adminGuides[this._currentView].steps[0].id} compact></ante-module-guide>` : nothing}
                            ${this._renderCurrentView()}
                        </div>
                    </main>
                    

                </div>
            </div>
        `;
    }

    _renderCurrentView() {
        if (['student-profile','class-detail'].includes(this._currentView) && !this._currentData) return html`<p role="status">${this.t('common.loading')}</p>`;
        switch (this._currentView) {
            case 'dashboard':
            case 'teaching':
                return html`<professor-dashboard-view .screen=${this._currentView}></professor-dashboard-view>`;
            case 'learners':
                return html`<div class="cabinet-hub"><nav class="desk-section-tabs" aria-label=${this.t('cabinet.learners')}>
                    ${[['learners','roster'],['classes','groups'],['feedback','feedback'],['analytics','results'],['interactions','consult']].map(([route,label])=>html`<a href=${'#'+route} aria-current=${route==='learners'?'page':nothing}>${this.t('cabinet.'+label)}</a>`)}
                    </nav><professor-students-view></professor-students-view></div>`;
            case 'resources':
                return html`<section class="cabinet-hub"><header class="desk-page-title"><h1>${this.t('cabinet.resources')}</h1></header>
                    <div class="desk-resource-layout"><div><div class="desk-section-title"><h2>${this.t('cabinet.myFiles')}</h2><a href="#library">${this.t('cabinet.libraryRecord')}</a></div>
                       <professor-media-view embedded></professor-media-view></div><div><h2>${this.t('cabinet.examples')}</h2><div class="desk-example">
                       <img src="/workshop-joint.jpg" width="1200" height="800" alt=""><div><p class="desk-kicker">${this.t('cabinet.cardLabel')}</p><h3><a href="/ukazky/fotografie-vysledek.png" target="_blank" rel="noopener">${this.t('cabinet.photoSample')}</a></h3><p>${this.t('cabinet.exampleHint')}</p></div></div>
                       <ul class="desk-list"><li><a class="desk-record" href="/ukazky/portfolio-z-praxe.pdf" target="_blank" rel="noopener">${studioIcon('portfolio')}${this.t('cabinet.portfolioPdf')} · PDF</a></li>
                       <li><a class="desk-record" href="#examples">${studioIcon('layers')}${this.t('cabinet.activityExamples')}</a></li></ul></div></div></section>`;
            case 'examples':
                return html`<div class="cabinet-hub"><ante-module-workbench></ante-module-workbench></div>`;
            case 'notifications':
                return html`<teacher-growth .lessons=${this._lessonsData} section="notifications"></teacher-growth>`;
            case 'class-detail':
                return html`<professor-class-detail-view .classData="${this._currentData}"></professor-class-detail-view>`;
            case 'classes':
                return html`<professor-classes-view></professor-classes-view>`;
            case 'library':
                return html`
                    <professor-library-view 
                        .lessons="${this._lessonsData}"
                        @edit-lesson="${(e) => { 
                            this._currentData = e.detail; 
                            this._currentView = 'editor';
                            window.location.hash = `editor/${encodeURIComponent(e.detail.id)}`;
                        }}"
                        @add-new-lesson="${this._onAddNewLesson}">
                    </professor-library-view>
                `;
            case 'media':
                return html`<professor-media-view></professor-media-view>`;
            case 'editor':
                return html`
                    <lesson-editor 
                        .lesson="${this._currentData}"
                        @lesson-updated="${this._onLessonCreatedOrUpdated}"
                        @lesson-saved=${this._onLessonCreatedOrUpdated}
                        @navigate="${this._handleNavigation}">
                    </lesson-editor>
                `;
            case 'timeline':
                return html`<timeline-view></timeline-view>`;
            case 'students':
                return html`<professor-students-view></professor-students-view>`;
            case 'student-profile':
                return html`<professor-student-profile-view .studentId=${this._currentData?.id} .initialTab=${this._currentData?.tab}></professor-student-profile-view>`;
            case 'interactions':
                return html`<professor-interactions-view></professor-interactions-view>`;
            case 'analytics':
                return html`<professor-analytics-view></professor-analytics-view>`;
            case 'practice':
                return html`<practice-view></practice-view>`;
            case 'pedagogical-practice':
                return html`<pedagogical-practice-view .activeTab=${this._currentData?.activeTab || 'observations'}></pedagogical-practice-view>`;
            case 'case-studio':
            case 'university':
                return html`<case-studio-view role="teacher" .university=${this._currentView === 'university'}></case-studio-view>`;
            case 'agent-studio':
                return html`<agent-studio-view .lessons=${this._lessonsData} @studio-lesson-created=${() => this._fetchLessons()}></agent-studio-view><growth-toolkit></growth-toolkit>`;
            case 'decision-lab':
                return html`<decision-lab-view></decision-lab-view>`;
            case 'live-classroom':
                return html`<live-classroom-view audience="teacher"></live-classroom-view>`;
            case 'adaptio':
            case 'growth-alerts':
            case 'growth-portfolio':
                return html`<teacher-growth .lessons=${this._lessonsData} .section=${this._currentView}></teacher-growth>`;
            case 'feedback':
                return html`<teacher-tools-view .tool=${this._currentView}></teacher-tools-view>`;
            case 'architect':
                return html`<architect-view></architect-view>`;
            case 'observer':
                return html`<observer-view></observer-view>`;
            case 'project-editor':
                return html`
                    <project-editor
                        .lesson="${this._currentData}"
                        @navigate="${this._handleNavigation}">
                    </project-editor>
                `;
            case 'wizard':
                return html`<creation-wizard @navigate="${this._handleNavigation}"></creation-wizard>`;
            case 'admin-users':
                return html`<admin-user-management-view></admin-user-management-view>`;
            case 'admin-settings':
                return html`<admin-settings-view></admin-settings-view>`;
            case 'admin-dashboard':
                return html`<admin-dashboard-view></admin-dashboard-view>`;

            default:
                return html`
                    <div class="flex flex-col items-center justify-center h-full text-slate-400">
                        <h2 class="text-xl font-semibold mb-2">${this.t('studio.page_missing')}</h2>
                        <button @click="${() => window.location.hash = 'dashboard'}" class="mt-4 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition">${this.t('nav.dashboard')}</button>
                    </div>
                `;
        }
    }
}

customElements.define('professor-app', ProfessorApp);
