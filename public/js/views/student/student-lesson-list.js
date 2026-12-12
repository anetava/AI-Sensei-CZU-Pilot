import '../../components/module-guide.js';
import {lessonStart, lessonDateLabel, isUpcomingLesson, studentListGuide} from '../../shared/journeys/lessons.mjs';
import { LitElement, html, nothing } from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import { watchStudentLessons } from '../../services/student-lesson-feed.js';
import * as firebaseInit from '../../firebase-init.js';
import { translationService } from '../../utils/translation-service.js';

export class StudentLessonList extends LitElement {

    static properties = {
        lessons: { type: Array, state: true },
        isLoading: { type: Boolean, state: true },
        error: { type: String, state: true },
        isNotInAnyGroup: { type: Boolean, state: true },
    };

    constructor() {
        super();
        this.lessons = [];
        this.isLoading = true;
        this.error = null;
        this.isNotInAnyGroup = false;
        this.lessonsUnsubscribe = null;
        this._langUnsubscribe = null;
    }

    createRenderRoot() { return this; }

    connectedCallback() {
        super.connectedCallback();
        this._langUnsubscribe = translationService.subscribe(() => this.requestUpdate());
        this._initReactiveLessons();
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        clearTimeout(this._releaseTimer);
        if (this.lessonsUnsubscribe) this.lessonsUnsubscribe();
        if (this._langUnsubscribe) this._langUnsubscribe();
    }

    _initReactiveLessons() {
        this.lessonsUnsubscribe?.();
        this.lessonsUnsubscribe = watchStudentLessons(firebaseInit.auth.currentUser?.uid, {
            reset: () => { this.lessons = []; this.error = null; this.isLoading = true; this.isNotInAnyGroup = false; },
            ready: (lessons, hasGroups) => {
                this.lessons = lessons;
                this.isNotInAnyGroup = !hasGroups;
                this.isLoading = false;
            },
            error: err => {
                console.error('Could not load student lessons', err);
                this.lessons = [];
                this.error = 'Nepodařilo se načíst lekce.';
                this.isLoading = false;
            }
        });
    }

    _handleLessonClick(lessonId) {
        this.dispatchEvent(new CustomEvent('lesson-selected', {
            detail: { lessonId: lessonId },
            bubbles: true,
            composed: true
        }));
    }

    _groupLessonsBySubject() {
        const grouped = Object.create(null);
        this.lessons.forEach(lesson => {
            const subject = lesson.subject || translationService.t('common.other') || 'Ostatní';
            if (!grouped[subject]) {
                grouped[subject] = [];
            }
            grouped[subject].push(lesson);
        });
        return grouped;
    }

    _isNew(createdAt) {
        if (!createdAt) return false;
        const createdDate = new Date(createdAt);
        const sevenDaysAgo = new Date();
        sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
        return createdDate > sevenDaysAgo;
    }

    _isModifiedToday(lesson) {
        if (!lesson.updatedAt) return false;
        const updated = new Date(lesson.updatedAt.toDate ? lesson.updatedAt.toDate() : lesson.updatedAt);
        const now = new Date();
        return updated.getDate() === now.getDate() &&
               updated.getMonth() === now.getMonth() &&
               updated.getFullYear() === now.getFullYear();
    }

    updated() {
        clearTimeout(this._releaseTimer);
        const now = new Date();
        const upcoming = this.lessons.map(lessonStart).filter(date => date && date > now);
        if (upcoming.length) {
            const ms = Math.min(...upcoming.map(date => date.getTime())) - now.getTime();
            this._releaseTimer = setTimeout(() => this.requestUpdate(), Math.min(ms + 50, 2147483647));
        }
    }

    render() {
        if (this.isLoading) return html`<div role="status" class="p-8">Načítání lekcí…</div>`;
        const grouped = this._groupLessonsBySubject();
        const subjects = Object.keys(grouped).sort((a,b) => a.localeCompare(b, 'cs'));
        return html`
            <section aria-label="Přiřazené lekce" class="w-full space-y-6 p-4 sm:p-8">
                <ante-module-guide .guide=${studentListGuide} step="select" audience="student"></ante-module-guide>
                ${this.error ? html`<p role="alert" class="p-5 rounded-xl border border-red-200 text-red-700">${this.error}</p>` : nothing}
                ${!this.error && this.isNotInAnyGroup ? html`
                    <section class="rounded-xl border border-slate-200 bg-white p-6">
                        <h2 class="text-xl font-bold">Připojte se ke třídě</h2>
                        <p class="my-3 text-slate-600">Po připojení zde najdete lekce, které vám učitel zveřejní.</p>
                        <button @click=${() => document.dispatchEvent(new CustomEvent('open-join-modal'))}
                            class="rounded-lg bg-indigo-700 px-4 py-2 font-semibold text-white">Připojit se k třídě</button>
                    </section>` : nothing}
                ${!this.error && !this.isNotInAnyGroup && !subjects.length ? html`
                    <section class="rounded-xl border border-slate-200 bg-white p-6">
                        <h2 class="text-xl font-bold">Zatím žádné lekce</h2>
                        <p class="mt-2 text-slate-600">Jakmile učitel zveřejní lekci pro vaši třídu, zobrazí se zde.</p>
                    </section>` : nothing}
                ${subjects.map(subject => html`
                    <section>
                        <div class="mb-3 flex items-center gap-3">
                            <h2 class="text-xl font-bold text-slate-900">${subject}</h2>
                            <span class="text-sm text-slate-600">${grouped[subject].length}</span>
                        </div>
                        <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">${grouped[subject].map(lesson => this._renderLessonCard(lesson))}</div>
                    </section>`)}
            </section>`;
    }

    _renderLessonCard(lesson) {
        const upcoming = isUpcomingLesson(lesson);
        const date = lessonDateLabel(lesson);
        return html`
            <article data-lesson-card="list-item" class="flex min-w-0 flex-col rounded-xl border border-slate-200 bg-white p-5">
                <p class="mb-3 text-xs font-semibold tracking-wide ${upcoming ? 'text-slate-600' : 'text-indigo-700'}">
                    ${upcoming ? 'Naplánováno' : 'Dostupná lekce'}${this._isNew(lesson.createdAt) ? ' · Novinka' : ''}
                    ${this._isModifiedToday(lesson) ? ' · Upraveno dnes' : ''}
                </p>
                <h3 class="text-lg font-bold leading-snug text-slate-900">${lesson.title}</h3>
                ${lesson.topic || lesson.subtitle ? html`<p class="mt-2 text-sm text-slate-600 line-clamp-3">${lesson.topic || lesson.subtitle}</p>` : nothing}
                <div class="mt-auto pt-5">
                    ${date ? html`<p class="mb-2 text-sm text-slate-600">${upcoming ? 'Otevře se ' : 'Termín výuky · '}${date}</p>` : nothing}
                    ${!upcoming ? html`
                        <button type="button" class="font-semibold text-indigo-700 hover:underline"
                            aria-label=${'Otevřít lekci ' + lesson.title} @click=${() => this._handleLessonClick(lesson.id)}>
                            Otevřít lekci <span aria-hidden="true">→</span>
                        </button>` : nothing}
                </div>
            </article>`;
    }
}
customElements.define('student-lesson-list', StudentLessonList);
