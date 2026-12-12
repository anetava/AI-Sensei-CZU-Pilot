import { LitElement, html, nothing } from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import { auditStageOptions, auditPolicyOptions, needsInitial } from './audit-model.mjs';
import { createCaseSet, alignTeacherKey, caseKinds, teacherFields, limits, resizeSet, reducesSet, caseVariant, publicationProblems, sourceURL, localPicture } from './author-model.mjs';
import { downloadCaseSet } from './export.mjs';
import { readCaseSource } from './source-reader.mjs';
import { teacherCaseGuide } from '../shared/journeys/cases.mjs';
import '../components/module-guide.js';
import '../xr/workplace.js';

const safeLines = value => String(value ?? '').split(/\r?\n/);
const joinLines = value => Array.isArray(value)?value.join('\n'):String(value ?? '');
const replaceAt = (array,index,value) => array.map((old,i)=>i===index?value:old);
const limitIndex = (index,size) => Math.max(0,Math.min(index,size-1));
const keyNames=Object.keys(teacherFields);
function single(label, value, update, max=220) {
  return html`<label>${label}<input type="text" maxlength=${max} .value=${String(value ?? '')} @input=${e=>update(e.target.value)}></label>`;
}
function multi(label,value,update,{rows=5,max=12000,compact=false}={}) {
  return html`<label class=${compact?'case-author-short':'case-author-long'}>${label}<textarea rows=${rows} maxlength=${max}
    .value=${String(value ?? '')} @input=${e=>update(e.target.value)}></textarea></label>`;
}
function choices(label, value, options, update) {
  return html`<label>${label}<select aria-label=${label} @change=${e=>update(e.target.value)}>
    ${options.map(([id,text])=>html`<option value=${id} ?selected=${id===value}>${text}</option>`)}</select></label>`;
}
function check(label, checked, action) {
  return html`<label><input type="checkbox" .checked=${Boolean(checked)} @change=${e=>action(e.target.checked)}>${label}</label>`;
}
function action(label,fn,primary=false,disabled=false) {
  return html`<button type="button" class=${primary?'growth-primary':'growth-secondary'} ?disabled=${disabled} @click=${fn}>${label}</button>`;
}
const formFields=[
  ['Předmět','subject',220],['Téma','topic',600],['Pro koho je sada určena','audience',400],['Náročnost','difficulty',120],
];
export class CaseSetAuthor extends LitElement {
  static properties={
    set:{attribute:false},key:{attribute:false},recordId:{type:String},privateKeys:{type:Boolean},cloud:{type:Boolean},busy:{type:Boolean},
    university:{type:Boolean},destination:{type:String},destinationPicker:{attribute:false},courseSettings:{attribute:false},
    _card:{state:true},_case:{state:true},_view:{state:true},_feedback:{state:true},_issues:{state:true},
    _reviewed:{state:true},_pendingSize:{state:true},_replacePrompt:{state:true},_exporting:{state:true},
    _sourceTitle:{state:true},_excerpt:{state:true},_consent:{state:true},_reading:{state:true},
  };
  constructor() {
    super();
    this.set=createCaseSet();this.key=null;this.privateKeys=false;this.cloud=false;this.busy=false;
    this._card=0;this._case=0;this._view='edit';this._feedback='';this._issues=[];this._reviewed=false;
    this._sourceTitle='';this._excerpt='';this._consent=false;this._scope=0;
  }
  createRenderRoot(){return this;}
  willUpdate(changed) {
    if(!this.privateKeys && (changed.has('key')||changed.has('privateKeys'))){this.key=null;if(this._view==='teacher')this._view='edit';}
    if (changed.has('recordId') || (changed.has('set') && this.set!==this._lastSent && !this.recordId)) {
      this._scope++;this._sourceTitle='';this._excerpt='';this._consent=false;this._reading=false;
      if (changed.has('recordId')) {this._card=0;this._case=0;this._view='edit';}
    }
    if(!this.set?.cards?.length)return;
    const ci=limitIndex(this._card,this.set.cards.length);
    this._card=ci;this._case=limitIndex(this._case,this.set.cards[ci].cases.length);
    if(changed.has('set') && this.set!==this._lastSent) {this._reviewed=false;this._issues=[];this._pendingSize=null;this._replacePrompt=false;}
  }
  disconnectedCallback(){
    this._scope++;this._sourceTitle='';this._excerpt='';this._consent=false;this._reading=false;super.disconnectedCallback();
  }
  _emit(name,set=this.set,key=this.key) {
    this.dispatchEvent(new CustomEvent(name,{detail:{set,key:this.privateKeys?key:null},bubbles:true,composed:true}));
  }
  _change(set,key=this.key) {
    if(this.busy)return;
    this._lastSent=set;this.set=set;this.key=this.privateKeys?key:null;
    this._reviewed=false;this._feedback='';this._issues=[];this._pendingSize=null;this._replacePrompt=false;
    this._emit('case-author-change');
  }
  _field(name,value){this._change({...this.set,[name]:value});}
  _row(){return this.set.cards[this._card].cases[this._case];}
  _replaceCase(row,key=this.key) {
    const card=this.set.cards[this._card];
    const changed={...card,cases:replaceAt(card.cases,this._case,row)};
    this._change({...this.set,cards:replaceAt(this.set.cards,this._card,changed)},key);
  }
  _rowField(name,value){
    const row={...this._row(),[name]:value};
    if(name==='media')delete row.image;
    if(name!=='reviewed')row.reviewed=false;
    if(name==='xr' || name==='story')row.expertReviewed=false;
    this._replaceCase(row);
  }
  _answerField(name,value) {
    if(!this.privateKeys || !keyNames.includes(name))return;
    const key=alignTeacherKey(this.set,this.key);
    key.cards[this._card].cases[this._case][name]=value;
    this._replaceCase({...this._row(),reviewed:false},key);
  }
  _select(card,index) {
    this._card=card;this._case=index;this._replacePrompt=false;this._pendingSize=null;this._feedback='';this._issues=[];this._consent=false;
  }
  _shape(form) {
    const sizes=['cards','cases','questions'].map(key=>Number(form.elements.namedItem(key).value));
    if(reducesSet(this.set,...sizes)){this._pendingSize=sizes;return;}
    this._applyShape(sizes);
  }
  _applyShape(sizes) {
    try {
      const updated=resizeSet(this.set,this.privateKeys?alignTeacherKey(this.set,this.key):null,...sizes);
      this._change(updated.set,updated.key);
      this._feedback='Struktura sady byla upravena.';
    } catch(e){this._issues=[e.message];}
  }
  _variant() {
    try{
      const current=this._row();
      const row=caseVariant(this.set,current,this._excerpt.trim().slice(0,3000),(current.variant ?? -1)+1);
      const key=this.privateKeys?alignTeacherKey(this.set,this.key):null;
      if(key)key.cards[this._card].cases[this._case]=Object.fromEntries(keyNames.map(field=>[field,'']));
      this._replaceCase(row,key);this._feedback='Byla vložena metodická šablona. Doplňte konkrétní údaje, zdroj a vlastní odborné posouzení.';
    }catch(e){this._issues=[e.message];}
  }
  _duplicate() {
    const card=this.set.cards[this._card];
    if(card.cases.length>=limits.cases)return;
    const index=this._case+1;
    const cases=card.cases.slice(),copy=structuredClone(this._row());
    copy.title=copy.title?copy.title+' · varianta':'Nová varianta';copy.reviewed=false;copy.expertReviewed=false;cases.splice(index,0,copy);
    const key=this.privateKeys?alignTeacherKey(this.set,this.key):null;
    if(key)key.cards[this._card].cases.splice(index,0,structuredClone(key.cards[this._card].cases[this._case]));
    this._change({...this.set,cards:replaceAt(this.set.cards,this._card,{...card,cases})},key);
    this._case=index;this._feedback='Kopie je připravena k úpravě. Ověřte v ní platnost řešení.';
  }
  _setStages(name,value,on) {
    const prior=this.set[name] || [], next=on?[...new Set([...prior,value])]:prior.filter(id=>id!==value);
    const ordered=auditStageOptions.map(([id])=>id).filter(id=>next.includes(id));
    this._field(name,ordered);
  }
  async _file(file) {
    if(!file || this._reading)return;
    const scope=++this._scope;
    this._reading=true;this._consent=false;this._issues=[];
    try {
      const value=await readCaseSource(file);
      if(!this.isConnected || scope!==this._scope)return;
      if(!value.trim())throw Error('Podklad neobsahuje strojově čitelný text. Vložte vybranou pasáž ručně.');
      this._sourceTitle=file.name;this._excerpt=value;
      this._feedback='Podklad je načtený v tomto okně. Vyberte pasáž pro tuto kazuistiku.';
    }catch(error){if(this.isConnected && scope===this._scope)this._issues=[error.message];}
    finally{if(this.isConnected && scope===this._scope)this._reading=false;}
  }
  _cloudRequest() {
    const excerpt=this._excerpt.trim(),sourceTitle=this._sourceTitle.trim();
    if(!this.cloud || !this._consent || !sourceTitle || !excerpt || excerpt.length>3000 || this.busy)return;
    this._consent=false;
    this.dispatchEvent(new CustomEvent('case-generate',{detail:{cardIndex:this._card,caseIndex:this._case,excerpt,sourceTitle},bubbles:true,composed:true}));
  }
  _publish() {
    if(this.busy)return;
    const issues=publicationProblems(this.set,this.key,this.privateKeys);
    if(!this._reviewed)issues.push('Potvrďte kontrolu celé sady před zveřejněním.');
    if(issues.length){this._feedback='';this._issues=issues;return;}
    const approved=this.set.cards.every(card=>card.cases.every(item=>item.reviewed===true));
    const set=approved?this.set:{...this.set,cards:this.set.cards.map(card=>({...card,cases:card.cases.map(item=>({...item,reviewed:true}))}))};
    this._emit('case-publish',set,this.key);
  }
  async _export(format,audience,cardOnly=false,phase='assignment') {
    if(this._exporting)return;
    this._exporting=true;this._issues=[];this._feedback='';
    try{
      const result=await downloadCaseSet(this.set,audience==='teacher'?this.key:null,{format,audience,privateKeys:this.privateKeys,phase,cardIndex:cardOnly?this._card:undefined});
      if(!this.isConnected)return;
      this._feedback=result.unavailable.length?'Soubor byl stažen. U nedostupné přílohy najdete slovní popis a odkaz.':'Soubor byl připraven ke stažení.';
    }catch(e){if(this.isConnected)this._issues=[e.message || 'Stažení se nezdařilo.'];}
    finally{this._exporting=false;}
  }
  _settings() {
    const set=this.set,activeStages=set.stages || [], policy=set.policy || set.aiPolicy;
    return html`<details class="growth-section"><summary>Nastavení výuky a zkoušení</summary>
      <div class="growth-form case-author-detail">
        <div class="growth-fields">${formFields.map(([label,field,max])=>single(label,set[field],v=>this._field(field,v),max))}</div>
        ${multi('Výstupy učení',set.objectives,v=>this._field('objectives',v),{rows:3,max:3200,compact:true})}
        ${multi('Rozvíjené kompetence',set.competencies,v=>this._field('competencies',v),{rows:3,max:2800,compact:true})}
        ${multi('Povolené zdroje a pravidla jejich ověření',joinLines(set.allowedSources),v=>this._field('allowedSources',v),{rows:3,max:5200,compact:true})}
        <div class="growth-fields">
          ${choices('Typ karet',set.kind,[...caseKinds,...(set.kind && !caseKinds.some(([k])=>k===set.kind)?[[set.kind,set.kind]]:[])],v=>this._field('kind',v))}
          ${choices('Forma zkoušení',set.format,[['written','Písemná'],['oral','Ústní']],v=>this._field('format',v))}
          <label>Čas na kartu v minutách<input type="number" required min="1" max="1440" step="1"
            .value=${String(set.duration??'')} @change=${e=>{if(e.target.reportValidity())this._field('duration',Number(e.target.value));}}></label>
          ${choices('Pravidla práce s AI',policy,auditPolicyOptions,v=>this._change({...this.set,policy:v,...(this.set.aiPolicy?{aiPolicy:v}:{})}))}
        </div>
        <fieldset><legend>Etapy řešení</legend><div class="case-author-checks">${auditStageOptions.map(([id,label])=>
          check(id+' · '+label,activeStages.includes(id),on=>this._setStages('stages',id,on)))}</div></fieldset>
        ${policy==='stages'?html`<fieldset><legend>Etapy s povolenou AI</legend><div class="case-author-checks">${auditStageOptions.filter(([id])=>activeStages.includes(id)).map(([id,label])=>
          check(label,(set.aiStages || []).includes(id),on=>this._setStages('aiStages',id,on)))}</div></fieldset>`:nothing}
        ${check('Zpřístupnit nápovědy žákům',set.hints!==false,on=>this._field('hints',on))}
        ${check('Při porovnávání odpovědí skrýt označení modelů',set.blind,on=>this._field('blind',on))}
      </div></details>`;
  }
  _structure(card,row) {
    return html`<details class="growth-section"><summary>Počet karet, případů a otázek</summary>
      <form class="growth-form case-author-detail" @submit=${e=>{e.preventDefault();this._shape(e.currentTarget);}}>
        <div class="growth-fields">${[['cards','Karet v celé sadě',this.set.cards.length],['cases','Případů na každé kartě',card.cases.length],['questions','Otázek u každého případu',row.questions.length]].map(([name,label,n])=>html`<label>${label}
          <input type="number" required min="1" max=${limits[name]} name=${name} .value=${String(n)}></label>`)}</div>
        <div class="growth-actions"><button type="submit" class="growth-secondary">Použít počty na celou sadu</button></div>
        ${this._pendingSize?html`<section class="growth-note" role="alert"><p>Zkrácení sady odebere přebytečné karty, případy nebo otázky a jejich odpovídající řešení.</p>
          <div class="growth-actions">${action('Ponechat stávající rozsah',()=>{this._pendingSize=null;})}
            ${action('Potvrdit zkrácení',()=>this._applyShape(this._pendingSize))}</div></section>`:nothing}
      </form></details>`;
  }
  _appendExcerpt(row) {
    const story=[row.story,this._excerpt.trim()].filter(Boolean).join('\n\n');
    if(story.length>16000){this._issues=['Zkraťte úryvek tak, aby zadání mělo nejvýše 16 000 znaků.'];return;}
    const source=this._sourceTitle.trim();
    const sources=source?[...new Set([...(row.sources||[]).filter(Boolean),source])]:row.sources || [];
    if(sources.length>12){this._issues=['Případ umožňuje nejvýše 12 zdrojů. Upravte jejich seznam.'];return;}
    this._replaceCase({...row,story,sources,reviewed:false,expertReviewed:false});
  }
  _sources(row) {
    return html`<details class="growth-section"><summary>Podklady a návrh varianty</summary><div class="growth-form case-author-detail">
      <label>Otevřít podklad pro žáky ze zařízení<input type="file" accept=".txt,.md,.pdf,.docx,.pptx" ?disabled=${this._reading} @change=${e=>{const input=e.target;this._file(input.files?.[0]);input.value='';}}></label>
      <p class="growth-meta">Můžete vybrat soubor do 8 MiB nebo vložit odbornou pasáž. Vkládejte pouze materiál, který smíte použít ve výuce.</p>
      ${single('Název a původ podkladu',this._sourceTitle,v=>{this._sourceTitle=v;this._consent=false;})}
      ${multi('Vybraný úryvek odborného podkladu',this._excerpt,v=>{this._excerpt=v;this._consent=false;},{max:12000})}
      <div class="growth-actions">${action('Přidat úryvek do zadání',()=>this._appendExcerpt(row),false,!this._excerpt.trim() || this.busy)}
      ${action('Navrhnout variantu ze šablony',()=>{this._replacePrompt=true;},false,this.busy)}</div>
      ${this._replacePrompt?html`<div class="growth-note"><p>Nová šablona nahradí právě vybranou kazuistiku a vyprázdní její původní klíč. Stávající podobu si můžete ponechat vytvořením kopie.</p>
        <div class="growth-actions">${action('Ponechat kazuistiku',()=>{this._replacePrompt=false;})}${action('Nahradit vybranou kazuistiku',()=>this._variant())}</div></div>`:nothing}
      ${this.cloud?html`<fieldset><legend>Návrh s povolenou školní AI</legend>
        ${check('Souhlasím s odesláním vybraného úryvku a názvu podkladu školnímu poskytovateli AI pro návrh této kazuistiky.',this._consent,on=>{this._consent=on;})}
        ${this._excerpt.trim().length>3000?html`<p class="growth-note">Pro odeslání modelu zkraťte úryvek na 3 000 znaků.</p>`:nothing}
        <div class="growth-actions">${action('Odeslat úryvek a vyžádat návrh',()=>this._cloudRequest(),false,!this._consent || !this._sourceTitle.trim() || !this._excerpt.trim() || this._excerpt.trim().length>3000 || this.busy)}</div>
      </fieldset>`:nothing}
    </div></details>`;
  }
  _editor(card,row) {
    const guides=this.privateKeys?this.key?.cards?.[this._card]?.cases?.[this._case]:null;
    return html`<section class="growth-section growth-form">
      <h3>Zadání kazuistiky</h3>
      ${single('Název karty',card.title,v=>this._change({...this.set,cards:replaceAt(this.set.cards,this._card,{...card,title:v})}))}
      ${single('Název případu',row.title,v=>this._rowField('title',v))}
      ${multi('Případová situace a rozhodovací problém',row.story,v=>this._rowField('story',v),{rows:8,max:16000})}
      <fieldset><legend>Otázky k případu</legend>${row.questions.map((q,i)=>multi('Otázka '+(i+1),q,v=>this._rowField('questions',replaceAt(row.questions,i,v)),{rows:2,max:2200,compact:true}))}</fieldset>
      <label class="case-author-short">Odborné zdroje k případu, každý na samostatný řádek
        <textarea rows="3" maxlength="24011" .value=${joinLines(row.sources)} @input=${e=>{
          const sources=safeLines(e.target.value);
          if(sources.length>12 || sources.some(s=>s.length>2000)){
            e.target.value=joinLines(row.sources);this._issues=['Případ umožňuje až 12 zdrojů, každý do 2 000 znaků.'];return;
          }
          this._rowField('sources',sources);
        }}></textarea></label>
      ${multi('Volitelná nápověda pro žáka',row.hint,v=>this._rowField('hint',v),{rows:3,max:5000,compact:true})}
      ${multi('Nová podmínka po prvotním rozhodnutí',row.change,v=>this._rowField('change',v),{rows:3,max:5000,compact:true})}
      <details><summary>Výroky a odpovědi k posouzení</summary><div class="growth-form case-author-detail">
        ${(row.samples || []).map((s,i)=>html`<fieldset><legend>Podklad ${i+1}</legend>
          ${choices('Původ podkladu '+(i+1),s.kind,[['training','Cvičný výrok připravený vyučujícím'],['source','Převzatý zdokumentovaný podklad']],v=>this._rowField('samples',replaceAt(row.samples,i,{...s,kind:v})))}
          ${multi('Text podkladu '+(i+1),s.text,v=>this._rowField('samples',replaceAt(row.samples,i,{...s,text:v})),{max:6400})}
          ${action('Vyřadit podklad '+(i+1),()=>this._rowField('samples',row.samples.filter((_,idx)=>idx!==i)))}
        </fieldset>`)}
        <div class="growth-actions">${action('Přidat výrok k posouzení',()=>this._rowField('samples',[...(row.samples || []),{kind:'training',text:''}]),false,(row.samples||[]).length>=5)}</div>
      </div></details>
      <details><summary>Fotografie z kabinetu</summary><div class="growth-form case-author-detail">
        <label>Adresa schválené fotografie<input type="text" list="case-available-photos" maxlength="500" .value=${row.media||''}
          @change=${e=>{
            const value=e.target.value.trim();
            if(value && !localPicture(value)){e.target.value=row.media||'';this._issues=['Vyberte fotografii kabinetu nebo zadejte její cestu začínající lomítkem. Webové odkazy patří mezi odborné zdroje k případu.'];return;}
            this._rowField('media',value);
          }}></label>
        <datalist id="case-available-photos"><option value="/case-kitchen-portions.webp">Rozdělení porcí v kuchyni</option><option value="/workshop-joint.jpg">Kontrola spoje v dílně</option></datalist>
        ${single('Slovní popis přílohy',row.mediaAlt,v=>this._rowField('mediaAlt',v),500)}
        ${single('Zdroj a oprávnění k použití',row.mediaCaption,v=>this._rowField('mediaCaption',v),1000)}
      </div></details>
      <details><summary>Prostorové cvičení</summary><div class="growth-form case-author-detail">
        ${check('Připojit interaktivní pracoviště',!!row.xr,on=>this._rowField('xr',on?{environment:'restaurant',first:0,second:0,hotspot:'station',brief:'',hotspotNote:''}:null))}
        ${row.xr?html`<ante-xr-author .config=${row.xr} @ante-xr-config=${e=>this._rowField('xr',e.detail)}></ante-xr-author>
          ${check('Odborník zkontroloval scénář pro použití při této výuce.',row.expertReviewed,on=>this._rowField('expertReviewed',on))}`:nothing}
      </div></details>
      ${this.privateKeys?html`<details class="case-key"><summary>Soukromý klíč pro hodnotitele</summary>
        <div class="growth-form case-author-detail">${Object.entries(teacherFields).map(([id,label])=>multi(label,guides?.[id],v=>this._answerField(id,v),{rows:4,max:15000,compact:true}))}</div>
      </details>`:html`<p class="growth-meta">Klíč k hodnocení můžete uložit v přihlášeném školním prostředí.</p>`}
      ${check('Tuto kazuistiku jsem metodicky zkontroloval/a.',row.reviewed,on=>this._rowField('reviewed',on))}
      <div class="growth-actions">${action('Kopírovat případ jako novou variantu',()=>this._duplicate(),false,card.cases.length>=limits.cases)}</div>
    </section>
    ${this._sources(row)}`;
  }
  _preview(card,teacher) {
    return html`<section class="growth-section growth-form" aria-label=${teacher?'Učitelský náhled':'Žákovský náhled'}>
      <h3>${card.title}</h3>
      ${this.set.allowedSources?html`<p>${this.set.allowedSources}</p>`:nothing}
      ${card.cases.map((row,i)=>html`<article class="growth-record"><h4>${i+1}. ${row.title || 'Nepojmenovaný případ'}</h4>
        <p class="case-preserve">${row.story}</p>
        ${localPicture(row.media)?html`<figure><img src=${row.media} alt=${row.mediaAlt || ''}>
          ${row.mediaCaption?html`<figcaption>${row.mediaCaption}</figcaption>`:nothing}</figure>`:
          sourceURL(row.media)?html`<a href=${row.media} target="_blank" rel="noopener noreferrer">${row.mediaAlt || 'Otevřít přílohu'}</a>`:nothing}
        ${!teacher && needsInitial(this.set,row) && row.samples?.length?html`<p class="growth-note">Podklady pro posouzení odpovědi budou žákovi dostupné po vlastním návrhu.</p>`:(row.samples||[]).map(sample=>html`<p class="case-preserve"><strong>${sample.kind==='source'?'Podklad':'Cvičný výrok'}</strong><br>${sample.text}</p>`)}
        ${row.sources?.length?html`<ul class="case-source-list">${row.sources.filter(Boolean).map(s=>html`<li>${sourceURL(s)?html`<a href=${s} target="_blank" rel="noopener noreferrer">${s}</a>`:s}</li>`)}</ul>`:nothing}
        <ol class="case-question-list">${row.questions.map(q=>html`<li>${q}</li>`)}</ol>
        ${row.hint && this.set.hints!==false?html`<details><summary>Nápověda</summary><p>${row.hint}</p></details>`:nothing}
        ${teacher && this.privateKeys?html`<dl class="case-key-preview">${Object.entries(teacherFields).filter(([id])=>this.key?.cards?.[this._card]?.cases?.[i]?.[id]).map(([id,label])=>html`<dt>${label}</dt><dd>${this.key.cards[this._card].cases[i][id]}</dd>`)}
          ${row.change?html`<dt>Změna podmínek</dt><dd>${row.change}</dd>`:nothing}</dl>`:nothing}
      </article>`)}
    </section>`;
  }
  render() {
    if(!this.set?.cards?.length)return html`<p role="status">Načítání sady…</p>`;
    const ci=limitIndex(this._card,this.set.cards.length),card=this.set.cards[ci],row=card.cases[limitIndex(this._case,card.cases.length)];
    if(!row)return html`<p role="alert">V této kartě chybí zadání.</p>`;
    const guide=teacherCaseGuide({university:this.university,page:'edit',set:this.set,card,item:row,destination:this.destination});
    return html`<style>
      case-set-author{display:block;min-inline-size:0}case-set-author .growth-section{min-width:0}
      case-set-author .case-author-detail{padding-top:1rem}
      case-set-author .case-author-short textarea{min-block-size:5.5rem}
      case-set-author .case-author-long textarea{min-block-size:12rem}
      case-set-author .case-author-checks{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(16rem,100%),1fr));gap:.15rem 1rem}
      case-set-author .case-preserve,case-set-author dd{white-space:pre-wrap}
      case-set-author .case-question-list{list-style:decimal;padding-inline-start:1.75rem;margin:.75rem 0}
      case-set-author .case-source-list{list-style:disc;padding-inline-start:1.5rem;margin:.75rem 0}
      case-set-author .case-question-list li+li{margin-block-start:.4rem}
      case-set-author img{max-inline-size:min(100%,44rem);block-size:auto}
      case-set-author :is(dd,dt){margin:0}case-set-author dt{font-weight:700;margin-block-start:.75rem}
      case-set-author fieldset[disabled]{opacity:.85}
    </style>
    <div class="growth-workspace">
      <ante-module-guide .guide=${guide} .step=${this._view==='edit'&&!this._reviewed?'author':'release'} audience="teacher" compact></ante-module-guide>
      <fieldset class="growth-form" ?disabled=${this.busy} aria-label="Autorství sady">
        <section class="growth-section growth-form">
          ${single('Název sady',this.set.title,v=>this._field('title',v))}
          <div class="growth-fields">
            ${choices('Karta',String(ci),this.set.cards.map((c,i)=>[String(i),(i+1)+' · '+(c.title || 'Bez názvu')]),id=>this._select(Number(id),0))}
            ${this._view==='edit'?choices('Případ na kartě',String(this._case),card.cases.map((r,i)=>[String(i),(i+1)+' · '+(r.title || 'Nový případ')]),id=>this._select(ci,Number(id))):nothing}
          </div>
          <nav class="growth-tabs" aria-label="Pohled na sadu">${[['edit','Editor'],['student','Náhled pro žáka'],...(this.privateKeys?[['teacher','Náhled s klíčem']]:[])].map(([id,label])=>html`<button type="button" aria-pressed=${this._view===id} aria-current=${this._view===id?'page':nothing} @click=${()=>{this._view=id;this._issues=[];}}>${label}</button>`)}</nav>
        </section>
        ${this._view==='edit'?html`${this.courseSettings}${this._settings()}${this._structure(card,row)}${this._editor(card,row)}`:this._preview(card,this._view==='teacher')}
      </fieldset>
      <details class="growth-section"><summary>Stáhnout karty</summary><div class="growth-form case-author-detail">
        ${[['student','Zadání pro žáky'],...(this.privateKeys?[['teacher','Zadání a soukromý klíč pro učitele']]:[])].map(([audience,label])=>html`<fieldset><legend>${label}</legend>
          <div class="growth-actions">${['pdf','docx'].map(f=>action('Celá sada · '+f.toUpperCase(),()=>this._export(f,audience),false,this._exporting))}
            ${['pdf','docx'].map(f=>action('Vybraná karta · '+f.toUpperCase(),()=>this._export(f,audience,true),false,this._exporting))}</div></fieldset>`)}
        ${this.set.cards.some(c=>c.cases.some(r=>needsInitial(this.set,r)&&(r.change || r.samples?.length)))?html`<fieldset><legend>Druhá fáze pro předání po vlastním řešení</legend><div class="growth-actions">
          ${['pdf','docx'].map(f=>action('Doplňující podklady · '+f.toUpperCase(),()=>this._export(f,'student',false,'follow-up'),false,this._exporting))}</div></fieldset>`:nothing}
      </div></details>
      <section class="growth-section growth-form">
        <h3>Předání studentům</h3>
        ${this.destinationPicker}
        ${check('Zkontroloval/a jsem všechny karty a schvaluji jejich znění pro žáky.',this._reviewed,on=>{this._reviewed=on;})}
        <div class="growth-actions">${action('Uložit koncept',()=>this._emit('case-save'),false,this.busy)}
          ${action('Schválit a zveřejnit sadu',()=>this._publish(),true,this.busy)}</div>
        ${this._issues.length?html`<div class="growth-error" role="alert"><strong>Je potřeba doplnit zadání</strong><ul class="case-source-list">${this._issues.slice(0,8).map(reason=>html`<li>${reason}</li>`)}</ul>
          ${this._issues.length>8?html`<p>Zbývající položky: ${this._issues.length-8}.</p>`:nothing}</div>`:nothing}
        ${this._feedback?html`<p role="status" class="growth-note">${this._feedback}</p>`:nothing}
      </section>
    </div>`;
  }
}
if(!customElements.get('case-set-author'))customElements.define('case-set-author',CaseSetAuthor);
