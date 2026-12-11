import { LitElement, html, nothing } from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import { collection, doc, getDoc, onSnapshot, orderBy, query, runTransaction, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { auth, db } from '../firebase-init.js';
import { Localized } from '../utils/localization-mixin.js';
import { translationService } from '../utils/translation-service.js';
import { projectText } from './text.mjs';

const input = 'block w-full rounded-xl border border-slate-200 p-3 bg-white text-slate-900';
const button = 'rounded-xl border border-indigo-300 px-4 py-2 font-semibold text-indigo-800';
const criteria = ['evidence','decision','defence'];

export function rubricResult(labels, review) {
    return html`<ul>${criteria.map((key,i) => html`<li>${labels.rubric[i]} · ${labels.levels[review[key]]}</li>`)}</ul>
        <p class="whitespace-pre-wrap">${review.comment}</p>`;
}

class ProjectRevisions extends Localized(LitElement) {
    static properties = {
        row:{attribute:false}, lessonId:{attribute:false}, teacher:{type:Boolean},
        rounds:{state:true}, draft:{state:true}, busy:{state:true}, message:{state:true}, failed:{state:true}
    };
    createRenderRoot() { return this; }
    get l() { return projectText(translationService.currentLanguage); }
    get submission() { return doc(db,'lessons',this.lessonId,'projectEvidence',this.row.studentId); }
    get draftRef() { return doc(db,'students',this.row.studentId,'progress',this.lessonId,'projectRevisionDrafts',this.row.roundId); }

    willUpdate() {
        const scope = JSON.stringify([auth.currentUser?.uid,this.lessonId,this.row.studentId,this.row.roundId,this.teacher]);
        if (scope === this.scope) return;
        this.scope = scope;
        this.stop?.();
        this.rounds = [];
        this.draft = null;
        this.message = '';
        this.failed = false;
        this.busy = false;
        if (!this.row.roundId) return;
        this.stop = onSnapshot(query(collection(this.submission,'revisions'),orderBy('number')), snap => {
            if (this.scope === scope) this.rounds = snap.docs.map(d => ({...d.data(),id:d.id}));
        }, () => { if (this.scope === scope) this.failed = true; });
        if (!this.teacher) getDoc(this.draftRef).then(snap => {
            if (this.scope === scope) this.draft = snap.data() || {version:0};
        }).catch(() => { if (this.scope === scope) this.failed = true; });
    }
    disconnectedCallback() { this.stop?.(); this.scope = null; super.disconnectedCallback(); }

    async act(message, operation) {
        if (this.busy) return;
        const scope = this.scope;
        this.busy = true;
        this.message = '';
        try {
            await operation();
            if (this.scope === scope) this.message = message;
        } catch (e) {
            if (this.scope === scope) this.message = e.message === 'stale' ? this.l.stale : this.l.roundFailed;
        } finally {
            if (this.scope === scope) this.busy = false;
        }
    }

    requestRound(event) {
        event.preventDefault();
        const instruction = new FormData(event.currentTarget).get('instruction').trim();
        if (!instruction) { this.message = this.l.needInstruction; return; }
        const original = this.submission, previous = this.row.roundId || '', seenComment = this.row.review.comment;
        const ref = doc(collection(original,'revisions'),crypto.randomUUID());
        return this.act(this.l.returned, () => runTransaction(db,async tx => {
            const row = (await tx.get(original)).data();
            if (!row?.review || (row.roundId || '') !== previous || row.review.comment !== seenComment) throw Error('stale');
            if (previous && !(await tx.get(doc(collection(original,'revisions'),previous))).data()?.review) throw Error('stale');
            const number = (row.roundCount || 0) + 1;
            tx.set(ref,{number,instruction,requestedAt:serverTimestamp()});
            tx.update(original,{roundId:ref.id,roundCount:number,roundState:'requested'});
        }));
    }

    sendAnswer(event, submit) {
        event.preventDefault();
        const data = new FormData(event.currentTarget.closest('form'));
        const changes = data.get('changes').trim(), defence = data.get('defence').trim();
        if (submit && (!changes || !defence)) { this.message = this.l.finishRevision; return; }
        const original = this.submission, draft = this.draftRef;
        const round = doc(collection(original,'revisions'),this.row.roundId);
        const version = this.draft.version, scope = this.scope;
        return this.act(submit ? this.l.revisionSent : this.l.saved, async () => {
            await runTransaction(db,async tx => {
                const [previous, latest] = await Promise.all([tx.get(draft),tx.get(round)]);
                if ((previous.data()?.version || 0) !== version || !latest.exists() || latest.data().answer) throw Error('stale');
                if (submit) {
                    tx.update(round,{answer:{changes,defence,submittedAt:serverTimestamp()}});
                    tx.update(original,{roundState:'submitted'});
                    if (previous.exists()) tx.delete(draft);
                } else tx.set(draft,{changes,defence,version:version+1});
            });
            if (!submit && this.scope === scope) this.draft = {changes,defence,version:version+1};
        });
    }

    assess(event, round) {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const comment = data.get('comment').trim();
        if (!comment) { this.message = this.l.needComment; return; }
        const scores = Object.fromEntries(criteria.map(key => [key,Number(data.get(key))]));
        const original = this.submission;
        const ref = doc(collection(original,'revisions'),round.id);
        return this.act(this.l.reviewSaved,() => runTransaction(db,async tx => {
            const latest = (await tx.get(ref)).data();
            if (!latest?.answer || latest.review) throw Error('stale');
            tx.update(ref,{review:{...scores,comment,reviewedAt:serverTimestamp()}});
            tx.update(original,{roundState:'assessed'});
        }));
    }

    answerForm(previous) {
        const l = this.l;
        if (!this.draft) return html`<p>${l.waiting}</p>`;
        const original = [this.row.evidence,this.row.reason,this.row.defence].join('\n\n');
        return html`<form class="space-y-3" @submit=${e => this.sendAnswer(e,true)}>
            <label class="block">${l.revisedText}<textarea class=${input} name="defence" required maxlength="4000" rows="6"
                .value=${this.draft.defence ?? previous?.answer?.defence ?? (original.length <= 4000 ? original : '')}></textarea></label>
            <label class="block">${l.changes}<textarea class=${input} name="changes" required maxlength="1600" rows="2" .value=${this.draft.changes ?? ''}></textarea></label>
            <p class="text-sm">${l.draftPrivacy}</p>
            <div class="flex flex-wrap gap-2"><button type="button" class=${button} ?disabled=${this.busy} @click=${e=>this.sendAnswer(e,false)}>${l.draft}</button>
            <button class=${button} ?disabled=${this.busy}>${l.sendRevision}</button></div></form>`;
    }

    reviewForm(round) {
        const l = this.l;
        return html`<form class="space-y-3" @submit=${e=>this.assess(e,round)}>
            ${criteria.map((key,i)=>html`<label class="block">${l.rubric[i]}<select class=${input} required name=${key}>
                <option value="">${l.score}</option>${l.levels.map((label,n)=>html`<option value=${n}>${label}</option>`)}</select></label>`)}
            <label class="block">${l.comment}<textarea name="comment" class=${input} required maxlength="2000"></textarea></label>
            <button class=${button} ?disabled=${this.busy}>${l.assessRevision}</button></form>`;
    }

    comparedReview(review,previous) {
        const l = this.l;
        return html`<table class="w-full text-left text-sm">
            <caption class="pb-2 text-left font-semibold">${l.reviewComparison}</caption>
            <thead><tr><th scope="col" class="p-1">${l.criterion}</th><th scope="col" class="p-1">${l.before}</th>
                <th scope="col" class="p-1">${l.after}</th></tr></thead>
            <tbody>${criteria.map((key,i)=>html`<tr class="border-t border-slate-200">
                <th scope="row" class="p-1">${l.rubric[i]}</th><td class="p-1">${l.levels[previous[key]]}</td>
                <td class="p-1">${l.levels[review[key]]}</td></tr>`)}</tbody>
            </table><p class="whitespace-pre-wrap">${review.comment}</p>`;
    }

    roundPanel(round,previous,current) {
        const l = this.l;
        return html`<article class="space-y-3 rounded-xl border border-slate-200 p-4">
            <h4 class="font-bold">${l.round} ${round.number} · ${round.review ? l.reviewed : round.answer ? l.pending : l.awaitRevision}</h4>
            <p class="whitespace-pre-wrap"><strong>${l.instruction}</strong><br>${round.instruction}</p>
            ${round.answer ? html`<p class="whitespace-pre-wrap"><strong>${l.revisedText}</strong><br>${round.answer.defence}</p>
                <p class="whitespace-pre-wrap"><strong>${l.changes}</strong><br>${round.answer.changes}</p>` : nothing}
            ${round.review ? html`<h5 class="font-semibold">${l.review}</h5>${this.comparedReview(round.review,previous?.review ?? this.row.review)}`
                : !current ? nothing : this.teacher ? (round.answer ? this.reviewForm(round) : nothing) : (round.answer ? nothing : this.answerForm(previous))}
        </article>`;
    }

    render() {
        const l = this.l, latest = this.rounds?.at(-1);
        const synced = !this.row.roundId || latest?.id === this.row.roundId;
        if (this.failed) return html`<p role="alert">${l.loadError} <button type="button" class=${button}
            @click=${()=>{this.scope=null;this.requestUpdate();}}>${l.retry}</button></p>`;
        const canRequest = this.teacher && synced && (!latest || latest.review);
        return html`<section class="mt-4 space-y-4">
            ${this.row.roundId ? html`<h3 class="font-bold">${l.roundHistory}</h3>` : nothing}
            ${this.rounds.map((r,i)=>this.roundPanel(r,this.rounds[i-1],r.id === this.row.roundId))}
            ${!synced ? html`<p>${l.waiting}</p>` : nothing}
            ${canRequest ? html`<form class="space-y-2" @submit=${this.requestRound}>
                <label class="block">${l.instruction}<textarea class=${input} name="instruction" required maxlength="2000"
                    .value=${latest?.review?.comment ?? this.row.review.comment}></textarea></label>
                <button class=${button} ?disabled=${this.busy}>${l.requestRevision}</button></form>` : nothing}
            <p role="status">${this.message}</p></section>`;
    }
}
customElements.define('project-revisions',ProjectRevisions);
