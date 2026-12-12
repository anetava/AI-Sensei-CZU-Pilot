import { LitElement, html, nothing } from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import { Localized } from '../../utils/localization-mixin.js';
import { doc, onSnapshot, setDoc, updateDoc, arrayUnion, arrayRemove } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { httpsCallable } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-functions.js";
import { db, auth, functions } from '../../firebase-init.js';
import '../../components/module-guide.js';
import { classroomJourneys, previewExcerpt } from '../../shared/journeys/classroom.mjs';
import { showToast } from '../../utils/utils.js';

import {projectStyles} from '../../project-lab/board-style.js';
import {displayedDate} from '../../project-lab/board.mjs';
import '../../components/teaching-composition.js';
import { currentMilestone, validLab } from '../../project-lab/catalog.mjs';
import { projectText } from '../../project-lab/text.mjs';
import { translationService } from '../../utils/translation-service.js';
import '../../project-lab/evidence-view.js';
import '../../project-lab/team-handoff.js';

export class StudentProjectView extends Localized(LitElement) {
    static properties = {
        lesson: { type: Object },
        preview: {type:Boolean}, previewRole:{type:String}, _reflectNotice:{state:true}, _reflection:{state:true},
        _progress: { state: true },
        _loading: { state: true },
        _loadError: {state:true},
        _submission: {state:true}, _workingOnDefence: {state:true},
        _activeCrisis: { state: true },
        _isResolvingCrisis: { state: true }
    };

    constructor() {
        super();
        this.lesson = null;
        this._progress = null; // { selectedRole: string, completedTasks: [] }
        this._loading = true;
        this._unsubscribe = null;
        this._activeCrisis = null;
        this._crisisUnsubscribe = null;
        this._isResolvingCrisis = false;
    }

    createRenderRoot() { return this; }

    get labels() { return projectText(translationService.currentLanguage); }

    willUpdate() {
        const uid=auth.currentUser?.uid, id=this.lesson?.id;
        const scope=JSON.stringify([uid,id,Boolean(this.preview),this.preview?this.previewRole:'']);
        if(this.preview && this._scope!==scope) {
            this._unsubscribe?.(); this._crisisUnsubscribe?.(); this._scope=scope;
            this._progress={selectedRole:this.previewRole||null,completedTasks:[]}; this._submission=null;
            this._workingOnDefence=false; this._activeCrisis=null; this._loading=false; this._loadError=false;
            this._reflectNotice=''; this._reflection=undefined; return;
        }
        if (this._scope===scope) return;
        this._scope=scope; this._reflectNotice=''; this._reflection=undefined;
        this._submission=null; this._workingOnDefence=false;
        this._unsubscribe?.(); this._crisisUnsubscribe?.();
        this._loading=Boolean(uid && id); this._loadError=!this._loading; this._progress=null; this._activeCrisis=null;
        if (!this._loading) return;
        this._unsubscribe=onSnapshot(doc(db,'students',uid,'progress',id), snapshot=>{
            if (this._scope!==scope) return;
            this._progress=snapshot.data() || {selectedRole:null,completedTasks:[]};
            this._loading=false; this._loadError=false;
        },()=>{ if (this._scope===scope) {this._loading=false; this._loadError=true;} });
        this._crisisUnsubscribe=onSnapshot(doc(db,'lessons',id), snapshot=>{
            if (this._scope===scope) this._activeCrisis=snapshot.data()?.activeCrisis || null;
        });
    }

    disconnectedCallback() {
        this._scope=null; this._unsubscribe?.(); this._crisisUnsubscribe?.(); super.disconnectedCallback();
    }

    async _selectRole(roleId) {
        if(this.preview) { this._progress={...this._progress,selectedRole:roleId}; this._workingOnDefence=false; return; }
        const user = auth.currentUser;
        if (!user) return;

        const progressRef = doc(db, `students/${user.uid}/progress/${this.lesson.id}`);

        try {
            await setDoc(progressRef,{selectedRole:roleId, startedAt:this._progress?.startedAt || new Date().toISOString()}, {merge:true});
        } catch { showToast(this.labels.failure, 'error'); return; }
        this._workingOnDefence=false;
    }

    async _toggleTask(taskId) {
        if(this.preview) {
            const done=this._progress.completedTasks||[];
            this._progress={...this._progress,completedTasks:done.includes(taskId)?done.filter(id=>id!==taskId):[...done,taskId]};
            return;
        }
        const user = auth.currentUser;
        if (!user) return;

        const isCompleted = this._progress?.completedTasks?.includes(taskId);
        const progressRef = doc(db, `students/${user.uid}/progress/${this.lesson.id}`);

        try {
            await updateDoc(progressRef, {
                completedTasks: isCompleted ? arrayRemove(taskId) : arrayUnion(taskId)
            });
            this._workingOnDefence=false;
        } catch { this.requestUpdate(); showToast(this.labels.failure, 'error'); }
    }

    _handleChangeRole() {
        if (confirm(this.labels.confirmRole)) {
             this._selectRole(null);
        }
    }

    async _handleResolveCrisis() {
        if (this.preview || !this.lesson || !this.lesson.id) return;
        this._isResolvingCrisis = true;
        try {
            const resolveFunc = httpsCallable(functions, 'resolveCrisis');
            await resolveFunc({ lessonId: this.lesson.id });

            showToast(this.labels.crisisDone, 'success');
        } catch (error) {
            console.error("Failed to resolve crisis:", error);
            showToast(this.labels.crisisError, 'error');
        } finally {
            this._isResolvingCrisis = false;
        }
    }

    render() {
        if (this._loading) {
            return html`<div class="flex justify-center items-center h-64"><div class="spinner border-4 border-indigo-600 border-t-transparent rounded-full w-10 h-10 animate-spin"></div></div>`;
        }

        if (this._loadError) return html`<p role="alert">${this.labels.loadError}</p>`;
        const projectData = this.lesson?.projectData;
        if (!projectData) return html`<div class="p-8 text-center text-red-500">${this.labels.missing}</div>`;

        return html`${projectStyles}<div class="prj pr-learner">
            ${this._renderCrisisOverlay()}
            ${!projectData.roles?.some(role=>role.id===this._progress?.selectedRole)
                ? this._renderRoleSelection(projectData.roles || [])
                : this._renderDashboard(projectData)}
            </div>
        `;
    }

    _renderCrisisOverlay() {
        if (!this._activeCrisis) return nothing;
        const { title, description, consequence, recovery_task } = this._activeCrisis;

        return html`<section class="pr-drawer" role="region" aria-label=${this.t('crisis.alert_title')}>
            <h2>${title}</h2><p>${description}</p>
            <dl class="pr-description"><dt>${this.t('crisis.potential_consequence')}</dt><dd>${consequence}</dd>
                <dt>${this.t('crisis.recovery_protocol')}</dt><dd>${recovery_task}</dd></dl>
            <div><button class="pr-btn primary" @click=${this._handleResolveCrisis} ?disabled=${this._isResolvingCrisis}>${this.t('crisis.execute_recovery')}</button></div>
        </section>`;
    }

    _guide(stage, currentWork) {
        const guides = classroomJourneys(translationService.currentLanguage);
        const base = validLab(this.lesson.projectData.lab) ? guides.projectStudent : guides.projectTasks;
        const row = this._submission, en=translationService.currentLanguage==='en';
        const guide = row ? {...base,example:{kind:'live',title:this.labels.submitted,rows:[
            {label:en?'Decision':'Rozhodnutí',value:previewExcerpt(row.choice)}, {label:en?'Evidence':'Důkaz',value:previewExcerpt(row.evidence)},
            {label:en?'Teacher review':'Posouzení učitele',value:row.comment?previewExcerpt(row.comment):this.labels.pending}
        ]}} : currentWork ? {...base,example:currentWork} : base;
        return html`<ante-module-guide .guide=${guide} .step=${stage} audience="student"></ante-module-guide>`;
    }


    word(cs,en) { return translationService.currentLanguage==='en'?en:cs; }

    _renderRoleSelection(roles) {
        return html`<section class="pr-stack"><div class="pr-heading"><p class="pr-kicker">${this.word('Projektová výuka','Project work')}</p><h1>${this.lesson.title}</h1>
            <p class="pr-lede">${this.lesson.projectData.lab?.brief||this.lesson.description}</p></div>
            <div class="pr-subhead"><h2>${this.t('roles.selection_title')}</h2><p>${this.t('roles.selection_desc')}</p></div>
            ${this._progress?.selectedRole?html`<p role="status">${this.word('Vaše původní role již v zadání není. Vyberte si některou z dostupných rolí.','Your previous role is no longer available. Choose one of the current roles.')}</p>`:nothing}
            <div class="pr-board">${roles.map(role=>html`<article class="pr-milestone"><h3><button class="pr-link" @click=${()=>this._selectRole(role.id)}>${role.title}</button></h3>
                <p>${role.description}</p><p class="pr-muted">${(role.skills||[]).join(' · ')}</p>
                <div class="pr-deliverable"><button class="pr-btn" aria-label=${this.t('roles.select_btn')+' · '+role.title} @click=${()=>this._selectRole(role.id)}>${this.t('roles.select_btn')}</button></div></article>`)}</div>
            <details class="pr-disclosure"><summary>${this.word('Postup práce','How this project works')}</summary>${this._guide('role')}</details>
        </section>`;
    }

    async _saveReflection() {
        const uid=auth.currentUser?.uid, id=this.lesson?.id, scope=this._scope;
        if(!uid || !id || !this._submission || this._reflection===undefined) return;
        const text=this._reflection.trim().slice(0,2000);
        try {
            if(this.preview) this._progress={...this._progress,projectReflection:text};
            else await setDoc(doc(db,'students',uid,'progress',id),{projectReflection:text},{merge:true});
            if(scope===this._scope) this._reflectNotice=this.preview?this.word('Uloženo v náhledu.','Saved in this preview.'):this.word('Reflexe je uložena ve vašem projektu.','Your reflection has been saved.');
        } catch { if(scope===this._scope) this._reflectNotice=this.labels.failure; }
    }

    _renderDashboard(project) {
        const roleId=this._progress.selectedRole,role=project.roles.find(r=>r.id===roleId);
        const milestones=project.milestones||[], roleTasks=project.role_tasks||{},done=this._progress.completedTasks||[];
        const active=currentMilestone(project,roleId,done),hasDefence=validLab(project.lab);
        const ids=milestones.flatMap(m=>(roleTasks[m.id]?.[roleId]||[]).map((_,i)=>m.id+'_'+roleId+'_'+i));
        const count=ids.filter(id=>done.includes(id)).length, m=milestones[active];
        const next=m && (roleTasks[m.id]?.[roleId]||[]).find((_,i)=>!done.includes(m.id+'_'+roleId+'_'+i));
        const stage=this._submission?'feedback':hasDefence && (active<0 || this._workingOnDefence || this._progress.projectLabDraft)?'defend':active>=0?'work':'done';
        const currentWork={kind:'live',title:role.title,rows:[{label:this.word('Splněné úkoly','Tasks complete'),value:count+' / '+ids.length},
            {label:this.word('Probíhající etapa','Current milestone'),value:m?.title},{label:this.word('Další úkol','Next task'),value:previewExcerpt(next)}]};
        return html`<div class="pr-stack"><header class="pr-head"><div class="pr-heading">
            <p class="pr-kicker">${role.title} · ${this.word('Projektová výuka','Project work')}</p><h1>${this.lesson.title}</h1>
            <p class="pr-lede">${project.lab?.brief||this.lesson.description}</p></div>
            ${this.preview?nothing:html`<button class="pr-btn" @click=${this._handleChangeRole}>${this.labels.change}</button>`}
        </header>
        <div class="pr-strip"><div class="pr-subhead"><h2>${this._submission?this.word('Odevzdaná obhajoba','Submitted defence'):m?m.title:this.word('Připraveno k předání','Ready to hand in')}</h2><span class="pr-tag">${count} / ${ids.length} · ${this.word('splněné úkoly','tasks complete')}</span></div>
            <p>${this._submission?(this._submission.comment||this.labels.pending):next||project.outcome}</p>
            ${hasDefence?html`<div><button class="pr-link" @click=${()=>{this._workingOnDefence=true;const el=this.querySelector('[data-student-defence]');el?.focus({preventScroll:true});el?.scrollIntoView({block:'start'});}}>
                ${this._submission?this.labels.submitted:this.labels.portfolio}</button></div>`:nothing}
        </div>
        ${this.lesson.learningDesign?.blocks?.length?html`<teaching-sequence .design=${this.lesson.learningDesign} .locale=${translationService.currentLanguage} .activityId=${this.lesson.id} .learner=${!this.preview}></teaching-sequence>`:nothing}
        <section class="pr-stack"><h2>${this.word('Úkoly mé role','My role tasks')}</h2><div class="pr-board">
            ${milestones.map((stage,index)=>html`<article class="pr-milestone">
                <div class="pr-topline"><span>${this.word('Etapa','Stage')} ${index+1}</span><span>${displayedDate(stage.dueDate,translationService.currentLanguage)||stage.checkpoint}</span></div><h3>${stage.title}</h3>
                <p class="pr-muted">${stage.description}</p>
                ${(roleTasks[stage.id]?.[roleId] || []).map((task,i)=>{
                    const id=stage.id+'_'+roleId+'_'+i;
                    return html`<label class="pr-task"><input type="checkbox" .checked=${done.includes(id)} @change=${()=>this._toggleTask(id)}> <span>${task}</span></label>`;
                })}
                ${stage.deliverable?html`<p class="pr-deliverable"><strong>${this.word('Výstup','Output')}</strong><br>${stage.deliverable}</p>`:nothing}
            </article>`)}</div></section>
        ${this.preview?nothing:html`<project-handoff .lesson=${this.lesson} .roleId=${roleId}></project-handoff>`}
        ${hasDefence?html`<section tabindex="-1" data-student-defence @focusin=${()=>this._workingOnDefence=true}>
            <project-evidence .lesson=${this.lesson} .roleTitle=${role.title} .preview=${Boolean(this.preview)} .reflection=${this._progress.projectReflection}
                .initialDraft=${this._progress.projectLabDraft} @project-submission-state=${e=>{
                    if(e.detail.lessonId===this.lesson.id && e.detail.uid===auth.currentUser?.uid)this._submission=e.detail.submission;
                }}></project-evidence></section>`:nothing}
        ${this._submission?html`<section class="pr-strip"><h3>${this.word('Moje reflexe','My reflection')}</h3>
            <label class="pr-field">${this.lesson.learningDesign?.reflection||project.reflection||this.word('Co byste po této zkušenosti příště změnili?','What would you change next time?')}
            <textarea maxlength="2000" rows="3" .value=${this._reflection??this._progress.projectReflection??''} @input=${e=>{this._reflection=e.target.value;this._reflectNotice='';}}></textarea></label>
            <div><button class="pr-btn" @click=${this._saveReflection} ?disabled=${this._reflection===undefined}>${this.word('Uložit reflexi','Save reflection')}</button></div><p role="status">${this._reflectNotice}</p></section>`:nothing}
        ${this.preview?nothing:html`<details class="pr-disclosure"><summary>${this.word('Postup práce','How this project works')}</summary>${this._guide(stage,currentWork)}</details>`}
        </div>`;
    }
}
customElements.define('student-project-view',StudentProjectView);
