import { LitElement, html } from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import { Localized } from '../../../utils/localization-mixin.js';
import '../../../components/module-guide.js';
import { auth } from '../../../firebase-init.js';
import './observation-view.js';
import './microteaching-view.js';
import './portfolio-view.js';

export class PedagogicalPracticeView extends Localized(LitElement) {
    static properties = {
        activeTab: { type: String },
        record: { state: true },
        studentId: { type: String }
    };

    constructor() {
        super();
        this.activeTab = 'observations';
        this.record = null;
        this.studentId = null;
    }

    createRenderRoot() { return this; }

    async openPart(tab, record = null) {
        if (!['observations', 'microteaching', 'portfolio'].includes(tab)) return;
        const owner = this.studentId || auth.currentUser?.uid;
        if (record && (!owner || record.studentId !== owner)) return;
        const current = this.querySelector('observation-view, microteaching-view');
        if (current && !await current.flushPending()) return;
        this.record = record;
        this.activeTab = tab;
    }

    render() {
        return html`
            <div data-tour="pedagogical-practice-start" class="w-full flex flex-col">
                <!-- Header -->
                <div class="flex-shrink-0 mb-4">
                    <h1 class="text-3xl font-extrabold text-slate-900 tracking-tight mb-2">${this.t('teaching_practice.title')}</h1>
                    <p class="text-slate-500">
                        ${this.t('teaching_practice.description')}
                    </p>
                </div>

                <!-- Tabs -->
                <div class="flex-shrink-0 border-b border-slate-200 mb-4">
                    <nav class="flex flex-wrap gap-2" aria-label="${this.t('teaching_practice.tab_label')}">
                        ${this._renderTab('observations', this.t('teaching_practice.observations_tab'))}
                        ${this._renderTab('microteaching', this.t('teaching_practice.teaching_tab'))}
                        ${this._renderTab('portfolio', this.t('teaching_practice.portfolio_tab'))}
                    </nav>
                </div>

                <!-- Content -->
                <div class="w-full min-w-0" @practice-open=${e => this.openPart(e.detail.tab, e.detail.record)}>
                    ${this._renderContent()}
                </div>
            </div>
        `;
    }

    _renderTab(id, label) {
        const isActive = this.activeTab === id;
        const classes = isActive
            ? 'border-indigo-600 text-indigo-800 bg-indigo-50'
            : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300';

        return html`
            <button
                type="button" aria-pressed=${String(isActive)} @click="${() => { if (!isActive) this.openPart(id); }}"
                class="${classes} py-3 px-4 border-b-2 font-semibold text-sm flex items-center gap-2 transition-colors"
            >
                ${label}
            </button>
        `;
    }

    _renderContent() {
        switch (this.activeTab) {
            case 'observations':
                return html`<observation-view .studentId="${this.studentId}" .record=${this.record}></observation-view>`;
            case 'microteaching':
                return html`<microteaching-view .studentId="${this.studentId}" .lessonId=${this.record?.id || null}></microteaching-view>`;
            case 'portfolio':
                return html`<portfolio-view .studentId="${this.studentId}"></portfolio-view>`;
            default:
                return html`<observation-view .studentId="${this.studentId}" .record=${this.record}></observation-view>`;
        }
    }
}
customElements.define('pedagogical-practice-view', PedagogicalPracticeView);
