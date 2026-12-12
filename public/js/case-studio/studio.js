import {LitElement,html,nothing} from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import {httpsCallable} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-functions.js';
import {auth,functions} from '../firebase-init.js';
import {professionalWorkspace} from '../services/professional-growth.js';
import {caseTemplates,caseCompetencies} from './templates.mjs';
import {createCaseSet,blankTeacherKey} from './author-model.mjs';
import {validateAuditDraft} from './audit-model.mjs';
import {careerCatalog} from '../career/domain.mjs';
import {takeAuthoringIntent} from '../shared/teaching-composition.mjs';
import {readTeacherPdf} from '../services/teacher-source-file.js';
import {teacherCaseGuide,learnerCaseGuide,caseSkillsGuide} from '../shared/journeys/cases.mjs';
import '../components/module-guide.js';
import './author.js';
import './audit-workspace.js';

const clone=value=>JSON.parse(JSON.stringify(value));
const uuid=()=>crypto.randomUUID();
const labels={evidence:'Práce s důkazy',argument:'Vlastní argumentace',transfer:'Přenos na změněnou situaci',accuracy:'Odborné řešení'};
const phases={draft:'Rozpracováno',submitted:'K posouzení',accepted:'Přijato',returned:'Vráceno k dopracování'};
const date=n=>new Date(n).toLocaleString('cs-CZ');
let lawSetRequest;
function legalCaseSet(){
  if(!lawSetRequest){
    lawSetRequest=fetch('/js/case-studio/assets/legislativa.students.json',{credentials:'same-origin'}).then(response=>{
      if(!response.ok)throw Error('Cvičnou sadu se nepodařilo načíst.');
      return response.json();
    }).catch(error=>{lawSetRequest=undefined;throw error;});
  }
  return lawSetRequest;
}
const btn=(text,action,main=false,disabled=false)=>html`<button type="button" class=${main?'growth-primary':'growth-secondary'} ?disabled=${disabled} @click=${action}>${text}</button>`;
const academicLengths={faculty:220,department:220,programme:320,courseCode:100,syllabus:9000,outcomes:3500};
const textField=(name,label,value)=>html`<label>${label}${academicLengths[name]>1000?
  html`<textarea name=${name} rows="4" maxlength=${academicLengths[name]} .value=${value||''}></textarea>`:
  html`<input name=${name} maxlength=${academicLengths[name]} .value=${value||''}>`}</label>`;
function downloadJSON(name,data){
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
}

class CaseStudioView extends LitElement {
  static properties={role:{type:String},studentPage:{type:String},university:{type:Boolean},page:{state:true},loading:{state:true},busy:{state:true},error:{state:true},note:{state:true},sets:{state:true},classes:{state:true},group:{state:true},releases:{state:true},work:{state:true},release:{state:true},submissions:{state:true},exam:{state:true},wallet:{state:true},versions:{state:true},doc:{state:true},key:{state:true},privateKeys:{state:true},cloud:{state:true},placementList:{state:true},frameworks:{state:true},roster:{state:true},historyRows:{state:true},selectedTemplate:{state:true},legalExample:{state:true},selectedSkill:{state:true}};
  createRenderRoot(){return this;}
  constructor(){super();this.page='library';this.sets=[];this.classes=[];this.releases=[];this.submissions=[];this.wallet=[];this.versions=[];this.placementList=[];this.frameworks=[];this.roster=[];this.historyRows=[];this.version=0;this.ticket=0;this.dirty=0;this.queue=Promise.resolve();this.loading=true;}
  updated(changed){if(changed.has('role')||changed.has('university')||changed.has('studentPage'))this.initialize();}
  disconnectedCallback(){clearTimeout(this.timer);if(this.dirty)this.flush().catch(()=>{});super.disconnectedCallback();}
  async api(action,fields={}){
    const who=this.owner;
    if(!who||auth.currentUser?.uid!==who)throw Error('Přihlášený účet se změnil.');
    const {data}=await httpsCallable(functions,'caseStudio')({action,school:this.school,group:this.group,...fields});
    if(auth.currentUser?.uid!==who)throw Error('Přihlášený účet se změnil.');return data;
  }
  async run(f){if(this.busy)return;this.busy=true;this.error='';this.note='';try{await f();}catch(e){this.error=e.message||'Požadavek se nezdařil.';}finally{this.busy=false;}}
  async initialize(){
    const n=++this.ticket;const user=auth.currentUser;if(!user)return;
    this.loading=true;this.error='';
    if(this.dirty && this.owner===user.uid && this.activeRole===this.role){
      try{await this.flush();}
      catch(error){
        if(n===this.ticket){
          this.error=error.message||'Změny se před přepnutím nepodařilo uložit.';
          this.note='Rozpracovaná práce zůstává otevřená. Zopakujte uložení.';this.loading=false;
        }
        return;
      }
      if(n!==this.ticket || auth.currentUser?.uid!==user.uid)return;
    }
    if(this.owner!==user.uid || this.activeRole!==this.role){
      this.imports=[];this.privateKeys=false;this.key=null;this.exam=null;this.wallet=[];this.sets=[];this.classes=[];this.releases=[];
    }
    clearTimeout(this.timer);
    this.owner=user.uid;this.activeRole=this.role;this.note='';this.page=this.role==='teacher'?'library':'assigned';this.doc=null;this.work=null;this.release=null;this.dirty=0;
    try{
      const scope=await professionalWorkspace(user.uid).school();if(n!==this.ticket)return;
      this.school=scope?.id||'';this.group='';
      if(this.role==='teacher'){
        this.selectTemplate(this.university?'studie':'legislativa');
        const data=await this.api('library');if(n!==this.ticket)return;
        this.sets=data.sets;this.privateKeys=data.privateKeys;
        this.cloud=false;httpsCallable(functions,'caseDesigner')({action:'availability'}).then(v=>{if(n===this.ticket)this.cloud=v.data?.available===true;}).catch(()=>{});
      }
      if(scope){const {classes}=await this.api('classes');if(n!==this.ticket)return;this.classes=classes;this.group=classes[0]?.id||'';if(this.group)await this.listAssigned();
        if(this.role==='teacher'&&this.university){
          const [projects,frames]=await Promise.all([this.api('approvedProjects'),httpsCallable(functions,'universityFramework')({action:'listApproved',institutionId:this.school,audience:'learner'})]);
          if(n!==this.ticket)return;
          this.placementList=projects.projects;this.frameworks=frames.data.frameworks;
        }
      }
      if(n!==this.ticket || !this.isConnected || auth.currentUser?.uid!==user.uid)return;
      if(this.role==='student' && this.studentPage==='wallet')await this.changePage('wallet');
      if(this.role==='teacher' && !this.university){
        const intent=takeAuthoringIntent(user.uid,'case-studio');
        if(intent)await this.startFromIntent(intent);
      }
    }catch(e){if(n===this.ticket)this.error=e.message;}finally{if(n===this.ticket)this.loading=false;}
  }
  async listAssigned(){if(!this.group){this.releases=[];return;}this.releases=(await this.api('releases')).releases;}
  async changePage(page){await this.flush();this.error='';this.note='';this.page=page;if(page==='assigned'){this.release=null;this.work=null;this.exam=null;await this.listAssigned();}if(page==='wallet'){const data=await this.api('wallet');this.wallet=data.records;this.careerAvailable=data.careerAvailable;}if(page==='library'){this.sets=(await this.api('library')).sets;}}
  mark(){this.dirty++;this.note='Ukládání změn…';clearTimeout(this.timer);this.timer=setTimeout(()=>this.flush().catch(e=>{this.error=e.message;this.note='Změny čekají na uložení.';}),750);}
  flush(){
    clearTimeout(this.timer);
    const task=async()=>{
      if(!this.dirty)return;
      const serial=this.dirty,id=this.setId,release=this.release?.id,group=this.group;
      if(this.page==='edit'){
        const result=await this.api('writeSet',{setId:id,version:this.version,set:clone(this.doc),key:this.privateKeys&&this.key?clone(this.key):null});this.version=result.version;
      }else if(this.page==='work'){
        const result=await this.api('saveWork',{group,releaseId:release,version:this.work.work.version,draft:clone(this.draft)});this.work={...this.work,work:{...result.work,draft:this.draft}};
      }else return;
      if(this.dirty===serial){this.dirty=0;this.note='Uloženo.';}
    };
    this.queue=this.queue.catch(()=>{}).then(task);return this.queue;
  }
  async start(set,key=null){
    await this.flush();this.sourceIntent=null;this.setId=uuid();this.version=0;this.versions=[];this.doc=clone(set);this.key=this.privateKeys?clone(key||blankTeacherKey(set)):null;this.page='edit';this.dirty=0;this.note='Nový koncept';this.error='';
  }
  async startFromIntent(intent){
    const kind=['audit','exam'].includes(intent.kind)?intent.kind:'case';
    const title=String(intent.topic||'').trim().slice(0,200);
    const set=createCaseSet({cardCount:1,caseCount:1,questionCount:3,title,topic:title,kind,
      policy:kind==='audit'?'audit':'allowed',format:kind==='exam'?'oral':'written',
      stages:kind==='audit'?['A','B','C','D','E','F']:['A','D','E']});
    if(title)set.cards[0].title=title;
    await this.start(set);
    if(auth.currentUser?.uid!==intent.uid || !this.isConnected)return;
    this.sourceIntent={file:intent.file,name:intent.source?.fileName||intent.file?.name||'',
      readFile:intent.source?()=>readTeacherPdf(intent.uid,intent.source):null};
    this.mark();await this.flush();
  }
  async openSet(row,sourceVersion){
    await this.flush();const result=await this.api('readSet',{setId:row.id,...(sourceVersion?{sourceVersion}:{})});
    if(sourceVersion && result.currentVersion!==sourceVersion){await this.start(result.set,result.key);this.note='Otevřena samostatná pracovní kopie vybrané verze.';return;}
    this.sourceIntent=null;this.setId=row.id;this.doc=result.set;this.key=this.privateKeys?(result.key||blankTeacherKey(result.set)):null;this.version=result.version;this.dirty=0;this.page='edit';this.versions=[];this.note='';this.error='';
  }
  async template(id){
    if(id==='legislativa'){
      const data=await legalCaseSet();await this.start({...createCaseSet(),...data,policy:'after-own',stages:['A','D','E','F'],format:'oral',kind:'exam',requireInitial:true,duration:90});
    }else if(id==='blank')await this.start(createCaseSet());
    else {const sample=caseTemplates.find(t=>t.id===id);if(sample)await this.start(sample.set);}
  }
  selectTemplate(id){
    this.selectedTemplate=id;
    if(id==='legislativa'&&!this.legalExample){
      legalCaseSet().then(set=>{this.legalExample=set;}).catch(()=>{});
    }
  }
  async importFile(file){
    if(!this.privateKeys||!file)return;if(file.size>950000)throw Error('Soubor je příliš velký.');
    const data=JSON.parse(await file.text());let pair=data;
    if(Array.isArray(data.templates)){
      this.imports=data.templates.filter(p=>p.set?.cards?.length&&p.key?.cards?.length);this.requestUpdate();this.note='Vyberte soukromou sadu pro import.';return;
    }
    await this.importPair(pair);
  }
  async importPair(pair){
    if(!this.privateKeys||!pair?.set?.cards?.length||!pair?.key?.cards?.length)throw Error('Soubor musí obsahovat zadání a samostatný klíč.');
    await this.start({...createCaseSet(),...pair.set},pair.key);this.mark();await this.flush();this.imports=[];this.note='Soukromá sada s klíčem byla uložena do vašeho účtu.';
  }
  authorChange(e){this.doc=e.detail.set;this.key=this.privateKeys?e.detail.key:null;this.mark();}
  async publish(e){
    if(!this.group)throw Error('Pro zveřejnění vyberte vlastní školní třídu.');
    const key=this.privateKeys?e.detail.key:null;
    if(!this.version || this.doc!==e.detail.set || this.key!==key){this.doc=e.detail.set;this.key=key;this.mark();}
    await this.flush();
    const requestKey=[this.school,this.group,this.setId,this.version].join('|');
    const id=this.pendingRelease?.requestKey===requestKey?this.pendingRelease.id:uuid();this.pendingRelease={requestKey,id};
    await this.api('publish',{setId:this.setId,version:this.version,releaseId:id,approved:true});this.pendingRelease=null;
    await this.changePage('assigned');this.note='Schválená verze byla zadána třídě.';
  }
  async generate(e){
    await this.flush();const {cardIndex,caseIndex,excerpt,sourceTitle}=e.detail;
    if(!this.cloud||!this.version)throw Error('Uložte sadu a ověřte dostupnost modelu.');
    const current=this.doc,id=this.setId,version=this.version;
    const {data}=await httpsCallable(functions,'caseDesigner')({setId:id,version,requestId:uuid(),excerpt,sourceTitle,consent:true});
    if(current!==this.doc||id!==this.setId)throw Error('Mezitím jste změnili sadu. Požadavek zopakujte nad aktuálním textem.');
    const edited=clone(this.doc);edited.cards[cardIndex].cases[caseIndex]={...edited.cards[cardIndex].cases[caseIndex],...data};
    this.doc=edited;this.mark();this.note='Návrh modelu je připraven ke kontrole.';
  }
  async enter(row){
    await this.flush();this.note='';
    if(this.role==='teacher'){const result=await this.api('reviews',{releaseId:row.id});this.release=row;this.submissions=result.rows;this.roster=[];this.historyRows=[];this.exam=null;this.page='reviews';return;}
    const result=await this.api('open',{releaseId:row.id});this.release=row;this.exam=null;this.work=result;this.draft=result.work.draft;this.dirty=0;this.page='work';
  }
  async advance(action,data={}){
    await this.flush();const result=await this.api(action,{releaseId:this.release.id,version:this.work.work.version,...data});
    this.work=result;this.draft=result.work.draft;this.note=action==='submit'?'Odevzdáno vyučujícímu.':'Uloženo.';this.dirty=0;
  }
  async judge(row){
    this.exam={...(await this.api('readReview',{releaseId:this.release.id,student:row.id})),student:row.id};
    this.page='review';this.historyRows=[];this.note='';
  }
  async assess(event){
    event.preventDefault();const form=new FormData(event.currentTarget),inputs=Object.fromEntries(form);
    await this.run(async()=>{
      await this.api('assess',{releaseId:this.release.id,student:this.exam.student,version:this.exam.submission.version,decision:inputs.decision,feedback:inputs.feedback,oralRecord:inputs.oralRecord||'',skills:form.getAll('assessedSkill'),
        scores:Object.fromEntries(Object.keys(labels).map(k=>[k,Number(inputs[k])]))});await this.enter(this.release);this.note='Hodnocení bylo uloženo.';
    });
  }
  groupPicker(){return this.classes.length?html`<label>Třída nebo seminární skupina<select .value=${this.group} ?disabled=${this.busy} @change=${e=>{const id=e.target.value;this.run(async()=>{await this.flush();this.group=id;this.release=null;await this.listAssigned();});}}>
      ${this.classes.map(c=>html`<option value=${c.id}>${c.title}</option>`)}</select></label>`:html`<p class="growth-note">Pro zadání třídě potřebujete členství v příslušné školní skupině.</p>`;}
  library(){return html`<div class="growth-layout"><section class="growth-section"><h2>${this.university?'Semináře a případové úlohy':'Moje sady'}</h2>
    ${this.sets.length?html`<ul class="growth-list">${this.sets.map(s=>html`<li>${btn(s.title||'Nepojmenovaná sada',()=>this.run(()=>this.openSet(s)))} <small>Verze ${s.version}</small></li>`)}</ul>`:html`<p>Zatím jste neuložili žádnou sadu.</p>`}
    </section><section class="growth-section"><h2>Nová sada</h2><label>Výchozí materiál<select id="case-template" @change=${e=>this.selectTemplate(e.target.value)}>
    <option value="legislativa" ?selected=${this.selectedTemplate==='legislativa'}>Legislativa kariérového poradenství · 10 cvičných karet</option>
    ${caseTemplates.map(x=>html`<option value=${x.id} ?selected=${this.selectedTemplate===x.id}>${x.label} · ${x.set.title}</option>`)}<option value="blank" ?selected=${this.selectedTemplate==='blank'}>Vlastní předmět · nastavitelná šablona</option></select></label>
    ${btn('Připravit pracovní kopii',()=>this.run(()=>this.template(this.selectedTemplate)),true)}
    ${this.privateKeys?html`<label>Soukromý import zadání a klíče<input type="file" accept=".json,application/json" @change=${e=>{const f=e.target.files[0];e.target.value='';this.run(()=>this.importFile(f));}}></label>${(this.imports||[]).map(p=>btn(p.set.title,()=>this.run(()=>this.importPair(p))))}`:
    html`<p class="growth-note">Tento náhled pracuje s cvičnými zadáními. Soukromé zkouškové klíče se importují po přihlášení do školní databázové sestavy.</p>`}</section></div>`;}
  academicLinks(){
    const framework=this.frameworks.find(x=>x.id===this.doc.frameworkId && x.version===this.doc.frameworkVersion);
    const setFields=(fields)=>{this.doc={...this.doc,...fields,institutionId:this.school};this.mark();};
    return html`<label>Schválený partnerský projekt<select .value=${this.doc.partnerId||''} @change=${e=>{
      const project=this.placementList.find(x=>x.id===e.target.value);setFields({partnerId:project?.id||'',industryProject:project?.title||''});
    }}><option value="">Bez partnerského projektu</option>${this.placementList.map(p=>html`<option value=${p.id}>${p.title}</option>`)}</select></label>
    <label>Rámec schválený univerzitou<select .value=${this.doc.frameworkId||''} @change=${e=>{
      const f=this.frameworks.find(x=>x.id===e.target.value);setFields({frameworkId:f?.id||'',frameworkVersion:f?.version||0,academicFramework:f?.title||'',criterionIds:[]});
    }}><option value="">Bez institucionálního rámce</option>${this.frameworks.map(f=>html`<option value=${f.id}>${f.title} · v${f.version}</option>`)}</select></label>
    ${framework?html`<fieldset><legend>Kritéria výsledku učení</legend>${framework.criteria.map(c=>html`<label><input type="checkbox" .checked=${(this.doc.criterionIds||[]).includes(c.id)} @change=${e=>{
      const items=new Set(this.doc.criterionIds||[]);if(e.target.checked)items.add(c.id);else items.delete(c.id);setFields({criterionIds:[...items]});
    }}>${c.title} · ${c.criterion}</label>`)}</fieldset>`:nothing}`;
  }
  get groupName(){return this.classes.find(c=>c.id===this.group)?.title||'';}
  edit(){const course=this.university?html`<details class="growth-section"><summary>Akademický kurz a sylabus</summary><div class="growth-form" @input=${e=>{this.doc={...this.doc,[e.target.name]:e.target.value};this.mark();}}>
      ${[['faculty','Fakulta'],['department','Katedra nebo ústav'],['programme','Studijní program'],['courseCode','Kód předmětu'],['syllabus','Sylabus'],['outcomes','Výstupy z učení']].map(([k,l])=>textField(k,l,this.doc[k]))}</div>${this.academicLinks()}</details>`:nothing;
    return html`<case-set-author .recordId=${this.owner+'|'+this.setId} .set=${this.doc} .key=${this.key} .privateKeys=${this.privateKeys} .cloud=${this.cloud&&this.version>0} .busy=${this.busy}
    .university=${this.university} .destination=${this.groupName} .destinationPicker=${this.groupPicker()} .courseSettings=${course} .sourceIntent=${this.sourceIntent}
    @case-author-change=${this.authorChange} @case-save=${e=>this.run(async()=>{this.authorChange(e);await this.flush();})} @case-publish=${e=>this.run(()=>this.publish(e))} @case-generate=${e=>this.run(()=>this.generate(e))}></case-set-author>
    ${this.version?html`<section class="growth-section">${btn('Historie verzí',()=>this.run(async()=>{this.versions=(await this.api('versions',{setId:this.setId})).versions.sort((a,b)=>b.version-a.version);}))}
      ${this.versions.map(v=>btn('Otevřít verzi '+v.version,()=>this.run(()=>this.openSet({id:this.setId},v.version))))}</section>`:nothing}`;}
  assigned(){return html`<section class="growth-section"><h2>${this.role==='teacher'?'Zadané sady':'Moje zadání'}</h2>${this.groupPicker()}
    ${this.releases.length?html`<ul class="growth-list">${this.releases.map(r=>html`<li><strong>${r.title}</strong><p>${r.subject} · ${r.count} karet · ${r.modelExample?'Modelové zadání · ':''}${r.active?'Zveřejněno':'Staženo'}</p>
    ${btn(this.role==='teacher'?'Odevzdané práce':'Otevřít přidělenou kartu',()=>this.run(()=>this.enter(r)),true)}
    ${this.role==='teacher'&&r.active?html`<details><summary>Správa zadání</summary>${btn('Stáhnout zadání ze třídy',()=>this.run(async()=>{await this.api('withdraw',{releaseId:r.id});await this.listAssigned();}))}</details>`:nothing}</li>`)}</ul>`:html`<p>V této skupině zatím není zadaná žádná sada.</p>`}</section>`;}
  studentWork(){
    const {work,card,configuration}=this.work,open=['draft','returned'].includes(work.state),fr={...work.frozen,xr:work.xr||{}};
    return html`<section class="growth-section"><h2>${card.title}</h2>${configuration.courseCode?html`<p>${configuration.courseCode} · ${configuration.programme}</p><p>${configuration.outcomes}</p>`:nothing}
      ${this.work.approvedCourse?.partner?html`<details><summary>Projekt partnerského pracoviště</summary><strong>${this.work.approvedCourse.partner.title}</strong><p>${this.work.approvedCourse.partner.brief}</p></details>`:nothing}
      ${this.work.approvedCourse?.framework?html`<details><summary>Kritéria schválená univerzitou</summary><strong>${this.work.approvedCourse.framework.title} · v${this.work.approvedCourse.framework.version}</strong><ul>${this.work.approvedCourse.framework.criteria.map(c=>html`<li>${c.title} · ${c.criterion}</li>`)}</ul></details>`:nothing}
      <p>${phases[work.state]} · Verze zadání ${this.release.version}${open&&work.deadline?' · Termín '+date(work.deadline):''}</p>
      ${work.review?html`<h3>Zpětná vazba učitele</h3><p>${work.review.feedback}</p>${work.review.next?html`<p>${work.review.next}</p>`:nothing}${work.review.oralRecord?html`<p>Ústní obhajoba · ${work.review.oralRecord}</p>`:nothing}
        ${work.state==='returned'?html`<p class="growth-note">Doplňte část, kterou vyučující označil ve zpětné vazbě, a práci znovu odevzdejte.</p>`:nothing}`:nothing}
      ${this.walletButton(work.state)}</section>
      <case-audit-workspace .configuration=${configuration} .cases=${card.cases} .draft=${this.draft} .readOnly=${!open} .busy=${this.busy} .activityKey=${this.release.id}
      .lockedInitial=${work.frozen.initial} .frozenModels=${work.frozen.models} .xrRecords=${work.xr||{}}
      @case-draft-change=${e=>{if(open){this.draft=e.detail;this.error='';this.mark();}}}
      @case-freeze=${e=>this.run(()=>this.advance('freeze',e.detail))} @case-xr-save=${e=>this.run(()=>this.advance('saveXR',e.detail))}></case-audit-workspace>
      ${open?html`<div class="growth-actions">${btn('Uložit rozpracovanou práci',()=>this.run(()=>this.flush()))}
      ${btn('Odevzdat učiteli',()=>this.run(async()=>{
        const problems=validateAuditDraft(this.draft,configuration,card.cases,fr);
        if(problems.length){this.querySelector('case-audit-workspace')?.showCheck();throw Error(problems.slice(0,4).join(' '));}
        await this.advance('submit',{draft:this.draft});
      }),true,this.busy)}</div>`:nothing}`;
  }
  walletButton(state){return state==='accepted'?btn('Přijmout výsledek do mého portfolia',()=>this.run(async()=>{await this.api('walletAdd',{releaseId:this.release.id});await this.changePage('wallet');this.note='Výsledek je ve vašem soukromém portfoliu.';}),true):nothing;}
  reviewList(){
    const rows=this.submissions,reviewed=rows.filter(s=>s.scores);
    return html`<section class="growth-section"><h2>${this.release.title}</h2>
      ${rows.length?html`<ul class="growth-list">${rows.map(s=>html`<li><strong>${s.name}</strong> · ${phases[s.state]}<p>${s.cardTitle}</p>${btn('Otevřít práci',()=>this.run(()=>this.judge(s)))}</li>`)}</ul>`:html`<p>Zatím nikdo práci neodevzdal.</p>`}
      ${this.release.active?html`<details><summary>Individuální termín</summary>${btn('Vybrat studenta',()=>this.run(async()=>{this.roster=(await this.api('roster',{releaseId:this.release.id})).students;}))}
      ${this.roster.length?html`<form class="growth-form" @submit=${e=>{e.preventDefault();const f=new FormData(e.currentTarget);this.run(async()=>{
        const result=await this.api('extend',{releaseId:this.release.id,student:f.get('student'),minutes:Number(f.get('minutes')),requestId:uuid()});this.note='Nový termín · '+date(result.deadline);
      });}}><label>Student<select name="student">${this.roster.map(x=>html`<option value=${x.id}>${x.name}</option>`)}</select></label>
      <label>Přidat minut<input name="minutes" type="number" min="1" max="1440" value="15" required></label><button class="growth-secondary">Prodloužit čas</button></form>`:nothing}</details>`:nothing}
      <h3>Potřeby další výuky</h3>${reviewed.length?html`<p>Zdroj tvoří ${reviewed.length} posledních posouzených prací této sady. Počet prací, u kterých vyučující označil potřebu podpory:</p><ul>${Object.entries(labels).map(([k,l])=>html`<li>${l} · ${reviewed.filter(s=>s.scores[k]<=1).length}</li>`)}</ul>`:html`<p>Souhrn vznikne po prvním odborném hodnocení.</p>`}</section>`;
  }
  review(){
    const s=this.exam.submission;
    return html`<section class="growth-section"><h2>${s.cardTitle}</h2><p>${s.name} · ${date(s.handedAt)} · ${phases[s.state]}</p>
    ${btn('Historie odevzdání a posouzení',()=>this.run(async()=>{this.historyRows=(await this.api('reviewHistory',{releaseId:this.release.id,student:this.exam.student})).history;}))}
    ${this.historyRows.length?html`<ol>${this.historyRows.map(v=>html`<li>Verze ${v.version} · ${phases[v.state]} · ${date(v.at)} ${v.feedback}</li>`)}</ol>`:nothing}
    ${this.exam.key?html`<details><summary>Soukromý odborný klíč</summary>${this.exam.key.cases.map((k,i)=>html`<h3>Případ ${i+1}</h3>${Object.values(k).map(s=>html`<p>${s}</p>`)}`)}</details>`:nothing}</section>
    <case-audit-workspace .configuration=${this.exam.configuration} .cases=${this.exam.card.cases} .draft=${s.draft} .readOnly=${true} .activityKey=${this.release.id+'|'+this.exam.student}
    .lockedInitial=${s.frozen.initial} .frozenModels=${s.frozen.models} .xrRecords=${s.xr||{}}></case-audit-workspace>
    ${s.state==='submitted'?html`<form class="growth-form growth-section" @submit=${this.assess}><h2>Odborné posouzení učitele</h2>
    ${Object.entries(labels).map(([k,l])=>html`<label>${l}<select name=${k} required><option value="">Vyberte posouzení</option>${['Zatím nedoloženo','Potřebuje podporu','Doloženo','Samostatně přeneseno'].map((l,i)=>html`<option value=${i}>${l}</option>`)}</select></label>`)}
    ${this.exam.configuration.format==='oral'?html`<label>Záznam z ústní obhajoby<textarea name="oralRecord" aria-describedby="case-oral-help" rows="4" maxlength="3000" placeholder="Doplňující otázka a pozorovaná odpověď studenta"></textarea></label>
      <p class="growth-meta" id="case-oral-help">Při přijetí ústní práce uveďte položenou otázku i to, jak student svou odpověď obhájil.</p>`:nothing}
    <details><summary>Dovednosti ESCO doložené tímto úkolem</summary><p>Volitelně vyberte až tři dovednosti. Doklad rozliší práci v kurzu a simulaci.</p>
    ${Object.entries(careerCatalog.skills).map(([id,label])=>html`<label><input type="checkbox" name="assessedSkill" value=${id}> ${label}</label>`)}</details>
    <label>Slovní zpětná vazba<textarea name="feedback" required maxlength="6000"></textarea></label><label>Rozhodnutí<select name="decision"><option value="accepted">Přijmout práci</option><option value="returned">Vrátit k dopracování</option></select></label>
    <button class="growth-primary" ?disabled=${this.busy}>Uložit hodnocení</button></form>`:html`<p class="growth-note">${s.review?.feedback}</p>`}`;
  }
  myWallet(){return html`<section class="growth-section"><h2>Moje kompetenční portfolio</h2>${this.careerAvailable?html`<a class="growth-secondary" href=${typeof __ANTE_LOCAL_PREVIEW__!=='undefined' && __ANTE_LOCAL_PREVIEW__ ? '/#open-career' : '?careerDesk=1#career'}>Otevřít mé kariérní preference</a>`:nothing}<p>Váš výběr prací posouzených vyučujícím. Každý doklad obsahuje vlastní obhajobu a hodnocení.</p>
    ${this.wallet.length?html`<ul class="case-evidence-gallery">${this.wallet.map(w=>html`<li><p class="growth-meta">${w.subject}</p><h3>${w.title}</h3>
    <p>${w.review.feedback}</p><p class="growth-meta">${w.issuer} · ${date(w.issuedAt)}</p>
    ${btn('Stáhnout doklad (JSON)',()=>downloadJSON('ante-doklad.json',{format:'ANTE · interní doklad o práci',record:w}))}
    <details><summary>Správa dokladu</summary>${btn('Odebrat z mého výběru',()=>this.run(async()=>{await this.api('removeWallet',{walletId:w.id});await this.changePage('wallet');}))}</details></li>`)}</ul>`:html`<p>Po přijetí práce vyučujícím zde můžete uložit svůj první doklad.</p>`}</section>`;}
  pageGuide(){
    const page=this.page,teacher=this.role==='teacher';
    if(page==='edit'||(page==='work'&&['draft','returned'].includes(this.work?.work.state)))return nothing;
    let guide,stage;
    if(page==='skills'){
      const skill=caseCompetencies.find(s=>s.id===this.selectedSkill);
      guide=caseSkillsGuide(skill||caseCompetencies[0]);stage=skill?'evidence':'criterion';
    }else if(teacher){
      const sample=this.selectedTemplate==='legislativa'?this.legalExample:caseTemplates.find(t=>t.id===this.selectedTemplate)?.set;
      const card=sample?.cards?.[0];
      guide=teacherCaseGuide({university:this.university,page,set:sample,card,item:card?.cases?.[0],destination:this.groupName,submission:this.exam?.submission});
      stage=page==='library'?'choose':page==='review'?'assess':'collect';
    }else{
      const state=page==='work'?this.work?.work.state:'assigned';
      guide=learnerCaseGuide({state,wallet:page==='wallet',entry:page==='wallet'?this.wallet[0]:undefined,
        work:page==='work'?this.work?.work:undefined,cardTitle:page==='work'?this.work?.card.title:undefined});
      stage=page==='wallet'?'portfolio':state==='submitted'?'submit':state==='accepted'?'feedback':'open';
    }
    return html`<ante-module-guide .guide=${guide} .step=${stage} audience=${teacher?'teacher':'student'} ?compact=${page!=='library'&&page!=='assigned'}></ante-module-guide>`;
  }
  render(){const nav=this.role==='teacher'?{library:'Moje sady',assigned:'Zadáno třídě',skills:'Mapa kompetencí'}:{assigned:'Moje zadání',wallet:'Moje portfolio',skills:'Mapa kompetencí'};
    const working=['edit','work','review'].includes(this.page),tab=this.page==='edit'?'library':['reviews','review','work'].includes(this.page)?'assigned':this.page;
    return html`<div class="growth-workspace case-workspace" ?data-working=${working}><style>
      .case-evidence-gallery{list-style:none;padding:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,19rem),1fr));gap:1rem}
      .case-evidence-gallery>li{padding:1.35rem;display:grid;align-content:start;justify-items:start;gap:.7rem;border:1px solid var(--gr-line);border-top:4px solid var(--gr-accent);background:var(--gr-paper)}
      .case-evidence-gallery h3{font:500 clamp(1.45rem,3vw,2.1rem)/1.1 Georgia,serif}
      .case-evidence-gallery summary{cursor:pointer}
    </style><header><h1 class="growth-title" style="font-size:clamp(1.6rem,2.4vw,2.35rem)">${this.page==='wallet'?'Moje portfolio':this.university?'Univerzitní seminář':this.role==='teacher'?'Studio případových karet':'Případové karty a audit AI'}</h1></header>
    <nav class="growth-tabs" aria-label="Případová výuka">${Object.entries(nav).map(([k,l])=>html`<button type="button" class="growth-secondary" aria-current=${tab===k?'page':nothing} ?disabled=${this.busy||this.loading} @click=${()=>this.run(()=>this.changePage(k))}>${l}</button>`)}</nav>
    ${this.error?html`<p class="growth-error" role="alert">${this.error}</p>`:nothing}<p role="status" class="growth-status">${this.loading?'Načítání…':this.note}</p>
    ${this.loading?nothing:this.pageGuide()}
    ${this.loading?nothing:this.page==='library'?this.library():this.page==='edit'?this.edit():this.page==='assigned'?this.assigned():this.page==='work'?this.studentWork():this.page==='reviews'?this.reviewList():this.page==='review'?this.review():this.page==='wallet'?this.myWallet():
      html`<section class="growth-section"><h2>Práce s AI a odbornými důkazy</h2>${caseCompetencies.map(s=>html`<details @toggle=${e=>{if(e.currentTarget.open)this.selectedSkill=s.id;}}><summary>${s.title}</summary><p>${s.criterion}</p><p>${s.task}</p><p>${s.evidence}</p></details>`)}</section>`}</div>`;
  }
}
customElements.define('case-studio-view',CaseStudioView);
