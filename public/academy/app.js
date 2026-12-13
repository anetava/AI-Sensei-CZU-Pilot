import {LitElement, html, nothing} from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import {onAuthStateChanged, signInWithEmailAndPassword, signOut} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import {auth, initializeFirebase} from '../js/firebase-init.js';
import {assessmentPayload} from '../js/shared/assessment-document.mjs';
import {approvedScenario} from '../js/pedagogy/method-engine.mjs';
import {isUpcomingLesson} from '../js/shared/journeys/lessons.mjs';
import {activityKinds, blockKinds, MAX_BLOCKS, newBlock, newDesign, publicBlocks} from '../js/shared/teaching-composition.mjs';
import {renderLessonMarkdown} from '../js/utils/lesson-markdown.mjs';
import {createExample, validLab} from '../js/project-lab/catalog.mjs';
import {studioExamples} from '../js/project-lab/studio-examples.mjs';
import {translationService} from '../js/utils/translation-service.js';
import '../js/project-lab/evidence-view.js';
import '../js/project-lab/team-handoff.js';
import '../js/components/teaching-composition.js';
import '../js/components/teaching-companion.js';
import '../js/views/student/quiz-component.js';
import '../js/views/student/test-component.js';
import '../js/views/student/student-method-scenario.js';
import {
    completeStudy, draftFrom, isAssigned, isProject, loadGoals, loadReviewCounts,
    loadStudentEvidence, loadWorkspace, saveGoal, savePreparation, saveProjectProgress, scheduledDate
} from './workspace-data.js';

const teacherNav = [['dnes','Dnes'],['vyuka','Moje výuka'],['tridy','Moji žáci'],['knihovna','Moje knihovna'],['rozvoj','Můj rozvoj']];
const studentNav = [['dnes','Dnes'],['vyuka','Výuka'],['prax','Odborný výcvik'],['portfolio','Portfolio'],['kariera','Kariéra']];
const navPages = new Set([...teacherNav,...studentNav].map(([key])=>key));
const dateFormat = new Intl.DateTimeFormat('cs-CZ',{weekday:'long',day:'numeric',month:'long'});
const releaseDay = new Intl.DateTimeFormat('cs-CZ',{day:'numeric',month:'short'});
const slotFormat = new Intl.DateTimeFormat('cs-CZ',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
const startLabel = value => !value.getHours() && !value.getMinutes() ? releaseDay.format(value) : slotFormat.format(value);
const blocksToAdd = ['reading','question','team','reflection','safety','choice','calculation','image','video','audio','scene'];
const newPreparationKinds = ['lesson','project','micro','simulation'];
const preview = typeof __ANTE_LOCAL_PREVIEW__ !== 'undefined' && __ANTE_LOCAL_PREVIEW__;
const authority = globalThis.anteAcademyPreview;

function route() {
    try {
        const [view='dnes',id=''] = location.hash.slice(1).split('/').map(decodeURIComponent);
        return navPages.has(view) || ['priprava','aktivita','posouzeni'].includes(view) ? [view,id] : ['dnes',''];
    } catch { return ['dnes','']; }
}

function publicationLabel(lesson) {
    if (isUpcomingLesson(lesson)) return 'Naplánováno';
    return isAssigned(lesson) ? 'Zveřejněno' : 'Koncept';
}

const modules = [
    ['Odborný výcvik','Příprava, fotografická zadání a zpětná vazba','practice','P'],
    ['Kazuistiky a audit AI','Zdroje, argumentace a zkouškové karty','case-studio','K'],
    ['Vysokoškolská výuka','Semináře, výzkumné úkoly a rámce','university','V']
];

class AcademyWorkspace extends LitElement {
    static properties = {
        user:{state:true}, teacher:{state:true}, data:{state:true}, view:{state:true}, id:{state:true},
        loading:{state:true}, busy:{state:true}, fault:{state:true}, notice:{state:true},
        draft:{state:true}, learnerPreview:{state:true}, filter:{state:true}, classId:{state:true},
        reviews:{state:true}, evidence:{state:true}, goals:{state:true}, authReady:{state:true}, accountOpen:{state:true}
    };

    constructor() {
        super();
        [this.view,this.id]=route();
        this.onRoute=()=>this.changeRoute();
        this.onFocus=()=>{
            if (!this.busy && ['dnes','vyuka','portfolio','tridy'].includes(this.view)) void this.refresh();
        };
        this.filter='all';
        this.classId='';
        this.session=0;
        this.workspaceRequest=0;
        this.localDrafts=new Map();
        this.projectSubmissions=new Map();
    }

    createRenderRoot() { return this; }

    connectedCallback() {
        super.connectedCallback();
        window.addEventListener('hashchange',this.onRoute);
        window.addEventListener('focus',this.onFocus);
        this.start();
    }

    disconnectedCallback() {
        window.removeEventListener('hashchange',this.onRoute);
        window.removeEventListener('focus',this.onFocus);
        this.unlisten?.();
        this.session++;
        super.disconnectedCallback();
    }

    async start() {
        try {
            await initializeFirebase();
            await translationService.init();
            if (preview) await authority.signIn();
            if (!this.isConnected) return;
            this.unlisten=onAuthStateChanged(auth,user=>void this.identify(user));
        } catch {
            this.authReady=true;
            this.fault='Pracovní prostor se nepodařilo připojit. Obnovte stránku a zkuste to znovu.';
        }
    }

    async identify(user) {
        const version=++this.session;
        this.authReady=true;
        this.user=user;
        this.teacher=undefined;
        this.data=null;
        this.reviews=null;
        this.evidence=null;
        this.goals=null;
        this.draft=null;
        this.classId='';
        this.localDrafts.clear();
        this.projectSubmissions.clear();
        this.accountOpen=false;
        this.fault='';
        this.notice='';
        this.busy=false;
        if (!user) return;
        try {
            const {claims}=await user.getIdTokenResult();
            if (version!==this.session) return;
            if (!['professor','student'].includes(claims.role)) {
                this.fault='Tento účet nemá přidělenou roli učitele nebo studenta.';
                return;
            }
            this.teacher=claims.role==='professor';
            await this.refresh(version);
        } catch {
            if (version===this.session) this.fault='Přihlášení se nepodařilo ověřit.';
        }
    }

    async refresh(version=this.session) {
        const uid=this.user?.uid;
        if (typeof this.teacher!=='boolean' || !uid) return;
        const request=++this.workspaceRequest;
        this.loading=true;
        this.fault='';
        try {
            const data=await loadWorkspace(uid,this.teacher);
            if (version!==this.session || request!==this.workspaceRequest) return;
            this.data=data;
            this.loadEditor();
            this.loadContext();
        } catch {
            if (version===this.session && request===this.workspaceRequest) this.fault='Přehled se nepodařilo načíst. Zkuste obnovit údaje.';
        } finally {
            if (version===this.session && request===this.workspaceRequest) this.loading=false;
        }
    }

    async loadContext() {
        if (!this.data || !this.user) return;
        const {view,session,user,teacher,data}=this;
        try {
            if (teacher && view==='rozvoj') {
                const goals=await loadGoals(user.uid);
                if (session===this.session) this.goals=goals;
            } else if (teacher && (view==='dnes' || view==='vyuka')) {
                const counts=await loadReviewCounts(user.uid,data.lessons);
                if (session===this.session && this.data===data) this.reviews=counts;
            } else if (!teacher && (view==='portfolio' || view==='dnes')) {
                const evidence=await loadStudentEvidence(user.uid,data.lessons);
                if (session===this.session && this.data===data) this.evidence=evidence;
            }
        } catch {
            if (session===this.session && view===this.view) this.fault='Část přehledu není dostupná. Obnovte údaje a zkuste to znovu.';
        }
    }

    changeRoute() {
        const [view,id]=route();
        this.view=view;
        this.id=id;
        this.classId='';
        this.filter='all';
        this.learnerPreview=false;
        this.notice=this.routeNotice || '';
        this.routeNotice='';
        this.fault='';
        this.loadEditor();
        if (['dnes','vyuka','portfolio','tridy'].includes(view)) void this.refresh();
        else this.loadContext();
        this.updateComplete.then(()=>{
            window.scrollTo(0,0);
            this.querySelector('main')?.focus({preventScroll:true});
        });
    }

    loadEditor() {
        if (!this.teacher || !this.data || this.view!=='priprava') return;
        if (this.localDrafts.has(this.id)) {
            this.draft=this.localDrafts.get(this.id);
            return;
        }
        const found=this.data.lessons.find(item=>item.id===this.id);
        const example=studioExamples.find(item=>this.id==='vzor-'+item.id);
        if (!found && this.id && this.id!=='nova' && !example) {
            this.draft=null;
            return;
        }
        this.draft=found ? draftFrom(found) : example ? {
            title:example.title, subject:example.subject, type:'project', text_content:'',
            projectData:createExample(example),
            learningDesign:{...newDesign('project'),goal:example.goal,criteria:example.outcome,reflection:example.reflection}
        } : {title:'',subject:'',type:'lesson',text_content:'',learningDesign:newDesign()};
        this.localDrafts.set(this.id,this.draft);
    }

    async operate(operation,success) {
        if (this.busy) return;
        this.busy=true;
        this.notice='';
        this.fault='';
        const version=this.session;
        try {
            await operation();
            if (this.session===version) this.notice=success;
        } catch (error) {
            if (this.session===version) this.fault=error.message || 'Operaci se nepodařilo dokončit.';
        } finally {
            if (this.session===version) this.busy=false;
        }
    }

    async login(event) {
        event.preventDefault();
        const form=new FormData(event.currentTarget);
        return this.operate(async ()=>{
            try { await signInWithEmailAndPassword(auth,form.get('email'),form.get('password')); }
            catch { throw Error('Přihlášení se nezdařilo. Zkontrolujte zadané údaje.'); }
        },'');
    }

    save(event, publish=false) {
        event.preventDefault();
        if (!event.currentTarget.reportValidity()) return;
        const draft=this.draft;
        const version=this.session;
        const routeId=this.id;
        const classId=publish ? this.classId : '';
        if (publish && !classId) {
            this.fault='Vyberte třídu, která výuku dostane.';
            return;
        }
        if (publish && !(isProject(draft) ? validLab(draft.projectData?.lab) : this.hasContent(draft))) {
            this.fault='Před zveřejněním doplňte výukový obsah nebo celé zadání projektu.';
            return;
        }
        const uid=this.user.uid;
        return this.operate(async ()=>{
            const id=await savePreparation(uid,draft,classId);
            if (version!==this.session) return;
            this.localDrafts.delete(routeId);
            await this.refresh(version);
            if (this.view==='priprava' && this.id===routeId) {
                if (routeId!==id) {
                    this.routeNotice=publish?'Výuka je zveřejněná pro vybranou třídu.':'Příprava je uložená.';
                    location.hash='priprava/'+id;
                }
                else this.loadEditor();
            }
        },publish?'Výuka je zveřejněná pro vybranou třídu.':'Příprava je uložená.');
    }

    hasContent(lesson) {
        return Boolean(lesson.text_content?.trim() || publicBlocks(lesson.learningDesign).some(block=>block.body?.trim()));
    }

    legacyHash(hash) {
        return '/#'+hash;
    }

    activityHref(lesson) {
        return (this.teacher?'#priprava/':'#aktivita/')+encodeURIComponent(lesson.id);
    }

    groupName(group) { return group?.title || group?.name || 'Třída'; }

    header() {
        const teacher=this.teacher;
        const nav=teacher?teacherNav:studentNav;
        const active=['priprava','aktivita','posouzeni'].includes(this.view)?'vyuka':this.view;
        const display=this.user?.displayName || this.data?.profile?.displayName || 'Můj účet';
        return html`<header class="academy-header">
            <div class="topbar"><a class="brand" href="#dnes" aria-label="ANTE Academy – Dnes"><span class="brand-mark" aria-hidden="true">a<span>.</span></span><span>ANTE<small>ACADEMY</small></span></a>
            ${this.user && typeof teacher==='boolean' ? html`<nav aria-label="Hlavní navigace">${nav.map(([key,title])=>html`<a href=${'#'+key} aria-current=${active===key?'page':nothing}>${title}</a>`)}</nav>` : nothing}
            <div class="header-end">${preview?html`<span class="sample">Ukázkové prostředí</span>`:nothing}
                ${teacher && this.data ? html`<ante-teaching-companion .view=${this.view==='priprava'?'editor':'dashboard'}
                    .record=${this.view==='priprava'?this.draft?.original:null} .lessons=${this.data.lessons}
                    draftRoute="#priprava/" @studio-lesson-created=${()=>this.refresh()}></ante-teaching-companion>`:nothing}
                ${this.user?html`<div class="account"><button type="button" class="avatar" aria-label="Otevřít účet" aria-expanded=${Boolean(this.accountOpen)}
                    @click=${()=>{this.accountOpen=!this.accountOpen;}}>${teacher?'U':'S'}</button>
                    ${this.accountOpen?html`<div class="account-menu"><strong>${display}</strong>
                        ${preview?html`<a href=${'/academy/?role='+(teacher?'student':'professor')} target="_blank" rel="noopener">${teacher?'Otevřít studenta':'Otevřít učitele'}</a>`:nothing}
                        <button type="button" @click=${()=>this.operate(()=>signOut(auth),'')}>Odhlásit se</button>
                    </div>`:nothing}</div>`:nothing}
            </div></div></header>`;
    }

    today() {
        const teacher=this.teacher;
        const {lessons,groups,progress}=this.data;
        const drafts=lessons.filter(lesson=>!isAssigned(lesson));
        const active=lessons.filter(lesson=>isAssigned(lesson) && !isUpcomingLesson(lesson));
        const waiting=teacher?active.filter(lesson=>(this.reviews?.get(lesson.id) || 0)>0):active.filter(lesson=>!this.evidence?.has(lesson.id) && !progress?.get(lesson.id)?.completedSections?.length);
        const focus=teacher?(waiting.length?waiting:drafts.length?drafts:active):waiting;
        const currentDate=new Date().toDateString();
        const scheduled=lessons.filter(lesson=>{
            const starts=scheduledDate(lesson);
            return isAssigned(lesson) && starts && (starts.toDateString()===currentDate || isUpcomingLesson(lesson));
        })
            .sort((a,b)=>scheduledDate(a)-scheduledDate(b)).slice(0,2);
        return html`
            <section class="hero" aria-labelledby="daily-title">
                <div class="hero-content">
                    <p class="eyebrow hero-date"><span aria-hidden="true"></span>${dateFormat.format(new Date())}</p>
                    <h1 id="daily-title">${teacher?html`Co dnes chcete <em>učit?</em>`:html`Co dnes <em>objevíte?</em>`}</h1>
                    <p class="hero-lede">${teacher?'Připravte výuku, navazujte na práci se třídou a mějte přehled o tom, co čeká na váš krok.':'Otevřete zadání, pokračujte vlastní prací a vraťte se ke zpětné vazbě.'}</p>
                    <div class="hero-actions"><a class="action primary" href=${teacher?'#priprava/nova':waiting[0]?this.activityHref(waiting[0]):'#vyuka'}>${teacher?'Připravit novou výuku':'Pokračovat ve výuce'} <span class="arrow" aria-hidden="true"></span></a>
                    ${preview?html`<a class="text-link" href=${'/academy/?role='+(teacher?'student':'professor')} target="_blank" rel="noopener">${teacher?'Pohled studenta':'Pohled učitele'} <span class="arrow" aria-hidden="true"></span></a>`:nothing}</div>
                </div>
                <div class="hero-picture"><img src="/academy/atrium.webp" alt="" width="1440" height="960"></div>
            </section>
            <div class="daily-grid">
                <section aria-labelledby="work-title">
                    <div class="section-head"><h2 id="work-title">${teacher?'Navázat na práci':'Rozpracovaná výuka'}</h2><a href="#vyuka">Celá výuka <span class="arrow" aria-hidden="true"></span></a></div>
                    ${focus.length ? this.lessonRows(focus.slice(0,3)) : html`<p class="empty">${teacher?'Rozpracované přípravy a práce k posouzení se zobrazí zde.':'Pro tuto chvíli máte hotovo.'}</p>`}
                </section>
                <section aria-labelledby="schedule-title"><div class="section-head"><h2 id="schedule-title">Co je na plánu</h2></div>
                    ${scheduled.length ? scheduled.map(lesson=>html`<a class="agenda" href=${this.activityHref(lesson)}><small>${startLabel(scheduledDate(lesson))}</small><strong>${lesson.title}</strong><span>${lesson.subject || 'Výuka'}</span></a>`)
                        : html`<p class="empty">Žádná další výuka s naplánovaným termínem.</p>`}
                    ${groups.length ? html`<div class="class-mini"><span class="class-dot" aria-hidden="true"></span><span>${groups.map(group=>this.groupName(group)).join(' · ')}</span>
                        <a href=${teacher?'#tridy':'#vyuka'} aria-label=${teacher?'Otevřít moje třídy':'Otevřít výuku'}><span class="arrow" aria-hidden="true"></span></a></div>`:nothing}
                </section>
            </div>`;
    }

    lessonRows(lessons) {
        return html`<ul class="lesson-list">${lessons.map(lesson=>{
            const count=this.reviews?.get(lesson.id) || 0;
            const target=this.teacher&&count?'#posouzeni/'+encodeURIComponent(lesson.id):this.activityHref(lesson);
            return html`<li><a href=${target}><span class="lesson-symbol" aria-hidden="true">${isProject(lesson)?'◇':'≡'}</span><span class="row-title"><strong>${lesson.title || 'Příprava bez názvu'}</strong>
                <small>${lesson.subject || (isProject(lesson)?'Projekt':'Výuka')}</small></span><span class="row-status">${count?'K posouzení · '+count:publicationLabel(lesson)}</span><span class="row-arrow arrow" aria-hidden="true"></span></a></li>`;
        })}</ul>`;
    }

    headline(title, subtitle='', action=nothing) {
        return html`<div class="page-head"><div><h1>${title}</h1>${subtitle?html`<p>${subtitle}</p>`:nothing}</div>${action}</div>`;
    }

    teaching() {
        const teacher=this.teacher;
        const {lessons}=this.data;
        const filters=teacher?[['all','Veškerá výuka'],['draft','Koncepty'],['active','Zveřejněná'],['review','K posouzení']]:[['all','Veškerá výuka'],['active','Otevřená'],['scheduled','Naplánovaná']];
        const visible=lessons.filter(lesson=>{
            if (this.filter==='draft' && teacher) return !isAssigned(lesson);
            if (this.filter==='active') return isAssigned(lesson) && (teacher || !isUpcomingLesson(lesson));
            if (this.filter==='review' && teacher) return (this.reviews?.get(lesson.id)||0)>0;
            if (this.filter==='scheduled' && !teacher) return isUpcomingLesson(lesson);
            return true;
        });
        return html`${this.headline(teacher?'Moje výuka':'Výuka','',teacher?html`<a class="action primary" href="#priprava/nova">Připravit novou výuku</a>`:nothing)}
            <div class="filters" aria-label="Zobrazit výuku">${filters.map(([key,title])=>html`<button type="button" aria-pressed=${this.filter===key} @click=${()=>{this.filter=key;}}>${title}</button>`)}</div>
            ${visible.length?this.lessonRows(visible):html`<p class="empty">V tomto výběru není žádná výuka.</p>`}`;
    }

    library() {
        return html`${this.headline('Moje knihovna','Otevřete zadání a upravte je pro svou třídu.')}
          <section aria-labelledby="patterns"><div class="section-head"><h2 id="patterns">Projektová zadání</h2></div>
            <div class="library-grid">${studioExamples.map(example=>html`<a class="library-card" href=${'#priprava/vzor-'+example.id}>
                <img src=${example.image} alt="" loading="lazy" width="360" height="180"><div><small>${example.audience}</small><h3>${example.title}</h3><p>${example.outcome}</p><span>Otevřít zadání</span></div></a>`)}</div>
          </section>
          <section class="context" aria-labelledby="special"><div class="section-head"><h2 id="special">Odborné materiály</h2></div>${this.moduleLinks(modules)}</section>`;
    }

    moduleLinks(list) {
        return html`<ul class="lesson-list">${list.map(([title,description,hash,mark])=>html`<li><a href=${this.legacyHash(hash)}><span class="lesson-symbol" aria-hidden="true">${mark}</span><span class="row-title"><strong>${title}</strong><small>${description}</small></span><span class="row-arrow arrow" aria-hidden="true"></span></a></li>`)}</ul>`;
    }

    classes() {
        const {groups,lessons}=this.data;
        const selected=groups.find(group=>group.id===this.id);
        if (selected) {
            const work=lessons.filter(lesson=>lesson.assignedToGroups?.includes(selected.id));
            return html`<a class="back" href="#tridy">← Moji žáci</a>${this.headline(this.groupName(selected),'Zveřejněná výuka třídy')}
                ${work.length?this.lessonRows(work):html`<p class="empty">Tato třída ještě nemá přiřazenou výuku.</p>`}
                <a class="action" href=${this.legacyHash('class-detail/'+encodeURIComponent(selected.id))}>Otevřít správu třídy</a>`;
        }
        return html`${this.headline('Moji žáci','Výuka a odevzdané práce podle tříd.')}
            ${groups.length?html`<ul class="lesson-list">${groups.map(group=>html`<li><a href=${'#tridy/'+encodeURIComponent(group.id)}><span class="lesson-symbol" aria-hidden="true">◉</span>
                <span class="row-title"><strong>${this.groupName(group)}</strong><small>${(group.studentIds || group.students || []).length} zapsaných žáků</small></span><span class="row-arrow arrow" aria-hidden="true"></span></a></li>`)}</ul>`:html`<p class="empty">V tomto účtu zatím nemáte třídu.</p>`}
            <a class="action" href=${this.legacyHash('classes')}>Správa tříd</a>`;
    }

    growth() {
        return html`${this.headline('Můj rozvoj','ADAPTIO · Vlastní cíle a kroky pro další výuku.')}
            <div class="split"><section><div class="section-head"><h2>Moje rozvojové cíle</h2></div>
                ${this.goals?.length?html`<ul class="plain-list">${this.goals.map(goal=>html`<li><strong>${goal.title}</strong><p>${goal.fields?.action || goal.fields?.nextStep || ''}</p></li>`)}</ul>`
                    :html`<p class="empty">${this.goals?'Zatím nemáte žádný rozvojový cíl.':'Načítám rozvojové cíle…'}</p>`}
                <a class="text-link" href=${this.legacyHash('adaptio')}>Mentoring, nácvik a profesní portfolio</a></section>
            <form class="editor-form paper" @submit=${event=>{
                event.preventDefault();
                const values=new FormData(event.currentTarget);
                this.operate(async ()=>{
                    if (!String(values.get('step')).trim()) throw Error('Doplňte konkrétní další krok.');
                    await saveGoal(this.user.uid,String(values.get('title')),String(values.get('step')));
                    await this.loadContext();
                    this.querySelector('#goal-title')?.form.reset();
                },'Cíl je uložený v ADAPTIU.');
            }}><h2>Nový rozvojový cíl</h2>
                <label for="goal-title">Název cíle</label><input id="goal-title" name="title" maxlength="200" required>
                <label for="goal-step">Další krok</label><textarea id="goal-step" name="step" maxlength="4000" rows="3" required></textarea>
                <button class="action primary" ?disabled=${this.busy}>Uložit cíl</button>
            </form></div>`;
    }

    portfolio() {
        const reviewed=this.data.lessons.filter(lesson=>this.evidence?.get(lesson.id)?.review);
        return html`${this.headline('Portfolio','Posouzené projektové doklady a zpětná vazba.')}
            ${reviewed.length?this.lessonRows(reviewed):html`<p class="empty">${this.evidence?'Posouzený projekt se zde objeví po předání zpětné vazby.':'Načítám doklady…'}</p>`}
            <a class="text-link" href=${this.legacyHash('student/cases')}>Kazuistiky a další uložené doklady</a>`;
    }

    field(label,value,set,{multiline=false,max=200,required=false}={}) {
        return html`<label class="form-field"><span>${label}</span>
            ${multiline ? html`<textarea rows="4" maxlength=${max} ?required=${required} .value=${value || ''}
                @input=${event=>set(event.target.value)}></textarea>`
                :html`<input maxlength=${max} ?required=${required} .value=${value || ''}
                    @input=${event=>set(event.target.value)}>`}</label>`;
    }

    projectFields(draft) {
        const {lab}=draft.projectData;
        return html`<section class="editor-section">
            <h2>Zadání projektu</h2>
            ${this.field('Zakázka pro tým',lab.brief,value=>{lab.brief=value;},{multiline:true,max:4000})}
            ${this.field('Podklady a omezení',lab.source,value=>{lab.source=value;},{multiline:true,max:4000})}
            ${this.field('Rozhodovací otázka',lab.question,value=>{lab.question=value;},{max:600})}
            <div class="split options">${lab.options.map((option,i)=>html`<fieldset><legend>Varianta ${i+1}</legend>
              ${this.field('Název varianty',option.label,value=>{option.label=value;},{max:200})}
              ${this.field('Důsledek volby',option.consequence,value=>{option.consequence=value;},{multiline:true,max:1200})}</fieldset>`)}</div>
            <div class="section-head"><h2>Etapy a výstupy</h2></div>
            ${draft.projectData.milestones.map((stage,i)=>html`<details class="block-edit"><summary>${stage.title || 'Etapa '+(i+1)}</summary>
                ${this.field('Název etapy',stage.title,value=>{stage.title=value;},{max:120})}
                ${this.field('Úkol týmu',stage.description,value=>{stage.description=value;},{multiline:true,max:1500})}
                ${this.field('Výstup',stage.deliverable,value=>{stage.deliverable=value;},{max:300})}</details>`)}
        </section>`;
    }

    lessonFields(draft) {
        const design=draft.learningDesign;
        return html`<section class="editor-section">
            <h2>Obsah výuky</h2>
            ${this.field('Studijní text',draft.text_content,value=>{draft.text_content=value;draft.textChanged=true;},{multiline:true,max:18000})}
            ${publicBlocks(design).map((block,i)=>html`<details class="block-edit" open><summary>${blockKinds[block.type][0]}</summary>
                ${this.field('Název bloku',block.title,value=>{block.title=value;},{max:120})}
                ${this.field('Obsah nebo pokyn',block.body,value=>{block.body=value;},{multiline:true,max:4000})}
                ${this.blockDetails(block)}
                <button class="text-button" type="button" @click=${()=>{
                    design.blocks=design.blocks.filter(item=>item.id!==block.id);
                    this.requestUpdate();
                }}>Odebrat blok ${i+1}</button></details>`)}
            <label class="add-block">Přidat blok
                <select @change=${event=>{
                    if (blocksToAdd.includes(event.target.value) && design.blocks.length<MAX_BLOCKS) {
                        design.blocks.push(newBlock(event.target.value));
                        this.requestUpdate();
                    }
                    event.target.value='';
                }} ?disabled=${design.blocks.length>=MAX_BLOCKS}>
                    <option value="">Vyberte typ</option>${blocksToAdd.map(type=>html`<option value=${type}>${blockKinds[type][0]}</option>`)}
                </select>
            </label>
        </section>`;
    }

    blockDetails(block) {
        if (block.type==='choice') {
            return html`<div class="split options">${(block.choices || []).map((option,i)=>html`
                <fieldset><legend>Volba ${i+1}</legend>
                     ${this.field('Název volby',option.name,value=>{option.name=value;},{max:180})}
                     ${this.field('Zpětná vazba',option.feedback,value=>{option.feedback=value;},{multiline:true,max:1200})}
                </fieldset>`)}</div>`;
        }
        if (block.type==='calculation') {
            return html`<label class="form-field">Násobitel<input type="number" step="any"
                .value=${String(block.factor ?? 1)} @input=${event=>{block.factor=event.target.value === '' ? 1 : Number(event.target.value);}}></label>
                ${this.field('Jednotka výsledku',block.unit,value=>{block.unit=value;},{max:48})}`;
        }
        if (['image','video','audio'].includes(block.type)) {
            return html`${this.field('Adresa média',block.url,value=>{block.url=value;},{max:1800})}
                ${block.type==='image'?this.field('Popis obrázku',block.alt,value=>{block.alt=value;},{max:400}):nothing}`;
        }
        if (block.type==='scene') {
            return html`<label class="form-field">Tvar
                <select .value=${block.shape || 'cuboid'} @change=${event=>{block.shape=event.target.value;}}>
                    <option value="cuboid">Kvádr</option><option value="pyramid">Jehlan</option><option value="cylinder">Válec</option>
                </select></label>`;
        }
        return nothing;
    }

    changeKind(kind) {
        if (!newPreparationKinds.includes(kind) || this.draft.original) return;
        const draft=this.draft;
        draft.type=kind==='project'?'project':'lesson';
        if (kind==='project' && !draft.projectData) {
            draft.projectData={
                roles:[{id:'role-1',title:'Řešitel',description:'Připravíte a obhájíte výsledek projektu.',skills:[]}],
                milestones:[{id:'etapa-1',title:'První etapa',description:'',deliverable:''}],
                role_tasks:{}, lab:{brief:'',source:'',question:'',options:[{label:'',consequence:''},{label:'',consequence:''}]}
            };
        }
        const defaults=newDesign(kind,draft.title);
        const saved=draft.learningDesign;
        draft.learningDesign={...saved,kind,blocks:saved.blocks?.length?saved.blocks:defaults.blocks};
        this.requestUpdate();
    }

    preparation() {
        const draft=this.draft;
        if (!this.teacher || !draft) return this.missing();
        const design=draft.learningDesign;
        const project=isProject(draft);
        const title=draft.title || 'Nová výuka';
        const legacy=draft.original && (project?'project-editor/':'editor/')+encodeURIComponent(draft.original.id);
        return html`<a href="#vyuka" class="back">← Moje výuka</a>
            ${this.headline(title,project?'Příprava projektu':activityKinds[design.kind || 'lesson']?.[0] || 'Příprava výuky')}
            <div class="mode-group" aria-label="Pohled na výuku">
                <button type="button" aria-pressed=${!this.learnerPreview} @click=${()=>{this.learnerPreview=false;}}>Návrh</button>
                <button type="button" aria-pressed=${Boolean(this.learnerPreview)} @click=${()=>{this.learnerPreview=true;}}>Pohled studenta</button>
                ${draft.original && project && isAssigned(draft.original)?html`<a href=${'#posouzeni/'+draft.original.id}>Odevzdané práce</a>`:nothing}
            </div>
            ${this.learnerPreview?html`<section class="reading paper" aria-label="Studentský náhled">
                ${this.lessonContent(draft,true)}
                ${project && validLab(draft.projectData?.lab)?html`<project-evidence .lesson=${{...draft,id:draft.original?.id || 'preview'}} preview></project-evidence>`:nothing}
            </section>`:html`
            <form class="editor-layout" @submit=${event=>this.save(event,event.submitter?.value==='publish')}>
                <div class="editor-form">
                    <section class="editor-section">
                        <h2>Co si studenti odnesou</h2>
                        ${!draft.original?html`<label class="form-field"><span>Forma výuky</span><select .value=${design.kind || 'lesson'}
                            @change=${event=>this.changeKind(event.target.value)}>${newPreparationKinds.map(kind=>html`
                            <option value=${kind}>${activityKinds[kind][0]}</option>`)}</select></label>`:nothing}
                        ${this.field('Název výuky',draft.title,value=>{draft.title=value;},{required:true})}
                        ${this.field('Předmět',draft.subject,value=>{draft.subject=value;})}
                        ${this.field('Vzdělávací cíl',design.goal,value=>{design.goal=value;},{multiline:true,max:4000})}
                    </section>
                    ${project?this.projectFields(draft):this.lessonFields(draft)}
                    <section class="editor-section">
                        <h2>Jak ověříte výsledek</h2>
                        ${this.field('Kritéria hodnocení',design.criteria,value=>{design.criteria=value;},{multiline:true,max:4000})}
                        ${this.field('Závěrečná reflexe',design.reflection,value=>{design.reflection=value;},{multiline:true,max:4000})}
                    </section>
                </div>
                <aside class="publish paper">
                    <h2>Předat třídě</h2>
                    <p>${draft.original?publicationLabel(draft.original):'Nový koncept'}</p>
                    <label class="form-field"><span>Třída</span><select aria-label="Třída" .value=${this.classId} @change=${event=>{this.classId=event.target.value;}}>
                        <option value="">Vyberte třídu</option>${this.data.groups.map(group=>html`<option value=${group.id}>${this.groupName(group)}</option>`)}
                    </select></label>
                    <button class="action primary" type="submit" value="publish" ?disabled=${this.busy || !this.classId}>Zveřejnit pro třídu</button>
                    <button class="action" type="submit" ?disabled=${this.busy}>Uložit přípravu</button>
                    ${legacy?html`<a class="text-link" href=${this.legacyHash(legacy)}>Další možnosti přípravy</a>`:nothing}
                </aside>
            </form>`}`;
    }

    lessonContent(lesson,rehearsal=false) {
        const design=lesson.learningDesign;
        const lab=lesson.projectData?.lab;
        return html`
            ${design?.goal?html`<div class="reading-intro"><h2>Váš cíl</h2><p>${design.goal}</p></div>`:nothing}
            ${lab?html`<section><h2>Zadání</h2><p class="preserve">${lab.brief}</p>
                <h3>Podklady</h3><p class="preserve">${lab.source}</p></section>
                <section><h2>Jak budete postupovat</h2><ol class="timeline-list">${(lesson.projectData.milestones || []).map(stage=>html`<li><strong>${stage.title}</strong><p>${stage.description}</p>${stage.deliverable?html`<small>Výstup · ${stage.deliverable}</small>`:nothing}</li>`)}</ol></section>`:nothing}
            ${lesson.text_content?html`<section class="study-text">${renderLessonMarkdown(lesson.text_content)}</section>`:nothing}
            ${publicBlocks(design).length?html`<teaching-sequence .design=${design} .rehearsal=${rehearsal} .learner=${!rehearsal}
                .activityId=${lesson.id || 'academy-preview'} locale="cs"></teaching-sequence>`:nothing}
            ${design?.criteria?html`<section><h2>Kritéria hodnocení</h2><p class="preserve">${design.criteria}</p></section>`:nothing}
            ${design?.reflection?html`<section><h2>Reflexe</h2><p class="preserve">${design.reflection}</p></section>`:nothing}`;
    }

    projectProgress(lesson,update,notice='') {
        return this.operate(async ()=>{
            const uid=this.user.uid;
            const progress=await saveProjectProgress(uid,lesson,update);
            if (this.user?.uid!==uid) return;
            this.data={...this.data,progress:new Map(this.data.progress).set(lesson.id,progress)};
        },notice);
    }

    projectWork(lesson) {
        const project=lesson.projectData;
        const roles=Array.isArray(project.roles)?project.roles:[];
        const milestones=Array.isArray(project.milestones)?project.milestones:[];
        const tasks=project.role_tasks || {};
        const progress=this.data.progress?.get(lesson.id) || {};
        const role=roles.find(item=>item.id===progress.selectedRole);
        const submission=this.projectSubmissions.get(lesson.id);
        const reflect=lesson.learningDesign?.reflection || lesson.projectData.reflection;
        const complete=progress.completedTasks || [];
        return html`<section class="project-work"><h2>Moje práce v týmu</h2>
            ${roles.length && !submission?html`<fieldset class="project-roles"><legend>Vyberte svoji roli</legend>
                ${roles.map(item=>html`<button class="action" type="button" aria-pressed=${item.id===role?.id}
                    ?disabled=${this.busy} @click=${()=>this.projectProgress(lesson,previous=>({
                        selectedRole:item.id,startedAt:previous.startedAt || new Date().toISOString()
                    }))}>${item.title}</button>`)}</fieldset>`:nothing}
            ${role?html`<p>${role.description}</p>${milestones.filter(stage=>tasks[stage.id]?.[role.id]?.length).map(stage=>html`
                <fieldset class="project-tasks"><legend>${stage.title}</legend>
                    ${tasks[stage.id][role.id].map((task,i)=>{
                        const id=stage.id+'_'+role.id+'_'+i;
                        return html`<label><input type="checkbox" .checked=${complete.includes(id)} ?disabled=${this.busy}
                            @change=${event=>{
                                const checked=event.target.checked;
                                this.projectProgress(lesson,previous=>{
                                    const items=new Set(previous.completedTasks||[]);
                                    if (checked) items.add(id); else items.delete(id);
                                    return {completedTasks:[...items]};
                                });
                            }}><span>${task}</span></label>`;
                    })}</fieldset>`)}
                <project-handoff .lesson=${lesson} .roleId=${role.id}></project-handoff>`:nothing}
        </section>
        ${role || submission || !roles.length?html`<project-evidence .lesson=${lesson} .roleTitle=${role?.title}
            .initialDraft=${progress.projectLabDraft} .reflection=${progress.projectReflection}
            @project-submission-state=${event=>{
                if (event.detail.uid===this.user?.uid && event.detail.lessonId===lesson.id) {
                    const previous=this.projectSubmissions.get(lesson.id);
                    this.projectSubmissions.set(lesson.id,event.detail.submission);
                    if (Boolean(previous)!==Boolean(event.detail.submission)) this.requestUpdate();
                }
            }}></project-evidence>`:nothing}
        ${submission ? html`<form class="editor-form" @submit=${event=>{
            event.preventDefault();
            const value=String(new FormData(event.currentTarget).get('reflection')).trim();
            if (value) this.projectProgress(lesson,()=>({projectReflection:value}),'Reflexe je uložena.');
        }}><h2>Moje reflexe</h2><label class="form-field">${reflect || 'Co byste příště změnili?'}
            <textarea name="reflection" maxlength="2000" rows="3" required .value=${progress.projectReflection || ''}></textarea>
        </label><button class="action" ?disabled=${this.busy}>Uložit reflexi</button></form>`:nothing}`;
    }

    studentLesson() {
        const lesson=this.data.lessons.find(item=>item.id===this.id);
        if (!lesson || this.teacher) return this.missing();
        const studentDraft=draftFrom(lesson);
        const quiz=assessmentPayload(lesson,'quiz');
        const test=assessmentPayload(lesson,'test');
        const wrap=value=>Array.isArray(value)?{questions:value}:value;
        const mark=section=>this.operate(async ()=>{
            await completeStudy(this.user.uid,lesson,section);
            await this.refresh();
        },'Výsledek je uložený.');
        return html`<a href="#vyuka" class="back">← Výuka</a>${this.headline(lesson.title,lesson.subject)}
            ${isUpcomingLesson(lesson)?html`<section class="reading paper"><p>Výuka se otevře ${startLabel(scheduledDate(lesson))}.</p></section>`:html`
            <section class="reading paper" aria-label="Zadání výuky">
                ${this.lessonContent({...lesson,text_content:studentDraft.text_content})}
                ${isProject(lesson) && validLab(lesson.projectData?.lab)?this.projectWork(lesson)
                    :this.hasContent(studentDraft)?html`<button class="action primary" type="button" ?disabled=${this.busy || this.data.progress?.get(lesson.id)?.completedSections?.includes('study')}
                        @click=${()=>this.operate(async ()=>{await completeStudy(this.user.uid,lesson);await this.refresh();},'Studium je označené jako dokončené.')}>
                        ${this.data.progress?.get(lesson.id)?.completedSections?.includes('study')?'Prostudováno':'Označit jako prostudované'}
                    </button>`:nothing}
                ${wrap(quiz)?.questions?.length?html`<details class="block-edit"><summary>Kvíz</summary>
                    <student-quiz .quizData=${wrap(quiz)} .revision=${lesson.quizKeyRevision || ''} .lessonId=${lesson.id}
                        @quiz-completed=${()=>mark('quiz')}></student-quiz></details>`:nothing}
                ${wrap(test)?.questions?.length?html`<details class="block-edit"><summary>Test</summary>
                    <student-test .testData=${test} .revision=${lesson.testKeyRevision || ''} .lessonId=${lesson.id}
                        @test-completed=${()=>mark('test')}></student-test></details>`:nothing}
                ${approvedScenario(lesson.methodScenario)?html`<details class="block-edit"><summary>Výukový scénář</summary>
                    <student-method-scenario .scenario=${lesson.methodScenario} .lessonId=${lesson.id}></student-method-scenario>
                </details>`:nothing}
                <p><a class="text-link" href=${this.legacyHash('student/lesson/'+encodeURIComponent(lesson.id))}>Otevřít navazující aktivity</a></p>
            </section>`}`;
    }

    reviewPage() {
        const lesson=this.data.lessons.find(item=>item.id===this.id);
        if (!this.teacher || !lesson || !isProject(lesson) || !isAssigned(lesson)) return this.missing();
        return html`<a href=${'#priprava/'+encodeURIComponent(lesson.id)} class="back">← Příprava projektu</a>
            ${this.headline('Odevzdané práce',lesson.title)}
            <div class="reading paper"><project-evidence .lesson=${lesson} teacher></project-evidence></div>`;
    }

    missing() {
        return html`<p class="empty">Tato výuka není ve vašem pracovním prostoru dostupná.</p><a class="action" href="#vyuka">Zpět na výuku</a>`;
    }

    currentPage() {
        const teacher=this.teacher;
        switch (this.view) {
            case 'vyuka': return this.teaching();
            case 'priprava': return this.preparation();
            case 'aktivita': return this.studentLesson();
            case 'posouzeni': return this.reviewPage();
            case 'knihovna': return teacher?this.library():this.missing();
            case 'tridy': return teacher?this.classes():this.missing();
            case 'rozvoj': return teacher?this.growth():this.missing();
            case 'portfolio': return teacher?this.missing():this.portfolio();
            case 'prax': return teacher?this.missing():html`${this.headline('Odborný výcvik')}
                ${this.moduleLinks([['Moje odborné úkoly','Příprava a odevzdání praktických prací','student/practice','P']])}`;
            case 'kariera': return teacher?this.missing():html`${this.headline('Kariéra')}
                ${this.moduleLinks([['Kariérní možnosti','Preference a příležitosti','career','K']])}`;
            default: return this.today();
        }
    }

    render() {
        return html`<a class="skip" href="#content" @click=${event=>{event.preventDefault();this.querySelector('main').focus();}}>Přejít na obsah</a>
            ${this.header()}
            <main id="content" class="workspace" tabindex="-1">
                ${this.fault?html`<div class="message error" role="alert">${this.fault}
                    ${this.user && !this.busy && !this.data ? html`<button class="text-button" @click=${()=>this.refresh()}>Obnovit údaje</button>`:nothing}</div>`:nothing}
                ${this.notice?html`<div class="message" role="status">${this.notice}</div>`:nothing}
                ${!this.authReady || (this.user && !this.data && this.loading) ? html`<p class="empty" role="status">Načítám pracovní prostor…</p>`
                    : this.user ? (this.data ? this.currentPage():nothing)
                    : html`<div class="login-layout">
                        <form class="editor-form paper" @submit=${this.login}>
                            <h1>Přihlášení</h1>
                            <label class="form-field">E-mail<input type="email" name="email" autocomplete="username" required></label>
                            <label class="form-field">Heslo<input type="password" name="password" autocomplete="current-password" required></label>
                            <button class="action primary" ?disabled=${this.busy}>Přihlásit se</button>
                            ${preview?html`<a class="text-link" href="/academy/?role=professor">Vstoupit do ukázky</a>`:nothing}
                        </form>
                        <img src="/academy/atrium.webp" alt="" width="1440" height="960">
                    </div>`}
            </main>`;
    }
}

customElements.define('ante-academy',AcademyWorkspace);
