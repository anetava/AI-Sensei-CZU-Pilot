import { LitElement, html, nothing } from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import { httpsCallable } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-functions.js";
import { collection, doc, setDoc, runTransaction, getDocs, query, where, arrayUnion, onSnapshot } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { functions, db, auth } from '../../firebase-init.js';
import { translationService } from '../../utils/translation-service.js';
import { showToast } from '../../utils/utils.js';
import { Localized } from '../../utils/localization-mixin.js';

import {studioExamples} from '../../project-lab/studio-examples.mjs';
import {projectStyles} from '../../project-lab/board-style.js';
import {appendMilestones, displayedDate, evidenceCounts, evidenceState, milestoneSuggestions, projectPhases} from '../../project-lab/board.mjs';
import '../../components/teaching-composition.js';
import '../student/student-project-view.js';
import { projectExamples, createExample, validLab } from '../../project-lab/catalog.mjs';
import { downloadProjectCartridge } from '../../project-lab/cartridge.mjs';
import { projectText } from '../../project-lab/text.mjs';
import '../../project-lab/evidence-view.js';
import '../../project-lab/team-handoff.js';
import '../../components/module-guide.js';
import { classroomJourneys, previewExcerpt } from '../../shared/journeys/classroom.mjs';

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
        _section: {state:true}, _previewRole: {state:true}, _counts: {state:true}, _invalidLab: {state:true},
        _isTriggeringCrisis: { state: true },
        _phase: {state:true}, _panel: {state:true}, _inspector: {state:true}, _preview: {state:true},
        _learningDesign: {state:true}, _queue: {state:true}, _queueError: {state:true},
        _suggestions: {state:true}, _suggestionRole: {state:true}, _publishedNotice: {state:true},
        _newTask: {state:true}, _selectedMilestone: {state:true}, _selectedRole: {state:true}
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
        this._phase='design'; this._panel=''; this._inspector=''; this._suggestions=[];
        this._receiveSuggestion = event=>{
            if (!this.canReceiveMilestones) return;
            this._suggestions=milestoneSuggestions(event.detail?.milestones);
            if (!this._suggestions.length) return;
            this._suggestionRole=this._projectData.roles?.[0]?.id || '';
            this._phase='design'; this._panel=''; this._preview=false; this._openInspector('suggestions');
        };
    }

    createRenderRoot() { return this; }

    connectedCallback() {
        super.connectedCallback();
        this._loadGroups();
        this.addEventListener('ante-project-suggestion',this._receiveSuggestion);
    }

    disconnectedCallback() {
        this._stopQueue?.(); this._queueScope=null;
        this.removeEventListener('ante-project-suggestion',this._receiveSuggestion);
        super.disconnectedCallback();
    }

    willUpdate(changed) {
        this._watchQueue();
        if (!changed.has('lesson') || this._loadedId === (this.lesson?.id || null)) return;
        this._loadedId = this.lesson?.id || null;
        this._counts=null; this._invalidLab=false;
        this._section = this.lesson?.isPublished && validLab(this.lesson?.projectData?.lab) ? 'review' : 'edit';
        this._previewRole = '';
        this._topic = this.lesson?.topic || this.lesson?.title || '';
        this._projectData = this.lesson?.projectData || null;
        this._duration = this.lesson?.projectParams?.duration || '4 weeks';
        this._complexity = this.lesson?.projectParams?.complexity || 'Intermediate';
        this._group = '';
        this._phase=this.lesson?.isPublished || this.lesson?.status==='published' ? 'run' : 'design';
        this._panel=''; this._inspector=''; this._preview=false; this._suggestions=[]; this._publishedNotice='';
        this._learningDesign=this.lesson?.learningDesign || null;
        if(!this.lesson?.id && location.hash==='#project-editor') {
            const url=new URL(location.href),key=url.searchParams.get('projectTemplate') || history.state?.anteProjectTemplate;
            const example=studioExamples.find(item=>item.id===key);
            if(example) {
                this._useExample(example);
                url.searchParams.delete('projectTemplate');
                const state={...history.state};
                delete state.anteProjectTemplate;
                history.replaceState(state,'',url);
            }
        }
    }

    get labels() { return projectText(translationService.currentLanguage); }

    word(cs, en) { return translationService.currentLanguage === 'en' ? en : cs; }

    get canReceiveMilestones() { return Boolean(this._projectData && auth.currentUser?.uid && (!this.lesson?.ownerId || this.lesson.ownerId===auth.currentUser.uid)); }

    get isPublished() { return Boolean(this.lesson?.isPublished || this.lesson?.status==='published'); }
    get locale() { return translationService.currentLanguage || 'cs'; }
    get template() { return studioExamples.find(item=>item.id===this._projectData?.template); }

    _watchQueue() {
        const owner=auth.currentUser?.uid, id=this.lesson?.id;
        const scope=id && owner && owner===this.lesson.ownerId && this.isPublished && validLab(this.lesson.projectData?.lab)
            ? JSON.stringify([owner,id]) : '';
        if (scope===this._queueScope) return;
        this._queueScope=scope;
        this._stopQueue?.(); this._stopQueue=null; this._queue=null; this._queueError=false;
        if(!scope) return;
        this._stopQueue=onSnapshot(query(collection(db,'lessons',id,'projectEvidence'),where('teacherId','==',owner)), snapshot=>{
            if(this._queueScope!==scope) return;
            this._queue=snapshot.docs.map(item=>({...item.data(),id:item.id}));
            this._queueError=false;
        },()=>{ if(this._queueScope===scope) this._queueError=true; });
    }

    _changePhase(phase) {
        this._phase=phase; this._preview=false; this._panel='';
        this._section=phase==='design'?'edit':phase==='assessment' || this.isPublished?'review':'publish';
        this._inspector='';
    }

    _openInspector(part, id) {
        this._inspector=part;
        if(part==='milestone') this._selectedMilestone=id;
        if(part==='role') this._selectedRole=id;
        this._newTask='';
        this.updateComplete.then(()=>{
            const field=this.querySelector('[data-inspector]');
            field?.focus({preventScroll:true}); field?.scrollIntoView({block:'nearest'});
        });
    }

    _showPublication() {
        this._preview=false; this._section='publish';
        this._panel=this._panel==='publish'?'':'publish';
    }

    _showPreview() {
        this._preview=!this._preview; this._panel=''; this._section=this._preview?'publish':'edit';
    }

    _newMilestone() {
        const roles=this._projectData.roles || [];
        if(!roles.length) return;
        this._projectData=appendMilestones(this._projectData,[{title:this.word('Nová etapa','New milestone')}],roles[0].id);
        this._openInspector('milestone',this._projectData.milestones.at(-1).id);
    }

    _newRole() {
        const role={id:'role-'+crypto.randomUUID(),title:this.word('Nová role','New role'),description:'',skills:[]};
        this._projectData={...this._projectData,roles:[...(this._projectData.roles||[]),role]};
        this._openInspector('role',role.id);
    }

    async _loadGroups() {
        this._groupError = false;
        const uid = auth.currentUser?.uid;
        if (!uid) return;
        try {
            const result = await getDocs(query(collection(db,'groups'), where('ownerId','==',uid)));
            if (auth.currentUser?.uid === uid && this.isConnected) this._groups = result.docs.map(item=>({id:item.id, title:item.data().name || item.data().title || item.id}));
        } catch { this._groupError = true; }
    }

    get isolatedPreview() { return Boolean(document.getElementById('preview-bar')); }

    _startManual() {
        const word=(cs,en)=>this.word(cs,en);
        const plan=createExample({
            roles:[
                [word('Řešitel','Lead investigator'),word('Navrhnete postup a doložíte ho podklady.','Propose a plan and support it with evidence.'),word('Argumentace','Reasoning')],
                [word('Oponent','Peer reviewer'),word('Ověříte předpoklady návrhu a porovnáte alternativy.','Check the assumptions and compare alternatives.'),word('Ověřování','Verification')]
            ],
            stages:[
                [word('Rozbor zadání','Analyse the brief'),word('Zjistěte, jaké údaje potřebujete.','Identify the information you need.'), word('Vyhledejte jeden podklad a zaznamenejte jeho původ.','Find one source and record its origin.'),word('Pojmenujte údaj, který je třeba ověřit.','Identify a detail that needs verification.')],
                [word('Volba postupu','Choose a plan'),word('Připravte společné doporučení.','Prepare a joint recommendation.'),word('Navrhněte řešení a zdůvodněte ho.','Propose a solution and justify it.'),word('Popište jinou možnost a její důsledek.','Describe an alternative and its consequence.')]
            ],
            options:[]
        });
        this._projectData={roles:plan.roles, milestones:plan.milestones, role_tasks:plan.role_tasks};
        this._previewRole=''; this._section='edit'; this._phase='design'; this._panel=''; this._inspector='';
        this.updateComplete.then(()=>this.querySelector('[data-project-title]')?.focus());
    }

    _useExample(example) {
        this._section = 'edit';
        this._previewRole = '';
        this._phase='design'; this._panel=''; this._inspector=''; this._preview=false;
        this._topic = this.lesson?.title?.trim() || example.title;
        this._projectData = createExample(example);
        this._duration = '2 weeks';
        if (example.goal) this._learningDesign={...this._learningDesign,kind:'project',
            goal:this._learningDesign?.goal || example.goal,subject:this._learningDesign?.subject || example.subject,
            reflection:this._learningDesign?.reflection || example.reflection, blocks:this._learningDesign?.blocks || []};
    }

    async _handleGenerate() {
        if (this.isolatedPreview) return;
        if (!this._topic.trim()) {
            showToast(this.t('project_editor.topic_required'), 'error');
            return;
        }

        this._isGenerating = true;
        try {
            const uid=auth.currentUser?.uid,id=this.lesson?.id,topic=this._topic;
            const generateFunc = httpsCallable(functions, 'generateProjectScaffolding');
            const result = await generateFunc({
                topic: this._topic,
                duration: this._duration,
                complexity: this._complexity
            });

            if(!this.isConnected || auth.currentUser?.uid!==uid || this.lesson?.id!==id || this._topic!==topic || this._projectData) return;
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
        if (this.isolatedPreview || !this.lesson?.id) return;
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
        if ((publish || this.lesson?.isPublished || this.lesson?.status==='published') && this._projectData?.lab && !validLab(this._projectData.lab)) {
            this._invalidLab=true;
            this._changePhase('design'); this._openInspector('brief');
            return;
        }
        this._invalidLab=false;
        if (!this._projectData) return;
        if (!this._topic.trim()) {
            showToast(this.t('project_editor.title_required'), 'error');
            return;
        }

        this._isSaving = true;
        try {
            const user = auth.currentUser;
            if (!user || (this.lesson?.ownerId && this.lesson.ownerId!==user.uid)) throw new Error("Not the project owner");

            const lessonData = {
                title: this._topic, // Use topic as title by default
                topic: this._topic,
                type: 'project', // Explicit type
                contentType: 'project', // For compatibility
                projectData: this._projectData,
                ...(this._learningDesign ? {learningDesign:this._learningDesign} : {}),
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
                const ref=doc(db,'lessons',original.id);
                const storedGroups=await runTransaction(db,async tx=>{
                    const stored=(await tx.get(ref)).data();
                    const stamp=item=>item?.toMillis?.()??item?.seconds??item??null;
                    if(!stored || (stored.ownerId && stored.ownerId!==user.uid)) throw Error('project-owner');
                    if ((stored.projectRevision||0)!==(original.projectRevision||0) ||
                        stamp(stored.updatedAt)!==stamp(original.updatedAt)) throw Error('project-conflict');
                    lessonData.projectRevision=(stored.projectRevision||0)+1;
                    tx.update(ref,lessonData);
                    return stored.assignedToGroups||[];
                });
                if (this.lesson?.id !== original.id || auth.currentUser?.uid !== user.uid) return;
                this.lesson = {...original, ...lessonData, assignedToGroups:publish
                    ? [...new Set([...storedGroups,group])] : storedGroups};
                showToast(publish ? this.labels.published : this.t('project_editor.saved'), 'success');
            } else {
                lessonData.createdAt = new Date().toISOString(); lessonData.projectRevision=1;
                if (!publish) { lessonData.status = 'draft'; lessonData.isPublished = false; lessonData.assignedToGroups=[]; }
                const docRef = doc(collection(db, 'lessons'));
                await setDoc(docRef, lessonData);
                if (this.lesson?.id || !this.isConnected || auth.currentUser?.uid !== user.uid) return;
                this._loadedId = docRef.id;
                this.lesson = { id: docRef.id, ...lessonData }; // Update local state
                window.location.hash = 'project-editor/' + encodeURIComponent(docRef.id);
                showToast(publish ? this.labels.published : this.t('project_editor.created'), 'success');
            }

            if (publish) {
                this._changePhase('run');
                this._publishedNotice=this.labels.groupAdded;
            }
        } catch (error) {
            console.error("Save failed:", error);
            showToast(error.message==='project-conflict'?this.word('Projekt se mezitím změnil v jiném okně. Vaše rozepsané změny zde zůstávají. Před dalším uložením porovnejte obě verze.','This project changed in another window. Your draft is still here. Compare the two versions before saving again.'):this.t('project_editor.save_failed'), 'error');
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

    _renderGuide() {
        const g = classroomJourneys(translationService.currentLanguage);
        const hasDefence = !this._projectData || validLab(this._projectData.lab);
        let guide = hasDefence ? g.project : g.projectPlanTasks;
        const project=this._projectData;
        if (project && (this._topic || project.lab?.brief)) {
            const role=project.roles?.find(r=>r.id===this._previewRole) || project.roles?.[0];
            const first=project.milestones?.[0];
            guide={...guide,example:{kind:'live',title:this._topic,rows:[
                {label:this.word('Zadání','Brief'),value:previewExcerpt(project.lab?.brief || this.lesson?.description)},
                {label:this.word('Role','Role'),value:role?.title},
                {label:first?.title || this.word('První úkol','First task'),value:previewExcerpt(project.role_tasks?.[first?.id]?.[role?.id]?.[0])}
            ]}};
        }
        const step = this._projectData ? this._section || 'edit' : 'choose';
        if (step==='review' && this._queue) {
            const {submitted,reviewed,waitingTeacher}=evidenceCounts(this._queue);
            guide={...g.project,example:{kind:'live',title:this.word('Obhajoby v tomto projektu','Defences in this project'),rows:[
                {label:this.word('Odevzdáno','Submitted'),value:String(submitted)},
                {label:this.word('Čeká na posouzení','Awaiting review'),value:String(waitingTeacher)},
                {label:this.word('Posouzeno','Reviewed'),value:String(reviewed)}
            ],note:submitted ? '' : this.word('Studenti najdou zadání v detailu své třídy.','Learners can find the brief in their class.')}};
        }
        return html`<details class="pr-guidance pr-disclosure"><summary>${this.word('Postup učitele a studenta','Teacher and learner workflow')}</summary>
            <ante-module-guide .guide=${guide} .step=${step} audience="teacher"></ante-module-guide></details>`;
    }

    render() {
        const project=this._projectData;
        return html`${projectStyles}<div class="prj" data-editor-type="project">
            <header class="pr-head" data-tour="project-header">
                <div class="pr-heading">
                    <div class="pr-kicker"><button class="pr-link" @click=${this._handleBack}>${this.word('Moje knihovna','My library')}</button>
                        ${project?html`<span class="pr-tag ${this.isPublished?'is-live':''}">${this.isPublished?this.word('Zveřejněno','Published'):this.word('Koncept projektu','Project draft')}</span>`:nothing}</div>
                    ${project?html`<h1 class="pr-sr" ?hidden=${this._preview}>${this._topic||this.t('project_editor.title')}</h1>
                        <textarea class="pr-title" data-project-title aria-label=${this.labels.topic} maxlength="200" rows="1" .value=${this._topic} placeholder=${this.labels.topic} @input=${e=>this._topic=e.target.value.replace(/[\r\n]+/g,' ')} @keydown=${e=>{if(e.key==='Enter'){e.preventDefault();e.currentTarget.blur();}}}></textarea>
                        <p class="pr-muted">${project.outcome||this._learningDesign?.goal||this.word('Projektová výuka','Project-based learning')}</p>`
                    :html`<h1>${this.t('project_editor.title')}</h1><p class="pr-lede">${this.word('Začněte vlastní zakázkou nebo otevřete zpracovaný projekt a přizpůsobte ho třídě.','Start with your own brief or adapt a worked project for your class.')}</p>`}
                </div>
                <div class="pr-actions">
                    ${project?html`<button class="pr-btn" aria-pressed=${String(Boolean(this._preview))} @click=${this._showPreview}>${this._preview?this.word('Pohled učitele','Teacher view'):this.word('Pohled studenta','Student view')}</button>
                        <button class="pr-btn" data-tour="project-save-btn" ?disabled=${this._isSaving} @click=${()=>this._handleSave()}>${this.t('project_editor.save')}</button>
                        <button class="pr-btn primary" aria-expanded=${String(this._panel==='publish')} @click=${this._showPublication}>${this.isPublished?this.word('Spravovat zveřejnění','Manage publication'):this.word('Zveřejnit','Publish')}</button>`
                    :html`<button class="pr-btn primary" @click=${this._startManual}>${this.word('Sestavit vlastní projekt bez AI','Build my own project without AI')}</button>`}
                </div>
            </header>
            ${project?html`
                ${this._publishedNotice ? html`<p role="status" class="pr-muted">${this._publishedNotice}</p>`:nothing}
                ${this._panel==='publish' ? this._renderPublication() : nothing}
                ${this._preview ? this._renderStudentPreview() : html`
                    <nav class="pr-tabs" aria-label=${this.word('Fáze projektu','Project phases')}>
                        ${projectPhases.map((key,i)=>html`<button class="pr-tab" aria-current=${this._phase===key?'page':nothing} @click=${()=>this._changePhase(key)}>${this.phaseNames[i]}</button>`)}
                    </nav>
                    <main data-tour="project-canvas" class="pr-pane" data-project-part=${this._phase}>
                        ${this._phase==='run'?this._renderRun():this._phase==='outputs'?this._renderOutputs():this._phase==='assessment'?this._renderAssessment():this._renderDesign()}
                    </main>`}
            `:this._renderStart()}
            ${this._renderGuide()}
        </div>`;
    }

    get phaseNames() {
        if(this.locale==='en') return ['Design','Project in progress','Outputs','Assessment and reflection'];
        if(this.locale==='pt-br') return ['Planejamento','Andamento do projeto','Resultados','Avaliação e reflexão'];
        return ['Návrh','Průběh projektu','Výstupy','Hodnocení a reflexe'];
    }

    _renderStart() {
        return html`<div class="pr-hero-grid">
            ${studioExamples.map(ex=>html`<button class="pr-example" @click=${()=>this._useExample(ex)}><span><small>${ex.audience}</small><b>${ex.title}</b><em>${ex.outcome}</em></span><img src=${ex.image} alt=${ex.imageAlt}></button>`)}
        </div>
        <section><h2>${this.word('Další projektová zadání','More project briefs')}</h2>
            <ul class="pr-original">${projectExamples.map(ex=>html`<li><button @click=${()=>this._useExample(ex)}><small>${ex.audience}</small>${ex.title}</button></li>`)}</ul>
        </section>
        <details class="pr-disclosure pr-foot" data-tour="project-input-form"><summary>${this.t('project_editor.settings')}</summary>
            <div class="pr-fields">
                <label class="pr-field">${this.t('project_editor.topic')}<input .value=${this._topic} @input=${e=>this._topic=e.target.value} maxlength="200"></label>
                <div class="pr-fields two">
                    <label class="pr-field">${this.t('project_editor.duration')}<select @change=${e=>this._duration=e.target.value}>
                        ${[['1 week','week_1'],['2 weeks','week_2'],['4 weeks','week_4'],['8 weeks','week_8'],['1 semester','semester']].map(([value,label])=>html`<option value=${value} ?selected=${this._duration===value}>${this.t('project_editor.'+label)}</option>`)}
                    </select></label>
                    <label class="pr-field">${this.t('project_editor.complexity')}<select @change=${e=>this._complexity=e.target.value}>
                        ${['Beginner','Intermediate','Advanced'].map(value=>html`<option value=${value} ?selected=${this._complexity===value}>${this.t('project_editor.'+value.toLowerCase())}</option>`)}
                    </select></label>
                </div>
                ${this.isolatedPreview?html`<p>${this.word('Cloudová tvorba je v ukázkové škole vypnutá. Můžete vytvořit vlastní projekt nebo použít připravenou zakázku.','Cloud generation is off in this demo school. Use a brief or create your own project.')}</p>`:nothing}
                <div><button class="pr-btn" @click=${this._handleGenerate} ?disabled=${this.isolatedPreview||this._isGenerating}>${this.t(this._isGenerating?'project_editor.generating':'project_editor.generate')}</button></div>
            </div>
        </details>`;
    }

    _renderDesign() {
        const project=this._projectData, roles=project.roles||[];
        return html`
            <section class="pr-strip pr-brief" data-has-photo=${String(Boolean(this.template))}><div class="pr-brief-copy">
                <div class="pr-subhead"><h2>${this.word('Zakázka pro tým','Team brief')}</h2>
                    <button class="pr-link" @click=${()=>this._openInspector('brief')}>${this.word('Upravit zadání','Edit brief')}</button></div>
                <p>${project.lab?.brief||this._learningDesign?.goal||this.lesson?.description||this.word('Rozepište, co má tým odevzdat a komu bude výsledek sloužit.','Describe what the team will deliver and who will use its work.')}</p>
                ${!project.lab ? html`<div><button class="pr-link" @click=${this._addDefence}>${this.labels.addDefence}</button></div>`:nothing}</div>
                ${this.template?html`<img class="pr-cover" src=${this.template.image} alt=${this.template.imageAlt}>`:nothing}
            </section>
            <div class="pr-subhead"><div><h2>${this.word('Projektová tabule','Project board')}</h2><p>${this.word('Úkoly, termíny a očekávaný výstup v každé etapě.','Tasks, dates and the expected output for each milestone.')}</p></div>
                <div class="pr-actions"><button class="pr-btn" @click=${this._newMilestone}>${this.word('Přidat etapu','Add milestone')}</button>
                    <button class="pr-btn" @click=${()=>this.dispatchEvent(new CustomEvent('ante-open-companion',{bubbles:true,composed:true}))}>${this.word('Konzultovat plán','Discuss the plan')}</button></div>
            </div>
            ${this._renderBoard(true)}
            <section class="pr-stack"><div class="pr-subhead"><h3>${this.labels.roles}</h3>
                <button class="pr-link" @click=${this._newRole}>${this.word('Přidat roli','Add a role')}</button></div>
                <div class="pr-rolelist">${roles.map(role=>html`<button class="pr-chip" aria-pressed=${String(this._inspector==='role' && this._selectedRole===role.id)} @click=${()=>this._openInspector('role',role.id)}>${role.title}</button>`)}</div>
            </section>
            <div class="pr-editbar"><button class="pr-btn" @click=${()=>this._openInspector('design')}>${this.word('Výukové bloky a cíle','Learning blocks and goals')}</button>
                <button class="pr-btn" @click=${()=>this._openInspector('materials')}>${this.word('Podklady a materiály','Sources and materials')}</button>
                ${this.lesson?.id && !this.isolatedPreview?html`<button class="pr-btn" @click=${this._handleTriggerCrisis} ?disabled=${this._isTriggeringCrisis}>${this.t('project_editor.start_crisis')}</button>`:nothing}
            </div>
            ${this._renderInspector()}
            ${this._renderModel()}
        `;
    }

    _renderBoard(editable) {
        const project=this._projectData, roles=project.roles||[];
        return html`<div class="pr-board" aria-label=${this.word('Časová osa projektu','Project timeline')}>
            ${(project.milestones||[]).map((m,index)=>{
                const tasks=roles.flatMap(r=>(project.role_tasks?.[m.id]?.[r.id]||[]).map(text=>({role:r.title,text})));
                return html`<article class="pr-milestone"><div class="pr-topline"><span>${this.word('Etapa','Stage')} ${index+1}</span><span>${displayedDate(m.dueDate,this.locale)||m.checkpoint}</span></div>
                    <h3>${m.title}</h3><p class="pr-muted">${m.description}</p>
                    <div class="pr-deliverable">${m.deliverable?html`<strong>${this.word('Výstup','Output')}</strong><p>${m.deliverable}</p>`:nothing}
                        <details class="pr-disclosure"><summary>${this.word('Úkoly podle rolí','Role tasks')} (${tasks.length})</summary>
                            <dl class="pr-description">${tasks.map(task=>html`<dt>${task.role}</dt><dd>${task.text}</dd>`)}</dl></details></div>
                    ${editable?html`<button class="pr-link" aria-label=${this.word('Upravit etapu','Edit milestone')+' · '+m.title} @click=${()=>this._openInspector('milestone',m.id)}>${this.word('Upravit etapu','Edit milestone')}</button>`:nothing}
                </article>`;
            })}
        </div>`;
    }

    _addDefence() {
        this._projectData={...this._projectData,lab:{brief:this._topic,source:'',question:'',options:[{label:'',consequence:''},{label:'',consequence:''}]}};
        this._openInspector('brief');
    }

    _renderInspector() {
        if(!this._inspector) return nothing;
        const names={brief:this.word('Zadání a obhajoba','Brief and defence'),milestone:this.word('Úprava etapy','Edit milestone'),role:this.word('Týmová role','Team role'),design:this.word('Výukové bloky a cíle','Learning blocks and goals'),materials:this.word('Podklady a materiály','Sources and materials'),suggestions:this.word('Návrh spolupracovníka','Assistant suggestion')};
        let content;
        if(this._inspector==='brief') content=this._briefFields();
        if(this._inspector==='milestone') content=this._milestoneFields();
        if(this._inspector==='role') content=this._roleFields();
        if(this._inspector==='materials') content=this._materialFields();
        if(this._inspector==='suggestions') content=this._suggestionFields();
        if(this._inspector==='design') content=html`<teaching-composer .design=${this._learningDesign||{kind:'project',blocks:[]}} .locale=${this.locale}
            @design-change=${e=>{this._learningDesign=e.detail.design;}}></teaching-composer>`;
        return html`<section class="pr-drawer" tabindex="-1" data-inspector><div class="pr-subhead"><h2>${names[this._inspector]}</h2><button class="pr-btn" @click=${()=>this._inspector=''}>${this.word('Hotovo','Done')}</button></div>${content}</section>`;
    }

    _textField(label,value,change,{long=false,max=2000,type='text'}={}) {
        return html`<label class="pr-field">${label}${long
            ?html`<textarea rows="3" maxlength=${max} .value=${value||''} @input=${e=>change(e.target.value)}></textarea>`
            :html`<input type=${type} maxlength=${max} .value=${value||''} @input=${e=>change(e.target.value)}>`}</label>`;
    }

    _briefFields() {
        const lab=this._projectData.lab,l=this.labels;
        if(!lab) return html`<p>${this.word('Dosavadní projekt obsahuje plán rolí a úkolů. Pro odevzdání písemné obhajoby přidejte rozhodovací otázku.','This project contains roles and tasks. Add a decision question for written student submissions.')}</p>
            <div><button class="pr-btn" @click=${this._addDefence}>${l.addDefence}</button></div>`;
        const change=(key,value)=>{this._projectData={...this._projectData,lab:{...this._projectData.lab,[key]:value}}};
        const option=(i,key,value)=>change('options',this._projectData.lab.options.map((o,index)=>index===i?{...o,[key]:value}:o));
        return html`<div class="pr-fields">
            ${this._invalidLab&&!validLab(lab)?html`<p class="pr-alert" role="alert">${l.invalid}</p>`:nothing}
            ${this._textField(l.brief,lab.brief,v=>change('brief',v),{long:true})}
            ${this._textField(l.source,lab.source,v=>change('source',v),{long:true})}
            ${this._textField(l.question,lab.question,v=>change('question',v),{long:true,max:1000})}
            <div class="pr-fields two">${(lab.options||[]).map((o,i)=>html`<div class="pr-fields">${this._textField(l.variant+' '+(i+1),o.label,v=>option(i,'label',v),{max:500})}
                ${this._textField(l.consequence+' '+(i+1),o.consequence,v=>option(i,'consequence',v),{long:true,max:1000})}</div>`)}</div></div>`;
    }

    _roleFields() {
        const roles=this._projectData.roles||[],index=roles.findIndex(r=>r.id===this._selectedRole),r=roles[index];
        if(!r) return nothing;
        return html`<div class="pr-fields">${this._textField(this.word('Název role','Role name'),r.title,v=>this._updateRole(index,'title',v),{max:160})}
            ${this._textField(this.t('project_editor.role_description'),r.description,v=>this._updateRole(index,'description',v),{long:true})}
            <label class="pr-field">${this.t('project_editor.skills')}<input .value=${(r.skills||[]).join(', ')} @change=${e=>this._updateRole(index,'skills',e.target.value)}></label></div>`;
    }

    _setTasks(mId,rId,items) {
        const all=this._projectData.role_tasks||{};
        this._projectData={...this._projectData,role_tasks:{...all,[mId]:{...all[mId],[rId]:items}}};
    }

    _milestoneFields() {
        const project=this._projectData,index=(project.milestones||[]).findIndex(m=>m.id===this._selectedMilestone),m=project.milestones[index];
        if(!m) return nothing;
        return html`<div class="pr-fields">
            <div class="pr-fields two">${this._textField(this.word('Název etapy','Milestone name'),m.title,v=>this._updateMilestone(index,'title',v),{max:180})}
                ${this._textField(this.word('Termín etapy','Milestone due date'),m.dueDate,v=>this._updateMilestone(index,'dueDate',v),{type:'date'})}</div>
            ${this._textField(this.word('Cíl etapy','Milestone goal'),m.description,v=>this._updateMilestone(index,'description',v),{long:true})}
            ${this._textField(this.word('Co tým odevzdá','Team deliverable'),m.deliverable,v=>this._updateMilestone(index,'deliverable',v),{max:500})}
            ${(project.roles||[]).map(role=>{
                const tasks=project.role_tasks?.[m.id]?.[role.id]||[];
                return html`<section class="pr-stack"><h3>${role.title}</h3>
                    ${tasks.map((task,i)=>html`<div>${this._textField(this.word('Úkol','Task')+' '+(i+1)+' · '+role.title,task,v=>this._setTasks(m.id,role.id,tasks.map((old,j)=>j===i?v:old)),{max:700})}
                        ${!this.isPublished ? html`<button class="pr-link" @click=${()=>this._setTasks(m.id,role.id,tasks.filter((_,j)=>j!==i))}>${this.word('Odebrat úkol','Remove task')}</button>`:nothing}</div>`)}
                    <div><button class="pr-btn" @click=${()=>this._setTasks(m.id,role.id,[...tasks,this.word('Nový úkol','New task')])}>${this.word('Přidat úkol','Add task')} · ${role.title}</button></div>
                </section>`;
            })}
        </div>`;
    }

    _materialFields() {
        const p=this._projectData,source=p.lab?.source||this._learningDesign?.sources;
        return html`<div class="pr-stack">${source?html`<p>${source}</p>`:html`<p>${this.word('Zatím jste nepřidali zdroj k rozhodnutí.','There is no decision source yet.')}</p>`}
            ${(this.lesson?.files||[]).map(file=>html`<p>${file.fileName||file.name}</p>`)}
            <div class="pr-actions"><button class="pr-btn" @click=${()=>p.lab?this._openInspector('brief'):this._openInspector('design')}>${this.word('Upravit podklady','Edit sources')}</button></div>
        </div>`;
    }

    _suggestionFields() {
        const roles=this._projectData?.roles||[];
        return html`<p>${this.word('Vyberte odpovědnou roli a rozhodněte, které navržené etapy vložíte do plánu.','Choose a responsible role and which proposed milestones to add.')}</p>
            <label class="pr-field">${this.word('Odpovědná role','Responsible role')}<select @change=${e=>this._suggestionRole=e.target.value}>${roles.map(r=>html`<option value=${r.id} ?selected=${this._suggestionRole===r.id}>${r.title}</option>`)}</select></label>
            ${this._suggestions.map((s,i)=>html`<div class="pr-strip"><h3>${s.title}</h3><p>${s.description}</p><ul>${s.tasks.map(task=>html`<li>${task}</li>`)}</ul>
                <div><button class="pr-btn" @click=${()=>{this._projectData=appendMilestones(this._projectData,[s],this._suggestionRole);this._suggestions=this._suggestions.filter((_,j)=>j!==i);if(!this._suggestions.length)this._inspector='';}}>${this.word('Vložit tuto etapu','Add this milestone')}</button></div></div>`)}`;
    }

    _renderRun() {
        const totals=evidenceCounts(this._queue||[]);
        return html`<div class="pr-subhead"><div><h2>${this.phaseNames[1]}</h2><p>${this.isPublished
            ?this.word('Stav podle skutečně odevzdaných a posouzených obhajob.','Status from submitted and reviewed project defences.')
            :this.word('Termíny a plán pro třídu před zveřejněním.','Dates and the plan for the class before publication.')}</p></div>
            ${this.isPublished && (this._queue||[]).length ? html`<button class="pr-btn primary" @click=${()=>this._changePhase('assessment')}>${this.word('Otevřít hodnocení','Open assessment')}</button>`:nothing}</div>
            ${!this.isPublished?html`<div class="pr-strip"><p>${this.word('Tento projekt je zatím ve vašich konceptech. Studenti začnou pracovat po zveřejnění ve třídě.','This project is still a draft. Learners can begin after you publish to a class.')}</p><div><button class="pr-btn" @click=${this._showPublication}>${this.word('Vybrat třídu','Choose a class')}</button></div></div>`
            :!validLab(this.lesson?.projectData?.lab)?html`<p>${this.word('Zadání má úkoly pro role. Osobní seznam splněných úkolů sleduje každý student ve svém projektu.','This plan has role tasks. Each learner can see their own completed tasks.')}</p>`
            :this._queueError?html`<p role="alert">${this.labels.loadError} <button class="pr-link" @click=${()=>{this._queueScope=null;this._watchQueue();}}>${this.labels.retry}</button></p>`
            :this._queue===null?html`<p role="status">${this.labels.waiting}</p>`
            :html`<dl class="pr-states">${[['waitingTeacher',this.labels.waitingTeacher],['waitingStudent',this.labels.waitingStudent],['reviewed',this.labels.reviewed]].map(([key,title])=>html`<div><dt>${title}</dt><dd>${totals[key]}</dd></div>`)}</dl>
                ${totals.submitted===0?html`<p>${this.labels.empty}</p>`:nothing}`}
            <h3>${this.word('Plánované etapy','Scheduled milestones')}</h3>${this._renderBoard(false)}
            ${this.isPublished && this.lesson?.ownerId===auth.currentUser?.uid ? html`<project-handoff .lesson=${this.lesson} teacher></project-handoff>`:nothing}`;
    }

    _renderOutputs() {
        const p=this._projectData,rows=this._queue||[];
        return html`<div class="pr-subhead"><div><h2>${this.phaseNames[2]}</h2><p>${p.outcome||this.word('Co předá tým a co už studenti odevzdali.','Team deliverables and work already handed in.')}</p></div></div>
            <section><h3>${this.word('Výstupy podle etap','Expected deliverables')}</h3>
                ${(p.milestones||[]).map((m,i)=>html`<div class="pr-row"><div><strong>${m.title}</strong><p>${m.deliverable||m.description}</p></div><span class="pr-muted">${displayedDate(m.dueDate,this.locale)||m.checkpoint}</span></div>`)}
            </section>
            ${this.isPublished && validLab(this.lesson?.projectData?.lab)?html`<section><h3>${this.labels.reviewTitle}</h3>
                ${this._queueError?html`<p role="alert">${this.labels.loadError}</p>`:this._queue===null?this.labels.waiting:!rows.length?html`<p class="pr-empty">${this.labels.empty}</p>`:rows.map(row=>html`<details class="pr-sample"><summary>${row.studentName} · ${this.labels[evidenceState(row)]}</summary>
                    <p class="pr-muted">${row.role} · ${displayedDate(row.submittedAt,this.locale)}</p><p><strong>${row.choice}</strong></p><p>${row.evidence}</p><p>${row.reason}</p><p>${row.defence}</p></details>`)}
            </section>`:nothing}
            ${this._renderModel(!this.isPublished)}
        `;
    }

    _renderModel(open=false) {
        const ex=this.template,model=ex?.model;
        if(!model || !auth.currentUser?.uid || (this.lesson?.ownerId && auth.currentUser.uid!==this.lesson.ownerId)) return nothing;
        return html`<details class="pr-sample" ?open=${open}><summary>${this.word('Ukázka dokončené práce','Worked project example')} · ${model.title}</summary>
            <p class="pr-muted">${this.word('Modelový příklad na smyšlených údajích pro přípravu výuky.','A worked example with fictitious data for lesson preparation.')}</p>
            <dl class="pr-description">
                ${[[this.word('Důkaz','Evidence'),model.evidence],[this.word('Rozhodnutí týmu','Team decision'),model.decision],[this.word('Posouzení učitele','Teacher review'),model.review],[this.word('Dopracování po zpětné vazbě','Revision after feedback'),model.revision]].map(([label,value])=>html`<dt>${label}</dt><dd>${value}</dd>`)}
            </dl></details>`;
    }

    _renderAssessment() {
        const l=this.labels,p=this._projectData;
        return html`<div><h2>${this.phaseNames[3]}</h2><p class="pr-muted">${this.word('Posuďte důkaz, rozhodnutí a vlastní přínos. Student uvidí komentář u odevzdané práce.','Review the evidence, decision and individual contribution. Learners see your comments alongside their work.')}</p></div>
            ${this.isPublished && this.lesson?.ownerId===auth.currentUser?.uid && validLab(this.lesson.projectData?.lab)?html`
                <project-evidence teacher .lesson=${this.lesson} .providedRows=${this._queue} .providedError=${this._queueError}></project-evidence>
                <div><button class="pr-btn" @click=${this._downloadCartridge}>${l.exportCartridge}</button></div>`:html`<div class="pr-strip"><p>${p.lab
                    ?this.word('Po zveřejnění zde najdete skutečné obhajoby studentů.','After publication, student submissions will appear here.')
                    :this.word('Pro odevzdání a posouzení obhajoby přidejte do zadání rozhodovací otázku.','To collect and review a defence, add a decision question to the brief.')}</p></div>`}
            <section class="pr-sample"><h3>${l.criteria}</h3><dl class="pr-description">${l.rubric.map((criterion,i)=>html`<dt>${criterion}</dt><dd>${l.standards[i]}</dd>`)}</dl></section>
            ${p.reflection||this._learningDesign?.reflection?html`<div class="pr-strip"><h3>${this.word('Otázka k reflexi','Reflection question')}</h3><p>${this._learningDesign?.reflection||p.reflection}</p></div>`:nothing}
            ${this._renderModel()}
        `;
    }

    async _downloadCartridge() {
        const saved=this.lesson;
        if(saved?.ownerId!==auth.currentUser?.uid || !saved?.isPublished || !validLab(saved?.projectData?.lab)) return;
        try { await downloadProjectCartridge(saved.title,saved.projectData,saved.language); }
        catch { showToast(this.labels.exportError,'error'); }
    }

    _renderPublication() {
        const l=this.labels;
        if(this.lesson?.ownerId && this.lesson.ownerId!==auth.currentUser?.uid) return nothing;
        return html`<section class="pr-drawer" data-publication>
            <div class="pr-subhead"><h2>${this.word('Zveřejnit zadání','Publish the brief')}</h2><button class="pr-link" @click=${this._showPreview}>${this.word('Projít jako student','Walk through as a student')}</button></div>
            <label class="pr-field">${l.class}<select aria-label=${l.class} @change=${e=>this._group=e.target.value}>
                <option value="">${l.selectClass}</option>${this._groups.map(group=>html`<option value=${group.id} ?selected=${group.id===this._group}>${group.title}</option>`)}</select></label>
            ${this._groupError?html`<p>${l.groupsFailed} <button class="pr-link" @click=${this._loadGroups}>${l.retry}</button></p>`:!this._groups.length?html`<p>${l.noClass} <a class="pr-link" href="#classes">${this.word('Otevřít moje třídy','Open my classes')}</a></p>`:nothing}
            <div class="pr-actions"><button class="pr-btn primary" ?disabled=${!this._group||this._isSaving} @click=${()=>this._handleSave(true)}>${l.publish}</button>
                <button class="pr-btn" @click=${()=>this._panel=''}>${this.word('Zavřít','Close')}</button></div>
            ${this.isPublished?html`<p>${this.word('Zpřístupněno ve třídách','Available to classes')} · ${this._groups.filter(g=>this.lesson.assignedToGroups?.includes(g.id)).map(g=>g.title).join(', ')||'—'}</p>`:nothing}
        </section>`;
    }

    _renderStudentPreview() {
        const p=this._projectData,roles=p.roles||[],selected=this._previewRole||roles[0]?.id||'';
        return html`<article class="pr-preview" aria-label=${this.word('Náhled zadání pro studenta','Learner brief preview')}>
            <h2>${this.word('Pohled studenta','Student view')}</h2>
            <p class="pr-muted">${this.word('Vyzkoušejte práci v roli studenta. Odpovědi v náhledu se neodešlou třídě.','Try the work as a learner. Responses in this preview are kept out of the class.')}</p>
            ${roles.length?html`<label class="pr-field pr-role">${this.word('Zobrazit úkoly role','Show tasks for role')}
                <select @change=${e=>this._previewRole=e.target.value}>${roles.map(r=>html`<option value=${r.id} ?selected=${r.id===selected}>${r.title}</option>`)}</select></label>`:nothing}
            <student-project-view preview .previewRole=${selected} .lesson=${
                {...this.lesson,id:this.lesson?.id||'project-preview',title:this._topic,projectData:p,learningDesign:this._learningDesign}
            }></student-project-view>
        </article>`;
    }
}
customElements.define('project-editor',ProjectEditor);
