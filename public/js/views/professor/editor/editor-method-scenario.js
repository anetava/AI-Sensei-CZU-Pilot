import './method-submissions.js';
import {LitElement, html, nothing} from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import {doc, runTransaction} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import {auth, db} from '../../../firebase-init.js';
import {Localized} from '../../../utils/localization-mixin.js';
import {translationService} from '../../../utils/translation-service.js';
import {approvedScenario, buildMethodScenario, methodLanguage, methods, supports, validScenario} from '../../../pedagogy/method-engine.mjs';
import {methodText as label} from '../../../pedagogy/method-ui.js';

const fieldClass = 'mt-1 w-full rounded-lg border border-slate-300 bg-white p-2 text-slate-900';
const fieldLabel = 'block text-sm font-semibold text-slate-700';
const primary = 'rounded-lg bg-indigo-600 px-4 py-2 font-semibold text-white disabled:opacity-50';

class EditorMethodScenario extends Localized(LitElement) {
  static properties = {lesson: {type: Object}, draft: {state:true}, busy: {state:true}, message: {state:true}, changedSettings: {state:true}};
  createRenderRoot() { return this; }

  willUpdate(changed) {
    if (changed.has('lesson') && this.lesson?.id !== this.boundLesson) {
      this.boundLesson = this.lesson?.id;
      const saved = this.lesson?.methodScenario;
      this.baseline = saved?.revision || null;
      this.draft = approvedScenario(saved) ? structuredClone(saved) : null;
      this.busy = false;
      this.message = '';
      this.changedSettings = false;
    }
  }

  build(event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    try {
      this.draft = buildMethodScenario({
        topic:data.get('topic'), objectives:data.get('goals'), level:data.get('level'),
        minutes:Number(data.get('minutes')), method:data.get('method'),
        language:this.draft?.language || methodLanguage(this.lesson.language || translationService.currentLanguage)
      });
      this.changedSettings = false;
      this.message = '';
    } catch { this.message = 'invalid'; }
  }

  async approve(event) {
    event.preventDefault();
    if (this.busy || this.changedSettings || !this.draft) return;
    const id = this.lesson.id;
    const actor = auth.currentUser?.uid;
    const form = new FormData(event.currentTarget);
    const scenario = {
      ...this.draft, revision:crypto.randomUUID(), approvedBy:actor,
      support:form.get('support').trim(),
      steps:this.draft.steps.map(step => ({
        id:step.id, title:form.get(step.id+'-title').trim(), action:form.get(step.id+'-action').trim(),
        evidence:form.get(step.id+'-evidence').trim(), minutes:Number(form.get(step.id+'-minutes'))
      }))
    };
    if (this.draft.pathway) {
      scenario.pathway = {question:form.get('route-question').trim(),options:this.draft.pathway.options.map(option => ({
        id:option.id,label:form.get('route-'+option.id).trim(),instruction:form.get('task-'+option.id).trim()
      }))};
    }
    if (!validScenario(scenario) || !actor || !id) { this.message = 'invalid'; return; }
    this.busy = true;
    const baseline = this.baseline;
    try {
      const ref = doc(db, 'lessons', id);
      await runTransaction(db, async tx => {
        const snapshot = await tx.get(ref);
        if (!snapshot.exists() || auth.currentUser?.uid !== actor || snapshot.data().ownerId !== actor) throw Error('unavailable');
        if ((snapshot.data().methodScenario?.revision || null) !== baseline) throw Error('conflict');
        tx.update(ref,{methodScenario:scenario});
      });
      if (this.boundLesson !== id || actor !== auth.currentUser?.uid || !this.isConnected) return;
      this.baseline = scenario.revision;
      this.draft = scenario;
      this.message = 'saved';
      this.dispatchEvent(new CustomEvent('method-approved', {detail:{id,scenario}, bubbles:true}));
    } catch (e) {
      if (this.boundLesson === id) this.message = e.message === 'conflict' ? 'conflict' : 'error';
    } finally { if (this.boundLesson === id) this.busy = false; }
  }

  render() {
    const source = this.lesson || {};
    const initial = approvedScenario(source.methodScenario) ? source.methodScenario : {};
    const inputObjectives = initial.objectives || source.learningObjectives || source.objectives || '';
    const goals = Array.isArray(inputObjectives) ? inputObjectives.filter(x => typeof x === 'string').join('\n') : typeof inputObjectives === 'string' ? inputObjectives : '';
    const lang = methodLanguage(translationService.currentLanguage);
    return html`<section class="max-w-4xl mx-auto p-4 sm:p-8 space-y-6">
      <button type="button" class="font-semibold text-indigo-700" @click=${() => this.dispatchEvent(new Event('back'))}>← ${label('back')}</button>
      <h2 class="text-3xl font-bold text-slate-900">${label('editor')}</h2>
      ${approvedScenario(initial) && source.ownerId===auth.currentUser?.uid
         ? html`<method-submissions .lessonId=${source.id} .scenario=${initial}></method-submissions>` : nothing}
      <form class="space-y-4 rounded-xl border border-slate-200 bg-white p-5" @submit=${this.build}
         @input=${() => { this.changedSettings = Boolean(this.draft); this.message = ''; }}>
        <label class=${fieldLabel}>${label('topic')}<input class=${fieldClass} name="topic" required maxlength="300" .value=${initial.topic || source.topic || source.title || ''}></label>
        <label class=${fieldLabel}>${label('goals')}<textarea class=${fieldClass} name="goals" required rows="2" .value=${goals}></textarea></label>
        <div class="grid gap-3 md:grid-cols-3">
          <label class=${fieldLabel}>${label('method')}<select class=${fieldClass} name="method">${methods.map(m => html`<option value=${m.id} ?selected=${m.id === (initial.method || 'inquiry')}>${m.names[lang]}</option>` )}</select></label>
          <label class=${fieldLabel}>${label('level')}<select class=${fieldClass} name="level">${Object.keys(supports).map(key => html`<option value=${key} ?selected=${key === (initial.level || 'intermediate')}>${label(key)}</option>` )}</select></label>
          <label class=${fieldLabel}>${label('duration')}<input class=${fieldClass} type="number" min="3" max="480" step="1" name="minutes" required .value=${String(initial.minutes || 45)}></label>
        </div>
        <button class=${primary} ?disabled=${this.busy}>${label(this.draft ? 'change' : 'generate')}</button>
      </form>
      ${this.draft ? html`<form class="space-y-5" @submit=${this.approve} @input=${() => { this.message = ''; }}>
        <p class="text-slate-600">${label(this.changedSettings ? 'reviseWarning' : 'review')}</p>
        <label class=${fieldLabel}>${label('support')}<textarea class=${fieldClass} rows="2" name="support" maxlength="1500" required .value=${this.draft.support}></textarea></label>
        ${this.draft.pathway ? html`<fieldset class="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
          <legend class="px-2 font-semibold text-indigo-700">${label('fork')}</legend>
          <input required maxlength="300" aria-label=${label('fork')} class=${fieldClass} name="route-question" .value=${this.draft.pathway.question}>
          ${this.draft.pathway.options.map(option => html`<div class="grid gap-3 md:grid-cols-2">
            <label class=${fieldLabel}>${label('choice')} ${option.id.toUpperCase()}<input required maxlength="150" name=${'route-'+option.id} class=${fieldClass} .value=${option.label}></label>
            <label class=${fieldLabel}>${label('routeTask')} ${option.id.toUpperCase()}<textarea required maxlength="1000" name=${'task-'+option.id} class=${fieldClass} .value=${option.instruction}></textarea></label>
          </div>`)}
        </fieldset>` : nothing}
        ${this.draft.steps.map((step,i) => html`<fieldset class="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
          <legend class="px-2 font-semibold text-indigo-700">${label('step')} ${i+1}</legend>
          <div class="grid gap-3 md:grid-cols-2"><label class=${fieldLabel}>${label('name')}<input required maxlength="150" class=${fieldClass} name=${step.id+'-title'} .value=${step.title}></label>
          <label class=${fieldLabel}>${label('duration')}<input type="number" required min="1" max="480" step="1" class=${fieldClass} name=${step.id+'-minutes'} .value=${String(step.minutes)}></label></div>
          <label class=${fieldLabel}>${label('action')}<textarea required maxlength="1500" class=${fieldClass} name=${step.id+'-action'} .value=${step.action}></textarea></label>
          <label class=${fieldLabel}>${label('evidence')}<input required maxlength="800" class=${fieldClass} name=${step.id+'-evidence'} .value=${step.evidence}></label>
        </fieldset>`)}
        <button class=${primary} ?disabled=${this.busy || this.changedSettings}>${label('approve')}</button>
      </form>` : nothing}
      <p role="status" aria-live="polite" class="font-semibold text-slate-700">${this.message ? label(this.message) : ''}</p>
    </section>`;
  }
}
customElements.define('editor-method-scenario', EditorMethodScenario);
