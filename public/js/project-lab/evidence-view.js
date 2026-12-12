import { LitElement, html, nothing } from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import { repeat } from 'https://cdn.jsdelivr.net/npm/lit-html@3.3.3/directives/repeat.js';
import {
    collection,
    doc,
    getDocs,
    orderBy,
    query,
    where,
    onSnapshot,
    runTransaction,
    serverTimestamp,
    setDoc,
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { auth, db } from '../firebase-init.js';
import { Localized } from '../utils/localization-mixin.js';
import { translationService } from '../utils/translation-service.js';
import { rubricResult } from './revisions.js';
import {evidenceState} from './board.mjs';
import { projectText } from './text.mjs';

const input = 'w-full p-3 border border-slate-200 rounded-xl bg-white text-slate-900';
const button = 'px-4 py-2 rounded-xl bg-indigo-600 text-white font-semibold';
const secondary = 'px-4 py-2 rounded-xl border border-slate-200 font-semibold';
const card = 'space-y-4 rounded-2xl bg-white border border-slate-200 p-5';
const fields = ['evidence', 'reason', 'defence'];
const criteria = ['evidence', 'decision', 'defence'];

class ProjectEvidence extends Localized(LitElement) {
    static properties = {
        lesson: { attribute: false },
        roleTitle: { attribute: false },
        teacher: { type: Boolean },
        preview: {type:Boolean}, providedRows: {attribute:false}, providedError:{type:Boolean},
        reflection:{attribute:false},
        initialDraft: { attribute: false },
        rows: { state: true },
        expanded: { state: true },
        filter: { state: true },
        loading: { state: true },
        notice: { state: true },
        busy: { state: true },
        failure: { state: true },
        choice: { state: true },
    };
    createRenderRoot() {
        return this;
    }
    get labels() {
        return projectText(translationService.currentLanguage);
    }
    willUpdate() {
        const actor = auth.currentUser?.uid;
        const scope = JSON.stringify([actor,this.lesson?.id,Boolean(this.teacher),Boolean(this.preview),this.preview?this.roleTitle:'']);
        if (this.teacher && this.providedRows !== undefined) {
            if(scope!==this.scope){
                this.scope=scope; this.unlisten?.(); this.expanded=new Set(); this.filter='all';
                this.notice=''; this.busy=false;
            }
            this.rows=this.providedRows || [];
            this.loading=!this.providedError && this.providedRows===null;
            this.failure=Boolean(this.providedError);
            return;
        }
        if (scope !== this.scope) {
            this.scope = scope;
            this.unlisten?.();
            this.rows = [];
            this.expanded = new Set();
            this.filter = 'all';
            this.loading = true;
            this.notice = '';
            this.busy = false;
            this.failure = false;
            this.choice = this.initialDraft?.choice ?? '';
            if(this.preview) { this.loading=false; return; }
            if (!actor || !this.lesson?.id) {
                this.loading = false;
                this.failure = true;
                return;
            }
            const list = collection(db, 'lessons', this.lesson.id, 'projectEvidence');
            this.unlisten = onSnapshot(
                this.teacher ? query(list, where('teacherId', '==', actor)) : doc(list, actor),
                (snapshot) => {
                    if (scope !== this.scope) return;
                    this.rows = this.teacher
                        ? snapshot.docs.map((item) => ({ ...item.data(), id: item.id }))
                        : snapshot.exists()
                          ? [snapshot.data()]
                          : [];
                    if (this.teacher) this.dispatchEvent(new CustomEvent('project-review-count', {
                        detail:{lessonId:this.lesson.id, uid:actor, submitted:this.rows.length,
                            reviewed:this.rows.filter(row=>row.review).length}
                    }));
                    else this.dispatchEvent(new CustomEvent('project-submission-state', {
                        detail:{lessonId:this.lesson.id, uid:actor, submission:this.rows[0] ? {
                            choice:this.rows[0].choice, evidence:this.rows[0].evidence, comment:this.rows[0].review?.comment
                        } : null}
                    }));
                    this.loading = false;
                    this.failure = false;
                },
                () => {
                    if (scope === this.scope) {
                        this.failure = true;
                        this.loading = false;
                    }
                },
            );
        }
    }
    disconnectedCallback() {
        this.unlisten?.();
        this.scope = null;
        super.disconnectedCallback();
    }
    async save(event, handIn) {
        const form = event.currentTarget.closest('form'),
            l = this.labels;
        if (this.busy || !auth.currentUser?.uid) return;
        const entry = Object.fromEntries(fields.map((key) => [key, form.elements[key].value.trim()]));
        const index = this.choice;
        if (handIn && (!['0', '1'].includes(index) || fields.some((key) => !entry[key]))) {
            this.notice = l.complete;
            return;
        }
        if(this.preview) {
            if(handIn) {
                const lab=this.lesson.projectData.lab, option=lab.options[Number(index)];
                this.rows=[{...entry,question:lab.question,choice:option.label,consequence:option.consequence}];
                this.dispatchEvent(new CustomEvent('project-submission-state',{detail:{
                    lessonId:this.lesson.id,uid:auth.currentUser?.uid,submission:{choice:option.label,evidence:entry.evidence}
                }}));
            }
            this.notice=translationService.currentLanguage==='en'?'Saved in this preview only.':'Uloženo pouze v tomto náhledu.';
            return;
        }
        const scope = this.scope,
            uid = auth.currentUser.uid,
            lesson = this.lesson;
        const name = (auth.currentUser.displayName || uid).slice(0, 160),
            role = (this.roleTitle || l.role).slice(0, 160);
        this.busy = true;
        this.notice = '';
        try {
            if (handIn) {
                const option = lesson.projectData.lab.options[Number(index)];
                const ref = doc(db, 'lessons', lesson.id, 'projectEvidence', uid);
                await runTransaction(db, async (tx) => {
                    const existing = await tx.get(ref);
                    if (existing.exists()) return;
                    tx.set(ref, {
                        ...entry,
                        studentId: uid,
                        teacherId: lesson.ownerId,
                        studentName: name,
                        role,
                        choice: option.label,
                        consequence: option.consequence,
                        question: lesson.projectData.lab.question,
                        submittedAt: serverTimestamp(),
                    });
                });
            } else {
                await setDoc(
                    doc(db, 'students', uid, 'progress', lesson.id),
                    { projectLabDraft: { ...entry, choice: index } },
                    { merge: true },
                );
            }
            if (this.scope === scope) this.notice = handIn ? l.submitted : l.saved;
        } catch {
            if (this.scope === scope) this.notice = l.failure;
        } finally {
            if (this.scope === scope) this.busy = false;
        }
    }
    async review(event, row) {
        event.preventDefault();
        if (this.busy || !event.currentTarget.reportValidity()) return;
        const l = this.labels,
            form = event.currentTarget,
            scope = this.scope;
        const review = Object.fromEntries(criteria.map((key) => [key, Number(form.elements[key].value)]));
        review.comment = form.elements.comment.value.trim();
        if (!review.comment) {
            this.notice = l.complete;
            return;
        }
        review.reviewedAt = serverTimestamp();
        this.busy = true;
        this.notice = '';
        try {
            const ref = doc(db, 'lessons', this.lesson.id, 'projectEvidence', row.id);
            await runTransaction(db, async tx => {
                const latest = (await tx.get(ref)).data();
                const reviewStamp = value => value?.reviewedAt?.toMillis?.() ?? value?.reviewedAt;
                if (!latest || latest.roundId || reviewStamp(latest.review) !== reviewStamp(row.review)) throw Error('stale');
                tx.update(ref,{review});
            });
            if (this.scope === scope) this.notice = l.reviewSaved;
        } catch {
            if (this.scope === scope) this.notice = l.reviewError;
        } finally {
            if (this.scope === scope) this.busy = false;
        }
    }
    rubric() {
        const l = this.labels;
        return html`<details class="text-sm">
            <summary class="font-semibold cursor-pointer">${l.criteria}</summary>
            <ul class="space-y-2 mt-2">
                ${criteria.map((_key, i) => html`<li><strong>${l.rubric[i]}</strong> · ${l.standards[i]}</li>`)}
            </ul>
        </details>`;
    }
    readSubmission(row) {
        const l = this.labels;
        return html`<div class="space-y-3">
            <strong>${row.question}</strong>
            <p>${row.choice} · ${row.consequence}</p>
            ${fields.map(
                (key) =>
                    html`<div>
                        <p class="font-semibold">${l[key]}</p>
                        <p class="whitespace-pre-wrap">${row[key]}</p>
                    </div>`,
            )}
        </div>`;
    }
    queueState(row) {
        return evidenceState(row);
    }
    teacherQueue() {
        const l = this.labels;
        if (!this.rows.length) return l.empty;
        const counts = {all:this.rows.length, waitingTeacher:0, waitingStudent:0, reviewed:0};
        for (const row of this.rows) counts[this.queueState(row)]++;
        const visible = this.rows.filter(row => this.filter === 'all' || this.queueState(row) === this.filter);
        return html`<label class="block text-sm font-semibold">${l.queueFilter}
            <select class=${input} @change=${e => {this.filter = e.target.value;}}>
                ${Object.entries(counts).map(([state,count]) => html`<option value=${state} ?selected=${this.filter === state}>${l[state]} (${count})</option>`)}
            </select></label>
            ${visible.length ? repeat(visible,row=>row.id,row=>this.teacherRow(row)) : html`<p>${l.filteredEmpty}</p>`}`;
    }
    teacherRow(row) {
        const l = this.labels;
        return html`<details class="border-t border-slate-200 py-3" @toggle=${event => {
            const expanded = new Set(this.expanded);
            if (event.currentTarget.open) expanded.add(row.id);
            else expanded.delete(row.id);
            this.expanded = expanded;
        }}>
            <summary class="cursor-pointer font-semibold">
                ${row.studentName} · ${row.role} · ${row.roundId ? l.round + ' ' + row.roundCount + ' · ' : ''}${l[this.queueState(row)]}
            </summary>
            ${this.readSubmission(row)}
            ${row.roundId ? html`<h3 class="font-bold">${l.firstReview}</h3>${rubricResult(l,row.review)}` : html`<form class="mt-4 space-y-3" @submit=${(event) => this.review(event, row)}>
                <h3 class="font-bold">${l.review}</h3>
                ${criteria.map(
                    (key, i) =>
                        html`<label class="block"
                            >${l.rubric[i]}<select required name=${key} class=${input}>
                                <option value="" ?selected=${row.review?.[key] == null}>${l.score}</option>
                                ${l.levels.map(
                                    (label, level) =>
                                        html`<option value=${level} ?selected=${row.review?.[key] === level}>
                                            ${label}
                                        </option>`,
                                )}
                            </select></label
                        >`,
                )}
                <label class="block"
                    >${l.comment}<textarea
                        name="comment"
                        required
                        maxlength="2000"
                        class=${input}
                        .value=${row.review?.comment || ''}
                    ></textarea>
                </label>
                <button class=${button} ?disabled=${this.busy}>${l.reviewSave}</button>
            </form>`}
            ${row.review && this.expanded?.has(row.id) ? html`<project-revisions .row=${row} .lessonId=${this.lesson.id} .teacher=${true}></project-revisions>` : nothing}
        </details>`;
    }
    async downloadWork() {
        const row=this.rows?.[0],uid=auth.currentUser?.uid,lesson=this.lesson,scope=this.scope;
        if(!row || this.teacher || this.preview || !uid || row.studentId!==uid || this.busy) return;
        const l=this.labels;
        this.busy=true;
        try {
            const lines=[lesson.title, row.role, '', row.question, row.choice, row.consequence, '',
                ...fields.flatMap(key=>[l[key],row[key],''])];
            const addReview=review=>{if(review) lines.push(l.review,...criteria.map((key,i)=>l.rubric[i]+' · '+l.levels[review[key]]),review.comment,'');};
            addReview(row.review);
            if(row.roundId) {
                const rounds=await getDocs(query(collection(db,'lessons',lesson.id,'projectEvidence',uid,'revisions'),orderBy('number','asc')));
                for(const item of rounds.docs) {
                    const r=item.data();
                    lines.push(l.round+' '+r.number,r.instruction || '');
                    if(r.answer) lines.push(l.revisedText,r.answer.defence,l.changes,r.answer.changes);
                    addReview(r.review);
                }
            }
            if(this.reflection) lines.push(translationService.currentLanguage==='en'?'My reflection':'Moje reflexe',this.reflection);
            if(scope!==this.scope || auth.currentUser?.uid!==uid) return;
            const url=URL.createObjectURL(new Blob(['\uFEFF',lines.join('\n')],{type:'text/plain;charset=utf-8'}));
            const anchor=document.createElement('a'); anchor.href=url;anchor.download='projektova-obhajoba.txt';anchor.click();
            setTimeout(()=>URL.revokeObjectURL(url),1200);
        } catch { if(this.scope===scope) this.notice=l.failure; }
        finally { if(this.scope===scope) this.busy=false; }
    }

    student() {
        const l = this.labels,
            row = this.rows[0],
            lab = this.lesson.projectData.lab;
        if (row)
            return html`${this.readSubmission(row)}
                ${this.preview ? nothing : html`<button class=${secondary} ?disabled=${this.busy} @click=${this.downloadWork}>${translationService.currentLanguage==='en'?'Download my portfolio evidence':'Stáhnout vlastní doklad do portfolia'}</button>`}
                <h3 class="font-bold">${row.roundId ? l.firstReview : row.review ? l.review : l.pending}</h3>
                ${row.review ? rubricResult(l,row.review) : nothing}
                ${row.roundId ? html`<project-revisions .row=${row} .lessonId=${this.lesson.id}></project-revisions>` : nothing}`;
        return html`<p>${lab.source}</p>
            <form class="space-y-4" @submit=${(event) => event.preventDefault()}>
                <label class="block font-semibold"
                    >${lab.question}<select
                        name="choice"
                        class=${input}
                        @change=${(e) => (this.choice = e.target.value)}
                    >
                        <option value="" ?selected=${this.choice === ''}>${l.choice}</option>
                        ${lab.options.map(
                            (o, i) =>
                                html`<option value=${i} ?selected=${this.choice === String(i)}>${o.label}</option>`,
                        )}
                    </select></label
                >
                ${this.choice !== '' && lab.options[Number(this.choice)]
                    ? html`<p class="text-indigo-700">
                          <strong>${l.consequence}</strong> · ${lab.options[Number(this.choice)].consequence}
                      </p>`
                    : nothing}
                ${fields.map(
                    (key) =>
                        html`<label class="block"
                            >${l[key]}<textarea
                                name=${key}
                                maxlength="2000"
                                rows="3"
                                class=${input}
                                .value=${this.initialDraft?.[key] || ''}
                            ></textarea>
                        </label>`,
                )}
                ${this.rubric()}
                <p class="text-sm text-slate-600">${l.handInNote}</p>
                <div class="flex flex-wrap gap-2">
                    <button
                        type="button"
                        class=${secondary}
                        ?disabled=${this.busy}
                        @click=${(e) => this.save(e, false)}
                    >
                        ${l.draft}
                    </button>
                    <button type="button" class=${button} ?disabled=${this.busy} @click=${(e) => this.save(e, true)}>
                        ${l.submit}
                    </button>
                </div>
            </form>`;
    }
    render() {
        const l = this.labels;
        return html`<section class=${card}>
            <h2 class="text-xl font-bold">
                ${this.teacher ? l.reviewTitle : this.rows?.length ? l.submitted : l.portfolio}
            </h2>
            ${this.loading
                ? l.waiting
                : this.failure
                  ? l.loadError
                  : this.teacher
                    ? this.teacherQueue()
                    : this.student()}
            <p role="status" class="text-sm">${this.notice}</p>
        </section>`;
    }
}
customElements.define('project-evidence', ProjectEvidence);
