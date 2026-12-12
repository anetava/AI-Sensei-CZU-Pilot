import { LitElement, html } from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import { Localized } from '../../utils/localization-mixin.js';

const feedbackStudio = 'https://reflexe-akademie.aneta-vadovicova.chatgpt.site/zpetna-vazba';
const primary = 'inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 font-semibold text-white hover:bg-indigo-700';
const secondary = 'inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 font-semibold text-indigo-700 hover:bg-indigo-50';
const panel = 'rounded-2xl border border-slate-200 bg-white p-6 shadow-sm';

class TeacherToolsView extends Localized(LitElement) {
    createRenderRoot() { return this; }

    _externalLink(url, label, style) {
        return html`<a href=${url} target="_blank" rel="noopener noreferrer" class=${style}>
            ${label}<span aria-hidden="true">↗</span><span class="sr-only">${this.t('teacher_tools.new_tab')}</span>
        </a>`;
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
        return html`<div class="space-y-6 pb-12">
            <header>
                <h1 class="text-3xl font-extrabold text-slate-900 tracking-tight">
                    ${this.t('teacher_tools.feedback')}
                </h1>
                <p class="mt-2 text-slate-500">
                    ${this.t('teacher_tools.feedback_intro')}
                </p>
            </header>
            ${this._feedback()}
        </div>`;
    }
}

customElements.define('teacher-tools-view', TeacherToolsView);
