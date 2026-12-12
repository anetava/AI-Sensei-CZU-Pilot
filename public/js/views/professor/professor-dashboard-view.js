import {LitElement, html, nothing} from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import {collection, query, where, onSnapshot} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import {auth,db} from '../../firebase-init.js';
import {Localized} from '../../utils/localization-mixin.js';
import {studioIcon} from '../../components/studio-icon.js';
import {lessonStart} from '../../shared/journeys/lessons.mjs';
import {nextGrowthStep} from '../../shared/journeys/professional.mjs';
import {stageAuthoringIntent} from '../../shared/teaching-composition.mjs';
import {professionalWorkspace} from '../../services/professional-growth.js';
import {teachingSignals} from '../../services/teaching-signals.js';
import {watchUnreadConversations} from '../../services/teacher-unread.js';

const isProject = row => row.type==='project' || row.contentType==='project';
const titleOf = row => row.title || row.topic || '—';
const editorHref = row => '#'+(isProject(row)?'project-editor/':'editor/')+encodeURIComponent(row.id);
const timeOf = stamp => stamp?.toMillis?.() ?? (stamp?.seconds ? stamp.seconds*1000 : Date.parse(stamp) || 0);
const newest = (a,b) => timeOf(b.updatedAt || b.createdAt)-timeOf(a.updatedAt || a.createdAt) || a.id.localeCompare(b.id);
const formatLinks = [
  ['practice','practiceAction','portfolio'], ['project-editor','projectsAction','layers'], ['case-studio','casesAction','document'],
  ['university','seminarAction','teaching'], ['live-classroom','liveAction','message'], ['decision-lab','simulationAction','list']
];

class ProfessorDashboardView extends Localized(LitElement) {
  static properties = {screen:{type:String}, rooms:{state:true}, lessons:{state:true}, records:{state:true}, signals:{state:true},
    messages:{state:true}, loading:{state:true}, supportLoading:{state:true}, partial:{state:true}, supportError:{state:true}, rosterError:{state:true},
    topic:{state:true}, file:{state:true}, inputError:{state:true}, filter:{state:true}, search:{state:true}};
  constructor() {
    super(); this.screen='dashboard';this.rooms=[];this.lessons=[];this.messages=[];this.records=[];this.signals=[];
    this.loading=true;this.supportLoading=true;this.partial=false;this.supportError=false;this.rosterError=false;this.topic='';this.inputError='';this.filter='all';this.search='';
    this.stops=[];this.focusHandler=()=>{if(this.uid && this.screen==='dashboard' && document.visibilityState==='visible')this.loadAttention(this.uid);};
  }
  createRenderRoot(){return this;}
  connectedCallback(){super.connectedCallback();this.stopAuth=auth.onAuthStateChanged(user=>this.subscribe(user));window.addEventListener('focus',this.focusHandler);}
  disconnectedCallback(){this.stopAuth?.();this.stopData();this.uid=null;window.removeEventListener('focus',this.focusHandler);super.disconnectedCallback();}
  updated(changed){
    if(!changed.has('screen') || !this.uid)return;
    this.watchInbox();
    if(this.screen==='dashboard')this.loadAttention(this.uid);
  }
  stopData(){this.stopInbox?.();this.stopInbox=null;for(const stop of this.stops)stop();this.stops=[];this.supportRequest=null;}
  subscribe(user) {
    this.stopData();this.uid=user?.uid;this.lessons=[];this.rooms=[];this.records=[];this.signals=[];this.messages=[];this.partial=false;this.supportError=false;this.rosterError=false;
    this.topic='';this.file=null;this.inputError='';this.loading=!!user;
    if(!user)return;
    const pending=new Set(['groups','lessons']);
    for(const [name,property] of [['groups','rooms'],['lessons','lessons']]){
      const done=()=>{pending.delete(name);this.loading=pending.size>0;};
      this.stops.push(onSnapshot(query(collection(db,name),where('ownerId','==',user.uid)),snap=>{
        if(this.uid!==user.uid || !this.isConnected)return;
        this[property]=snap.docs.map(row=>({...row.data(),id:row.id}));
        done();
      },()=>{if(this.uid===user.uid){this.partial=true;done();}}));
    }
    this.watchInbox();
    if(this.screen==='dashboard')this.loadAttention(user.uid);
  }
  watchInbox(){
    this.stopInbox?.();this.stopInbox=null;this.messages=[];this.rosterError=false;
    if(this.uid && this.screen==='dashboard')this.stopInbox=watchUnreadConversations(this.uid,
      rows=>{this.messages=rows;},()=>{this.rosterError=true;});
  }
  async loadAttention(uid){
    const request=this.supportRequest=Symbol();this.supportLoading=true;
    const [signals,records]=await Promise.allSettled([teachingSignals(uid),professionalWorkspace(uid).privateRecords()]);
    if(this.uid!==uid || this.supportRequest!==request || !this.isConnected)return;
    this.signals=signals.status==='fulfilled'?signals.value:[];this.records=records.status==='fulfilled'?records.value:[];
    this.supportError=signals.status==='rejected' || records.status==='rejected';this.supportLoading=false;
  }
  get word(){return key=>this.t('cabinet.'+key);}
  groupNames(row){return this.rooms.filter(g=>row.assignedToGroups?.includes(g.id)).map(g=>g.name||g.title).join(', ');}
  openStudio(event){
    event.preventDefault();if(!this.uid || auth.currentUser?.uid!==this.uid)return;
    stageAuthoringIntent(this.uid,{topic:this.topic.trim(),file:this.file});location.hash='wizard';
  }
  attach(event){
    const file=event.target.files?.[0];event.target.value='';
    if(!file)return;
    if(file.size>2*1024*1024 || !/\.pdf$/i.test(file.name)){this.inputError=this.word('badfile');return;}
    this.file=file;this.inputError='';
  }
  renderRow(row,detail,icon){
    return html`<li><a class="desk-record" href=${editorHref(row)}><span class="desk-file-icon">${studioIcon(icon || (isProject(row)?'layers':'document'))}</span><span class="desk-record-copy"><strong>${titleOf(row)}</strong><small>${detail}</small></span></a></li>`;
  }
  pickPreparation(){
    return html`<dialog class="desk-picker" aria-labelledby="desk-picker-title" @click=${e=>{if(e.target===e.currentTarget)e.currentTarget.close();}}>
      <div class="desk-section-title"><h2 id="desk-picker-title">${this.word('choose')}</h2><form method="dialog"><button class="desk-text" aria-label=${this.word('close')}>×</button></form></div>
      <ul class="desk-list">${[...this.lessons].sort(newest).map(row=>this.renderRow(row,this.groupNames(row)||row.subject||this.word(row.isPublished?'published':'draft')))}</ul>
      ${!this.lessons.length?html`<p class="desk-empty">${this.word('noSaved')}</p>`:nothing}</dialog>`;
  }
  compose(){
    const w=this.word;
    return html`<section class="desk-composer" data-tour="creative-studio"><div class="desk-compose-copy">
      <time class="desk-dateline" datetime=${new Date().toLocaleDateString('sv-SE')}>${new Intl.DateTimeFormat(this._currentLang,{weekday:'long',day:'numeric',month:'long'}).format(new Date())}</time>
      <h1 id="desk-prompt">${w('prompt')}</h1>
      <form @submit=${this.openStudio}><textarea aria-labelledby="desk-prompt" maxlength="300" rows="2" .value=${this.topic} @input=${e=>this.topic=e.target.value} placeholder=${w('placeholder')}></textarea>
        <div class="desk-source-row"><label class="desk-attach">${studioIcon('paperclip')}${w('attach')}<input type="file" accept=".pdf,application/pdf" aria-label=${w('attach')} @change=${this.attach}></label>
          <button type="button" class="desk-text" @click=${()=>this.querySelector('.desk-picker')?.showModal()}>${studioIcon('folder')}${w('choose')}</button></div>
        ${this.file?html`<p class="desk-attached">${this.file.name}<button type="button" aria-label=${w('remove')} @click=${()=>this.file=null}>×</button></p>`:nothing}
        ${this.inputError?html`<p role="alert">${this.inputError}</p>`:nothing}
        <button type="submit" class="desk-primary" data-tour="new-lesson-btn">${studioIcon('plus')}${w('create')}</button>
      </form></div><figure class="desk-hero-photo"><img src="/ante-classroom.webp" width="1500" height="1000" alt=${w('photoAlt')} fetchpriority="high"></figure></section>${this.pickPreparation()}`;
  }
  programme(){
    const w=this.word, today=new Date();
    const scheduled=this.lessons.map(row=>({row,start:lessonStart(row)})).filter(({start})=>start?.toDateString()===today.toDateString()).sort((a,b)=>a.start-b.start);
    return html`<section class="desk-agenda"><div class="desk-section-title"><h2>${w('programme')}</h2><a href="#timeline">${w('calendar')}</a></div>
      ${scheduled.length?html`<ul class="desk-list">${scheduled.map(({row,start})=>html`<li><a class="desk-record" href=${editorHref(row)}><time class="desk-time">${row.availableFrom && (start.getHours() || start.getMinutes())?new Intl.DateTimeFormat(this._currentLang,{hour:'2-digit',minute:'2-digit'}).format(start):w('allDay')}</time>
        <span class="desk-record-copy"><strong>${titleOf(row)}</strong><small>${[this.groupNames(row),w(row.isPublished?'published':'draft')].filter(Boolean).join(' · ')}</small></span></a></li>`)}</ul>`:html`<p class="desk-empty">${w('noToday')}</p>`}
    </section>`;
  }
  attention(){
    const w=this.word;
    const visible=item=>!this.records.some(pref=>pref.type==='notice' && pref.id==='notice-'+item.id && pref.fields?.signature===String(item.count)+'/'+item.limit && (pref.fields.status==='closed'||pref.fields.until>new Date().toLocaleDateString('sv-SE')));
    const signals=this.signals.filter(visible),messages=this.messages.filter(visible);
    return html`<section class="desk-queue"><div class="desk-section-title"><h2>${w('queue')}</h2><a href="#notifications">${w('notifications')}</a></div>
       <ul class="desk-list">${messages.slice(0,2).map(row=>html`<li><a class="desk-record" href=${row.href}><span class="desk-file-icon">${studioIcon('message')}</span><span class="desk-record-copy"><strong>${row.source}</strong><small>${w('newQuestion')}</small></span></a></li>`)}
       ${signals.slice(0,3).map(item=>html`<li><a class="desk-record" href=${item.href}><span class="desk-file-icon">${studioIcon('check')}</span><span class="desk-record-copy"><strong>${item.title}</strong><small>${item.source} · ${item.count}</small></span></a></li>`)}</ul>
       ${!signals.length&&!messages.length?html`<p class="desk-empty" role="status">${this.supportLoading?this.t('common.loading'):(this.supportError||this.rosterError?w('partial'):w('noQueue'))}</p>`:nothing}</section>`;
  }
  development(){
    const w=this.word, goal=this.records.filter(r=>r.type==='goal' && r.fields?.status!=='done').sort((a,b)=>(a.fields.due||'9999').localeCompare(b.fields.due||'9999') || newest(a,b))[0];
    const step=nextGrowthStep(goal,this.records);
    const action=({goal:'firstGoal',rehearse:'rehearse',apply:'apply',review:'reflect'})[step]||'firstGoal';
    return html`<section class="desk-development"><span class="desk-development-icon">${studioIcon('adaptio')}</span><div><p class="desk-kicker">${w('goal')} · ADAPTIO</p>
      <h2>${goal?.title || w('firstGoal')}</h2></div><a class="desk-secondary" href=${goal?'#adaptio/today':'#adaptio/goals'}>${goal?w(action):this.t('teacher_tools.adaptio')}</a></section>`;
  }
  day(){
    const w=this.word, latest=[...this.lessons].sort(newest), drafts=latest.filter(l=>!l.isPublished), chosen=drafts.length?drafts:latest;
    return html`${this.compose()}<div class="desk-columns">${this.programme()}${this.attention()}</div>
      <section><div class="desk-section-title"><h2>${w(drafts.length?'resume':'prepared')}</h2><a href="#teaching">${w('more')}</a></div>
      ${chosen.length?html`<ul class="desk-list desk-recent">${chosen.slice(0,3).map(row=>this.renderRow(row,[w(isProject(row)?'project':'lesson'),this.groupNames(row)||row.subject,w(row.isPublished?'published':'draft')].filter(Boolean).join(' · ')))}</ul>`:html`<p class="desk-empty">${w('noSaved')}</p>`}</section>
      ${this.development()}`;
  }
  teaching(){
    const w=this.word;
    const rows=[...this.lessons].sort(newest).filter(row=>(this.filter==='all'||(this.filter==='published')===!!row.isPublished) && [titleOf(row),row.subject,this.groupNames(row)].some(value=>(value||'').toLocaleLowerCase().includes(this.search.toLocaleLowerCase().trim())));
    return html`<header class="desk-page-title"><h1>${w('teaching')}</h1><a class="desk-primary" href="#wizard">${studioIcon('plus')}${w('create')}</a></header>
      <div class="desk-teaching-columns"><section><div class="desk-section-title"><h2>${w('plan')}</h2><a href="#timeline">${w('calendar')}</a></div>
      <div class="desk-filters"><nav aria-label=${w('tabs')}>${['all','draft','published'].map(k=>html`<button type="button" aria-pressed=${String(k===this.filter)} @click=${()=>this.filter=k}>${w(k)}</button>`)}</nav>
      <input type="search" aria-label=${w('search')} placeholder=${w('search')} .value=${this.search} @input=${e=>this.search=e.target.value}></div>
      ${rows.length?html`<ul class="desk-list">${rows.map(row=>this.renderRow(row,[w(isProject(row)?'project':'lesson'),this.groupNames(row)||row.subject,w(row.isPublished?'published':'draft')].filter(Boolean).join(' · ')))}</ul>`:html`<p class="desk-empty">${w('noResults')}</p>`}</section>
      <aside class="desk-context"><h2>${w('formats')}</h2><ul class="desk-list">${formatLinks.map(([route,label,icon])=>html`<li><a href=${'#'+route}>${studioIcon(icon)}${w(label)}</a></li>`)}</ul></aside></div>`;
  }
  render(){return html`<div class="ante-studio cabinet-desk" data-tour="dashboard-header">${this.partial?html`<p role="alert">${this.t('studio.data_error')}</p>`:nothing}
    ${this.loading?html`<p role="status">${this.t('common.loading')}</p>`:this.screen==='teaching'?this.teaching():this.day()}</div>`;}
}
customElements.define('professor-dashboard-view',ProfessorDashboardView);
