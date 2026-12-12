import { isPlatformAdmin } from '../../utils/legacy-access.mjs';
import { LitElement, html, nothing } from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import * as firebaseInit from '../../firebase-init.js';
import { Localized } from '../../utils/localization-mixin.js';

export class ProfessorNavigation extends Localized(LitElement) {
    static properties = {
        currentView: { type: String }
    };

    createRenderRoot() { return this; }

    _handleNav(view) {
        this.dispatchEvent(new CustomEvent('navigate', { 
            detail: { view },
            bubbles: true, 
            composed: true 
        }));
    }

    _isAdmin() {
        const user = firebaseInit.auth.currentUser;
        return user && isPlatformAdmin(user);
    }

    _renderNavItem(id, path, label, isBottom = false) {
        const isActive = this.currentView === id;
        
        const baseClasses = "nav-item w-full flex items-center p-2.5 rounded-xl transition-all duration-200 group relative overflow-hidden mb-1";
        const activeClasses = (id === 'admin' || id === 'admin-dashboard' || id === 'admin-settings')
            ? "bg-yellow-50 text-yellow-700 font-bold shadow-sm" 
            : "bg-indigo-50 text-indigo-700 font-bold shadow-sm";
            
        const inactiveClasses = (id === 'admin' || id === 'admin-dashboard' || id === 'admin-settings')
            ? "text-slate-500 hover:bg-yellow-50 hover:text-yellow-700"
            : "text-slate-500 hover:bg-slate-50 hover:text-slate-900";

        const classes = `${baseClasses} ${isActive ? activeClasses : inactiveClasses}`;

        return html`
            <button 
                @click=${() => this._handleNav(id)}
                class="${classes}"
                data-view="${id}"
                aria-current=${isActive ? 'page' : nothing}
            >
                <svg class="via-nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d=${path}></path></svg>
                <span class="text-sm font-medium relative z-10">${label}</span>
            </button>
        `;
    }

    render() {
        const isProduction = ['www.ante.academy', 'ante.academy'].includes(window.location.hostname);

        return html`
            <div data-tour="navigation-start" class="flex w-full h-full flex-col border-r border-slate-100 bg-white flex-shrink-0 z-50">
                <button type="button" class="via-wordmark" @click=${() => this._handleNav('dashboard')}>
                    <span class="via-sigil" aria-hidden="true"></span><span>ANTE Studio</span>
                </button>

                <div class="flex-1 overflow-y-auto custom-scrollbar flex flex-col w-full px-3 py-4 space-y-1">
                    <div class="px-3 mb-2 mt-2">
                        <span class="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                            ${this.t('nav.organization')}
                        </span>
                    </div>

                    ${this._renderNavItem('dashboard', 'M3 11l9-8 9 8 M5 10v10h5v-6h4v6h5V10', this.t('nav.dashboard'))}
                    ${this._renderNavItem('classes', 'M3 6h7l2 2h9v12H3z', this.t('nav.classes'))}
                    ${this._renderNavItem('students', 'M15 20v-2a5 5 0 0 0-10 0v2 M10 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M17 5a4 4 0 0 1 0 7m1 3a5 5 0 0 1 3 5', this.t('nav.students'))}
                    ${this._renderNavItem('interactions', 'M3 4h18v13H9l-5 4v-4H3z', this.t('nav.interactions'))}
                    ${this._renderNavItem('analytics', 'M3 20h18 M6 16v-5m6 5V4m6 12V8', this.t('nav.analytics'))}
                    ${this._renderNavItem('practice', 'M3 8h18v12H3z M8 8V5h8v3 M3 13h18m-11 0v2h4v-2', this.t('nav.practice') || 'Odborný výcvik')}
                    ${this._renderNavItem('pedagogical-practice', 'M2 9l10-6 10 6-10 6z M6 12v5l6 3 6-3v-5', this.t('teaching_practice.title'))}
                    ${this._renderNavItem('adaptio', 'M4 20c0-10 5-15 16-16-1 11-6 16-16 16zm1-1L15 9', this.t('teacher_tools.adaptio'))}
                    ${this._renderNavItem('growth-portfolio', 'M3 7h7l2 2h9v12H3z', this.t('teacher_tools.own_portfolio'))}
                    ${this._renderNavItem('growth-alerts', 'M5 17h14l-2-3V9a5 5 0 00-10 0v5z M10 20h4', this.t('teacher_tools.own_alerts'))}
                    ${this._renderNavItem('feedback', 'M3 4h18v12H9l-5 4v-4H3z M7 9h10m-10 3h7', this.t('teacher_tools.feedback'))}

                    <div class="my-4 border-t border-slate-100 mx-3"></div>

                    <div class="px-3 mb-2">
                        <span class="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                            ${this.t('nav.creative_studio')}
                        </span>
                    </div>

                    <!-- ${!isProduction ? this._renderNavItem('architect', 'M3 19l9-15 9 15z', this.t('nav.architect')) : ''} -->
                    ${this._renderNavItem('case-studio', 'M4 5h14v14H4z M8 9h6m-6 4h6 M8 21h13V8', this.t('studio.cases'))}
                    ${this._renderNavItem('university', 'M2 9l10-6 10 6-10 5z M6 13v5l6 3 6-3v-5', this.t('studio.university'))}
                    ${this._renderNavItem('agent-studio', 'M4 8h8m4 0h4M4 16h3m4 0h9 M12 5v6m-5 2v6', this.t('studio.agents'))}
                    ${this._renderNavItem('project-editor', 'M3 4h7v6H3z M14 14h7v6h-7z M6 10v7h8', this.t('studio.projects'))}
                    ${this._renderNavItem('live-classroom', 'M4 5h16v13H4z M8 21h8m-4-3v3 M10 9l5 3-5 3z', this.t('studio.live'))}
                    ${this._renderNavItem('decision-lab', 'M4 12h5l5-7h6m-11 7 5 7h6 M17 2l3 3-3 3m0 8 3 3-3 3', this.t('studio.lab'))}
                    ${!isProduction ? this._renderNavItem('observer', 'M9 6a3 3 0 0 1 6 0v5a3 3 0 0 1-6 0z M5 11a7 7 0 0 0 14 0m-7 7v3m-4 0h8', this.t('nav.observer', 'AI Observer')) : ''}
                    ${this._renderNavItem('wizard', 'M5 4h14v16H5z M8 9h8m-4-3v6', this.t('nav.new_module'))}
                    ${this._renderNavItem('library', 'M3 4h4v16H3z M10 4h3v16h-3z M15 6l3-1 4 14-3 1z', this.t('nav.library'))}
                    ${this._renderNavItem('timeline', 'M3 6h18v15H3z M3 11h18M7 3v6m10-6v6', this.t('nav.timeline'))}
                    ${this._renderNavItem('media', 'M3 6h6l2 2h10v12H3z', this.t('nav.media'))}
                    ${this._renderNavItem('editor', 'M4 20l5-1L21 7l-4-4L5 15z M14 6l4 4', this.t('nav.editor'))}
                </div>

                <div class="flex-shrink-0 p-4 border-t border-slate-100 bg-white space-y-1">
                    ${this._isAdmin() 
                        ? this._renderNavItem('admin-dashboard', 'M12 3l8 3v6c0 5-5 8-8 10-3-2-8-5-8-10V6z', this.t('nav.admin'), true)
                        : ''}
                </div>
            </div>
        `;
    }
}
customElements.define('professor-navigation', ProfessorNavigation);
