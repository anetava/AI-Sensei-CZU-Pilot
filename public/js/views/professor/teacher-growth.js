import { LitElement, html, nothing } from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import { auth } from '../../firebase-init.js';
import { onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { professionalWorkspace, supportTopics } from '../../services/professional-growth.js';
import { teachingSignals } from '../../services/teaching-signals.js';
import { watchUnreadConversations } from '../../services/teacher-unread.js';
import { downloadGrowthPortfolio } from '../../services/growth-export.js';
import { careerRoutes, learningPaths } from '../../shared/teacher-learning.mjs';
import { competencyGroups } from '../../shared/teacher-competencies.mjs';
import { professionalJourneys, nextGrowthStep } from '../../shared/journeys/professional.mjs';
import '../../components/module-guide.js';
import './growth-plan.js';
import './growth-rehearsal.js';
import './growth-spatial.js';
import './growth-coach.js';
import './growth-school.js';
import './university-frameworks.js';

const tabs={today:'Dnes',start:'Adaptační plán',skills:'Kompetence',goals:'Rozvojové cíle',training:'Nácvik a pozorování',
    portfolio:'Moje portfolio',mentor:'Mentoring',coach:'Profesní kouč',community:'Sborovna',placements:'Odborné stáže',priorities:'Moje pracovní priority',alerts:'Upozornění'};
const performances={real:'Reálná výuka',observed:'Pozorování skutečné výuky',simulated:'Simulovaný nácvik',development:'Profesní rozvoj'};
const categories={lesson:'Příprava výuky',material:'Metodický materiál',project:'Projekt',innovation:'Inovace ve výuce',observation:'Hospitace',rehearsal:'Microteaching',reflection:'Reflexe',education:'Vzdělávání',placement:'Odborná stáž',certificate:'Certifikát',publication:'Publikace',evidence:'Doklad z výuky'};
const readForm = form=>Object.fromEntries(new FormData(form));
const uuid=()=>crypto.randomUUID();
const dateAfter = days => {const d=new Date();d.setDate(d.getDate()+days);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');};
const options = (pairs,selected) => pairs.map(([v,l])=>html`<option value=${v} ?selected=${v===selected}>${l}</option>`);
const field = (label,name,value='',required=false,kind='textarea')=>html`<label>${label}${kind==='textarea'?
    html`<textarea name=${name} maxlength="4000" ?required=${required} .value=${value}></textarea>`:
    html`<input type=${kind} name=${name} maxlength="200" ?required=${required} .value=${value}>`}</label>`;
const choose=(label,name,entries,value)=>html`<label>${label}<select name=${name}>${options(entries,value)}</select></label>`;
const anchor=(page,label,style='growth-secondary')=>html`<a class=${style} href=${'#adaptio/'+page}>${label}</a>`;

class TeacherGrowth extends LitElement {
    static properties={ section:{type:String}, lessons:{attribute:false}, page:{state:true}, rows:{state:true},school:{state:true},pairs:{state:true},
        loading:{state:true},busy:{state:true},error:{state:true},note:{state:true},goalId:{state:true},pathId:{state:true},
        evidenceId:{state:true},suggestion:{state:true},picks:{state:true},signals:{state:true},signalsError:{state:true},signalsBusy:{state:true},
        messages:{state:true},messagesError:{state:true},request:{state:true},noticeFilter:{state:true},priorityId:{state:true},schoolError:{state:true}};
    createRenderRoot(){return this;}
    constructor(){super();this.page='today';this.messages=[];this.rows=[];this.pairs=[];this.picks=[];this.signals=[];this.signalsBusy=false;this.noticeFilter='open';this.serial=0;this.noticeSerial=0;this.lessons=[];this.loading=true;this.syncHash=()=>this.route();}
    connectedCallback(){
        super.connectedCallback();window.addEventListener('hashchange',this.syncHash);this.route();
        this.unsubscribe=onAuthStateChanged(auth,async user=>{
            const n=++this.serial;
            this.uid=user?.uid;this.api=user?professionalWorkspace(user.uid):null;
            this.rows=[];this.pairs=[];this.picks=[];this.school=null;this.request=null;this.signals=[];this.suggestion=null;this.evidenceId=null;this.goalId=null;
            this.pathId=null;this.priorityId=null;this.noticeFilter='open';this.note='';this.busy=false;this.watchInbox();
            if(this.api)await this.load(n);else this.loading=false;
        });
    }
    disconnectedCallback(){this.serial++;this.noticeSerial++;this.stopInbox?.();this.unsubscribe?.();window.removeEventListener('hashchange',this.syncHash);super.disconnectedCallback();}
    updated(changed){if(changed.has('section'))this.route();}
    route(){
        const [view,sub,agent]=location.hash.slice(1).split('/');
        this.initialAgent=agent || 'growth';this.requestUpdate();
        const tab=({'growth-portfolio':'portfolio','growth-alerts':'alerts',notifications:'alerts'})[view] || (view==='adaptio'?sub:this.section);
        const next=Object.hasOwn(tabs,tab)?tab:'today';
        if(this.page!==next){this.page=next;this.note='';this.error='';this.watchInbox();if(next==='alerts' && this.api)this.loadSignals();}
    }
    watchInbox(){
        this.stopInbox?.();this.stopInbox=null;this.messages=[];this.messagesError=false;
        if(this.page==='alerts' && this.uid)this.stopInbox=watchUnreadConversations(this.uid,
            rows=>{this.messages=rows;},()=>{this.messagesError=true;});
    }
    async load(n=this.serial){
        this.loading=true;this.error='';this.schoolError='';
        try{
            const records=await this.api.privateRecords();if(this.serial!==n)return;
            this.rows=records.sort((a,b)=>(b.updatedAt?.seconds || 0)-(a.updatedAt?.seconds || 0)||a.id.localeCompare(b.id));
            try{
                const school=await this.api.school();if(this.serial!==n)return;
                this.school=school;
                if(school?.role==='teacher'){
                    const [pairs,request]=await Promise.all([this.api.pairs(school),this.api.request(school)]);
                    if(this.serial!==n)return;this.pairs=pairs;this.request=request;
                }
            }catch{if(this.serial===n)this.schoolError='Školní část se nepodařilo načíst. Soukromé záznamy můžete používat dál.';}
            if(this.page==='alerts')this.loadSignals();
        }catch(e){if(this.serial===n)this.error=e.message || 'Soukromé záznamy se nepodařilo načíst.';}
        finally{if(this.serial===n)this.loading=false;}
    }
    async loadSignals(){
        const n=++this.noticeSerial,uid=this.uid;
        this.signalsBusy=true;this.signalsError='';
        try{
            const items=await teachingSignals(uid);
            const upcoming=[];
            if(this.school?.role==='teacher')for(const p of this.pairs){
                for(const m of await this.api.meetings(this.school,p)){
                    if(m.due && m.due<=dateAfter(7) && !m.verification)upcoming.push({id:'meeting-'+m.id,title:m.title,source:'Termín společného mentorského zápisu',count:1,
                        limit:'Termín podle dohody dvojice: '+m.due,next:'Otevřete zápis a upřesněte další krok.',href:'#adaptio/mentor',priority:'normal'});
                }
            }
            if(this.uid===uid && n===this.noticeSerial)this.signals=[...items,...upcoming];
        }catch(e){if(n===this.noticeSerial)this.signalsError=e.message || 'Podklady nebylo možné načíst.';}
        finally{if(n===this.noticeSerial)this.signalsBusy=false;}
    }
    async save(detail,message='Záznam byl uložen.',onSuccess){
        if(this.busy||!this.api)return;
        const {id,type,title,fields,version}=detail;const n=this.serial;this.busy=true;this.note='';this.error='';
        try{
            await this.api.savePrivate(type,id,version,title,fields);
            if(n!==this.serial)return;
            const rows=await this.api.privateRecords();if(n!==this.serial)return;
            this.rows=rows.sort((a,b)=>(b.updatedAt?.seconds||0)-(a.updatedAt?.seconds||0)||a.id.localeCompare(b.id));
            this.note=message;onSuccess?.();
        }catch(e){if(n===this.serial)this.error=e.message || 'Uložení selhalo. Zápis zůstává ve formuláři.';}
        finally{if(n===this.serial)this.busy=false;}
    }
    record(type,id,version=0){return this.rows.find(r=>r.id===id && r.type===type) || {id,type,title:'',version,fields:{}};}
    goal(){
        const goals=this.rows.filter(r=>r.type==='goal');
        return goals.find(r=>r.id===this.goalId) || goals.find(r=>r.fields.status!=='done') || goals[0];
    }
    path(){const profile=this.record('profile','career');return learningPaths.find(p=>p.id===(this.pathId || this.goal()?.fields.pathId || careerRoutes.find(c=>c.id===profile.fields.route)?.pathId)) || learningPaths[0];}
    header(){
        if(this.page==='alerts')return html`<header><h1 class="growth-title">Centrum upozornění</h1></header>`;
        const primary=['today','goals','training','portfolio','mentor'];
        const more=Object.entries(tabs).filter(([id])=>!primary.includes(id)&&id!=='alerts');
        return html`<header><p class="growth-meta">ADAPTIO · ${this.school?.name || 'Osobní kabinet učitele'}</p>
        <h1 class="growth-title">${this.page==='today'?'Můj profesní rozvoj':tabs[this.page]}</h1></header>
        <nav class="adaptio-route" aria-label="Profesní rozvoj">${primary.map(v=>html`<a href=${'#adaptio/'+v} aria-current=${this.page===v?'page':nothing}>${tabs[v]}</a>`)}
          <details><summary>${more.some(([id])=>id===this.page)?tabs[this.page]:'Další možnosti'}</summary><div>
          ${more.map(([v,l])=>html`<a href=${'#adaptio/'+v} @click=${e=>{e.currentTarget.closest('details').open=false;}} aria-current=${this.page===v?'page':nothing}>${l}</a>`)}</div></details>
          <a class="adaptio-notices" href="#notifications">Upozornění</a></nav>`;
    }
    today(){
        const profile=this.record('profile','career'),fields=profile.fields,route=careerRoutes.find(c=>c.id===fields.route)||careerRoutes[0],goal=this.goal();
        const path=learningPaths.find(p=>p.id===goal?.fields.pathId) || this.path();
        const priority=this.rows.filter(r=>r.type==='priority' && r.fields.status!=='done').sort((a,b)=>(a.fields.due||'9999').localeCompare(b.fields.due||'9999'))[0];
        const step=nextGrowthStep(goal,this.rows);
        const evidence=this.rows.find(r=>goal && r.type==='evidence' && r.fields.goalId===goal.id && r.fields.performance==='real');
        return html`<div class="growth-layout adaptio-today"><section class="growth-section adaptio-next"><h2>Váš další krok</h2>
        ${goal?html`<p class="growth-meta">Váš rozvojový cíl</p><h3>${goal.title}</h3><p>${goal.fields.summary}</p><p>${goal.fields.nextStep}</p>
        ${step==='finish'?html`<p class="growth-meta">Cíl je uzavřený.</p><a class="growth-primary" href="#adaptio/goals"
            @click=${()=>{this.goalId='';this.pathId='';}}>Stanovit navazující cíl</a>`:
        step==='review'?html`<p>${evidence.title}</p><div class="growth-actions"><button class="growth-primary" @click=${()=>{
            this.suggestion=null;this.evidenceId=evidence.id;location.hash='adaptio/portfolio';
        }}>Otevřít doklad a doplnit reflexi</button>
        ${evidence.fields.reflection?.trim()?html`<button class="growth-secondary" ?disabled=${this.busy}
            @click=${()=>this.save({...goal,fields:{...goal.fields,status:'done'}},'Rozvojový cíl byl uzavřen.',()=>{this.goalId=goal.id;})}>Uzavřít vyhodnocený cíl</button>`:nothing}</div>`:
        step==='apply'?html`<button class="growth-primary" @click=${()=>this.recordClassroomEvidence(path,goal)}>Zapsat výsledek z hodiny</button>`:
        html`<a href="#adaptio/training" class="growth-primary" @click=${()=>{this.pathId=path.id;}}>Otevřít doporučený nácvik</a>`}`:
        html`<p>Vyberte jednu situaci z poslední hodiny, kterou chcete příště zvládnout lépe.</p>${anchor('goals','Stanovit první cíl','growth-primary')}`}
        ${step!=='finish'?html`<h3>Doporučená mikrolekce</h3><p>${path.title}</p>
        <a href="#adaptio/training" class="growth-secondary" @click=${()=>{this.pathId=path.id;}}>Přejít k mikrolekci</a>`:nothing}
        ${priority?html`<h3>Nejbližší vlastní úkol</h3><p>${priority.title} · ${priority.fields.due}</p>${anchor('priorities','Otevřít pracovní priority')}`:nothing}</section>
        <section class="growth-section adaptio-trail"><h2>Moje profesní cesta</h2>
        <ol>${professionalJourneys.today.steps.map((item,index,steps)=>html`<li aria-current=${step===item.id?'step':nothing}
            class=${index<steps.findIndex(s=>s.id===step)?'completed':''}><span></span><div><strong>${item.label}</strong>
            ${item.id===step?html`<p>${item.task}</p>`:nothing}</div></li>`)}</ol>
        <details><summary>Moje profesní zaměření</summary><form class="growth-form" @submit=${e=>{e.preventDefault();this.save({...profile,title:'Moje profesní cesta',fields:readForm(e.target)});}}>
        ${choose('Profesní role','route',careerRoutes.map(c=>[c.id,c.title]),route.id)}
        ${field('Předměty a zaměření','subject',fields.subject||'',false,'text')}
        ${field('V čem se mi daří a kde potřebuji podporu','summary',fields.summary||'')}
        <button class="growth-primary" ?disabled=${this.busy}>Uložit mou cestu</button></form>
        <p class="growth-note">${route.focus}</p></details></section></div>
        <details class="growth-section"><summary>Ukázka dokončeného rozvojového cíle</summary>
          <ante-module-guide .guide=${professionalJourneys.today} .step=${step} audience="teacher"></ante-module-guide></details>`;
    }
    goals(){
        const goals=this.rows.filter(r=>r.type==='goal'),g=this.record('goal',this.goalId || ''),f=g.fields;
        return html`<ante-module-guide .guide=${professionalJourneys.goals} .step=${g.version?'revisit':'define'} audience="teacher"></ante-module-guide>
        <div class="growth-layout"><section class="growth-section"><h2>Uložené cíle</h2>
        <button class="growth-secondary" @click=${()=>{this.goalId='';this.pathId='';}}>Nový cíl</button>
        <ul class="growth-list">${goals.map(r=>html`<li><button class="growth-secondary" @click=${()=>{this.goalId=r.id;this.pathId=r.fields.pathId;}}>${r.title}</button><p class="growth-meta">${[r.fields.status==='done'?'Uzavřeno':'Otevřeno',r.fields.due].filter(Boolean).join(' · ')}</p></li>`)}</ul>
        ${!goals.length?html`<p>Zatím nemáte uložený vlastní cíl.</p>`:nothing}</section>
        <section class="growth-section"><form class="growth-form" @submit=${e=>{e.preventDefault();const {title,...fields}=readForm(e.target);const id=g.id || uuid();
            this.save({id,type:'goal',title,fields:{...f,...fields},version:g.version},'Rozvojový cíl byl uložen.',()=>{this.goalId=id;this.pathId=fields.pathId;});}}>
        <h2>${g.version?'Upravit cíl':'Můj nový cíl'}</h2>${field('Název cíle','title',g.title,true,'text')}
        ${field('Co jsem zaznamenal/a ve výuce','summary',f.summary||'',true)}
        ${field('Co příště vyzkouším a podle čeho poznám změnu','nextStep',f.nextStep||'',true)}
        ${choose('Metodická cesta','pathId',learningPaths.map(p=>[p.id,p.title]),f.pathId || this.path().id)}
        ${field('Termín vyhodnocení','due',f.due||'',false,'date')}
        ${g.version?choose('Stav cíle','status',[['open','Otevřený'],['done','Uzavřený']],f.status||'open'):nothing}
        <button class="growth-primary" ?disabled=${this.busy}>Uložit rozvojový cíl</button>
        </form></section></div>`;
    }
    training(){
        const p=this.path(),chosen=this.goal(),goal=chosen?.fields.status==='done'?undefined:chosen;
        const attempts=this.rows.filter(r=>r.type==='rehearsal' && r.fields.pathId===p.id);
        return html`<section class="growth-section"><h2>Metodická mikrolekce</h2><label>Vybraná mikrolekce<select @change=${e=>{this.pathId=e.target.value;}}>${options(learningPaths.map(x=>[x.id,x.title]),p.id)}</select></label>
        ${goal?html`<p class="growth-meta">Váš cíl · ${goal.title}</p>`:nothing}<h3>${p.title}</h3><p>${p.lesson}</p>
        <div class="growth-prompt"><h4>Příklad z výuky</h4><p>${p.example}</p></div><p><a href=${p.sourceUrl} target="_blank" rel="noopener noreferrer">Metodický zdroj</a></p>
        <growth-rehearsal .uid=${this.uid} .goalId=${goal?.id} .initialMode=${this.initialAgent==='recording'?'recording':'simulation'}
        @growth-media-changed=${e=>{this.rows=this.rows.map(r=>r.id===e.detail.id?e.detail:r);}} .path=${p} .attempts=${attempts} .saving=${this.busy}
        @growth-save-attempt=${e=>this.save({id:uuid(),type:'rehearsal',version:0,title:e.detail.title,fields:{...e.detail.fields,goalId:goal?.id||''}},'Pokus je uložený v soukromé historii. Do portfolia ho můžete přijmout samostatně.')}></growth-rehearsal>
        <details class="growth-section"><summary>3D nácvik · uspořádání prostoru v gastronomii</summary><growth-spatial .busy=${this.busy} @growth-save-attempt=${e=>this.save({id:uuid(),type:'rehearsal',version:0,title:e.detail.title,fields:{...e.detail.fields,goalId:goal?.id||''}},'Prostorový nácvik byl uložen do soukromé historie.')}></growth-spatial></details>
        <h3>Použití v příští hodině</h3><p>${p.experiment}</p><p>${p.check}</p>
        <button class="growth-secondary" @click=${()=>this.recordClassroomEvidence(p,goal)}>Zapsat doklad z reálné hodiny</button></section>`;
    }
    recordClassroomEvidence(path,goal){this.draftEvidence({title:path.title,fields:{performance:'real',sourceTitle:path.title,pathId:path.id,goalId:goal?.id||''}});}
    draftEvidence(s){this.suggestion=s;this.evidenceId='';location.hash='adaptio/portfolio';}
    async exportSelected(){
        const selected=this.rows.filter(r=>r.type==='evidence' && this.picks.includes(r.id));
        this.busy=true;this.error='';try{await downloadGrowthPortfolio(selected,auth.currentUser?.displayName || this.school?.displayName || 'Učitel');this.note='Vybrané doklady byly připraveny do PDF.';}
        catch(e){this.error=e.message || 'PDF se nepodařilo vytvořit.';}finally{this.busy=false;}
    }
    portfolio(){
        const approved=this.rows.filter(r=>r.type==='evidence'),r=this.record('evidence',this.evidenceId||''),draft=this.suggestion;
        const f=r.version?r.fields:(draft?.fields || {}),title=r.version?r.title:draft?.title || '';
        const accepted=new Set(approved.map(v=>v.fields.sourceId).filter(Boolean));
        const recent=this.rows.filter(v=>['rehearsal','milestone','competency'].includes(v.type)&&!accepted.has(v.id));
        const lessons=(this.lessons||[]).filter(l=>l.ownerId===this.uid && !accepted.has('lesson-'+l.id));
        const selected=approved.filter(v=>this.picks.includes(v.id));
        const guide=selected.length?{...professionalJourneys.portfolio,example:{kind:'live',title:'Váš výběr pro PDF',rows:selected.map(v=>({
            label:v.title,value:[performances[v.fields.performance],categories[v.fields.category]].filter(Boolean).join(' · ') || 'Přijatý doklad'
        }))}}:professionalJourneys.portfolio;
        const step=selected.length?'export':approved.length && !draft && this.evidenceId!==''?'select':'capture';
        return html`<ante-module-guide .guide=${guide} .step=${step} audience="teacher"></ante-module-guide>
        <section class="growth-section"><h2>Moje profesní portfolio</h2><p>Zaškrtněte doklady, které chcete zahrnout do PDF.</p>
        <h3>Přijaté doklady</h3>${approved.length?html`<ul class="adaptio-gallery">${approved.map(v=>html`<li>
          <p class="growth-meta">${performances[v.fields.performance]||'Profesní výsledek'}</p><h4>${v.title}</h4>
          <p class="adaptio-excerpt">${v.fields.evidence||v.fields.summary}</p>
          <p class="growth-meta">${[categories[v.fields.category],v.fields.academicCriterionTitle||competencyGroups.flatMap(g=>g.items).find(s=>s.id===v.fields.competency)?.title].filter(Boolean).join(' · ')}</p>
          <div class="growth-actions"><label><input type="checkbox" aria-label=${v.title} .checked=${this.picks.includes(v.id)}
            @change=${e=>{this.picks=e.target.checked?[...this.picks,v.id]:this.picks.filter(id=>id!==v.id);}}> Zahrnout do PDF</label>
            <button type="button" class="growth-secondary" @click=${()=>{this.evidenceId=v.id;this.suggestion=null;}}>Upravit doklad</button></div>
        </li>`)}</ul>`:html`<p>První doklad můžete převzít z nácviku nebo vytvořit z vlastní hodiny.</p>`}
        <h3>Navržené doklady</h3>${!recent.length&&!lessons.length?html`<p>Zatím není co nabídnout. Můžete přidat vlastní doklad níže.</p>`:nothing}
        <ul class="growth-list">${recent.slice(0,12).map(v=>html`<li><button class="growth-secondary" @click=${()=>this.draftEvidence({title:v.title,fields:{sourceId:v.id,sourceTitle:v.title,performance:v.fields.performance || 'development',summary:v.fields.reflection || v.fields.evidence || '',pathId:v.fields.pathId||'',goalId:v.fields.goalId||'',category:v.type==='rehearsal'?'rehearsal':'reflection',competency:v.fields.competency||''}})}>Připravit doklad · ${v.title}</button></li>`)}
        ${lessons.slice(0,6).map(l=>html`<li><button class="growth-secondary" @click=${()=>this.draftEvidence({title:l.title||l.topic,fields:{sourceId:'lesson-'+l.id,sourceTitle:l.title||l.topic,performance:'development',category:'lesson'}})}>Připravit doklad · ${l.title||l.topic}</button></li>`)}</ul>
        <div class="growth-actions"><button class="growth-primary" ?disabled=${!this.picks.length||this.busy} @click=${this.exportSelected}>Stáhnout vybrané doklady v PDF</button>
        <button class="growth-secondary" @click=${()=>{this.evidenceId='';this.suggestion=null;}}>Nový vlastní doklad</button></div></section>
        <section class="growth-section"><form class="growth-form" @submit=${e=>{e.preventDefault();const {title,...fields}=readForm(e.target),id=r.id||uuid();
        this.save({id,type:'evidence',title,version:r.version,fields:{...f,...fields}},'Doklad byl přijat do soukromého portfolia.',()=>{this.suggestion=null;this.evidenceId=id;});}}>
        <h3>${r.version?'Úprava dokladu':'Přijetí dokladu'}</h3>${field('Název dokladu','title',title,true,'text')}
        ${choose('Původ výkonu','performance',Object.entries(performances).filter(([id])=>!f.sourceId || !['simulated','observed'].includes(f.performance) || id===f.performance),f.performance||'real')}
        ${choose('Druh dokladu','category',Object.entries(categories),f.category||'evidence')}
        ${f.academicCriterionId?html`<p><strong>${f.academicFrameworkTitle} · verze ${f.academicFrameworkVersion}</strong><br>${f.academicCriterionTitle}</p>
        <p>${f.academicCriterionText}</p><p>Vhodný doklad · ${f.academicEvidenceDescription}</p>`:
        html`<label>Kompetence doložená tímto záznamem<select name="competency"><option value="">Bez přiřazení</option>${competencyGroups.map(group=>html`<optgroup label=${group.title}>${options(group.items.map(s=>[s.id,s.title]),f.competency)}</optgroup>`)}</select></label>`}
        ${field('Konkrétní důkaz nebo popis podkladu','evidence',f.evidence || f.summary || '',true)}
        ${field('Reflexe výsledku','reflection',f.reflection||'')}${field('Další krok','nextStep',f.nextStep||'')}
        <button class="growth-primary" ?disabled=${this.busy}>${r.version?'Uložit úpravu dokladu':'Přijmout do mého portfolia'}</button></form></section>`;
    }
    priorities(){
        const pr=this.record('priority',this.priorityId||'');
        return html`<ante-module-guide .guide=${professionalJourneys.priorities} .step=${pr.version?'close':'plan'} audience="teacher"></ante-module-guide>
        <section class="growth-section"><h2>Soukromý plán úkolů</h2>
        <ul class="growth-list">${this.rows.filter(r=>r.type==='priority').map(r=>html`<li><button class="growth-secondary" @click=${()=>{this.priorityId=r.id;}}>${r.title}</button> · ${r.fields.due} · ${r.fields.status==='done'?'Uzavřeno':'Otevřeno'}</li>`)}</ul>
        <button class="growth-secondary" @click=${()=>{this.priorityId='';}}>Přidat nový úkol</button>
        <form class="growth-form" @submit=${e=>{e.preventDefault();const {title,...fields}=readForm(e.target),id=pr.id||uuid();this.save({id,type:'priority',title,fields,version:pr.version},'Soukromý úkol byl uložen.',()=>{this.priorityId=id;});}}>
        ${field('Pracovní priorita','title',pr.title,true,'text')}${field('Co potřebuji k dokončení','summary',pr.fields.summary||'')}
        ${field('Můj termín','due',pr.fields.due||'',false,'date')}${choose('Stav úkolu','status',[['open','Otevřeno'],['done','Uzavřeno']],pr.fields.status)}
        <button class="growth-primary" ?disabled=${this.busy}>Uložit pracovní prioritu</button></form></section>`;
    }
    notices(){
        const prefs=this.rows.filter(r=>r.type==='notice');
        const own=this.rows.filter(r=>['priority','goal','milestone'].includes(r.type) && (r.fields.due||r.fields.dueDate) && (r.fields.due||r.fields.dueDate)<=dateAfter(7) && !['done','complete','Reflektováno'].includes(r.fields.status)).map(r=>({
            id:'own-'+r.id,title:r.title,priority:'normal',source:'Váš vlastní plán',count:1,limit:'Podle termínu uvedeného ve Vašem zápisu: '+(r.fields.due||r.fields.dueDate),
            next:'Zkontrolujte domluvený krok.',href:'#adaptio/'+({goal:'goals',milestone:'start',priority:'priorities'})[r.type]}));
        const all=[...this.messages,...this.signals,...own].map(signal=>{
            const rec=prefs.find(r=>r.id==='notice-'+signal.id) || {id:'notice-'+signal.id,version:0,fields:{}};
            const state=rec.fields.signature===String(signal.count)+'/'+signal.limit ? rec.fields : {};
            return {signal,rec,state,paused:state.status==='closed'||(state.until && state.until>dateAfter(0))};
        });
        const items=all.filter(r=>Boolean(r.paused)===(this.noticeFilter==='later')).sort((a,b)=>Number(b.state.priority==='high'||b.signal.priority==='high')-Number(a.state.priority==='high'||a.signal.priority==='high'));
        const update=(r,patch)=>this.save({id:r.rec.id,type:'notice',title:r.signal.title.slice(0,200),version:r.rec.version,
            fields:{...r.state,...patch,signature:String(r.signal.count)+'/'+r.signal.limit}},'Předvolba podnětu byla uložena.');
        return html`<section class="growth-section"><p>Zprávy od studentů, odevzdané práce a vaše termíny.</p>
        <div class="growth-actions"><button class="growth-secondary" @click=${()=>{this.noticeFilter='open';}}>K řešení</button><button class="growth-secondary" @click=${()=>{this.noticeFilter='later';}}>Odložené a uzavřené</button><button class="growth-secondary" @click=${this.loadSignals}>Obnovit podklady</button></div>
        ${this.signalsError?html`<p class="growth-error" role="alert">${this.signalsError}</p>`:nothing}
        ${this.messagesError?html`<p class="growth-error" role="alert">Některé konverzace se nepodařilo načíst.</p>`:nothing}
        ${this.signalsBusy?html`<p role="status">Načítání podkladů…</p>`:!items.length&&!this.signalsError&&!this.messagesError?html`<p>Pro tento výběr nejsou aktuální podněty.</p>`:nothing}
        ${items.map(r=>html`<article class="growth-record"><h3>${r.signal.title}</h3><p>${r.signal.source} · Počet pozorování: ${r.signal.count}</p><p class="growth-meta">${r.signal.limit}</p>
        <p>${r.signal.next}</p><div class="growth-actions"><a class="growth-primary" href=${r.signal.href}>${r.signal.href.endsWith('/chat')?'Otevřít konverzaci':'Otevřít podklad'}</a>
        ${r.paused?html`<button @click=${()=>update(r,{status:'open',until:''})}>Znovu otevřít</button>`:
        html`<button @click=${()=>update(r,{priority:r.state.priority==='high'?'normal':'high'})}>${r.state.priority==='high'?'Běžná priorita':'Zvýšit prioritu'}</button>
        <button @click=${()=>update(r,{until:dateAfter(7),status:'snoozed'})}>Odložit na týden</button><button @click=${()=>update(r,{status:'closed'})}>Uzavřít</button>`}</div></article>`)}</section>`;
    }
    support(){
        if(this.school?.role!=='teacher')return nothing;
        return html`<section class="growth-section"><h3>O jakou metodickou podporu stojím?</h3><p>Vedení dostane četnost tématu až při nejméně pěti volbách učitelů. Vaše reflexe ani popis cíle se neposílají.</p>
        <form class="growth-form" @submit=${async e=>{e.preventDefault();if(this.busy)return;const topic=readForm(e.target).topic;this.busy=true;
            try{if(topic||this.request)await this.api.setRequest(this.school,topic,this.request);this.request=await this.api.request(this.school);this.note=topic?'Téma bylo zařazeno do souhrnu.':'Volba byla odvolána.';}
            catch(err){this.error=err.message;}finally{this.busy=false;}}}>
        ${choose('Dobrovolná volba tématu','topic',[['','Bez volby'],...Object.entries(supportTopics)],this.request?.topic||'')}
        <button class="growth-secondary" ?disabled=${this.busy}>Uložit volbu podpory</button></form></section>`;
    }
    body(){
        switch(this.page){
            case 'today':return html`${this.today()}${this.support()}`;
            case 'goals':return this.goals();
            case 'skills':case 'start':{
                const plan=html`<growth-plan .uid=${this.uid} .view=${this.page} .records=${this.rows} .pairs=${this.pairs} .people=${this.pairs.map(p=>({id:p.mentorId,displayName:p.mentorName}))} .busy=${this.busy}></growth-plan>`;
                if(this.page==='start')return plan;
                const academic=this.record('profile','career').fields.route==='academic' && ['admin','teacher'].includes(this.school?.role);
                return html`<university-frameworks .guided=${academic} .school=${this.school} .uid=${this.uid} @growth-academic-evidence=${e=>this.draftEvidence(e.detail)}></university-frameworks>
                    ${academic?html`<details class="growth-section"><summary>Další rámce pro výuku</summary>${plan}</details>`:plan}`;
            }
            case 'training':return this.training();
            case 'portfolio':return this.portfolio();
            case 'priorities':return this.priorities();
            case 'alerts':return this.notices();
            case 'coach':return html`<growth-coach .initialAgent=${this.initialAgent} .records=${this.rows} .uid=${this.uid} .busy=${this.busy}></growth-coach>`;
            default:return html`<growth-school .api=${this.api} .school=${this.school} .uid=${this.uid} .view=${this.page}></growth-school>`;
        }
    }
    render(){
        return html`<style>
          teacher-growth .adaptio-route{display:flex;flex-wrap:wrap;align-items:center;gap:.2rem .7rem;border-bottom:1px solid var(--gr-line)}
          teacher-growth .adaptio-route a,teacher-growth .adaptio-route summary{display:inline-flex;align-items:center;min-height:2.75rem;color:var(--gr-muted);font-weight:600;cursor:pointer;text-decoration:none}
          teacher-growth .adaptio-route [aria-current=page]{color:var(--gr-accent);box-shadow:inset 0 -3px var(--gr-accent)}
          teacher-growth .adaptio-route details{position:relative}
          teacher-growth .adaptio-route summary::after{content:'⌄';padding-left:.3rem}
          teacher-growth .adaptio-route details>div{position:absolute;z-index:4;display:grid;min-width:13rem;background:var(--gr-paper);padding:.5rem .85rem;border:1px solid var(--gr-line)}
          teacher-growth .adaptio-route .adaptio-notices{margin-inline-start:auto}
          teacher-growth .adaptio-next{border-inline-start:4px solid var(--gr-accent);border-radius:.3rem;padding:clamp(1.05rem,3vw,2.2rem)}
          teacher-growth .adaptio-trail{background:var(--gr-tint);border-radius:.3rem}
          teacher-growth .adaptio-trail ol{list-style:none;padding:0}
          teacher-growth .adaptio-trail li{display:grid;grid-template-columns:1rem 1fr;column-gap:.8rem;position:relative;padding-block:.3rem .85rem}
          teacher-growth .adaptio-trail li:not(:last-child)::before{position:absolute;content:'';inset-inline-start:.35rem;inset-block:.86rem -.5rem;border-left:1px solid var(--gr-field)}
          teacher-growth .adaptio-trail li>span{display:block;width:.76rem;height:.76rem;margin-top:.35rem;border:2px solid var(--gr-field);border-radius:50%;background:var(--gr-paper);z-index:1}
          teacher-growth .adaptio-trail li[aria-current] span,teacher-growth .adaptio-trail li.completed span{border-color:var(--gr-accent);background:var(--gr-accent)}
          teacher-growth .adaptio-trail li[aria-current] strong{color:var(--gr-accent)}
          teacher-growth .adaptio-gallery{list-style:none;padding:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,17rem),1fr));gap:1rem}
          teacher-growth .adaptio-gallery li{display:grid;min-width:0;gap:.65rem;align-content:start;padding:1.15rem;border:1px solid var(--gr-line);border-top:3px solid var(--gr-accent);background:var(--gr-paper)}
          teacher-growth .adaptio-gallery h4{font:500 1.65rem/1.1 Georgia,serif;color:var(--gr-ink)}
          teacher-growth .adaptio-excerpt{display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden}
          @media(max-width:600px){teacher-growth .adaptio-route details>div{position:relative;min-width:0}teacher-growth .adaptio-route .adaptio-notices{margin-inline-start:0}}
        </style><div class="growth-workspace" @growth-save-record=${e=>this.save(e.detail)}>${this.header()}
        ${this.error||this.schoolError?html`<p class="growth-error" role="alert">${this.error||this.schoolError} <button type="button" class="growth-secondary" @click=${()=>this.load()}>Obnovit přehled</button></p>`:nothing}
        <p class="growth-status" role="status">${this.loading?'Načítání profesního kabinetu…':this.busy?'Ukládání…':this.note}</p>
        ${this.loading?nothing:this.body()}</div>`;
    }
}
customElements.define('teacher-growth',TeacherGrowth);
