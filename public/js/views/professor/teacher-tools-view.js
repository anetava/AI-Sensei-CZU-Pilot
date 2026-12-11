import { LitElement, html, nothing } from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import { Localized } from '../../utils/localization-mixin.js';

const adaptio = 'https://adaptio-pruvodce-ucitele.aneta-vadovicova.chatgpt.site/';
// A private preview can bundle the provider's demonstration alongside the cabinet.
const demoBase = typeof __ANTE_ADAPTIO_DEMO_BASE__ === 'string' ? __ANTE_ADAPTIO_DEMO_BASE__ : adaptio;
const school = new URL('signin-with-chatgpt?return_to=%2F%3Fworkspace%3D1', adaptio).href;
const feedbackStudio = 'https://reflexe-akademie.aneta-vadovicova.chatgpt.site/zpetna-vazba';
const primary = 'inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 font-semibold text-white hover:bg-indigo-700';
const secondary = 'inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 font-semibold text-indigo-700 hover:bg-indigo-50';
const panel = 'rounded-2xl border border-slate-200 bg-white p-6 shadow-sm';

class TeacherToolsView extends Localized(LitElement) {
    static properties = { tool: { type: String }, _showDemo: { state: true }, _demoRole: { state: true } };
    constructor() {
        super();
        this._showDemo = false;
        this._demoRole = 'teacher';
    }

    createRenderRoot() { return this; }

    willUpdate(changed) {
        if (changed.has('tool')) this._showDemo = false;
    }

    async _setDemoOpen(open) {
        this._showDemo = open;
        await this.updateComplete;
        this.querySelector(this._showDemo ? '#adaptio-demo-title' : '[data-try-adaptio]')?.focus();
    }

    _externalLink(url, label, style) {
        return html`<a href=${url} target="_blank" rel="noopener noreferrer" class=${style}>
            ${label}<span aria-hidden="true">↗</span><span class="sr-only">${this.t('teacher_tools.new_tab')}</span>
        </a>`;
    }

    _adaptio() {
        const demo = new URL(demoBase, window.location.href);
        demo.searchParams.set('demo', this._demoRole);
        demo.searchParams.set('theme', 'ante');
        const externalDemo = new URL(demo.search, adaptio);
        const framePermissions = demo.origin === window.location.origin ? 'allow-scripts' : 'allow-scripts allow-same-origin';
        return html`
            <div class="grid gap-4 lg:grid-cols-2">
                <section class=${panel}>
                    <h2 class="text-xl font-bold text-slate-900">${this.t('teacher_tools.school_title')}</h2>
                    <p class="my-4 text-slate-600">${this.t('teacher_tools.school_body')}</p>
                    ${this._externalLink(school, this.t('teacher_tools.school_open'), primary)}
                </section>
                <section class=${panel}>
                    <h2 class="text-xl font-bold text-slate-900">${this.t('teacher_tools.demo_title')}</h2>
                    <p class="my-4 text-slate-600">${this.t('teacher_tools.demo_body')}</p>
                    <label class="mb-1 block text-sm font-semibold text-slate-700" for="adaptio-demo-role">${this.t('teacher_tools.demo_role')}</label>
                    <select id="adaptio-demo-role" class="mb-4 block w-full rounded-xl border border-slate-200 bg-white p-2 text-slate-900"
                        .value=${this._demoRole} @change=${event => { this._demoRole = event.target.value === 'mentor' ? 'mentor' : 'teacher'; }}>
                        <option value="teacher">${this.t('teacher_tools.role_beginner')}</option>
                        <option value="mentor">${this.t('teacher_tools.role_mentor')}</option>
                    </select>
                    <button class=${secondary} type="button" data-try-adaptio aria-controls="adaptio-demo"
                        aria-expanded=${String(this._showDemo)} @click=${() => this._setDemoOpen(true)}>
                        ${this.t('teacher_tools.embed_open')}
                    </button>
                </section>
            </div>
            <section id="adaptio-demo" ?hidden=${!this._showDemo} class=${panel} aria-labelledby="adaptio-demo-title">
                ${this._showDemo ? html`
                    <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
                        <h2 id="adaptio-demo-title" tabindex="-1" class="text-xl font-bold text-slate-900">${this.t('teacher_tools.embed_title')}</h2>
                        <div class="flex flex-wrap gap-2">
                            ${this._externalLink(externalDemo.href, this.t('teacher_tools.embed_fallback'), secondary)}
                            <button type="button" class=${secondary} @click=${() => this._setDemoOpen(false)}>${this.t('teacher_tools.embed_close')}</button>
                        </div>
                    </div>
                    <iframe src=${demo.href} referrerpolicy="no-referrer" sandbox=${framePermissions}
                        title=${this.t('teacher_tools.embed_title')} class="w-full rounded-xl border border-slate-200" height="600"></iframe>
                ` : nothing}
            </section>
        `;
    }

    _feedback() {
        return html`
            <div class="grid gap-4 lg:grid-cols-2">
                <section class=${panel}>
                    <h2 class="text-xl font-bold text-slate-900">${this.t('teacher_tools.reflexe_title')}</h2>
                    <p class="my-4 text-slate-600">${this.t('teacher_tools.reflexe_body')}</p>
                    ${this._externalLink(feedbackStudio, this.t('teacher_tools.reflexe_open'), primary)}
                </section>
                <section class=${panel}>
                    <h2 class="text-xl font-bold text-slate-900">${this.t('teacher_tools.portfolio_title')}</h2>
                    <p class="my-4 text-slate-600">${this.t('teacher_tools.portfolio_body')}</p>
                    <a class=${secondary} href="#pedagogical-practice/portfolio">${this.t('teacher_tools.portfolio_open')}</a>
                </section>
            </div>
        `;
    }

    render() {
        const isAdaptio = this.tool === 'adaptio';
        return html`<div class="space-y-6 pb-12">
            <header>
                <h1 class="text-3xl font-extrabold text-slate-900 tracking-tight">
                    ${isAdaptio ? this.t('teacher_tools.adaptio_title') : this.t('teacher_tools.feedback')}
                </h1>
                <p class="mt-2 text-slate-500">
                    ${isAdaptio ? this.t('teacher_tools.adaptio_intro') : this.t('teacher_tools.feedback_intro')}
                </p>
            </header>
            ${isAdaptio ? this._adaptio() : this._feedback()}
        </div>`;
    }
}

customElements.define('teacher-tools-view', TeacherToolsView);
