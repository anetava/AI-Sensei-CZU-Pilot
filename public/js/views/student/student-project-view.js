import { LitElement, html, css, nothing } from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import { Localized } from '../../utils/localization-mixin.js';
import { doc, onSnapshot, setDoc, updateDoc, arrayUnion, arrayRemove, getDoc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { httpsCallable } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-functions.js";
import { db, auth, functions } from '../../firebase-init.js';
import '../../components/module-guide.js';
import { classroomJourneys, previewExcerpt } from '../../shared/journeys/classroom.mjs';
import { showToast } from '../../utils/utils.js';

import { currentMilestone, validLab } from '../../project-lab/catalog.mjs';
import { projectText } from '../../project-lab/text.mjs';
import { translationService } from '../../utils/translation-service.js';
import '../../project-lab/evidence-view.js';

export class StudentProjectView extends Localized(LitElement) {
    static properties = {
        lesson: { type: Object },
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
        const scope=JSON.stringify([uid,id]);
        if (this._scope===scope) return;
        this._scope=scope;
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
        const user = auth.currentUser;
        if (!user) return;

        const progressRef = doc(db, `students/${user.uid}/progress/${this.lesson.id}`);

        try {
            await setDoc(progressRef,{selectedRole:roleId, startedAt:this._progress?.startedAt || new Date().toISOString()}, {merge:true});
        } catch { showToast(this.labels.failure, 'error'); return; }
        this._workingOnDefence=false;
    }

    async _toggleTask(taskId) {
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
        if (!this.lesson || !this.lesson.id) return;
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

        return html`
            ${this._renderCrisisOverlay()}
            ${!projectData.roles?.some(role=>role.id===this._progress?.selectedRole)
                ? this._renderRoleSelection(projectData.roles || [])
                : this._renderDashboard(projectData)}
        `;
    }

    _renderCrisisOverlay() {
        if (!this._activeCrisis) return nothing;
        const { title, description, consequence, recovery_task } = this._activeCrisis;

        return html`
            <div class="fixed inset-0 z-[100] flex items-center justify-center bg-red-900/90 backdrop-blur-sm animate-fade-in p-4">
                <div class="bg-white rounded-3xl shadow-2xl max-w-2xl w-full overflow-hidden border-4 border-red-600 relative">
                    <!-- Header -->
                    <div class="bg-red-600 p-6 flex items-center justify-between text-white">
                        <div class="flex items-center gap-3">
                            <span class="text-4xl">🚨</span>
                            <div>
                                <h2 class="text-3xl font-black uppercase tracking-wider">${this.t('crisis.alert_title')}</h2>
                                <p class="text-red-100 font-bold opacity-80">${this.t('crisis.critical_detected')}</p>
                            </div>
                        </div>
                    </div>

                    <!-- Content -->
                    <div class="p-8 space-y-6">
                        <div>
                            <h3 class="text-2xl font-bold text-slate-800 mb-2">${title}</h3>
                            <p class="text-slate-600 text-lg leading-relaxed">${description}</p>
                        </div>

                        <div class="bg-red-50 border-l-4 border-red-500 p-4 rounded-r-xl">
                            <h4 class="font-bold text-red-700 uppercase text-sm mb-1">${this.t('crisis.potential_consequence')}</h4>
                            <p class="text-red-600 font-medium">${consequence}</p>
                        </div>

                        <div class="bg-slate-100 p-6 rounded-2xl border-2 border-slate-200">
                            <h4 class="font-bold text-slate-500 uppercase text-xs mb-3">${this.t('crisis.recovery_protocol')}</h4>
                            <div class="flex items-start gap-3">
                                <span class="text-2xl">🛠️</span>
                                <p class="text-slate-800 font-bold text-lg">${recovery_task}</p>
                            </div>
                        </div>

                        <button @click="${this._handleResolveCrisis}" ?disabled="${this._isResolvingCrisis}"
                            class="w-full py-4 bg-gradient-to-r from-red-600 to-orange-600 text-white font-black text-xl rounded-xl shadow-lg hover:shadow-xl hover:-translate-y-1 transition-all flex justify-center items-center gap-2">
                             ${this._isResolvingCrisis ? html`<div class="spinner w-6 h-6 border-4 border-white border-t-transparent rounded-full animate-spin"></div>` : '✅'}
                            ${this.t('crisis.execute_recovery')}
                        </button>
                    </div>
                </div>
            </div>
        `;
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

    _renderRoleSelection(roles) {
        return html`
            <div class="py-6 px-4 space-y-6">
                <div>
                    <h1 class="text-3xl font-extrabold text-slate-800 mb-2">${this.t('roles.selection_title')}</h1>
                    <p class="text-slate-500">${this.t('roles.selection_desc')}</p>
                </div>

                ${this._guide('role')}
                ${this._progress?.selectedRole ? html`<p role="status">${translationService.currentLanguage==='en' ? 'Your previous role is no longer in this brief. Choose an available role.' : 'Vaše původní role již v zadání není. Vyberte si některou z dostupných rolí.'}</p>` : nothing}
                ${this.lesson.projectData.lab ? html`<p class="mb-6">${this.lesson.projectData.lab.brief}</p>` : nothing}
                <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    ${roles.map(role => html`
                        <div class="bg-white rounded-xl p-5 border border-slate-200 flex flex-col h-full">
                            <h3 class="text-xl font-bold text-slate-800 mb-2"><button type="button" class="text-left" @click=${()=>this._selectRole(role.id)}>${role.title}</button></h3>
                            <p class="text-slate-500 text-sm mb-4 flex-grow">${role.description}</p>

                            <div class="space-y-2 mb-6">
                                ${role.skills ? role.skills.map(skill => html`
                                    <div class="inline-block px-2 py-1 bg-slate-100 text-slate-600 rounded-md text-xs font-semibold mr-1">
                                        ${skill}
                                    </div>
                                `) : ''}
                            </div>

                            <button type="button" class="w-full py-2 bg-indigo-600 text-white font-semibold rounded-xl" aria-label=${this.t('roles.select_btn')+' · '+role.title} @click=${()=>this._selectRole(role.id)}>
                                ${this.t('roles.select_btn')}
                            </button>
                        </div>
                    `)}
                </div>
            </div>
        `;
    }

    _renderDashboard(projectData) {
        const roleId = this._progress.selectedRole;
        const role = projectData.roles.find(r => r.id === roleId);
        const milestones = projectData.milestones || [];
        const roleTasks = projectData.role_tasks || {};
        const completedTasks = this._progress.completedTasks || [];

        const activeMilestone=currentMilestone(projectData,roleId,completedTasks);
        const hasDefence=validLab(projectData.lab);
        const stage = this._submission ? 'feedback' : hasDefence && (activeMilestone < 0 || this._workingOnDefence || this._progress.projectLabDraft)
            ? 'defend' : activeMilestone >= 0 ? 'work' : 'done';
        let currentWork;
        if(stage==='work' || stage==='done') {
            const en=translationService.currentLanguage==='en';
            const ids=milestones.flatMap(m=>(roleTasks[m.id]?.[roleId] || []).map((_,i)=>m.id+'_'+roleId+'_'+i));
            const milestone=milestones[activeMilestone];
            const nextTask=milestone && roleTasks[milestone.id][roleId].find((_,i)=>!completedTasks.includes(milestone.id+'_'+roleId+'_'+i));
            currentWork={kind:'live',title:role.title,rows:[
                {label:en?'Tasks complete':'Splněné úkoly',value:ids.filter(id=>completedTasks.includes(id)).length+' / '+ids.length},
                {label:en?'Current milestone':'Probíhající etapa',value:milestone?.title},
                {label:en?'Next task':'Další úkol',value:previewExcerpt(nextTask)}
            ]};
        }
        return html`
            <div class="py-6 px-4 space-y-6">
                <!-- Header -->
                <div class="flex justify-between items-center bg-indigo-900 rounded-xl p-5 text-white">
                    <div class="relative z-10">
                        <div class="inline-flex items-center gap-2 px-3 py-1 bg-white/20 backdrop-blur-sm rounded-full text-xs font-bold mb-3">
                            ${role?.title || this.labels.role}
                        </div>
                        <h1 class="text-3xl font-extrabold mb-2">${this.lesson.title}</h1>
                        <p class="text-indigo-100 max-w-2xl text-sm opacity-90">${projectData.lab?.brief || this.lesson.description || ''}</p>
                    </div>

                    <button @click="${this._handleChangeRole}" class="relative z-10 p-2 bg-white/10 hover:bg-white/20 rounded-xl transition-colors" title=${this.labels.change}>
                        <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4"></path></svg>
                    </button>


                </div>

                ${this._guide(stage,currentWork)}
                ${hasDefence ? html`<button type="button" class="px-4 py-2 bg-indigo-50 text-indigo-800 rounded-xl font-semibold" @click=${()=>{
                    this._workingOnDefence=true;
                    const pane=this.querySelector('[data-student-defence]');
                    pane?.focus({preventScroll:true}); pane?.scrollIntoView({block:'start'});
                }}>${this._submission ? this.labels.submitted : this.labels.portfolio}</button>` : nothing}
                <!-- Timeline & Tasks -->
                <div class="space-y-8">
                    ${milestones.map((milestone, idx) => {
                        const tasks = roleTasks[milestone.id]?.[roleId] || [];
                        const isCurrent = idx === activeMilestone;

                        return html`
                            <div class="flex gap-4 md:gap-8 group">
                                <!-- Timeline Line -->
                                <div class="flex flex-col items-center">
                                    <div class="w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm z-10
                                        ${isCurrent ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-200' : 'bg-slate-200 text-slate-500'}">
                                        ${idx + 1}
                                    </div>
                                    ${idx < milestones.length - 1 ? html`<div class="w-0.5 flex-grow bg-slate-200 my-2"></div>` : ''}
                                </div>

                                <!-- Content -->
                                <div class="flex-1 pb-8">
                                    <div class="bg-white rounded-2xl p-6 border border-slate-100 shadow-sm transition-all hover:shadow-md">
                                        <div class="flex justify-between items-start mb-4">
                                            <div>
                                                <h3 class="text-xl font-bold text-slate-800">${milestone.title}</h3>
                                                <p class="text-slate-500 text-sm">${milestone.description}</p>
                                            </div>
                                            ${isCurrent ? html`<span class="px-2 py-1 bg-green-100 text-green-700 text-xs font-bold rounded-md">${this.labels.phase}</span>` : ''}
                                        </div>

                                        <div class="space-y-3">
                                            ${tasks.length > 0 ? tasks.map((task, tIdx) => {
                                                const taskId = `${milestone.id}_${roleId}_${tIdx}`; // Stable ID generation
                                                const isDone = completedTasks.includes(taskId);

                                                return html`
                                                    <label class="flex items-start gap-3 p-3 rounded-xl border transition-all cursor-pointer
                                                        ${isDone ? 'bg-slate-50 border-slate-100 opacity-75' : 'bg-white border-slate-200 hover:border-indigo-300 hover:shadow-sm'}">
                                                        <div class="relative flex items-center mt-0.5">
                                                            <input type="checkbox" .checked="${isDone}" @change="${() => this._toggleTask(taskId)}"
                                                                class="w-5 h-5 text-indigo-600 rounded border-gray-300 focus:ring-indigo-500 transition-all">
                                                        </div>
                                                        <span class="text-sm font-medium ${isDone ? 'text-slate-400 line-through' : 'text-slate-700'}">
                                                            ${task}
                                                        </span>
                                                    </label>
                                                `;
                                            }) : html`<div class="text-slate-400 text-sm italic">${this.labels.noTasks}</div>`}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        `;
                    })}
                </div>
                ${hasDefence ? html`<section tabindex="-1" data-student-defence @focusin=${()=>this._workingOnDefence=true}>
                    <project-evidence .lesson=${this.lesson} .roleTitle=${role?.title} .initialDraft=${this._progress.projectLabDraft}
                        @project-submission-state=${e=>{
                            if(e.detail.lessonId===this.lesson.id && e.detail.uid===auth.currentUser?.uid) this._submission=e.detail.submission;
                        }}></project-evidence></section>` : nothing}
            </div>
        `;
    }
}
customElements.define('student-project-view', StudentProjectView);
