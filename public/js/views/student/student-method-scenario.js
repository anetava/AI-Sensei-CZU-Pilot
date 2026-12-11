import {submissionReceipt,submitMethodWork} from '../../pedagogy/method-handin.js';
import {LitElement, html, nothing} from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import {doc, getDoc, runTransaction} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import {onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import {auth, db} from '../../firebase-init.js';
import {approvedScenario} from '../../pedagogy/method-engine.mjs';
import {methodText as label} from '../../pedagogy/method-ui.js';
import {Localized} from '../../utils/localization-mixin.js';

class StudentMethodScenario extends Localized(LitElement) {
  static properties = {scenario:{type:Object}, lessonId:{type:String}, actor:{state:true}, busy:{state:true}, loading:{state:true}, loadError:{state:true}, saved:{state:true}, messages:{state:true}, submitted:{state:true}, sending:{state:true}, handinError:{state:true}};
  createRenderRoot() { return this; }

  connectedCallback() {
    super.connectedCallback();
    this.stop = onAuthStateChanged(auth, user => { this.actor = user?.uid || ''; });
  }
  disconnectedCallback() { this.stop?.(); this.scope = null; super.disconnectedCallback(); }

  willUpdate(changed) {
    if (changed.has('actor') || changed.has('lessonId') || changed.has('scenario')) {
      const current = this.scope;
      if (!current || current.actor !== this.actor || current.lessonId !== this.lessonId || current.revision !== this.scenario?.revision) this.load();
    }
  }

  ref(scope, stepId) {
    return doc(db,'students',scope.actor,'progress',scope.lessonId,'methodWork',scope.revision,'steps',stepId);
  }
  async load() {
    const scope = {actor:this.actor, lessonId:this.lessonId, revision:this.scenario?.revision,teacher:this.scenario?.approvedBy};
    this.scope = scope;
    this.saved = {};
    this.busy = {};
    this.messages = {};
    this.submitted=false; this.sending=false; this.handinError='';
    this.loadError = false;
    this.loading = false;
    if (!scope.actor || !scope.lessonId || !approvedScenario(this.scenario)) return;
    this.loading = true;
    try {
      const [receipt,rows] = await Promise.all([submissionReceipt(scope),Promise.all(this.scenario.steps.map(async step => {
        const snap = await getDoc(this.ref(scope,step.id));
        return [step.id, snap.exists() ? snap.data() : null];
      }))]);
      if (this.scope === scope) {this.saved = Object.fromEntries(rows);this.submitted=receipt.exists();}
    } catch { if (this.scope === scope) this.loadError = true; }
    finally { if (this.scope === scope) this.loading = false; }
  }

  async save(event, id) {
    event.preventDefault();
    const scope = this.scope;
    if (auth.currentUser?.uid !== scope?.actor || !scope.actor || this.busy[id]) return;
    const form = new FormData(event.currentTarget);
    const text = form.get('response').trim();
    const record = {text};
    if (id === 'p1' && this.scenario.pathway) {
      record.choice = form.get('choice');
      if (!this.scenario.pathway.options.some(option => option.id === record.choice)) return;
    }
    if (!text || text.length > 3000) return;
    const baseline = this.saved[id];
    this.busy = {...this.busy,[id]:true};
    try {
      const ref = this.ref(scope,id);
      await runTransaction(db, async tx => {
        const [snapshot, lesson] = await Promise.all([tx.get(ref),tx.get(doc(db,'lessons',scope.lessonId))]);
        if (!lesson.exists() || !lesson.data().isPublished || lesson.data().methodScenario?.revision !== scope.revision) throw Error('unavailable');
        if (auth.currentUser?.uid !== scope.actor) throw Error('unavailable');
        if (snapshot.data()?.text !== baseline?.text || snapshot.data()?.choice !== baseline?.choice) throw Error('conflict');
        tx.set(ref,record);
      });
      if (this.scope !== scope || auth.currentUser?.uid !== scope.actor) return;
      this.saved = {...this.saved,[id]:record};
      this.messages = {...this.messages,[id]:'noteSaved'};
    } catch (e) {
      if (this.scope === scope) this.messages = {...this.messages,[id]:e.message === 'conflict' ? 'workConflict' : 'error'};
    } finally { if (this.scope === scope) this.busy = {...this.busy,[id]:false}; }
  }
  async handIn(){
    if (this.sending || this.submitted || !this.scope || Object.values(this.busy || {}).some(Boolean)) return;
    const scope=this.scope,preview=this.saved;
    if (!['p1','p2','p3'].every(id=>preview?.[id]?.text)) return;
    this.sending=true;this.handinError='';
    try{
      await submitMethodWork(scope,preview);
      if(this.scope===scope && auth.currentUser?.uid===scope.actor) this.submitted=true;
    } catch(e){if(this.scope===scope) this.handinError=e.message==='changed'?'handinChanged':'error';}
    finally{if(this.scope===scope) this.sending=false;}
  }
  render() {
    const s = this.scenario;
    if (!approvedScenario(s)) return nothing;
    const selected = s.pathway?.options.find(option => option.id === this.saved?.p1?.choice);
    return html`<section class="space-y-5">
      <header class="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
        <h2 class="text-2xl font-bold text-slate-900">${s.topic}</h2>
        <h3 class="font-semibold text-slate-700">${label('visible')}</h3>
        <ul class="list-disc pl-5 text-slate-700">${s.objectives.map(goal => html`<li>${goal}</li>`)}</ul>
        <p class="text-slate-600">${s.support}</p>
      </header>
      ${this.loadError ? html`<p role="alert">${label('loadError')} <button class="font-semibold text-indigo-700" @click=${() => this.load()}>${label('retry')}</button></p>` : nothing}
      ${this.loading ? html`<p role="status">${label('loading')}</p>` : nothing}
      ${!this.loading && !this.loadError && this.actor ? html`<p class="text-sm font-semibold text-indigo-700">${label('savedCount')} · ${Object.values(this.saved || {}).filter(Boolean).length} / ${s.steps.length}</p>` : nothing}
      ${s.steps.map((step,i) => html`<article class="rounded-xl border border-slate-200 bg-white p-5 space-y-2">
        <p class="text-sm font-semibold text-indigo-700">${label('step')} ${i+1} · ${step.minutes} ${label('minutes')}</p>
        <h3 class="text-xl font-bold text-slate-900">${step.title}</h3>
        <p>${step.action}</p><p class="text-slate-600">${step.evidence}</p>
        ${s.pathway && i === 1 ? html`<p class="rounded-lg bg-indigo-50 p-3 text-indigo-900">${selected ? selected.instruction : label('choiceNeeded')}</p>` : nothing}
        ${this.actor && !this.loadError && !this.loading && !(s.pathway && i === 1 && !selected) ? html`<form @submit=${event => this.save(event,step.id)} class="space-y-2 pt-2">
          ${s.pathway && i === 0 ? html`<fieldset><legend class="font-semibold">${s.pathway.question}</legend>
            ${s.pathway.options.map(option => html`<label class="inline-flex items-center gap-2 p-2"><input type="radio" name="choice" value=${option.id} required ?disabled=${this.busy?.[step.id]} .checked=${selected?.id === option.id}>${option.label}</label>`)}
          </fieldset>` : nothing}
          <label class="block text-sm font-semibold text-slate-700">${label('notes')}<textarea required maxlength="3000" rows="3" name="response" ?disabled=${this.busy?.[step.id]} .value=${this.saved?.[step.id]?.text || ''} class="mt-1 w-full rounded-lg border border-slate-300 p-2" @input=${() => {this.messages={...this.messages,[step.id]:''};}}></textarea></label>
          <button ?disabled=${this.busy?.[step.id]} class="rounded-lg bg-indigo-600 px-4 py-2 font-semibold text-white disabled:opacity-50">${label('save')}</button>
          <span role="status">${this.messages?.[step.id] ? label(this.messages[step.id]) : ''}</span>
          ${this.messages?.[step.id] === 'workConflict' ? html`<button type="button" class="text-indigo-700" @click=${() => this.load()}>${label('reload')}</button>` : nothing}
        </form>` : nothing}
      </article>`)}
      ${this.submitted ? html`<p role="status" class="rounded-lg bg-indigo-50 p-4 font-semibold text-indigo-900">${label('handinDone')}</p>`
       :this.saved?.p1?.text && this.saved?.p2?.text && this.saved?.p3?.text ? html`<details class="rounded-xl border border-slate-200 bg-white p-5">
         <summary class="cursor-pointer font-bold text-slate-900">${label('handinPreview')}</summary>
         <p class="my-3">${label('handinInfo')}</p>
         ${s.steps.map(step=>html`<div class="my-2"><h4 class="font-semibold">${step.title}</h4><p class="whitespace-pre-wrap">${this.saved[step.id].text}</p>
           ${step.id==='p1' && selected ? html`<p>${selected.label}</p>`:nothing}</div>`)}
         <button type="button" class="mt-3 rounded-lg bg-indigo-600 px-4 py-2 font-semibold text-white" ?disabled=${this.sending || Object.values(this.busy || {}).some(Boolean)} @click=${this.handIn}>${label('submit')}</button>
         ${this.handinError?html`<p role="alert">${label(this.handinError)}</p><button class="text-indigo-700" @click=${()=>this.load()}>${label('reload')}</button>`:nothing}
       </details>`:nothing}
    </section>`;
  }
}
customElements.define('student-method-scenario', StudentMethodScenario);
