import {LitElement, html, nothing} from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import {httpsCallable} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-functions.js';
import {auth, functions} from '../../firebase-init.js';
import '../../components/module-guide.js';
import { leadershipJourneys, professionalJourneys } from '../../shared/journeys/professional.mjs';

const newCriterion = () => ({id:crypto.randomUUID(),title:'',criterion:'',evidence:''});
const newDraft = () => ({id:crypto.randomUUID(),title:'',audience:'educator',programme:'',source:'',sourceUrl:'',criteria:[newCriterion()],version:0,status:'draft'});
const order = (a,b) => a.title.localeCompare(b.title,'cs');

class UniversityFrameworks extends LitElement {
  static properties = {
    school:{attribute:false}, uid:{attribute:false}, manage:{type:Boolean}, guided:{type:Boolean},
    _rows:{state:true},_selected:{state:true},_doc:{state:true},_busy:{state:true},
    _dirty:{state:true},_notice:{state:true},_error:{state:true},_loaded:{state:true},
  };
  createRenderRoot() {return this;}
  constructor() {
    super();
    this._epoch=0;
    this._clear();
  }
  _clear() {
    this._epoch++;
    this._rows=[]; this._doc=null; this._selected=''; this._busy=false;
    this._dirty=false; this._error=''; this._notice=''; this._loaded=false;
  }
  willUpdate(changed) {
    if (['school','uid','manage'].some(key=>changed.has(key))) {
      this._clear();
      if (this._authorized()) this._read();
    }
  }
  disconnectedCallback() {this._clear();super.disconnectedCallback();}
  _authorized() {
    return this.school?.id && this.uid && this.uid===auth.currentUser?.uid &&
      (this.manage ? this.school.role==='admin' : ['teacher','admin'].includes(this.school.role));
  }
  async _call(payload) {
    if (!this._authorized()) throw Error('Ověřte přihlášení a členství ve škole.');
    const result=await httpsCallable(functions,'universityFramework')({...payload,institutionId:this.school.id});
    return result.data;
  }
  _current(epoch) {return this.isConnected && this._epoch===epoch && this._authorized();}
  async _read() {
    const epoch=++this._epoch;
    this._busy=true; this._error='';
    try {
      const {frameworks}=await this._call(this.manage?{action:'listDrafts'}:{action:'listApproved',audience:'educator'});
      if (!this._current(epoch)) return;
      this._rows=frameworks.sort(order);
      this._loaded=true;
      if (!this._dirty) this._choose(this._rows.find(row=>row.id===this._doc?.id) || this._rows[0]);
    } catch (error) {if (this._current(epoch)) this._error=error.message || 'Načtení rámců se nezdařilo.';}
    finally {if (this._current(epoch)) this._busy=false;}
  }
  _choose(record) {
    this._doc=record ? structuredClone(record) : null;
    this._selected=this._doc?.criteria[0]?.id || '';
    this._dirty=false; this._notice=''; this._error='';
  }
  _change(update) {this._doc={...this._doc,...update};this._dirty=true;this._notice='';}
  _itemChange(id,field,value) {
    this._change({criteria:this._doc.criteria.map(item=>item.id===id?{...item,[field]:value}:item)});
  }
  async _store(action) {
    if (this._busy || !this._doc) return;
    const epoch=++this._epoch;
    const doc=this._doc;
    this._busy=true;this._error='';this._notice='';
    try {
      const {framework}=await this._call({action,id:doc.id,version:doc.version,...(action==='saveDraft'?{framework:doc}:{})});
      if (!this._current(epoch)) return;
      this._rows=[...this._rows.filter(row=>row.id!==framework.id),framework].sort(order);
      this._choose(framework);
      this._notice=action==='approve'?'Schválená verze je dostupná pedagogům této instituce.':'Koncept rámce je uložený.';
    } catch (error) {if (this._current(epoch)) this._error=error.message || 'Uložení se nezdařilo.';}
    finally {if (this._current(epoch)) this._busy=false;}
  }
  _field(label, value, update, limit, multiline=false) {
    return html`<label>${label}${multiline ? html`<textarea rows="4" maxlength=${limit} .value=${value} @input=${e=>update(e.target.value)}></textarea>` :
      html`<input maxlength=${limit} .value=${value} @input=${e=>update(e.target.value)}>`}</label>`;
  }
  _editor() {
    const doc=this._doc;
    return html`<form class="growth-form" @submit=${e=>{e.preventDefault();this._store('saveDraft');}}>
      <fieldset ?disabled=${this._busy} class="growth-form">
        <legend>${doc.status==='approved'&&!this._dirty?'Schválené znění':'Koncept pro vedení instituce'}</legend>
        ${this._field('Název rámce',doc.title,v=>this._change({title:v}),180)}
        <label>Pro koho rámec platí<select .value=${doc.audience || ''} @change=${e=>this._change({audience:e.target.value})}>
          <option value="">Vyberte cílovou skupinu</option><option value="educator">Profesní rozvoj vysokoškolských vyučujících</option>
          <option value="learner">Výsledky učení studujících</option></select></label>
        ${this._field('Program nebo oblast působnosti',doc.programme,v=>this._change({programme:v}),200)}
        ${this._field('Zdroj a rozhodnutí o přijetí',doc.source,v=>this._change({source:v}),500,true)}
        ${this._field('Odkaz na zdroj (volitelný)',doc.sourceUrl,v=>this._change({sourceUrl:v}),700)}
        ${doc.criteria.map((item,index)=>html`<fieldset class="growth-form"><legend>Kompetence ${index+1}</legend>
          ${this._field('Název kompetence',item.title,v=>this._itemChange(item.id,'title',v),180)}
          ${this._field('Pozorovatelné kritérium',item.criterion,v=>this._itemChange(item.id,'criterion',v),1400,true)}
          ${this._field('Vhodný doklad výkonu',item.evidence,v=>this._itemChange(item.id,'evidence',v),1400,true)}
          <button type="button" class="growth-secondary" @click=${()=>this._change({criteria:doc.criteria.filter(row=>row.id!==item.id)})}>Odebrat položku z konceptu</button>
        </fieldset>`)}
        <div class="growth-actions"><button type="button" class="growth-secondary" ?disabled=${doc.criteria.length>=32} @click=${()=>this._change({criteria:[...doc.criteria,newCriterion()]})}>Přidat kompetenci</button>
          <button class="growth-primary" ?disabled=${!this._dirty}>Uložit koncept</button>
          ${doc.version>0&&doc.status==='draft'?html`<button class="growth-primary" type="button" ?disabled=${this._dirty} @click=${()=>this._store('approve')}>Schválit uloženou verzi pro pedagogy</button>`:nothing}</div>
      </fieldset></form>`;
  }
  _reader() {
    const doc=this._doc;
    const criterion=doc.criteria.find(item=>item.id===this._selected) || doc.criteria[0];
    if (!criterion) return nothing;
    return html`<h3>${doc.title}</h3><p>${doc.programme} · schválená verze ${doc.version}</p><p>${doc.source}</p>
      ${doc.sourceUrl?html`<a href=${doc.sourceUrl} target="_blank" rel="noopener noreferrer">Dokument instituce</a>`:nothing}
      <label>Schválená kompetence<select .value=${criterion.id} @change=${e=>{this._selected=e.target.value;}}>${doc.criteria.map(row=>html`<option value=${row.id}>${row.title}</option>`)}</select></label>
      <p><strong>Pozorovatelné kritérium</strong><br>${criterion.criterion}</p>
      <p><strong>Vhodný doklad výkonu</strong><br>${criterion.evidence}</p>
      <button class="growth-primary" @click=${()=>this.dispatchEvent(new CustomEvent('growth-academic-evidence',{bubbles:true,composed:true,detail:{
        title:criterion.title,fields:{performance:'development',category:'evidence',academicFrameworkId:doc.id,academicInstitutionId:this.school.id,
          academicFrameworkTitle:doc.title,academicFrameworkVersion:String(doc.version),academicCriterionId:criterion.id,academicCriterionTitle:criterion.title,
          academicCriterionText:criterion.criterion,academicSource:doc.source,academicSourceUrl:doc.sourceUrl,academicEvidenceDescription:criterion.evidence}
      }}))}>Připravit vlastní doklad k této kompetenci</button>`;
  }
  render() {
    if (!this._authorized()) return nothing;
    const guide = this.manage ? leadershipJourneys.frameworks : professionalJourneys.academicSkills;
    const step = this.manage ? (this._doc?.status==='approved' && !this._dirty ? 'published' : this._doc?.version && !this._dirty ? 'approve' : 'draft') : this._doc ? 'capture' : 'choose';
    return html`${this.manage || this.guided ? html`<ante-module-guide .guide=${guide} .step=${step} audience="teacher"></ante-module-guide>`:nothing}
      <section class="growth-section" aria-label="Institucionální rámce"><h2>${this.manage?'Schvalování kompetenčních rámců':'Schválené rámce pro vysokoškolské vyučující'}</h2>
      ${this._busy?html`<p role="status">Načítání nebo ukládání rámce…</p>`:nothing}
      ${this._error?html`<p class="growth-error" role="alert">${this._error}</p>`:nothing}
      ${this._notice?html`<p role="status">${this._notice}</p>`:nothing}
      ${this._rows.length?html`<label>Rámec instituce<select ?disabled=${this._busy||this._dirty} .value=${this._doc?.id||''} @change=${e=>this._choose(this._rows.find(row=>row.id===e.target.value))}>
        ${!this._rows.some(row=>row.id===this._doc?.id)?html`<option value=${this._doc?.id||''}>Nový koncept</option>`:nothing}
        ${this._rows.map(row=>html`<option value=${row.id}>${row.title}${this.manage&&row.status==='draft'?' · koncept':''}</option>`)}</select></label>`:nothing}
      ${this._loaded&&!this._rows.length&&!this._doc?html`<p>${this.manage?'Vedení zatím nepřipravilo žádný rámec.':'Instituce zatím nezveřejnila schválený kompetenční rámec.'}</p>`:nothing}
      ${this._doc?(this.manage?this._editor():this._reader()):nothing}
      <div class="growth-actions">${this.manage?html`<button type="button" class="growth-secondary" ?disabled=${this._busy||this._dirty} @click=${()=>{this._choose(newDraft());this._dirty=true;}}>Nový rámec</button>`:nothing}
        ${this._dirty?html`<button type="button" class="growth-secondary" ?disabled=${this._busy} @click=${()=>{this._dirty=false;this._read();}}>Zahodit rozepsané změny a načíst uložené znění</button>`:
          html`<button type="button" class="growth-secondary" ?disabled=${this._busy} @click=${this._read}>Obnovit seznam rámců</button>`}</div>
    </section>`;
  }
}
customElements.define('university-frameworks',UniversityFrameworks);
