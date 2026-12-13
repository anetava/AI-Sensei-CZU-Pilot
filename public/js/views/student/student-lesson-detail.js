import '../../components/teaching-composition.js';
import {assessmentPayload} from '../../shared/assessment-document.mjs';
import {publicBlocks} from '../../shared/teaching-composition.mjs';
import '../../components/module-guide.js';
import {lessonPayload, lessonDocumentCss, lessonStart, lessonDateLabel, isUpcomingLesson, studentLessonGuide} from '../../shared/journeys/lessons.mjs';
import {readCards} from './retrieval-schedule.mjs';
import {podcastTranscript,readablePost,studyText,youtubeVideoId} from '../../utils/lesson-materials.mjs';
import './student-method-scenario.js';
import {approvedScenario} from '../../pedagogy/method-engine.mjs';
import {methodText} from '../../pedagogy/method-ui.js';
import { LitElement, html, nothing } from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import { doc, onSnapshot, arrayUnion, setDoc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import * as firebaseInit from '../../firebase-init.js';
import { showToast } from '../../utils/utils.js';
import { renderLessonMarkdown } from '../../utils/lesson-markdown.mjs';
import { renderPresentation } from './presentation-handler.js';
import { translationService } from '../../utils/translation-service.js';

import './quiz-component.js';
import './test-component.js';
import './podcast-component.js';
import './chat-panel.js';
import './flashcards-component.js';
import './mindmap-component.js';
import './comic-component.js'; // Import Comic Component
import './student-project-view.js';
import './mission-dashboard.js'; // Import Mission Dashboard
import './mission-briefing-modal.js';
import '../../components/magic-board-view.js';

function normalizeLessonData(rawData) {
    const normalized = { ...rawData };
    normalized.youtube_link = rawData.videoUrl ?? rawData.youtube_link ?? null;
    const presentation = lessonPayload(rawData.presentation ?? rawData.presentationData);
    normalized.presentation = Array.isArray(presentation) ? {slides:presentation} : presentation || null;
    const legacyPost = rawData.post || rawData.postData;
    normalized.social_post = readablePost(rawData.social_post || rawData.postContent || (legacyPost?.content && legacyPost));
    normalized.podcast_audio_path = rawData.podcast_audio_url || rawData.podcast_audio_path || null;
    normalized.podcast_script = rawData.podcast_script || (!legacyPost?.content && legacyPost) || null;
    normalized.text_content = studyText(rawData.text_content ?? rawData.content);
    const quiz = assessmentPayload(rawData,'quiz');
    normalized.quiz = Array.isArray(quiz) ? {questions:quiz} : quiz || null;
    normalized.test = assessmentPayload(rawData,'test') || null;
    normalized.flashcards = rawData.flashcards || null;
    normalized.mindmap = rawData.mindmap || null;
    const comic = lessonPayload(rawData.comic_script ?? rawData.comic);
    normalized.comic = Array.isArray(comic) ? comic : comic?.panels || null;
    normalized.files = rawData.files || [];
    return normalized;
}

export class StudentLessonDetail extends LitElement {

    static get properties() {
        return {
            lessonId: { type: String },
            currentUserData: { type: Object },
            lessonData: { type: Object },
            activeTabId: { type: String, state: true },
            isLoading: { type: Boolean, state: true },
            _progress: { type: Object, state: true },
            _viewMode: { state: true },
            _showBriefing: { state: true },
            _assignedRoleData: { state: true }
        };
    }

    constructor() {
        super();
        this.lessonId = null;
        this.currentUserData = null;
        this.lessonData = null;
        this.activeTabId = null;
        this.isLoading = true;
        this._progress = { completedSections: [] };
        this._progressUnsubscribe = null;
        this._lessonUnsubscribe = null;
        this._langUnsubscribe = null;
        this._viewMode = 'study';
        this._showBriefing = false;
        this._assignedRoleData = null;
    }

    createRenderRoot() {
        return this;
    }

    connectedCallback() {
        super.connectedCallback();
        this._langUnsubscribe = translationService.subscribe(() => this.requestUpdate());
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        clearTimeout(this._releaseTimer);
        if (this._langUnsubscribe) {
            this._langUnsubscribe();
        }
        if (this._progressUnsubscribe) {
            this._progressUnsubscribe();
        }
        if (this._lessonUnsubscribe) {
            this._lessonUnsubscribe();
        }
    }

    _initProgressTracking() {
        this._progressUnsubscribe?.();
        this._progress = {completedSections:[]};
        this._pendingSections = new Set();
        const uid = firebaseInit.auth.currentUser?.uid, id = this.lessonId;
        if (!uid || !id) return;
        const ref = doc(firebaseInit.db, 'students/' + uid + '/progress/' + id);
        this._progressUnsubscribe = onSnapshot(ref, snapshot => {
            if (this.lessonId === id && firebaseInit.auth.currentUser?.uid === uid && !snapshot.metadata?.hasPendingWrites) {
                this._progress = snapshot.data() || {completedSections:[]};
            }
        }, error => console.error('Načtení postupu lekce selhalo.', error));
    }

    async _markSectionComplete(sectionId) {
        const uid = firebaseInit.auth.currentUser?.uid, id = this.lessonId;
        if (!uid || !id || !sectionId || isUpcomingLesson(this.lessonData)) return;
        if (this._progress?.completedSections?.includes(sectionId) || this._pendingSections.has(sectionId)) return;
        const pending = this._pendingSections;
        pending.add(sectionId);
        this.requestUpdate();
        try {
            await setDoc(doc(firebaseInit.db, 'students/' + uid + '/progress/' + id), {
                completedSections:arrayUnion(sectionId), lastUpdated:new Date()
            }, {merge:true});
            if (this.lessonId === id && firebaseInit.auth.currentUser?.uid === uid) {
                this._progress = {...this._progress, completedSections:[...new Set([...(this._progress.completedSections || []), sectionId])]};
            }
        } catch (error) {
            if (this.lessonId === id && firebaseInit.auth.currentUser?.uid === uid) showToast('Postup se nepodařilo uložit. Zkuste to znovu.', true);
            console.error('Uložení postupu lekce selhalo.', error);
        } finally {
            pending.delete(sectionId);
            this.requestUpdate();
        }
    }

    willUpdate(changedProperties) {
        // Ensure Identity is always present (Fix for MissionComms/ChatPanel)
        if (!this.currentUserData) {
             const user = firebaseInit.auth.currentUser;
             if (user) {
                 this.currentUserData = {
                     id: user.uid,
                     uid: user.uid,
                     email: user.email,
                     displayName: user.displayName,
                     photoURL: user.photoURL
                 };
             }
        }

        if (changedProperties.has('lessonId') && this.lessonId) {
            this.lessonData = null;
            this.activeTabId = null;
            this._viewMode = 'study';
            this._initProgressTracking();
            this._fetchLessonDetail();
        } else if (changedProperties.has('lessonData') && this.lessonData) {
            this.lessonData = normalizeLessonData(this.lessonData);
            this.isLoading = false;
            if (!this._getTabs().some(tab => tab.id === this.activeTabId)) {
                this.activeTabId = this._getDefaultTab();
            }
        }

    }

    async updated(changedProperties) {
        clearTimeout(this._releaseTimer);
        const start = lessonStart(this.lessonData)?.getTime();
        if (start > Date.now()) this._releaseTimer = setTimeout(() => this.requestUpdate(), Math.min(start - Date.now() + 50, 2147483647));
        super.updated(changedProperties);

        // ARCHITECTURAL CHANGE: Force UI Language based on Lesson settings
        if (this.lessonData && this.lessonData.language) {
            const currentLang = translationService.currentLanguage;
            if (this.lessonData.language !== currentLang) {
                 console.log(`[Localization] Enforcing lesson language: ${this.lessonData.language}`);
                 translationService.changeLanguage(this.lessonData.language);
            }
        }

        if (this.activeTabId === 'presentation' && (changedProperties.has('activeTabId') || changedProperties.has('lessonData'))) {
            await this.updateComplete;
            const container = this.renderRoot.querySelector('#presentation-container');
            if (container && this.lessonData?.presentation) {
                container.innerHTML = '';
                renderPresentation(container, this.lessonData.presentation);
            }
        }
    }

    _fetchLessonDetail() {
        this._lessonUnsubscribe?.();
        this.isLoading = true;
        const id = this.lessonId, uid = firebaseInit.auth.currentUser?.uid;
        const current = () => this.isConnected && this.lessonId === id && firebaseInit.auth.currentUser?.uid === uid;
        this._lessonUnsubscribe = onSnapshot(doc(firebaseInit.db, 'lessons', id), snap => {
            if (!current()) return;
            this.lessonData = snap.exists() ? {...snap.data(), id:snap.id} : null;
            this.isLoading = false;
        }, error => {
            if (!current()) return;
            this.lessonData = null;
            this.isLoading = false;
            console.error('Načtení lekce selhalo.', error);
        });
    }

    _getDefaultTab() {
        return this._getTabs()[0]?.id || null;
    }

    _handleBackToList() {
        const event = new CustomEvent('back-to-list', { bubbles: true, composed: true });
        this.dispatchEvent(event);
    }

    _switchTab(tabId) {
        this.activeTabId = tabId;
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    _getTabs() {
        if (!this.lessonData) return [];
        const tabs = [];
        const ld = this.lessonData;
        if(publicBlocks(ld.learningDesign).length){
            const en=translationService.currentLanguage==='en';
            tabs.push({id:'composition',label:ld.learningDesign.kind==='micro'?(en?'Micro-lesson':'Mikrolekce'):(en?'Learning sequence':'Průchod výukou'),icon:'',desc:ld.learningDesign.goal||''});
        }

        // 1. Study Room (Combines Text + Files + Video)
        if (ld.text_content || ld.youtube_link) {
            tabs.push({ id: 'study', label: translationService.t('student.tabs.study'), icon: '📚', desc: translationService.t('student.tabs.desc_study') });
        }
        // 2. Podcast
        if (podcastTranscript(ld.podcast_script) || ld.podcast_audio_path) {
            tabs.push({ id: 'podcast', label: translationService.t('student.tabs.podcast'), icon: '🎙️', desc: translationService.t('student.tabs.desc_podcast') });
        }
        // 3. Presentation
        if (ld.presentation?.slides?.length) {
            tabs.push({ id: 'presentation', label: translationService.t('student.tabs.presentation'), icon: '📊', desc: translationService.t('student.tabs.desc_presentation') });
        }
        if (ld.social_post) {
            tabs.push({id:'post',label:translationService.t('content_types.post'),icon:'📰',desc:translationService.t('editor.post.title')});
        }
        // 4. Flashcards
        if (readCards(ld.flashcards).length) {
            tabs.push({ id: 'flashcards', label: translationService.t('student.tabs.flashcards'), icon: '🗂️', desc: translationService.t('student.tabs.desc_flashcards') });
        }
        // 5. Mindmap
        if (ld.mindmap) {
            tabs.push({ id: 'mindmap', label: translationService.t('student.tabs.mindmap'), icon: '🧠', desc: translationService.t('student.tabs.desc_mindmap') });
        }
        // 6. Comic
        if (ld.comic?.length) {
            tabs.push({ id: 'comic', label: translationService.t('student.tabs.comic'), icon: '💬', desc: translationService.t('student.tabs.desc_comic') });
        }
        // 7. Quiz / Test
        if (Array.isArray(ld.quiz) ? ld.quiz.length : ld.quiz?.questions?.length) {
            tabs.push({ id: 'quiz', label: translationService.t('student.tabs.quiz'), icon: '❓', desc: translationService.t('student.tabs.desc_quiz') });
        }
        if (Array.isArray(ld.test) ? ld.test.length : ld.test?.questions?.length) {
            tabs.push({ id: 'test', label: translationService.t('student.tabs.test'), icon: '📝', desc: translationService.t('student.tabs.desc_test') });
        }

        if (ld.isPublished && approvedScenario(ld.methodScenario)) {
            tabs.push({id:'method-scenario', label:methodText('title'), icon:'▤', desc:methodText('studentDesc')});
        }

        // 8. Whiteboard
        tabs.push({ id: 'whiteboard', label: translationService.t('student.tabs.whiteboard'), icon: '🎨', desc: translationService.t('student.tabs.desc_whiteboard') });

        // Always available tools
        tabs.push({ id: 'ai-assistant', label: translationService.t('student.tabs.ai_assistant'), icon: '🤖', desc: translationService.t('student.tabs.desc_ai_assistant') });

        return tabs;
    }

    _sanitizeRoleAssignment(role) {
        // DATA NORMALIZATION GATEKEEPER
        // Ensures that no matter what the AI outputs (or omits),
        // we always write valid, safe data to Firestore.
        return {
            role: role.title || "Unknown Role",
            // Explicitly handle undefined/missing secret_task by converting to null
            secret_objective: role.secret_task || null
        };
    }

    async _ensureMissionState() {
        let roleTitle = this._progress?.role;
        let roleData = null;
        const user = firebaseInit.auth.currentUser;

        // 1. Assign Role if missing
        if (!roleTitle) {
            if (!this.lessonData?.mission_config?.roles || !Array.isArray(this.lessonData.mission_config.roles) || this.lessonData.mission_config.roles.length === 0) {
                console.warn("No roles defined in mission_config. Cannot assign role.");
                return;
            }

            const roles = this.lessonData.mission_config.roles;
            roleData = roles[Math.floor(Math.random() * roles.length)];

            // --- LAYER B: FRONTEND DATA SANITIZATION ---
            const sanitizedData = this._sanitizeRoleAssignment(roleData);
            // -------------------------------------------

            if (user && this.lessonId) {
                const path = `students/${user.uid}/progress/${this.lessonId}`;
                const progressRef = doc(firebaseInit.db, path);
                try {
                    await setDoc(progressRef, sanitizedData, { merge: true });
                    console.log("Role assigned:", sanitizedData.role);
                } catch (e) {
                    console.error("Error saving mission role:", e);
                }
            }
        } else {
             // Find existing role data
             roleData = this.lessonData.mission_config.roles.find(r => r.title === roleTitle);
        }

        // 2. Check Onboarding
        if (!this._progress?.has_started_mission) {
             this._assignedRoleData = roleData || {
                 title: roleTitle,
                 description: "",
                 secret_objective: this._progress?.secret_objective
             };
             this._showBriefing = true;
        }
    }

    async _handleMissionAccepted() {
        this._showBriefing = false;

        // Optimistic UI Update
        if (this._progress) {
            this._progress = { ...this._progress, has_started_mission: true };
            this.requestUpdate();
        }

        const user = firebaseInit.auth.currentUser;
        if (!user || !this.lessonId) return;

        // 1. Update Firestore
        const path = `students/${user.uid}/progress/${this.lessonId}`;
        try {
            await setDoc(doc(firebaseInit.db, path), { has_started_mission: true }, { merge: true });
        } catch (e) {
            console.error("Error updating mission start status:", e);
        }

        // 2. Trigger AI Kickstart (REMOVED - Now handled Reactively in ChatPanel)
        // The update to 'has_started_mission' will propagate to MissionDashboard -> ChatPanel
        // which will trigger the kickstart automatically via the Ready-First Protocol.
    }

    render() {
        if (this.isLoading) {
            return html`
                <div class="flex justify-center items-center h-full pt-20">
                     <div class="spinner w-12 h-12 border-4 border-indigo-600 rounded-full animate-spin border-t-transparent"></div>
                </div>`;
        }

        if (!this.lessonData) {
            return html`<div class="p-8 text-center text-red-500">Nepodařilo se načíst lekci.</div>`;
        }

        if (isUpcomingLesson(this.lessonData)) {
            return html`<section class="m-4 rounded-xl border border-slate-200 bg-white p-6">
                <h1 class="text-xl font-bold">${this.lessonData.title}</h1>
                <p class="my-3">Lekce se otevře ${lessonDateLabel(this.lessonData)}.</p>
                <button class="font-semibold text-indigo-700" @click=${this._handleBackToList}>Zpět na přehled</button>
            </section>`;
        }

        // Project Mode Check
        if (this.lessonData.type === 'project' || this.lessonData.contentType === 'project') {
            return html`
                <div class="min-h-screen bg-slate-50 flex flex-col">
                     <!-- Top Navigation Bar (Simplified for Project) -->
                    <div class="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200 shadow-sm">
                        <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                            <div class="flex items-center justify-between h-16">
                                <div class="flex items-center gap-4">
                                    <button aria-label="Zpět na přehled" @click=${this._handleBackToList} class="p-2 -ml-2 text-slate-400 hover:text-indigo-600 hover:bg-slate-50 rounded-full transition-colors">
                                        <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg>
                                    </button>
                                    <div>
                                        <h1 class="text-lg font-bold text-slate-800 line-clamp-1">${this.lessonData.title}</h1>
                                        <div class="flex items-center gap-2">
                                            <span class="text-xs font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-700">${translationService.currentLanguage==='en'?'Project':'Projekt'}</span>
                                            <p class="text-xs text-slate-500 hidden sm:block">${this.lessonData.topic || ""}</p>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <student-project-view .lesson=${this.lessonData} class="flex-grow"></student-project-view>
                </div>
            `;
        }

        const tabs = this._getTabs();
        const activeTab = tabs.find(tab => tab.id === this.activeTabId);
        const tracked = tabs.filter(tab => !['whiteboard','ai-assistant','method-scenario'].includes(tab.id));
        const completed = tracked.filter(tab => this._progress.completedSections?.includes(tab.id));
        const nextTab = tracked.find(tab => !this._progress.completedSections?.includes(tab.id));
        const hasMission = this.lessonData.mission_config && this.lessonData.mission_config.active;

        return html`
            <div class="min-h-screen bg-slate-50 flex flex-col">

                <!-- Top Navigation Bar -->
                <div class="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200 shadow-sm">
                    <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                        <div class="flex items-center justify-between h-16">

                            <div class="flex items-center gap-4">
                                <button aria-label="Zpět na přehled" @click=${this._handleBackToList} class="p-2 -ml-2 text-slate-400 hover:text-indigo-600 hover:bg-slate-50 rounded-full transition-colors">
                                    <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg>
                                </button>
                                <div>
                                    <h1 class="text-lg font-bold text-slate-800 line-clamp-1">${this.lessonData.title}</h1>
                                    <p class="text-xs text-slate-500 hidden sm:block">${this.lessonData.subtitle || this.lessonData.subject}</p>
                                </div>
                            </div>

                            <!-- Mission Toggle -->
                            ${hasMission ? this._renderMissionToggle() : ''}

                            <!-- Desktop Tabs (Only in Study Mode) -->
                            ${this._viewMode === 'study' ? html`
                                <div class="hidden md:flex space-x-1 overflow-x-auto custom-scrollbar">
                                    ${tabs.map(tab => {
                                        const isActive = this.activeTabId === tab.id;
                                        const isCompleted = this._progress?.completedSections?.includes(tab.id);

                                        return html`
                                            <button aria-current=${isActive ? 'page' : nothing} @click=${() => this._switchTab(tab.id)}
                                                class="px-4 py-2 rounded-xl text-sm font-medium transition-all flex items-center gap-2 whitespace-nowrap
                                                ${isActive
                                                    ? 'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200 shadow-sm'
                                                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'}">
                                                <span>${tab.icon}</span>
                                                <span>${tab.label}</span>
                                                ${isCompleted ? html`<span class="text-green-500 text-xs ml-1">✓</span>` : ''}
                                            </button>
                                        `;
                                    })}
                                </div>
                            ` : ''}

                            <!-- Mobile Menu Button (Only in Study Mode) -->
                            ${this._viewMode === 'study' ? html`
                                <div class="md:hidden flex items-center">
                                    <span class="text-sm font-bold text-indigo-600 bg-indigo-50 px-3 py-1 rounded-full">
                                        ${tabs.find(t => t.id === this.activeTabId)?.label}
                                    </span>
                                </div>
                            ` : ''}

                        </div>
                    </div>

                    <!-- Mobile Tabs Scrollable Strip (Only in Study Mode) -->
                    ${this._viewMode === 'study' ? html`
                        <div class="md:hidden border-t border-slate-100 overflow-x-auto custom-scrollbar py-2 px-4 flex gap-2">
                            ${tabs.map(tab => {
                                 const isActive = this.activeTabId === tab.id;
                                 return html`
                                    <button aria-current=${isActive ? 'page' : nothing} @click=${() => this._switchTab(tab.id)}
                                        class="px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap flex-shrink-0 flex items-center gap-1.5
                                        ${isActive
                                            ? 'bg-indigo-600 text-white shadow-md'
                                            : 'bg-white border border-slate-200 text-slate-600'}">
                                        <span>${tab.icon}</span>
                                        <span>${tab.label}</span>
                                    </button>
                                 `;
                            })}
                        </div>
                    ` : ''}
                </div>

                <!-- Main Content Area -->
                <div class="flex-grow w-full px-4 sm:px-6 lg:px-8 py-5">
                    ${this._viewMode === 'study' ? html`
                        <ante-module-guide .guide=${studentLessonGuide(this.lessonData,activeTab)} step="activity" audience="student" compact></ante-module-guide>
                        ${tracked.length ? html`<section class="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3" aria-label="Průběh studia">
                            <p role="status">Dokončené materiály <strong>${completed.length} z ${tracked.length}</strong></p>
                            ${this._progress.completedSections?.includes(this.activeTabId) && nextTab ? html`
                                <button class="font-semibold text-indigo-700" @click=${() => this._switchTab(nextTab.id)}>Pokračovat na další materiál →</button>` : nothing}
                        </section>` : nothing}
                    ` : nothing}
                    ${this._viewMode === 'study' ? this._renderContent() : this._renderMissionInterface()}
                </div>

            </div>
        `;
    }

    _renderMissionToggle() {
        return html`
            <div class="flex bg-slate-100 p-1 rounded-lg mx-4">
                <button @click="${() => this._viewMode = 'study'}"
                    class="px-4 py-1.5 rounded-md text-sm font-bold transition-all ${this._viewMode === 'study' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}">
                    ${translationService.t('mission.student_toggle_study')}
                </button>
                <button @click="${() => { this._viewMode = 'mission'; this._ensureMissionState(); }}"
                    class="px-4 py-1.5 rounded-md text-sm font-bold transition-all ${this._viewMode === 'mission' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}">
                    ${translationService.t('mission.student_toggle_mission')}
                </button>
            </div>
        `;
    }

    _renderMissionInterface() {
        const hasStarted = this._progress?.has_started_mission;

        if (!hasStarted) {
             return html`
                <mission-briefing-modal
                    .roleData=${this._assignedRoleData}
                    @mission-accepted=${this._handleMissionAccepted}
                ></mission-briefing-modal>
            `;
        }

        // ARCHITECTURAL FIX: Exploded State for Reactivity
        // We explicitly calculate and pass these primitives to force Lit to detect changes,
        // solving the deep object mutation issue where mission_config updates inside lessonData
        // were not triggering re-renders in the child dashboard.
        const missionConfig = this.lessonData.mission_config || {};

        // Use top-level activeCrisis from lessonData, fallback to mission_config if legacy
        const activeCrisisData = this.lessonData.activeCrisis || missionConfig.active_crisis || null;
        const isCrisisActive = !!activeCrisisData;

        return html`
            <mission-dashboard
                .lessonData=${this.lessonData}
                .progress=${this._progress}
                .lessonId=${this.lessonId}
                .currentUserData=${this.currentUserData}
                .isCrisisActive=${isCrisisActive}
                .activeCrisis=${activeCrisisData}
            ></mission-dashboard>
        `;
    }

    _renderCompletionButton(sectionId, label = "Dokončit") {
        const isCompleted = this._progress?.completedSections?.includes(sectionId);

        return html`
            <div class="mt-12 flex justify-center pb-12">
                <button
                    @click=${() => this._markSectionComplete(sectionId)}
                    ?disabled=${isCompleted || this._pendingSections?.has(sectionId)}
                    class="px-8 py-4 rounded-full font-bold shadow-xl transition-all transform active:scale-95 flex items-center gap-3 text-lg
                    ${isCompleted
                        ? 'bg-green-100 text-green-700 cursor-default shadow-none border border-green-200'
                        : 'bg-gradient-to-r from-indigo-600 to-purple-600 text-white hover:shadow-indigo-200 hover:-translate-y-1'}"
                >
                    ${isCompleted
                        ? html`<span>Splněno</span> <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"></path></svg>`
                        : html`<span>${this._pendingSections?.has(sectionId) ? 'Ukládání…' : label}</span>`}
                </button>
            </div>
        `;
    }

    _renderContent() {
        switch (this.activeTabId) {
            case 'composition':
                return html`<section class="p-3 sm:p-6"><teaching-sequence .design=${this.lessonData.learningDesign}
                  .activityId=${this.lessonId} .learner=${true} .locale=${translationService.currentLanguage}></teaching-sequence>
                  ${this._renderCompletionButton('composition',translationService.currentLanguage==='en'?'Mark sequence complete':'Dokončit průchod')}</section>`;
            case 'method-scenario':
                return this.lessonData.isPublished && approvedScenario(this.lessonData.methodScenario)
                  ? html`<student-method-scenario .lessonId=${this.lessonId} .scenario=${this.lessonData.methodScenario}></student-method-scenario>`
                  : this._renderStudyRoom();
            case 'study':
                return this._renderStudyRoom();
            case 'post': {
                const post=this.lessonData.social_post;
                return post ? html`<article class="bg-white rounded-2xl p-6 space-y-3">
                    <h2 class="text-xl font-bold">${translationService.t('content_types.post')} ${post.platform}</h2>
                    <p class="whitespace-pre-wrap">${post.content}</p>
                    ${post.hashtags.length?html`<p>${post.hashtags.join(' ')}</p>`:nothing}
                    ${this._renderCompletionButton('post',translationService.t('student.tabs.post_read'))}</article>` : nothing;
            }
            case 'podcast':
                return html`
                    <student-podcast .podcastData=${this.lessonData.podcast_script} .audioPath=${this.lessonData.podcast_audio_path} @podcast-completed=${() => this._markSectionComplete('podcast')}></student-podcast>
                    ${this._renderCompletionButton('podcast', 'Podcast poslechnut')}
                `;
            case 'presentation':
                return html`
                    <div class="bg-white rounded-3xl shadow-sm border border-slate-100 p-8">
                        <div class="flex items-center justify-between mb-6">
                            <h2 class="text-2xl font-bold text-slate-800">Prezentace</h2>
                            <span class="text-sm text-slate-500">${this.lessonData.presentation?.slides?.length || 0} slidů</span>
                        </div>
                        <div id="presentation-container" class="min-h-[400px]"></div>
                        ${this._renderCompletionButton('presentation', 'Prezentace prostudována')}
                    </div>
                `;
            case 'quiz':
                return html`
                    <div class="bg-white rounded-3xl shadow-sm border border-slate-100 p-4 sm:p-8">
                        <student-quiz .revision=${this.lessonData.quizKeyRevision||''} .quizData=${this.lessonData.quiz} .lessonId=${this.lessonId} @quiz-completed=${() => this._markSectionComplete('quiz')}></student-quiz>
                    </div>`;
            case 'test':
                return html`
                    <div class="bg-white rounded-3xl shadow-sm border border-slate-100 p-4 sm:p-8">
                        <student-test .revision=${this.lessonData.testKeyRevision||''} .testData=${this.lessonData.test} .lessonId=${this.lessonId} @test-completed=${() => this._markSectionComplete('test')}></student-test>
                    </div>`;
            case 'flashcards':
                return html`
                    <div class="max-w-3xl mx-auto">
                        <flashcards-component .lessonId=${this.lessonId} .cards=${this.lessonData.flashcards} @flashcards-completed=${() => this._markSectionComplete('flashcards')}></flashcards-component>
                    </div>`;
            case 'mindmap':
                return html`
                    <div class="bg-white rounded-3xl shadow-sm border border-slate-100 p-4 sm:p-8">
                        <mindmap-component .code=${this.lessonData.mindmap}></mindmap-component>
                        ${this._renderCompletionButton('mindmap', 'Prostudováno')}
                    </div>`;
            case 'comic':
                return html`
                    <div class="bg-white rounded-3xl shadow-sm border border-slate-100 p-4 sm:p-8">
                        <student-comic .comicData=${this.lessonData.comic}></student-comic>
                        ${this._renderCompletionButton('comic', 'Přečteno')}
                    </div>`;
            case 'whiteboard':
                return html`
                    <div class="h-[calc(100vh-200px)] bg-white rounded-3xl shadow-sm border border-slate-100 overflow-hidden">
                        <magic-board-view .lessonId=${this.lessonId} .readOnly=${true}></magic-board-view>
                    </div>`;
            case 'ai-assistant':
                return html`
                    <div class="h-[calc(100vh-200px)] bg-white rounded-3xl shadow-sm border border-slate-100 overflow-hidden">
                        <chat-panel type="ai" .lessonId=${this.lessonId} .currentUserData=${this.currentUserData}></chat-panel>
                    </div>`;
            default:
                return html`<div class="text-center py-20 text-slate-500">Vyberte sekci z menu</div>`;
        }
    }

    _renderStudyRoom() {
        // Content Normalization Layer
        const safeContent = this.lessonData.text_content;

        return html`
            <style>${lessonDocumentCss}</style>
            <div class="space-y-8 max-w-4xl mx-auto">

                <!-- 1. Text Content -->
                ${safeContent ? html`
                    <div class="bg-white rounded-3xl shadow-sm border border-slate-100 p-8 sm:p-12 relative overflow-hidden">
                        <div class="absolute top-0 left-0 w-full h-2 bg-gradient-to-r from-blue-400 to-indigo-500"></div>
                        <h2 class="text-3xl font-extrabold text-slate-900 mb-8 flex items-center gap-3">
                            <span class="text-4xl">📖</span> Studijní text
                        </h2>
                        <div class="lesson-document prose prose-lg prose-indigo max-w-none text-slate-600 leading-relaxed">
                            ${renderLessonMarkdown(safeContent)}
                        </div>
                    </div>
                ` : ''}

                <!-- 2. Video -->
                ${this.lessonData.youtube_link ? html`
                    <div class="bg-white rounded-3xl shadow-sm border border-slate-100 p-6 sm:p-8">
                        <h3 class="text-xl font-bold text-slate-900 mb-4 flex items-center gap-2">
                            <span>🎬</span> Video
                        </h3>
                        <div class="aspect-video w-full rounded-2xl overflow-hidden bg-black shadow-lg">
                            ${(() => {
                                const id=youtubeVideoId(this.lessonData.youtube_link);
                                return id ? html`<iframe class="w-full h-full" title="Video" src="https://www.youtube.com/embed/${id}" frameborder="0" allowfullscreen></iframe>`
                                    : html`<div class="flex items-center justify-center h-full text-white">${translationService.t('student.tabs.invalid_video')}</div>`;
                            })()}
                        </div>
                    </div>
                ` : ''}

                ${this._renderCompletionButton('study', 'Mám prostudováno')}
            </div>
        `;
    }
}

customElements.define('student-lesson-detail', StudentLessonDetail);
