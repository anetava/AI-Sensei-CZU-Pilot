import {LitElement,html,nothing} from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import {onSnapshot,query,orderBy} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import {Localized} from '../../../utils/localization-mixin.js';
import {auth} from '../../../firebase-init.js';
import {methodSubmissions} from '../../../pedagogy/method-handin.js';
import {methodText as label} from '../../../pedagogy/method-ui.js';

class MethodSubmissions extends Localized(LitElement) {
  static properties={lessonId:{},scenario:{type:Object},rows:{state:true},error:{state:true},open:{state:true}};
  createRenderRoot(){return this;}
  disconnectedCallback(){this.close();super.disconnectedCallback();}
  willUpdate(changed){
    if (changed.has('lessonId') || (changed.has('scenario') && changed.get('scenario')?.revision!==this.scenario?.revision)) this.close();
  }
  close(){this.stop?.();this.stop=null;this.scope=null;this.open=false;this.error=false;this.rows=null;}
  show(){
    this.close();
    const scope={lesson:this.lessonId,teacher:this.scenario?.approvedBy,revision:this.scenario?.revision};
    if(!scope.lesson || !scope.revision || auth.currentUser?.uid!==scope.teacher) return;
    this.scope=scope;this.open=true;
    this.stop=onSnapshot(query(methodSubmissions(scope.lesson,scope.teacher,scope.revision),orderBy('submittedAt','desc')),snapshot=>{
      if(this.scope===scope && auth.currentUser?.uid===scope.teacher) this.rows=snapshot.docs.map(row=>({id:row.id,...row.data()}));
    },()=>{if(this.scope===scope){this.error=true;this.rows=null;}});
  }
  render(){
    return html`<section class="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
      <h3 class="font-bold text-slate-900">${label('handins')}</h3>
      <button type="button" class="font-semibold text-indigo-700" aria-expanded=${String(Boolean(this.open))} @click=${()=>this.open?this.close():this.show()}>
        ${label(this.open?'closeHandins':'showHandins')}
      </button>
      ${this.open ? html`<p role="status">${this.error?label('handinLoadError'):this.rows?label('handinCount')+' · '+this.rows.length:label('loading')}</p>
        ${(this.rows || []).map(row=>html`<details class="rounded-lg border border-slate-200 p-3">
          <summary class="cursor-pointer font-semibold">${row.studentName || row.id}</summary>
          ${this.scenario.steps.map(step=>html`<div class="my-3"><h4 class="font-semibold">${step.title}</h4>
            <p class="whitespace-pre-wrap">${row.steps?.[step.id]?.text}</p>
            ${step.id==='p1' && row.steps?.p1?.choice ? html`<p class="text-sm text-slate-600">${this.scenario.pathway?.options.find(o=>o.id===row.steps.p1.choice)?.label}</p>`:nothing}</div>`)}
        </details>`)}`:nothing}
    </section>`;
  }
}
customElements.define('method-submissions',MethodSubmissions);
