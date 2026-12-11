import { LitElement, html, css, nothing } from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import { httpsCallable } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-functions.js";
import { collection, doc, setDoc, updateDoc, getDocs, query, where, arrayUnion } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { functions, db, auth } from '../../firebase-init.js';
import { translationService } from '../../utils/translation-service.js';
import { showToast } from '../../utils/utils.js';
import { Localized } from '../../utils/localization-mixin.js';

import { projectExamples, createExample, validLab } from '../../project-lab/catalog.mjs';
import { downloadProjectCartridge } from '../../project-lab/cartridge.mjs';
import { projectText } from '../../project-lab/text.mjs';
import '../../project-lab/evidence-view.js';

export class ProjectEditor extends Localized(LitElement) {
    static properties = {
        lesson: { type: Object },
        _topic: { state: true },
        _duration: { state: true },
        _complexity: { state: true },
        _isGenerating: { state: true },
        _projectData: { state: true },
        _isSaving: { state: true },
        _groups: {state:true}, _group: {state:true}, _groupError:{state:true},
        _isTriggeringCrisis: { state: true }
    };

    constructor() {
        super();
        this.lesson = null; // Can be passed if editing existing project
        this._topic = '';
        this._duration = '4 weeks';
        this._complexity = 'Intermediate';
        this._isGenerating = false;
        this._projectData = null; // { roles: [], milestones: [], role_tasks: {} }
        this._isSaving = false;
        this._groups=[]; this._group='';
        this._isTriggeringCrisis = false;
    }

    createRenderRoot() { return this; }

    connectedCallback() {
        super.connectedCallback();
        this._loadGroups();
    }

    willUpdate(changed) {
        if (!changed.has('lesson') || this._loadedId === (this.lesson?.id || null)) return;
        this._loadedId = this.lesson?.id || null;
        this._topic = this.lesson?.topic || this.lesson?.title || '';
        this._projectData = this.lesson?.projectData || null;
        this._duration = this.lesson?.projectParams?.duration || '4 weeks';
        this._complexity = this.lesson?.projectParams?.complexity || 'Intermediate';
        this._group = '';
    }

    get labels() { return projectText(translationService.currentLanguage); }

    async _loadGroups() {
        this._groupError = false;
        const uid = auth.currentUser?.uid;
        if (!uid) return;
        try {
            const result = await getDocs(query(collection(db,'groups'), where('ownerId','==',uid)));
            if (auth.currentUser?.uid === uid && this.isConnected) this._groups = result.docs.map(item=>({id:item.id, title:item.data().name || item.data().title || item.id}));
        } catch { this._groupError = true; }
    }

    _useExample(example) {
        this._topic = example.title;
        this._projectData = createExample(example);
        this._duration = '2 weeks';
    }

    async _handleGenerate() {
        if (!this._topic) {
            showToast(this.t('project_editor.topic_required'), 'error');
            return;
        }

        this._isGenerating = true;
        try {
            const generateFunc = httpsCallable(functions, 'generateProjectScaffolding');
            const result = await generateFunc({
                topic: this._topic,
                duration: this._duration,
                complexity: this._complexity
            });

            console.log("Project Editor received:", result.data);
            if (!Array.isArray(result.data?.roles) || !Array.isArray(result.data?.milestones) || !result.data?.role_tasks) throw Error('Invalid project output');
            this._projectData = result.data;
            showToast(this.t('project_editor.generated'), 'success');
        } catch (error) {
            console.error("Generation failed:", error);
            showToast(this.t('project_editor.generation_failed'), 'error');
        } finally {
            this._isGenerating = false;
        }
    }

    async _handleTriggerCrisis() {
        if (!this.lesson || !this.lesson.id) return;
        if (!confirm(this.t('project_editor.confirm_crisis'))) return;

        this._isTriggeringCrisis = true;
        try {
            const triggerFunc = httpsCallable(functions, 'triggerCrisis');
            await triggerFunc({
                lessonId: this.lesson.id
            });
            showToast(this.t('project_editor.crisis_started'), 'success');
        } catch (error) {
            console.error("Crisis injection failed:", error);
            showToast(this.t('project_editor.crisis_failed'), 'error');
        } finally {
            this._isTriggeringCrisis = false;
        }
    }

    async _handleSave(publish = false) {
        if (this._isSaving) return;
        if (publish && !this._groups.some(group => group.id === this._group)) return;
        if (this._projectData?.lab && !validLab(this._projectData.lab)) { showToast(this.labels.invalid, 'error'); return; }
        if (!this._projectData) return;
        if (!this._topic) {
            showToast(this.t('project_editor.title_required'), 'error');
            return;
        }

        this._isSaving = true;
        try {
            const user = auth.currentUser;
            if (!user) throw new Error("User not authenticated");

            const lessonData = {
                title: this._topic, // Use topic as title by default
                topic: this._topic,
                type: 'project', // Explicit type
                contentType: 'project', // For compatibility
                projectData: this._projectData,
                projectParams: {
                    duration: this._duration,
                    complexity: this._complexity
                },
                ownerId: this.lesson?.ownerId || user.uid,
                updatedAt: new Date().toISOString(),
                language: translationService.currentLanguage || 'cs'
            };

            if (publish) {
                lessonData.status='published';
                lessonData.isPublished=true;
                lessonData.assignedToGroups=this.lesson?.id ? arrayUnion(this._group) : [this._group];
            }
            if (this.lesson && this.lesson.id) {
                const original = this.lesson;
                const group = this._group;
                await updateDoc(doc(db, 'lessons', original.id), lessonData);
                if (this.lesson?.id !== original.id || auth.currentUser?.uid !== user.uid) return;
                this.lesson = {...original, ...lessonData, assignedToGroups:publish
                    ? [...new Set([...(original.assignedToGroups || []),group])] : (original.assignedToGroups || [])};
                showToast(publish ? this.labels.published : this.t('project_editor.saved'), 'success');
            } else {
                lessonData.createdAt = new Date().toISOString();
                if (!publish) { lessonData.status = 'draft'; lessonData.isPublished = false; lessonData.assignedToGroups=[]; }
                const docRef = doc(collection(db, 'lessons'));
                await setDoc(docRef, lessonData);
                if (this.lesson?.id || !this.isConnected || auth.currentUser?.uid !== user.uid) return;
                this._loadedId = docRef.id;
                this.lesson = { id: docRef.id, ...lessonData }; // Update local state
                window.location.hash = 'project-editor/' + encodeURIComponent(docRef.id);
                showToast(publish ? this.labels.published : this.t('project_editor.created'), 'success');
            }

            // Navigate back or refresh? For now stay here.
        } catch (error) {
            console.error("Save failed:", error);
            showToast(this.t('project_editor.save_failed'), 'error');
        } finally {
            this._isSaving = false;
        }
    }

    _handleBack() {
        this.dispatchEvent(new CustomEvent('navigate', {
            detail: { view: 'library' },
            bubbles: true,
            composed: true
        }));
    }

    _updateRole(index, field, value) {
        if (!this._projectData) return;
        const newRoles = [...this._projectData.roles];
        newRoles[index] = {...newRoles[index], [field]: field === 'skills' ? value.split(',').map(s => s.trim()).filter(Boolean) : value};
        this._projectData = { ...this._projectData, roles: newRoles };
    }

    _updateMilestone(index, field, value) {
        if (!this._projectData) return;
        const newMilestones = [...this._projectData.milestones];
        newMilestones[index] = {...newMilestones[index], [field]:value};
        this._projectData = { ...this._projectData, milestones: newMilestones };
    }

    render() {
        return html`
            <div class="h-full flex flex-col bg-slate-50 relative overflow-hidden" data-editor-type="project">
                <!-- Header -->
                <div class="px-8 py-6 flex justify-between items-center border-b border-slate-200 bg-white z-10" data-tour="project-header">
                    <div class="flex items-center gap-4">
                        <button aria-label="${this.t('common.back')}" @click="${this._handleBack}" class="p-2 -ml-2 text-slate-400 hover:text-indigo-600 hover:bg-slate-100 rounded-full transition-colors">
                            <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg>
                        </button>
                        <div>
                            <h1 class="text-2xl font-bold text-slate-800">${this.t('project_editor.title')}</h1>
                            <p class="text-slate-500 text-sm">${this.t('project_editor.description')}</p>
                        </div>
                    </div>
                    <div class="flex items-center gap-4">
                        ${this.lesson && this.lesson.id ? html`
                            <button @click="${this._handleTriggerCrisis}" ?disabled="${this._isTriggeringCrisis}"
                                class="px-6 py-2 bg-red-600 text-white font-bold rounded-xl hover:bg-red-700 transition-colors flex items-center gap-2 disabled:opacity-50 shadow-lg shadow-red-200">
                                ${this._isTriggeringCrisis ? html`<div class="spinner w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>` : '⚡'}
                                ${this.t('project_editor.start_crisis')}
                            </button>
                        ` : nothing}

                        ${this._projectData ? html`
                            <button data-tour="project-save-btn" @click="${() => this._handleSave()}" ?disabled="${this._isSaving}" class="px-6 py-2 bg-indigo-600 text-white font-bold rounded-xl hover:bg-indigo-700 transition-colors flex items-center gap-2 disabled:opacity-50">
                                ${this._isSaving ? html`<div class="spinner w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>` : '💾'}
                                ${this.t('project_editor.save')}
                            </button>
                        ` : nothing}
                    </div>
                </div>

                <!-- Main Content -->
                <div class="flex-1 overflow-y-auto p-8 custom-scrollbar">

                    ${!this._projectData ? html`
                        <section class="max-w-3xl mx-auto space-y-3"><h2 class="text-xl font-bold">${this.labels.examples}</h2>
                        <div class="grid gap-3 md:grid-cols-3">${projectExamples.map(example=>html`
                            <button type="button" class="p-4 rounded-xl border border-slate-200 bg-white text-left hover:border-indigo-500"
                                @click=${()=>this._useExample(example)}>
                                <small class="block text-indigo-700">${example.audience}</small><strong>${example.title}</strong>
                            </button>`)}</div></section>${this._renderInputForm()}` : this._renderCanvas()}

                </div>
            </div>
        `;
    }

    _renderInputForm() {
        return html`
            <div class="max-w-2xl mx-auto mt-10" data-tour="project-input-form">
                <div class="bg-white/80 backdrop-blur-xl border border-white/20 shadow-xl rounded-3xl p-8 space-y-6 relative overflow-hidden">
                     <!-- Glassmorphism decorative elements -->
                    <div class="absolute top-0 right-0 -mr-16 -mt-16 w-64 h-64 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none"></div>
                    <div class="absolute bottom-0 left-0 -ml-16 -mb-16 w-64 h-64 bg-purple-500/10 rounded-full blur-3xl pointer-events-none"></div>

                    <div class="relative z-10 space-y-6">
                        <h2 class="text-2xl font-bold text-slate-800">${this.t('project_editor.settings')}</h2>

                        <div>
                            <label class="block text-sm font-bold text-slate-700 mb-2">${this.t('project_editor.topic')}</label>
                            <input type="text" .value="${this._topic}" @input="${e => this._topic = e.target.value}"
                                class="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 transition-all text-lg"
                                placeholder="${this.t('project_editor.topic_example')}">
                        </div>

                        <div class="grid grid-cols-2 gap-4">
                            <div>
                                <label class="block text-sm font-bold text-slate-700 mb-2">${this.t('project_editor.duration')}</label>
                                <select .value="${this._duration}" @change="${e => this._duration = e.target.value}"
                                    class="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 transition-all">
                                    <option value="1 week">${this.t('project_editor.week_1')}</option>
                                    <option value="2 weeks">${this.t('project_editor.week_2')}</option>
                                    <option value="4 weeks">${this.t('project_editor.week_4')}</option>
                                    <option value="8 weeks">${this.t('project_editor.week_8')}</option>
                                    <option value="1 semester">${this.t('project_editor.semester')}</option>
                                </select>
                            </div>
                            <div>
                                <label class="block text-sm font-bold text-slate-700 mb-2">${this.t('project_editor.complexity')}</label>
                                <select .value="${this._complexity}" @change="${e => this._complexity = e.target.value}"
                                    class="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 transition-all">
                                    <option value="Beginner">${this.t('project_editor.beginner')}</option>
                                    <option value="Intermediate">${this.t('project_editor.intermediate')}</option>
                                    <option value="Advanced">${this.t('project_editor.advanced')}</option>
                                </select>
                            </div>
                        </div>

                        <button @click="${this._handleGenerate}" ?disabled="${this._isGenerating}"
                            class="w-full py-4 bg-gradient-to-r from-indigo-600 to-purple-600 text-white font-bold rounded-xl shadow-lg hover:shadow-xl hover:-translate-y-0.5 transition-all flex justify-center items-center gap-2">
                            ${this._isGenerating ? html`
                                <div class="spinner w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                                ${this.t('project_editor.generating')}
                            ` : html`
                                <span>✨</span> ${this.t('project_editor.generate')}
                            `}
                        </button>
                    </div>
                </div>
            </div>
        `;
    }

    _renderLabFields() {
        const lab = this._projectData.lab, l=this.labels;
        if (!lab) return html`<button class="px-4 py-2 rounded-xl border border-slate-200 bg-white font-semibold" @click=${() => {
            this._projectData = {...this._projectData, lab:{brief:this._topic, source:'', question:'',
                options:[{label:'',consequence:''},{label:'',consequence:''}]}};
        }}>${l.addDefence}</button>`;
        const input = 'block w-full mt-1 p-2 rounded-xl border border-slate-200';
        const change = (key,value) => { this._projectData={...this._projectData,lab:{...this._projectData.lab,[key]:value}}; };
        const optionField=(i,key,value) => change('options',this._projectData.lab.options.map((o,index)=>index===i ? {...o,[key]:value} : o));
        return html`<section class="p-5 bg-white border border-slate-200 rounded-xl space-y-4">
            <h2 class="text-xl font-bold">${l.examples}</h2>
            <label class="block">${l.topic}<input class=${input} maxlength="200" .value=${this._topic} @input=${e=>this._topic=e.target.value}></label>
            ${['brief','source','question'].map(key=>html`<label class="block">${l[key]}<textarea rows="2" class=${input} maxlength=${key==='question' ? 1000 : 2000} .value=${lab[key]} @input=${e=>change(key,e.target.value)}></textarea></label>`)}
            <div class="grid gap-4 md:grid-cols-2">${lab.options.map((option,i)=>html`<div class="space-y-2">
                <label class="block">${l.variant} ${i+1}<input maxlength="500" class=${input} .value=${option.label} @input=${e=>optionField(i,'label',e.target.value)}></label>
                <label class="block">${l.consequence}<textarea maxlength="1000" class=${input} .value=${option.consequence} @input=${e=>optionField(i,'consequence',e.target.value)}></textarea></label></div>`)}</div>
            <details><summary>${l.criteria}</summary><ul>${l.rubric.map((c,i)=>html`<li><strong>${c}</strong> · ${l.standards[i]}</li>`)}</ul></details>
        </section>`;
    }

    async _downloadCartridge() {
        const saved = this.lesson;
        if (saved?.ownerId !== auth.currentUser?.uid || !saved?.isPublished || !validLab(saved?.projectData?.lab)) return;
        try {
            await downloadProjectCartridge(saved.title, saved.projectData, saved.language);
        } catch {
            showToast(this.labels.exportError, 'error');
        }
    }

    _renderPublication() {
        const l=this.labels;
        if (this.lesson?.ownerId && this.lesson.ownerId!==auth.currentUser?.uid) return nothing;
        return html`<section class="p-5 bg-white border border-slate-200 rounded-xl space-y-3">
            <label class="block font-semibold">${l.class}
                <select aria-label=${l.class} class="block mt-1 p-2 rounded-xl border border-slate-200" @change=${e=>this._group=e.target.value}>
                    <option value="">${l.selectClass}</option>${this._groups.map(group=>html`<option value=${group.id}>${group.title}</option>`)}</select>
            </label>
            ${this._groupError ? html`<p>${l.groupsFailed} <button type="button" @click=${this._loadGroups}>${l.retry}</button></p>` : this._groups.length===0 ? html`<p>${l.noClass}</p>` : nothing}
            <button type="button" class="px-4 py-2 bg-indigo-600 text-white rounded-xl font-semibold disabled:opacity-50"
                ?disabled=${!this._group || this._isSaving} @click=${()=>this._handleSave(true)}>${l.publish}</button>
            ${this.lesson?.isPublished && validLab(this.lesson.projectData?.lab) ? html`
                <button type="button" class="px-4 py-2 border border-slate-200 rounded-xl font-semibold" @click=${this._downloadCartridge}>${l.exportCartridge}</button>` : nothing}
            ${this.lesson?.assignedToGroups?.includes(this._group) ? html`<p role="status">${l.groupAdded}</p>` : nothing}
        </section>`;
    }

    _renderCanvas() {
        return html`
            <div class="space-y-8 animate-fade-in-up" data-tour="project-canvas">

                ${this._renderLabFields()}
                ${this._renderPublication()}
                ${this.lesson?.id && this.lesson.ownerId===auth.currentUser?.uid && this._projectData?.lab ? html`<project-evidence .lesson=${this.lesson} teacher></project-evidence>` : nothing}
                <!-- Roles Section -->
                <div>
                    <h3 class="text-xl font-bold text-slate-800 mb-4 flex items-center gap-2">
                        <span class="p-2 bg-indigo-100 text-indigo-700 rounded-lg">🎭</span> ${this.t('project_editor.roles')}
                    </h3>
                    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                        ${this._projectData.roles.map((role, idx) => html`
                            <div class="bg-white/60 backdrop-blur-md border border-white/50 shadow-sm rounded-2xl p-5 hover:shadow-md transition-all">
                                <input type="text" .value="${role.title}" @change="${e => this._updateRole(idx, 'title', e.target.value)}"
                                    class="w-full bg-transparent font-bold text-lg text-slate-800 border-b border-transparent focus:border-indigo-500 focus:outline-none mb-2" />

                                <textarea .value="${role.description}" @change="${e => this._updateRole(idx, 'description', e.target.value)}"
                                    class="w-full bg-transparent text-sm text-slate-600 resize-none border-none focus:ring-0 p-0 h-20 mb-3"
                                    placeholder="${this.t('project_editor.role_description')}"></textarea>

                                <div class="text-xs text-slate-500">
                                    <strong>${this.t('project_editor.skills')}</strong>
                                    <input type="text" .value="${role.skills ? role.skills.join(', ') : ''}" @change="${e => this._updateRole(idx, 'skills', e.target.value)}"
                                        class="w-full bg-transparent border-b border-slate-200 focus:border-indigo-500 focus:outline-none mt-1" />
                                </div>
                            </div>
                        `)}
                    </div>
                </div>

                <!-- Timeline Section -->
                <div>
                    <h3 class="text-xl font-bold text-slate-800 mb-4 flex items-center gap-2">
                        <span class="p-2 bg-emerald-100 text-emerald-700 rounded-lg">📅</span> ${this.t('project_editor.timeline')}
                    </h3>
                    <div class="space-y-6 relative before:absolute before:inset-0 before:ml-5 before:-translate-x-px md:before:mx-auto md:before:translate-x-0 before:h-full before:w-0.5 before:bg-gradient-to-b before:from-transparent before:via-slate-300 before:to-transparent">
                        ${this._projectData.milestones.map((milestone, idx) => html`
                            <div class="relative flex items-center justify-between md:justify-normal md:odd:flex-row-reverse group is-active">

                                <div class="flex items-center justify-center w-10 h-10 rounded-full border border-white bg-slate-300 group-[.is-active]:bg-emerald-500 text-slate-500 group-[.is-active]:text-white shadow shrink-0 md:order-1 md:group-odd:-translate-x-1/2 md:group-even:translate-x-1/2 z-10">
                                    <span class="font-bold text-xs">${idx + 1}</span>
                                </div>

                                <div class="w-[calc(100%-4rem)] md:w-[calc(50%-2.5rem)] bg-white/80 backdrop-blur-md p-6 rounded-3xl border border-white/50 shadow-sm hover:shadow-lg transition-all">
                                    <div class="flex items-center justify-between mb-2">
                                        <input type="text" .value="${milestone.title}" @change="${e => this._updateMilestone(idx, 'title', e.target.value)}"
                                            class="font-bold text-lg text-slate-800 bg-transparent border-none focus:ring-0 p-0 w-full" />
                                    </div>
                                    <textarea class="w-full text-slate-600 text-sm mb-4" aria-label=${milestone.title} .value=${milestone.description || ''} @change=${e=>this._updateMilestone(idx, 'description',e.target.value)}></textarea>

                                    <div class="border-t border-slate-100 pt-3">
                                        <h4 class="text-xs font-bold uppercase text-slate-400 mb-2">${this.t('project_editor.tasks')}</h4>
                                        <div class="space-y-2">
                                            ${this._projectData.roles.map(role => {
                                                const tasks = this._projectData.role_tasks[milestone.id]?.[role.id] || [];
                                                return html`
                                                    <div class="text-sm">
                                                        <span class="font-semibold text-indigo-600">${role.title}:</span>
                                                        <textarea class="block w-full rounded border border-slate-200 p-2" aria-label=${role.title+' · '+milestone.title}
                                                            .value=${tasks.join('\n')} @change=${e=>{
                                                                const all=this._projectData.role_tasks || {};
                                                                const edited=e.target.value.split('\n').map(task=>task.trim()).filter(Boolean);
                                                                this._projectData={...this._projectData,role_tasks:{...all,[milestone.id]:{...all[milestone.id],[role.id]:edited}}};
                                                            }}></textarea>
                                                    </div>
                                                `;
                                            })}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        `)}
                    </div>
                </div>

            </div>
        `;
    }
}
customElements.define('project-editor', ProjectEditor);
