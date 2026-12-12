import { LitElement, html, nothing } from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import { repeat } from 'https://cdn.jsdelivr.net/npm/lit-html@3.3.3/directives/repeat.js';
import { onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { collection, getDocs, onSnapshot, orderBy, query, where } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { auth, db } from '../../firebase-init.js';
import { Localized } from '../../utils/localization-mixin.js';
import { professionalJourneys } from '../../shared/journeys/professional.mjs';
import '../../components/module-guide.js';
import '../../photo-workshop/workshop.js';

const feedbackStudio = 'https://reflexe-akademie.aneta-vadovicova.chatgpt.site/zpetna-vazba';
const primary = 'inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 font-semibold text-white hover:bg-indigo-700';
const secondary = 'inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 font-semibold text-indigo-700 hover:bg-indigo-50';
const panel = 'rounded-2xl border border-slate-200 bg-white p-6 shadow-sm';

class TeacherToolsView extends Localized(LitElement) {
    static properties = {
        groups: {state:true}, groupId: {state:true}, tasks: {state:true}, taskId: {state:true}, revisionError: {state:true},
    };

    createRenderRoot() { return this; }

    connectedCallback() {
        super.connectedCallback();
        this.stopAuth = onAuthStateChanged(auth, user => this.loadGroups(user));
    }

    disconnectedCallback() {
        this.request = null;
        this.stopAuth?.();
        this.stopTasks?.();
        super.disconnectedCallback();
    }

    async loadGroups(user = auth.currentUser) {
        const request = this.request = Symbol();
        const uid = user?.uid;
        this.stopTasks?.();
        this.groupId = '';
        this.taskId = '';
        this.groups = null;
        this.tasks = [];
        this.revisionError = '';
        if (!uid) { this.groups = []; return; }
        try {
            const token = await user.getIdTokenResult();
            if (request !== this.request || auth.currentUser?.uid !== uid) return;
            if (token.claims.role !== 'professor') {
                this.groups = [];
                this.revisionError = 'teacher_tools.review_role';
                return;
            }
            const snapshot = await getDocs(query(collection(db, 'groups'), where('ownerId','==',uid)));
            if (request !== this.request || auth.currentUser?.uid !== uid) return;
            if (snapshot.metadata?.fromCache || snapshot.metadata?.hasPendingWrites) throw Error();
            this.groups = snapshot.docs.filter(group=>group.get('ownerId')===uid).map(group=>({
                id:group.id, ref:group.ref, title:group.get('title') || group.get('name') || this.t('teacher_tools.untitled_class')
            })).sort((a,b)=>a.title.localeCompare(b.title, this._currentLang || 'cs'));
        } catch {
            if (request !== this.request) return;
            this.groups = [];
            this.revisionError = 'teacher_tools.review_error';
        }
    }

    selectGroup(id) {
        this.stopTasks?.();
        this.taskId = '';
        this.groupId = id;
        this.tasks = null;
        this.revisionError = '';
        const group = this.groups?.find(item=>item.id===id), selection = this.selection = Symbol();
        const uid = auth.currentUser?.uid, request = this.request;
        if (!group || !uid) { this.tasks = []; return; }
        const current = () => this.isConnected && this.request===request && this.selection===selection && auth.currentUser?.uid===uid;
        const assignments = collection(group.ref,'workshopHosts',uid,'photos');
        this.stopTasks = onSnapshot(query(assignments, orderBy('createdAt','desc')), snapshot=>{
            if (!current()) return;
            this.tasks = snapshot.docs.map(task=>({...task.data(),id:task.id,ref:task.ref}));
            if (!this.tasks.some(task=>task.id===this.taskId)) this.taskId = '';
        }, ()=>{
            if (!current()) return;
            this.taskId = '';
            this.tasks = [];
            this.revisionError = 'teacher_tools.review_error';
        });
    }

    _reviews() {
        const selected = this.tasks?.find(task=>task.id===this.taskId);
        return html`${selected ? nothing : html`<ante-module-guide .guide=${professionalJourneys.feedback}
            .step=${this.groupId?'assignment':'class'} audience="teacher"></ante-module-guide>`}
            <section class="growth-section" aria-label=${this.t('teacher_tools.review_heading')}>
                <h2>${this.t('teacher_tools.review_heading')}</h2>
                <div class="growth-fields">
                    <label>${this.t('teacher_tools.review_class')}<select ?disabled=${!this.groups?.length}
                        @change=${e=>this.selectGroup(e.target.value)}>
                        <option value="" ?selected=${!this.groupId}>${this.t('teacher_tools.choose_class')}</option>
                        ${this.groups?.map(group=>html`<option value=${group.id} ?selected=${group.id===this.groupId}>${group.title}</option>`)}
                    </select></label>
                    ${this.groupId ? html`<label>${this.t('teacher_tools.review_assignment')}
                        <select ?disabled=${!this.tasks?.length} @change=${e=>{this.taskId=e.target.value;}}>
                            <option value="" ?selected=${!this.taskId}>${this.t('teacher_tools.choose_assignment')}</option>
                            ${this.tasks?.map(task=>html`<option value=${task.id} ?selected=${task.id===this.taskId}>${task.title}</option>`)}
                        </select></label>` : nothing}
                </div>
                ${this.revisionError ? html`<p class="growth-error" role="alert">${this.t(this.revisionError)}
                    <button class="growth-secondary" @click=${()=>this.loadGroups()}>${this.t('teacher_tools.retry_review')}</button></p>` :
                    !this.groups || !this.tasks ? html`<p role="status">${this.t('teacher_tools.review_loading')}</p>` :
                    !this.groups.length ? html`<p>${this.t('teacher_tools.no_classes')} <a href="#classes">${this.t('teacher_tools.open_classes')}</a></p>` :
                    this.groupId && !this.tasks.length ? html`<p>${this.t('teacher_tools.no_assignments')} <a href="#practice">${this.t('teacher_tools.open_workshop')}</a></p>` : nothing}
                ${repeat(selected?[selected]:[],task=>task.ref.path,task=>html`<photo-exercise
                    .task=${task} .taskRef=${task.ref} .teacher=${true}></photo-exercise>`)}
            </section>`;
    }

    _externalLink(url, label, style) {
        return html`<a href=${url} target="_blank" rel="noopener noreferrer" class=${style}>
            ${label}<span aria-hidden="true">↗</span><span class="sr-only">${this.t('teacher_tools.new_tab')}</span>
        </a>`;
    }

    _feedback() {
        return html`
            <div class="grid gap-4 lg:grid-cols-2">
                <section class=${panel}>
                    <h2 class="text-xl font-bold text-slate-900">${this.t('teacher_tools.reflexe_title')}</h2>
                    <p class="my-4 text-slate-600">${this.t('teacher_tools.reflexe_body')}</p>
                    ${this._externalLink(feedbackStudio, this.t('teacher_tools.reflexe_open'), primary)}
                </section>
                <section class=${panel}>
                    <h2 class="text-xl font-bold text-slate-900">${this.t('teacher_tools.portfolio_title')}</h2>
                    <p class="my-4 text-slate-600">${this.t('teacher_tools.portfolio_body')}</p>
                    <a class=${secondary} href="#pedagogical-practice/portfolio">${this.t('teacher_tools.portfolio_open')}</a>
                </section>
            </div>
        `;
    }

    render() {
        return html`<div class="growth-workspace">
            <header>
                <h1 class="text-3xl font-extrabold text-slate-900 tracking-tight">
                    ${this.t('teacher_tools.feedback')}
                </h1>
                <p class="mt-2 text-slate-500">
                    ${this.t('teacher_tools.feedback_intro')}
                </p>
            </header>
            ${this._reviews()}
            ${this._feedback()}
        </div>`;
    }
}

customElements.define('teacher-tools-view', TeacherToolsView);
