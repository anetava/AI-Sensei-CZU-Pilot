import { LitElement, html, nothing } from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import { Localized } from '../../../utils/localization-mixin.js';
import {lessonDocumentCss} from '../../../shared/journeys/lessons.mjs';
import { studyText } from '../../../utils/lesson-materials.mjs';
import { renderLessonMarkdown } from '../../../utils/lesson-markdown.mjs';
import './ai-generator-panel.js';
import './professor-header-editor.js';

export class EditorViewText extends Localized(LitElement) {
    static properties = {
        lesson: {type:Object},
        isSaving: {type:Boolean},
        files: {type:Array}
    };

    createRenderRoot() { return this; }

    _text() {
        return studyText(this.lesson?.text_content ?? this.lesson?.content);
    }

    updated() {
        const input = this.querySelector('[data-tour="text-editor-content"]');
        const text = this._text();
        // Keep the caret and undo history when a parent save causes a render.
        if (input && input.innerText !== text) input.textContent = text;
    }

    _write(text) {
        this.dispatchEvent(new CustomEvent('lesson-updated', {
            detail:{text_content:text}, bubbles:true, composed:true
        }));
    }

    _handleAiCompletion(event) {
        const text = studyText(event.detail.data);
        if (text.trim()) this._write(text);
    }

    _handleDiscard() {
        if (confirm(this.t('common.confirm_discard'))) this._write('');
    }

    render() {
        const text = this._text();
        const localPreview = typeof __ANTE_LOCAL_PREVIEW__ !== 'undefined' && __ANTE_LOCAL_PREVIEW__;
        return html`
            <style>
                ${lessonDocumentCss}
                .lesson-writing-workspace {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));align-items:start;gap:clamp(.85rem,1.8vw,1.75rem);}
                .lesson-writing-workspace>section {min-width:0;padding:clamp(1rem,2.1vw,2rem);border:1px solid #dcd7e4;border-radius:.9rem;box-shadow:0 3px 12px #29223209;}
                .lesson-writing-workspace .lesson-preview-paper {background:#fdfbf7;border-color:#e5dfd4;}
                .lesson-writing-workspace .lesson-work-label {margin:0 0 .55rem;color:#634194;font-size:.78rem;font-weight:700;letter-spacing:.015em;}
                .lesson-writing-workspace .lesson-work-title {margin:0 0 .7rem;line-height:1.25;font-size:clamp(1.3rem,1.65vw,1.65rem);font-weight:740;}
                .lesson-writing-workspace .lesson-work-hint {margin:0 0 1rem;line-height:1.5;}
                .lesson-writing-workspace .lesson-field {min-height:clamp(21rem,45vh,36rem);padding:1rem;min-width:0;white-space:pre-wrap;overflow-wrap:anywhere;font-size:1.03rem;line-height:1.65;}
                .lesson-writing-workspace .lesson-field:focus-visible {outline:2px solid #7040c1;outline-offset:2px;}
                .lesson-writing-workspace .lesson-document {border-block-start:1px solid #e5dfd4;padding-top:1rem;}
                [data-theme="dark"] .lesson-writing-workspace .lesson-preview-paper {background:#302b29;border-color:#62594f;color:#f8f2e9;}
                [data-theme="dark"] .lesson-writing-workspace .lesson-work-label {color:#d7bafa;}
                @media(max-width:1050px) {.lesson-writing-workspace {grid-template-columns:minmax(0,1fr);}.lesson-writing-workspace .lesson-field {min-height:16rem;}}
            </style>
            <section data-tour="editor-text-start" data-editor-type="text" class="h-full flex flex-col bg-slate-50">
                <professor-header-editor .lesson=${this.lesson} .isSaving=${this.isSaving}></professor-header-editor>
                <div class="flex-1 overflow-y-auto p-4 sm:p-6">
                    <div class="lesson-writing-workspace">
                        <section class="min-w-0 bg-white rounded-xl border border-slate-200 p-5 sm:p-7">
                            <p class="lesson-work-label">Editor lekcí · Krok 2 ze 4</p>
                            <h2 id="lesson-writing-title" class="lesson-work-title text-slate-900">Studijní text</h2>
                            <p id="lesson-writing-hint" class="lesson-work-hint text-sm text-slate-600">Napište přímo zadání pro studenta. Nadpis označíte dvěma znaky # a mezerou.</p>
                            <div data-tour="text-editor-content" contenteditable="true" role="textbox"
                                aria-multiline="true" aria-labelledby="lesson-writing-title" aria-describedby="lesson-writing-hint"
                                class="lesson-field min-h-[320px] w-full whitespace-pre-wrap rounded-lg border border-slate-300 p-4 text-base leading-relaxed focus:outline-indigo-600"
                                @input=${e => this._write(e.currentTarget.innerText)}></div>
                            ${text.trim() ? html`<button data-tour="text-discard-btn" @click=${this._handleDiscard}
                                class="mt-4 text-sm text-red-700 underline">${this.t('common.discard_restart')}</button>` : nothing}
                        </section>
                        <section aria-label="Náhled studovny" class="lesson-preview-paper min-w-0 bg-white rounded-xl border border-indigo-200 p-5 sm:p-7">
                            <p class="lesson-work-label">${text.trim() ? 'Živý náhled studovny' : 'Modelová ukázka studovny'}</p>
                            <h2 class="lesson-work-title text-slate-900">${text.trim() ? (this.lesson?.title || 'Studijní text') : 'Kam mizí voda po dešti?'}</h2>
                            <div class="lesson-document text-slate-700" data-student-text-preview>
                                ${renderLessonMarkdown(text.trim() ? text : '## Porovnejte vzorky\n\nDo písku se za 10 minut vsáklo 80 ml vody, do jílu 20 ml. O kolik více vody propustil písek? Vysvětlete výsledek jednou větou.')}
                            </div>
                            ${!text.trim() ? html`<p class="mt-5 text-sm text-slate-600">Jakmile začnete psát, uvidíte zde vlastní text.</p>` : nothing}
                        </section>
                    </div>
                    ${!text.trim() ? html`<details data-tour="text-ai-container" class="mt-4 rounded-xl border border-slate-200 bg-white p-4">
                        <summary class="cursor-pointer font-semibold">Návrh studijního textu s AI</summary>
                        ${localPreview ? html`<p class="mt-3 text-sm">Cloudová AI je v tomto testovacím prostředí vypnutá. Text můžete napsat výše.</p>`
                            : html`<ai-generator-panel @ai-completion=${this._handleAiCompletion}
                                .lesson=${this.lesson} .files=${this.files} .context=${{existingText:text}}
                                viewTitle=${this.t('editor.text.title')} contentType="text" fieldToUpdate="text_content"
                                description=${this.t('editor.text.description')} .inputsConfig=${[{
                                    id:'prompt-input', type:'textarea', label:this.t('editor.prompt_label'), placeholder:this.t('editor.text.placeholder')
                                }]}></ai-generator-panel>`}
                    </details>` : nothing}
                </div>
            </section>`;
    }
}
customElements.define('editor-view-text', EditorViewText);
