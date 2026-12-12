import {html} from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import '../../../components/module-guide.js';
import {materialGuide} from '../../../shared/journeys/lessons.mjs';

export const localPreview = typeof __ANTE_LOCAL_PREVIEW__ !== 'undefined' && __ANTE_LOCAL_PREVIEW__;

export function renderMaterialGuide(lesson, type) {
    return html`<ante-module-guide .guide=${materialGuide(lesson, type)}
        step="prepare" audience="teacher" compact></ante-module-guide>`;
}

export function manualStart(label, action) {
    return html`<button type="button" class="mb-5 rounded-lg bg-indigo-700 px-5 py-3 font-semibold text-white hover:bg-indigo-800"
        @click=${action}>${label}</button>`;
}
