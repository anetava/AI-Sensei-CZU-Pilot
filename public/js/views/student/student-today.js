import {LitElement, html, css, nothing} from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import {collection, doc, getDoc, getDocs, limit, orderBy, query, where} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import {auth, db} from '../../firebase-init.js';
import {translationService} from '../../utils/translation-service.js';
import {studentAlerts} from '../../services/student-alerts.js';
import {scorePercent} from '../../services/score-units.mjs';
import {lessonStart, isUpcomingLesson} from '../../shared/journeys/lessons.mjs';
import {currentMilestone,validLab} from '../../project-lab/catalog.mjs';

const words = {
    cs: {
        heading:'Moje studium', next:'Čím začít', start:'Otevřít lekci', revise:'Dopracovat řešení', handIn:'Otevřít zadání', feedback:'Přečíst hodnocení',
        openToday:'Dnes ve výuce', upcoming:'Nejbližší výuka', library:'Všechny lekce', notices:'Všechna upozornění',
        pending:'K odevzdání a dopracování', assigned:'Nové zadání', revision:'K dopracování', reviewed:'Zpětná vazba učitele',
        results:'Moje poslední výsledky', score:'Výsledek', noScore:'Bez číselného hodnocení', quiz:'Kvíz', test:'Test',
        noneScheduled:'Na dnešek nemáte naplánovanou lekci.', noTasks:'V zobrazených fotografických úlohách nemáte práci k odevzdání.',
        noFeedback:'U zobrazených fotografických úloh zatím nemáte nové hodnocení.', noTests:'Až odešlete kvíz nebo test, najdete zde svůj výsledek.',
        photo:'Fotografické zadání', noLesson:'Můžete otevřít přehled svých lekcí.', noTitle:'Výuková lekce', unloaded:'Údaje se nepodařilo načíst.',
        waiting:'Načítání práce…', retry:'Načíst znovu', join:'Připojit se ke třídě', joinHelp:'Kód pro připojení získáte od učitele.',
        studio:'Lekce a projekty', practice:'Odborný výcvik', portfolio:'Moje portfolio', classes:'Moje třídy', limited:'Další zadání najdete v odborném výcviku.',
        missing:'Žádná přiřazená práce', completed:'Učitel posoudil vaši práci', optional:'K procvičení', projects:'Moje projekty',role:'Vybrat týmovou roli',defend:'Dokončit obhajobu',sent:'Obhajoba odevzdána',done:'Úkoly role dokončeny'
    },
    en: {
        heading:'My learning', next:'Start here', start:'Open lesson', revise:'Revise your work', handIn:'Open assignment', feedback:'Read feedback',
        openToday:'Today’s lessons', upcoming:'Coming up', library:'All lessons', notices:'All notifications', pending:'Work to submit or revise',
        assigned:'New assignment',revision:'Revision needed',reviewed:'Teacher feedback',results:'My recent results',score:'Score',noScore:'No numeric score',quiz:'Quiz',test:'Test',
        noneScheduled:'No lessons scheduled today.',noTasks:'No open submissions in the photo assignments shown.',noFeedback:'No new feedback on the photo assignments shown.',
        noTests:'Your results will appear here after you submit a quiz or test.',photo:'Photo assignment',noLesson:'You can browse your assigned lessons.',noTitle:'Lesson',
        unloaded:'The data could not be loaded.',waiting:'Loading your work…',retry:'Try again',join:'Join a class',joinHelp:'Ask your teacher for the class code.',
        studio:'Lessons and projects',practice:'Practical work',portfolio:'My portfolio',classes:'My classes',limited:'See practical work for additional assignments.',
        missing:'No assigned work',completed:'Your teacher has reviewed your work',optional:'Practise',projects:'My projects',role:'Choose a team role',defend:'Complete your defence',sent:'Defence submitted',done:'Role tasks completed'
    },
    'pt-br': {
        heading:'Meus estudos',next:'Por onde começar',start:'Abrir aula',revise:'Rever o trabalho',handIn:'Abrir atividade',feedback:'Ler devolutiva',
        openToday:'Aulas de hoje',upcoming:'Próximas aulas',library:'Todas as aulas',notices:'Todas as notificações',pending:'Trabalhos para entregar ou revisar',
        assigned:'Nova atividade',revision:'Revisão necessária',reviewed:'Devolutiva do professor',results:'Meus últimos resultados',score:'Resultado',noScore:'Sem nota numérica',quiz:'Quiz',test:'Prova',
        noneScheduled:'Nenhuma aula agendada para hoje.',noTasks:'Nenhuma entrega pendente nas atividades fotográficas mostradas.',noFeedback:'Sem nova devolutiva nas atividades fotográficas mostradas.',
        noTests:'Seus resultados aparecerão após uma entrega.',photo:'Atividade fotográfica',noLesson:'Você pode consultar as aulas atribuídas.',noTitle:'Aula',
        unloaded:'Não foi possível carregar os dados.',waiting:'Carregando atividades…',retry:'Tentar novamente',join:'Participar de uma turma',joinHelp:'Peça o código ao professor.',
        studio:'Aulas e projetos',practice:'Prática profissional',portfolio:'Meu portfólio',classes:'Minhas turmas',limited:'Veja mais atividades na prática profissional.',
        missing:'Nenhuma atividade atribuída',completed:'Seu trabalho foi avaliado',optional:'Praticar',projects:'Meus projetos',role:'Escolher papel na equipe',defend:'Concluir a defesa',sent:'Defesa entregue',done:'Tarefas do papel concluídas'
    }
};
function submissionTime(row) {
    return row.submittedAt?.toMillis?.() ?? (new Date(row.submittedAt || 0).getTime() || 0);
}
function dateKey(date) {
    return [date.getFullYear(),date.getMonth(),date.getDate()].join('-');
}
function hrefFor(id) {
    return '#student/lesson/'+encodeURIComponent(id);
}
async function recentResults(uid) {
    const rows = await Promise.all(['quiz_submissions','test_submissions'].map(async (path,index) => {
        const snap = await getDocs(query(collection(db,path),where('studentId','==',uid),orderBy('submittedAt','desc'),limit(6)));
        return snap.docs.map(doc => ({...doc.data(),typeLabel:index===0?'quiz':'test'}));
    }));
    return rows.flat().sort((a,b)=>submissionTime(b)-submissionTime(a)).slice(0,6);
}
class StudentToday extends LitElement {
    static properties = {uid:{},language:{},lessons:{attribute:false},profile:{attribute:false},lessonError:{type:Boolean},alerts:{state:true},attempts:{state:true},projects:{state:true}};
    static styles = css`
        :host{display:block;color:var(--studio-ink,#27242a);--line:var(--studio-rule,#d9d3cd);--soft:var(--studio-muted,#605b59);--link:var(--studio-deep,#782d43);--canvas:var(--studio-paper,#fffdf9);--tint:var(--studio-lilac,#f3e8e7);font:1rem/1.53 var(--studio-sans,system-ui,sans-serif)}
        *,*::after,*::before{box-sizing:border-box} .today{max-width:92rem;margin:0 auto}
        header{display:flex;align-items:end;justify-content:space-between;gap:1rem;padding:0 0 1.3rem}.date,small{font-size:.87rem;color:var(--soft)}
        h1,h2,h3,p{margin:0}h1{font-size:clamp(2rem,4vw,3.8rem);letter-spacing:-.05em;line-height:1.04;font-weight:650}h2{font-size:clamp(1.16rem,1.9vw,1.55rem);line-height:1.18;letter-spacing:-.035em;font-weight:650}
        .lead{display:grid;grid-template-columns:minmax(0,1.75fr) minmax(10rem,1fr);background:#33272b;color:#fff4ec;overflow:hidden;border-radius:.45rem;min-height:12.5rem}
        .lead-text{padding:clamp(1.2rem,3vw,2.4rem);align-self:center;display:grid;justify-items:start;gap:.65rem;overflow-wrap:anywhere}
        .lead h2{font-size:clamp(1.55rem,2.8vw,2.6rem);line-height:1.08;max-width:27ch}.lead p{color:#e6d9d8;line-height:1.45;max-width:57ch}.lead small{color:#f3dbdc;font-size:.81rem;letter-spacing:.045em;font-weight:650}
        .lead img{width:100%;height:100%;max-height:17rem;object-fit:cover}.lead a,.lead button{padding:.52rem .9rem;border:1px solid transparent;border-radius:.28rem;background:#f8e9df;color:#402533;font-weight:680;min-height:2.6rem;display:inline-flex;align-items:center;text-decoration:none}
        .layout{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(0,1fr);gap:clamp(1.5rem,4vw,4.5rem);margin-top:2rem}
        section{min-width:0} .group{border-top:1px solid var(--line);margin:0 0 1.7rem;padding-top:1rem}
        .group p{margin:.65rem 0;color:var(--soft)}.group h2{margin-bottom:.55rem}ul{padding:0;margin:0;list-style:none}li{margin:0;border-bottom:1px solid var(--line)}
        .row{padding:.65rem 0;display:flex;justify-content:space-between;gap:.8rem;align-items:center;min-height:3.1rem;text-decoration:none;color:inherit;overflow-wrap:anywhere}
        .row-title{font-weight:620}.row small{display:block}.row .amount{white-space:nowrap;font-variant-numeric:tabular-nums;font-weight:650}
        .link,button.as-link{display:inline-block;color:var(--link);background:none;border:0;padding:.2rem 0;margin-top:.4rem;font:inherit;font-weight:650;text-align:start;text-decoration:underline;text-underline-offset:.2em;cursor:pointer}
        a:hover .row-title{text-decoration:underline}button{font:inherit;cursor:pointer}a:focus-visible,button:focus-visible{outline:3px solid #bb5772;outline-offset:3px}
        nav{display:flex;flex-wrap:wrap;gap:.45rem 1.35rem;align-items:baseline;border-block-start:1px solid var(--line);padding:.7rem 0}
        @media(max-width:680px){header{align-items:flex-start;flex-direction:column;gap:.3rem}.lead{grid-template-columns:minmax(0,1fr) 23%;min-height:11rem}.lead img{min-height:100%}.layout{grid-template-columns:1fr;gap:0;margin-top:1.4rem}.group{margin-bottom:1.35rem}}
        @media(max-width:360px){.lead{grid-template-columns:minmax(0,1fr)}.lead img{display:none}.date{font-size:.8rem}}
    `;
    constructor() {
        super(); this.alerts=null;this.attempts=null;this.generation=0;this.language='cs';
        this.onVisible=()=>{if(!document.hidden){this.load();this.loadProjects();}};
    }
    connectedCallback() {
        super.connectedCallback();
        document.addEventListener('visibilitychange',this.onVisible);
        if(this.hasUpdated){this.load();this.loadProjects();}
    }
    disconnectedCallback() {
        super.disconnectedCallback();this.generation++;this.projectGeneration=(this.projectGeneration||0)+1;clearTimeout(this.release);document.removeEventListener('visibilitychange',this.onVisible);
    }
    willUpdate(changed) {
        if(changed.has('uid')){
            this.alerts=null;
            this.attempts=null;
            this.projects=null;
        }
    }
    updated(changed) {
        if(changed.has('uid') || changed.has('profile') && this.profile?.memberOfGroups?.join('|')!==changed.get('profile')?.memberOfGroups?.join('|'))this.load();
        const key=JSON.stringify([this.uid,...this.assignedProjects().map(row=>row.id)]);
        if(key!==this.projectKey){this.projectKey=key;this.loadProjects();}
        clearTimeout(this.release);
        const now=Date.now(),dates=(this.lessons || []).map(lessonStart).filter(d=>d && d.getTime()>now).map(d=>d.getTime());
        const midnight=new Date();midnight.setHours(24,0,0,0);
        const next=Math.min(midnight.getTime(),...dates);
        this.release=setTimeout(()=>this.requestUpdate(),Math.min(next-now+70,2147483647));
    }
    async load() {
        const generation=++this.generation,uid=this.uid;
        this.alerts=null;this.attempts=null;
        if(!uid || auth.currentUser?.uid!==uid)return;
        const current=()=>this.isConnected && this.generation===generation && uid===auth.currentUser?.uid;
        await Promise.all([['alerts',studentAlerts],['attempts',recentResults]].map(async ([name,read])=>{
            try {const value=await read(uid);if(current())this[name]={value};}
            catch{if(current())this[name]={failed:true};}
        }));
    }
    assignedProjects() {
        return (this.lessons || []).filter(lesson=>Array.isArray(lesson.projectData?.roles) && !isUpcomingLesson(lesson)).slice(0,6);
    }
    async loadProjects() {
        const generation=this.projectGeneration=(this.projectGeneration||0)+1, uid=this.uid,assigned=this.assignedProjects();
        this.projects=null;
        if(!uid || auth.currentUser?.uid!==uid || !assigned.length)return;
        const entries=await Promise.all(assigned.map(async row=>{
            try{
                const hasEvidence=validLab(row.projectData.lab);
                const [progress,evidence]=await Promise.all([getDoc(doc(db,'students',uid,'progress',row.id)),
                    hasEvidence ? getDoc(doc(db,'lessons',row.id,'projectEvidence',uid)) : null]);
                return [row.id,{progress:progress.data(),evidence:evidence?.data(),hasEvidence}];
            }catch{return [row.id,{failed:true}];}
        }));
        if(this.isConnected && this.projectGeneration===generation && uid===auth.currentUser?.uid)this.projects=new Map(entries);
    }
    projectRows(w) {
        const projects=this.assignedProjects();
        if(!projects.length)return nothing;
        return html`<section class="group"><h2>${w.projects}</h2><ul>${projects.map(row=>{
            const state=this.projects?.get(row.id),project=row.projectData,progress=state?.progress;
            const role=project.roles.find(item=>item.id===progress?.selectedRole);
            let stage=w.waiting;
            if(state){
                if(state.failed)stage=w.unloaded;
                else if(state.evidence)stage=state.evidence.review?.comment || w.sent;
                else if(!role)stage=w.role;
                else{
                    const index=currentMilestone({...project,milestones:project.milestones || []},role.id,progress.completedTasks || []);
                    stage=index>=0 ? project.milestones[index].title : state.hasEvidence?w.defend:w.done;
                }
            }
            return html`<li><a class="row" href=${hrefFor(row.id)}><span><small>${role?.title || row.subject || w.projects}</small>
                <span class="row-title">${row.title || row.topic}</span><small>${stage}</small></span></a></li>`;
        })}</ul></section>`;
    }
    status(source,w) {
        return source?.failed ? html`<p role="status">${w.unloaded} <button type="button" class="as-link" @click=${()=>this.load()}>${w.retry}</button></p>`
            : !source ? html`<p role="status">${w.waiting}</p>` : nothing;
    }
    assignmentRows(rows,w,withFeedback=false) {
        return html`<ul>${rows.slice(0,3).map(item=>html`<li><a class="row" href=${item.href}><span><small>${item.group} · ${w[item.kind==='assignment'?'assigned':item.kind==='revision'?'revision':'completed']}</small>
            <span class="row-title">${item.title}</span>${withFeedback && item.feedback ? html`<small>${item.feedback}</small>` : nothing}</span></a></li>`)}</ul>`;
    }
    render() {
        const w=words[this.language]||words.cs, now=new Date(),date=new Intl.DateTimeFormat(this.language || 'cs',{weekday:'long',day:'numeric',month:'long'}).format(now);
        if(!this.uid || auth.currentUser?.uid!==this.uid)return html`<p role="status">${w.waiting}</p>`;
        const result=this.alerts?.value, prefs=result?.preferences;
        const visible=(result?.items || []).filter(item=>{
            const until=prefs?.get(item.id)?.hideUntil || 0;
            return until!==-1 && until<=now.getTime();
        }).sort((a,b)=>Number(!!prefs?.get(b.id)?.pin)-Number(!!prefs?.get(a.id)?.pin));
        const work=visible.filter(item=>item.kind!=='feedback'), feedback=visible.filter(item=>item.kind==='feedback' || (item.kind==='revision' && item.feedback)).sort((a,b)=>b.stamp-a.stamp);
        const lessons=this.lessons || [],active=lessons.filter(item=>!isUpcomingLesson(item,now));
        const today=lessons.filter(item=>{const time=lessonStart(item);return time && dateKey(time)===dateKey(now);});
        const future=lessons.filter(item=>isUpcomingLesson(item,now)).sort((a,b)=>lessonStart(a)-lessonStart(b));
        const lead=work[0],lesson=today.find(item=>!isUpcomingLesson(item,now)) || active[0];
        const hero=lead || lesson, isNewGroup=this.profile && !this.profile.memberOfGroups?.length;
        const available=new Map(active.map(row=>[row.id,row]));
        const currentResults=this.attempts?.value || [];
        const pendingPractice=currentResults.find(row=>{const score=scorePercent(row);return score!==null && score<50 && available.has(row.lessonId);});
        const lessonLabel=row=>row?.title || row?.topic || w.noTitle;
        const emptyHeading=isNewGroup ? translationService.t('student.empty_classes') :
            this.lessonError ? w.unloaded : this.lessons===null || !this.alerts ? w.waiting : w.missing;
        const schedule=today.length ? today : future.slice(0,2);
        return html`<article class="today">
          <header><h1>${w.heading}</h1><p class="date">${date}</p></header>
          <div class="lead"><div class="lead-text"><small>${w.next}</small><h2>${lead?.title || (lesson ? lessonLabel(lesson) : emptyHeading)}</h2>
            <p>${lead ? lead.group+' · '+w.photo : lesson ? (lesson.subtitle || lesson.subject || '') : isNewGroup ? w.joinHelp : w.noLesson}</p>
            ${hero ? html`<a data-lesson-card=${lead?nothing:'hero'} href=${lead?.href || hrefFor(lesson.id)}>${lead ? w[lead.kind==='revision'?'revise':'handIn'] : w.start}</a>` :
            isNewGroup ? html`<button type="button" @click=${()=>this.dispatchEvent(new CustomEvent('join-class',{bubbles:true,composed:true}))}>${w.join}</button>` : html`<a href="#student/lessons">${w.library}</a>`}
          </div><img src="/ante-classroom.webp" alt=""></div>
          <div class="layout"><div>
            <section class="group"><h2>${today.length || !future.length ? w.openToday : w.upcoming}</h2>
            ${this.lessonError ? html`<p role="alert">${w.unloaded}</p>` : this.lessons===null ? html`<p>${w.waiting}</p>` :
              schedule.length ? html`<ul>${schedule.slice(0,4).map(row=>{
                 const time=lessonStart(row),dateText=time.toLocaleDateString(this.language,{day:'numeric',month:'short'});
                 const content=html`<span><small>${row.subject || w.noTitle}</small><span class="row-title">${lessonLabel(row)}</span></span><small>${dateText}</small>`;
                 return html`<li>${isUpcomingLesson(row,now)?html`<div class="row">${content}</div>`:html`<a class="row" href=${hrefFor(row.id)}>${content}</a>`}</li>`;
              })}</ul>` : html`<p>${w.noneScheduled}</p>`}
              ${lead && lesson ? html`<div><a class="link" data-lesson-card="hero" href=${hrefFor(lesson.id)}>${w.start} · ${lessonLabel(lesson)}</a></div>` : nothing}
              <a class="link" href="#student/lessons">${w.library}</a></section>
            ${this.projectRows(w)}
            <section class="group"><h2>${w.pending}</h2>${this.status(this.alerts,w)}${result ? (work.length?this.assignmentRows(work,w):html`<p>${w.noTasks}</p>`) : nothing}
              ${result?.limited ? html`<a class="link" href="#student/practice">${w.limited}</a>` : nothing}</section>
          </div><div>
            <section class="group"><h2>${w.reviewed}</h2>${this.status(this.alerts,w)}${result ? (feedback.length ? this.assignmentRows(feedback,w,true):html`<p>${w.noFeedback}</p>`):nothing}
              <a class="link" href="#student/alerts">${w.notices}</a></section>
            <section class="group"><h2>${w.results}</h2>${this.status(this.attempts,w)}${currentResults.length ? html`<ul>${currentResults.slice(0,3).map(row=>{
              const val=scorePercent(row),title=row.lessonTitle || row.quizTitle || row.lessonName || w[row.typeLabel],stamp=submissionTime(row);
              const text=html`<span><small>${w[row.typeLabel]}${stamp?' · '+new Date(stamp).toLocaleDateString(this.language):''}</small><span class="row-title">${title}</span></span><span class="amount">${val===null?'—':Math.round(val)+' %'}</span>`;
              return html`<li>${available.has(row.lessonId)?html`<a class="row" href=${hrefFor(row.lessonId)}>${text}</a>`:html`<div class="row">${text}</div>`}</li>`;
            })}</ul>`:this.attempts?.value?html`<p>${w.noTests}</p>`:nothing}
            ${pendingPractice?html`<a class="link" href=${hrefFor(pendingPractice.lessonId)}>${w.optional} · ${lessonLabel(available.get(pendingPractice.lessonId))}</a>`:nothing}</section>
          </div></div>
          <nav aria-label=${w.heading}><a class="link" href="#student/classes">${w.classes}</a><a class="link" href="#student/practice">${w.practice}</a><a class="link" href="#student/portfolio">${w.portfolio}</a>
             ${!isNewGroup?html`<button type="button" class="as-link" @click=${()=>this.dispatchEvent(new CustomEvent('join-class',{bubbles:true,composed:true}))}>${w.join}</button>`:nothing}</nav>
        </article>`;
    }
}
customElements.define('student-today',StudentToday);
