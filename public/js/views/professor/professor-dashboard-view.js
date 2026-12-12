import { LitElement, html } from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import { collection, query, where, onSnapshot, addDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import * as firebaseInit from '../../firebase-init.js';
import { showToast } from '../../utils/utils.js';
import { translationService, SUPPORTED_LANGUAGES } from '../../utils/translation-service.js';
import { Localized } from '../../utils/localization-mixin.js';
import { handleLogout } from '../../auth.js';

export class ProfessorDashboardView extends Localized(LitElement) {
    static properties = {
        _classes: { state: true, type: Array },
        _loadError: { state: true },
        _savingClass: { state: true },
        _lessons: { state: true, type: Array },
        _isLoading: { state: true, type: Boolean },
        _showCreateClassModal: { state: true, type: Boolean },
        _newClassName: { state: true, type: String }
    };

    createRenderRoot() { return this; }

    constructor() {
        super();
        this._classes = [];
        this._loadError = false;
        this._savingClass = false;
        this._lessons = [];
        this._isLoading = true;
        this.unsubscribes = [];
        this._showCreateClassModal = false;
        this._newClassName = "";
    }

    connectedCallback() {
        super.connectedCallback();
        this._fetchDashboardData();
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        this._stopAuth?.();
        this.unsubscribes.forEach(unsub => unsub());
        this.unsubscribes = [];
    }

    _fetchDashboardData() {
        this._stopAuth = firebaseInit.auth.onAuthStateChanged(user => {
            this.unsubscribes.forEach(stop => stop());
            this.unsubscribes = [];
            this._classes = [];
            this._lessons = [];
            this._isLoading = Boolean(user);
            this._loadError = false;
            if (!user) return;
            const pending = new Set(['groups', 'lessons']);
            for (const [name, property] of [['groups', '_classes'], ['lessons', '_lessons']]) {
                const source = query(collection(firebaseInit.db, name), where('ownerId', '==', user.uid));
                const complete = () => {
                    pending.delete(name);
                    this._isLoading = pending.size > 0;
                };
                this.unsubscribes.push(onSnapshot(source, snapshot => {
                    if (!this.isConnected || firebaseInit.auth.currentUser?.uid !== user.uid) return;
                    this[property] = snapshot.docs.map(record => ({ ...record.data(), id: record.id }));
                    complete();
                }, () => {
                    if (!this.isConnected || firebaseInit.auth.currentUser?.uid !== user.uid) return;
                    this._loadError = true;
                    complete();
                }));
            }
        });
    }

    get _stats() {
        const totalStudents = new Set(this._classes.flatMap(c => c.studentIds || [])).size;
        const totalClasses = this._classes.length;
        const totalLessons = this._lessons.length;
        return { totalStudents, totalClasses, totalLessons };
    }

    _generateJoinCode() {
        const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
        let result = '';
        for (let i = 0; i < 6; i++) {
            result += chars.charAt(Math.floor(Math.random() * chars.length));
        }
        return result;
    }

    async _submitCreateClass() {
        const className = this._newClassName.trim();
        if (!className) {
            showToast(this.t('dashboard.enter_class_name'), true);
            return;
        }
        const user = firebaseInit.auth.currentUser;
        if (!user || this._savingClass) return;
        this._savingClass = true;

        try {
            await addDoc(collection(firebaseInit.db, 'groups'), {
                name: className,
                ownerId: user.uid,
                joinCode: this._generateJoinCode(),
                createdAt: serverTimestamp(),
                studentIds: []
            });
            showToast(this.t('common.saved'));
            this._showCreateClassModal = false;
            this._newClassName = "";
        } catch (error) {
            console.error("Error creating class:", error);
            showToast(this.t('common.error'), true);
        } finally {
            this._savingClass = false;
        }
    }

    async _handleLanguageChange(e) {
        await translationService.changeLanguage(e.target.value);
    }

    render() {
        const t = (key) => this.t(key);
        
        if (this._isLoading) {
             return html`<div data-tour="dashboard-start" class="flex justify-center items-center h-full min-h-screen"><p class="text-xl text-slate-400 animate-pulse">${t('common.loading')}</p></div>`;
        }

        const user = firebaseInit.auth.currentUser;
        const userName = user?.displayName || user?.email || t('professor.default_name');
        const currentLang = translationService.currentLanguage;

        const routes = [
            ['editor', 'studio.plan', 'studio.plan_desc', 'M4 5h10a3 3 0 0 1 3 3v11H7a3 3 0 0 1-3-3z M8 9h5m-5 4h3'],
            ['project-editor', 'studio.projects', 'studio.projects_desc', 'M3 5h8v6H3z M13 13h8v6h-8z M7 11v5h6'],
            ['live-classroom', 'studio.live', 'studio.live_desc', 'M4 16v-3m5 3V7m5 9V4m5 12V9 M3 20h18'],
            ['agent-studio', 'studio.agents', 'studio.agents_desc', 'M3 7h8m4 0h6M3 17h3m4 0h11 M11 4v6m-5 4v6'],
            ['decision-lab', 'studio.lab', 'studio.lab_desc', 'M4 12h5l4-6h7 M9 12l4 6h7 M16 3l4 3-4 3m0 6 4 3-4 3'],
            ['library', 'nav.library', 'studio.library_desc', 'M4 4h4v15H4z M11 4h3v15h-3z M16 6l3-1 3 13-3 1z']
        ];
        const workDate = row => {
            const value = row.updatedAt || row.createdAt;
            if (!value) return 0;
            const timestamp = typeof value.toMillis === 'function' ? value.toMillis() : new Date(value).valueOf();
            return Number.isFinite(timestamp) ? timestamp : 0;
        };
        const recent = [...this._lessons].sort((a,b) => workDate(b) - workDate(a) || a.id.localeCompare(b.id)).slice(0,4);
        const navigate = (view, intent) => this.dispatchEvent(new CustomEvent('navigate', {
            detail: {view, intent}, bubbles: true, composed: true
        }));

        return html`
            <div class="ante-studio">
                <header class="ante-studio-header" data-tour="dashboard-header">
                    <div class="studio-heading"><h1>${t('studio.title')}</h1><p>${userName}</p></div>
                    <div class="ante-studio-controls">
                        <label class="ante-language"><span>${t('studio.language')}</span><select aria-label=${t('studio.language')} @change=${this._handleLanguageChange}>
                            ${SUPPORTED_LANGUAGES.map(lang => html`<option value=${lang.code} ?selected=${lang.code === currentLang}>${lang.name}</option>`)}
                        </select></label>
                        <button class="ante-quiet" @click=${handleLogout}>${t('common.logout')}</button>
                    </div>
                </header>
                <section data-tour="creative-studio" aria-labelledby="studio-teaching">
                    <h2 id="studio-teaching">${t('studio.teaching')}</h2>
                    <div class="ante-actions">${routes.map(([path, label, description, glyph]) => html`
                        <a class="ante-action" href=${'#'+path}>
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d=${glyph}></path></svg>
                            <span><strong>${t(label)}</strong><small>${t(description)}</small></span><i aria-hidden="true">↗</i>
                        </a>`)}
                    </div>
                    <div class="ante-tools-row">
                        <button @click=${() => navigate('editor','magic')}>${t('professor.magic_generator')}</button>
                        <a href="#media">${t('professor.media_files')}</a>
                        <a href="#feedback">${t('teacher_tools.feedback')}</a>
                        <a href="#adaptio">${t('teacher_tools.adaptio')}</a>
                    </div>
                </section>
                ${this._loadError ? html`<p role="alert">${t('studio.data_error')}</p>` : html`
                <div class="ante-overview">
                    <section aria-labelledby="studio-latest">
                        <h2 id="studio-latest">${t('studio.recent')}</h2>
                        ${recent.length ? html`<ul class="ante-recent">${recent.map(row => html`<li>
                            <a href=${'#'+(row.type === 'project' || row.contentType === 'project' ? 'project-editor/' : 'editor/')+encodeURIComponent(row.id)}>
                                <strong>${row.topic || row.title || t('common.no_topic')}</strong>
                                <span>${workDate(row) ? new Intl.DateTimeFormat(currentLang,{day:'numeric',month:'short'}).format(workDate(row)) : ''}</span>
                            </a></li>`)}</ul>` : html`<p class="ante-empty">${t('studio.no_lessons')}</p>`}
                    </section>
                    <section aria-labelledby="studio-classes">
                        <div class="ante-section-title"><h2 id="studio-classes">${t('studio.overview')}</h2>
                            <button class="ante-quiet" data-tour="new-class-btn" @click=${() => this._showCreateClassModal = true}>+ ${t('professor.new_class')}</button></div>
                        <div class="ante-counts" data-tour="stats-overview">
                            <a href="#classes"><strong>${this._stats.totalClasses}</strong>${t('nav.classes')}</a>
                            <a href="#students"><strong>${this._stats.totalStudents}</strong>${t('nav.students')}</a>
                            <a href="#library"><strong>${this._stats.totalLessons}</strong>${t('studio.lessons')}</a>
                        </div>
                        ${!this._classes.length ? html`<p class="ante-empty">${t('dashboard.no_classes_warning')}</p>` : ''}
                        <a class="ante-analysis-link" href="#analytics">${t('professor.analytics')} →</a>
                    </section>
                </div>`}
            </div>
            ${this._renderCreateClassModal()}
        `;
    }

    _renderCreateClassModal() {
        if (!this._showCreateClassModal) return null;
        const t = (key) => this.t(key);

        return html`
            <div class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
                <div class="bg-white rounded-2xl shadow-2xl p-6 w-full max-w-sm transform transition-all scale-100">
                    <h3 class="text-xl font-bold mb-1 text-slate-900">${t('professor.create_new_class')}</h3>
                    <p class="text-sm text-slate-500 mb-6">${t('professor.create_class_desc')}</p>
                    
                    <input
                        type="text"
                        class="w-full border-2 border-slate-200 rounded-xl p-3 mb-6 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/20 outline-none transition-all font-bold text-slate-700"
                        placeholder="${t('dashboard.class_name_placeholder')}"
                        .value=${this._newClassName}
                        @input=${e => this._newClassName = e.target.value}
                        @keypress=${e => e.key === 'Enter' && this._submitCreateClass()}
                        autofocus
                    >
                    <div class="flex justify-end gap-3">
                        <button class="px-4 py-2 rounded-xl font-bold text-slate-500 hover:bg-slate-100 transition-colors" @click=${() => this._showCreateClassModal = false}>${t('common.cancel')}</button>
                        <button ?disabled=${this._savingClass} class="px-6 py-2 rounded-xl font-bold bg-indigo-600 text-white hover:bg-indigo-700 hover:shadow-lg hover:shadow-indigo-500/30 transition-all transform active:scale-95" @click=${this._submitCreateClass}>${t('common.save')}</button>
                    </div>
                </div>
            </div>
        `;
    }
}
customElements.define('professor-dashboard-view', ProfessorDashboardView);
