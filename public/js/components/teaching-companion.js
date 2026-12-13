import {LitElement, html, css, nothing} from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import {onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import {auth} from '../firebase-init.js';
import {translationService} from '../utils/translation-service.js';
import {approveStudioDraft, prepareWithModel, studioAvailable} from '../services/agent-studio-service.js';
import {sourceText, validSections} from '../services/agent-workflow.mjs';
import {companionContext, companionSources, companionDraft, orderedSections, worksheetText} from '../services/companion-workflow.mjs';

const words={
    cs:{
        launch:'Spolupracovník',title:'Výukový spolupracovník',close:'Zavřít',manual:'Metodická šablona',
        source:'Zdroj z mé výuky',noSource:'Pracovat bez zdroje',fromTemplate:'ze šablony',excerpt:'Výňatek pro zpracování',
        model:'Připravit s AI',cloudOff:'Cloudová AI není pro tento účet k dispozici. Šablonu můžete upravit ručně.',
        cloudOn:'AI zpracuje váš cíl a zobrazený výňatek z vybraného zdroje.',needSource:'Pro práci s AI vyberte vlastní zdroj.',
        result:'Pracovní návrh',modelResult:'Návrh školního modelu ke kontrole',download:'Stáhnout pracovní list',
        approve:'Schválit do knihovny jako nový koncept',approved:'Schváleno a uloženo do knihovny jako soukromý koncept.',
        openDraft:'Otevřít uložený koncept',nextMilestone:'Předat jako návrh milníku',toGrowth:'Otevřít vlastní záznam v portfoliu',
        busy:'Probíhá zpracování…',invalid:'Napište cíl alespoň třemi znaky.',badSource:'Zdroj se změnil. Zvolte jej znovu a připravte nový návrh.',
        failed:'Návrh se nepodařilo zpracovat. Zkontrolujte připojení nebo použijte metodickou šablonu.',
        formError:'Doplňte text každé části. Výňatek musí pocházet z vybraného zdroje.',
        review:'Upravte jednotlivé části podle toho, co mají studenti dělat.',quote:'Opora v podkladu',loadingModel:'Ověřuji dostupnost školního modelu…',
        firstApprove:'Před předáním návrhu AI nejprve schvalte jeho znění do své knihovny.',
        projectMissing:'Otevřete připravený projekt. Pak do něj můžete předat milník.',growthMissing:'Vlastní zápis otevřete v profesním portfoliu.',
        exported:'Pracovní list je připraven ke stažení.',downloadName:'pracovni-list'
    },
    en:{
        launch:'Companion',title:'Teaching companion',close:'Close',manual:'Teaching template',
        source:'Source from my teaching',noSource:'Work without a source',fromTemplate:'from template',excerpt:'Extract to process',
        model:'Prepare with AI',cloudOff:'Cloud AI is unavailable for this account. You can edit the template by hand.',
        cloudOn:'AI processes your objective and the displayed extract from your chosen source.',needSource:'Select your own source to use AI.',
        result:'Working draft',modelResult:'School model proposal for review',download:'Download worksheet',
        approve:'Approve as a new private draft',approved:'Approved and saved to your library as a private draft.',
        openDraft:'Open saved draft',nextMilestone:'Send milestone for review',toGrowth:'Open my portfolio entry',
        busy:'Working…',invalid:'Write an objective of at least three characters.',badSource:'The source changed. Select it again and prepare another proposal.',
        failed:'The proposal could not be processed. Check your connection or use the teaching template.',
        formError:'Provide text for every part. The extract must come from the selected source.',
        review:'Edit each part to reflect what your students will do.',quote:'Supporting extract',loadingModel:'Checking school model availability…',
        firstApprove:'Approve the AI proposal in your library before passing it on.',
        projectMissing:'Open a prepared project before passing it a milestone.',growthMissing:'Open a new entry in your professional portfolio.',
        exported:'The worksheet is ready to download.',downloadName:'worksheet'
    }
};

class TeachingCompanion extends LitElement {
    static properties={
        view:{type:String},record:{attribute:false},lessons:{attribute:false},draftRoute:{type:String},
        actor:{state:true},language:{state:true},goal:{state:true},sourceId:{state:true},
        result:{state:true},approvedId:{state:true},availability:{state:true},pending:{state:true},notice:{state:true}
    };

    static styles=css`
        :host{--comp-paper:#fffcf8;--comp-surface:#fff;--comp-ink:#262322;--comp-muted:#655e5b;--comp-line:#d8d1ca;--comp-accent:#782f45;--comp-tint:#f5e9ec;display:inline-flex;font:inherit;color:var(--comp-ink)}
        :host-context([data-theme=dark]){--comp-paper:#252223;--comp-surface:#302b2d;--comp-ink:#fbf4ee;--comp-muted:#d3c7c3;--comp-line:#635b5d;--comp-accent:#fac2d0;--comp-tint:#452d35}
        *,*::before,*::after{box-sizing:border-box}
        button,a,textarea,select{font:inherit}
        button,a{font-weight:620;letter-spacing:-.012em}
        button{cursor:pointer;min-height:42px}
        button:disabled{opacity:.52;cursor:default}
        .launcher{display:inline-flex;align-items:center;gap:.45rem;background:transparent;color:inherit;border:1px solid var(--comp-line);border-radius:5px;padding:.45rem .7rem;white-space:nowrap;font-size:.95rem}
        .launcher::before{content:'✧';color:var(--comp-accent);font-size:1.28rem;line-height:1}
        :is(button,a,select,textarea,summary):focus-visible{outline:2px solid var(--comp-accent);outline-offset:3px}
        dialog{position:fixed;inset:0 0 0 auto;margin:0;width:min(34rem,100%);height:100%;height:100dvh;max-height:100%;max-width:100%;
          padding:0;background:var(--comp-paper);color:var(--comp-ink);border:0;border-left:1px solid var(--comp-line);box-shadow:-12px 0 48px #18141a24;overflow:auto;overscroll-behavior:contain}
        dialog::backdrop{background:rgb(24 20 22 / .33)}
        @media(prefers-reduced-motion:no-preference){dialog[open]{animation:arrive .16s ease-out}@keyframes arrive{from{transform:translateX(1rem);opacity:.7}}}
        header{position:sticky;z-index:1;top:0;padding:1rem clamp(1.05rem,3vw,2rem);display:flex;align-items:center;justify-content:space-between;gap:1rem;background:var(--comp-paper);border-bottom:1px solid var(--comp-line)}
        header strong{font-size:1rem}.close{height:42px;width:42px;display:grid;place-items:center;color:inherit;background:transparent;border:1px solid var(--comp-line);border-radius:50%;font-size:1.45rem}
        main{padding:clamp(1.35rem,4vw,2rem);text-align:left}
        h2{font-size:clamp(1.55rem,4vw,2rem);letter-spacing:-.045em;line-height:1.08;margin:0 0 1.4rem}
        h3{margin:0 0 .45rem;font-size:1.25rem;line-height:1.25;letter-spacing:-.025em}
        label{display:block;font-weight:650;font-size:1rem;line-height:1.4;margin:.8rem 0 .45rem}
        select,textarea{width:100%;max-width:100%;line-height:1.55;display:block;padding:.68rem .75rem;border-radius:4px;border:1px solid var(--comp-line);color:var(--comp-ink);background:var(--comp-surface);font-size:1rem}
        textarea{resize:vertical;min-height:6rem} .output textarea{min-height:9.5rem}
        .hint,.tag,.status{font-size:.92rem;line-height:1.5}.hint,.tag{color:var(--comp-muted);margin:.65rem 0}
        details{margin:.85rem 0;overflow-wrap:anywhere}summary{cursor:pointer;text-decoration:underline;text-underline-offset:.2em;color:var(--comp-accent)}
        pre,blockquote{white-space:pre-wrap;overflow-wrap:anywhere;margin:.55rem 0 0;padding:.65rem .85rem;border-left:2px solid var(--comp-accent);background:var(--comp-tint);font:inherit;line-height:1.55}
        .group{display:flex;flex-wrap:wrap;gap:.58rem;margin-top:1rem}.action{color:var(--comp-ink);background:var(--comp-surface);border:1px solid var(--comp-line);border-radius:4px;padding:.6rem .8rem}
        .primary{color:var(--comp-paper);background:var(--comp-accent);border-color:var(--comp-accent)}
        .saved{color:var(--comp-accent);display:inline-block;margin:.4rem 0}.status{margin:.75rem 0;color:var(--comp-accent)}
        .output{border-top:1px solid var(--comp-line);margin-top:1.5rem;padding-top:1.5rem}
        @media(max-width:450px){.launcher{padding:.35rem .5rem}.group .action{width:100%}}
        :host([compact]) .launcher span{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}:host([compact]) .launcher{width:42px;justify-content:center}
    `;

    constructor(){
        super();
        this.view='dashboard';this.record=null;this.lessons=[];this.actor='';this.language='cs';this.session=0;this.actorVersion=0;
        this.openFromWorkspace=()=>this.openPanel();
        this.onNavigation=()=>this.synchronise();
        this.reset();
    }

    connectedCallback(){
        super.connectedCallback();
        this.stopLanguage=translationService.subscribe(lang=>{
            const next=lang==='en'?'en':'cs';
            if(this.language!==next){this.language=next;this.dismiss();this.reset();}
        });
        this.stopAuth=onAuthStateChanged(auth,async user=>{
            const version=++this.actorVersion;
            this.actor='';this.dismiss();this.reset();
            if(!user)return;
            try{
                const token=await user.getIdTokenResult();
                if(this.actorVersion===version && auth.currentUser?.uid===user.uid && token.claims.role==='professor')this.actor=user.uid;
            }catch{/* An unverified account cannot use the teaching companion. */}
        });
        window.addEventListener('ante-open-companion',this.openFromWorkspace);
        window.addEventListener('hashchange',this.onNavigation);
    }

    disconnectedCallback(){
        this.actorVersion++;this.session++;this.stopAuth?.();this.stopLanguage?.();
        window.removeEventListener('ante-open-companion',this.openFromWorkspace);
        window.removeEventListener('hashchange',this.onNavigation);
        super.disconnectedCallback();
    }

    updated(changed){
        if(changed.has('view') || changed.has('record'))this.synchronise();
    }

    get w(){return words[this.language];}
    get area(){return companionContext(this.view,this.language);}
    get sources(){return companionSources(this.lessons,this.actor);}
    get source(){return this.sources.find(s=>s.id===this.sourceId);}
    get dialog(){return this.renderRoot?.querySelector('dialog');}

    reset(){
        this.session++;this.goal='';this.sourceId='';this.result=null;
        this.approvedId='';this.availability='unknown';this.pending=false;this.notice='';
    }

    synchronise(){
        const key=this.view+'|'+(this.record?.id || '')+'|'+location.hash;
        if(key===this.currentContext)return;
        this.currentContext=key;this.dismiss();this.reset();
    }

    dismiss(){if(this.dialog?.open)this.dialog.close();}

    async openPanel(){
        if(!this.actor || auth.currentUser?.uid!==this.actor || !this.dialog || this.dialog.open)return;
        this.synchronise();
        const active=this.sources.find(source=>source.id===this.record?.id);
        if(!this.goal && !this.result && !this.sourceId && this.record?.ownerId===this.actor && ['lesson','project'].includes(this.area.id)){
            if(active)this.sourceId=active.id;
            const record=this.record;
            const objective=[record.learningGoal,record.objective,record.projectData?.goal,record.topic].find(value=>typeof value==='string' && value.trim().length>=3);
            if(objective)this.goal=objective.trim().slice(0,500);
        }
        this.dialog.showModal();
        this.renderRoot.querySelector('#workGoal')?.focus();
        if(this.availability!=='unknown')return;
        this.availability='loading';
        const scope=this.session;
        const available=await studioAvailable();
        if(this.session===scope)this.availability=available?'online':'offline';
    }

    change(field,value){
        this[field]=value;this.result=null;this.approvedId='';this.notice='';
    }

    async prepare(mode){
        if(this.pending || !this.actor || auth.currentUser?.uid!==this.actor)return;
        if(this.goal.trim().length<3){this.notice='invalid';this.renderRoot.querySelector('#workGoal')?.focus();return;}
        if(mode==='model' && (this.availability!=='online' || !this.source))return;
        if(this.sourceId && !this.source){this.notice='badSource';return;}
        const scope=this.session;
        this.pending=true;this.notice='';this.result=null;this.approvedId='';
        try{
            const draft=companionDraft(this.area,this.goal,this.source);
            if(mode==='model')draft.sections=await prepareWithModel(this.actor,draft.profile,draft.source,this.language);
            if(scope!==this.session)return;
            if(draft.source && !validSections(draft.profile,draft.sections,draft.source))throw new Error('proposal');
            this.result={...draft,mode,id:crypto.randomUUID(),sourceTitle:this.source?.title || this.source?.topic || ''};
            await this.updateComplete;
            this.renderRoot.querySelector('.output h3')?.focus();
        }catch(e){if(scope===this.session)this.notice=e.message==='profile'?'invalid':e.message==='proposal'?'formError':'failed';}
        finally{if(scope===this.session)this.pending=false;}
    }

    editSection(id,text){
        if(this.pending || this.approvedId || !this.result)return;
        this.result={...this.result,sections:this.result.sections.map(s=>s.id===id?{...s,text}:s)};
        this.notice='';
    }

    get complete(){
        const r=this.result;
        return Boolean(r && r.sections.every(s=>s.text.trim().length>0 && s.text.length<=1500) &&
            (!r.source || validSections(r.profile,r.sections,r.source)));
    }

    async approve(){
        if(this.pending || this.approvedId || !this.actor || this.actor!==auth.currentUser?.uid || !this.complete || !this.result.source)return;
        const scope=this.session;this.pending=true;this.notice='';
        try{
            const id=await approveStudioDraft(this.actor,this.result);
            if(this.session!==scope)return;
            this.approvedId=id;this.notice='approved';
            this.dispatchEvent(new CustomEvent('studio-lesson-created',{bubbles:true,composed:true}));
        }catch(e){if(this.session===scope)this.notice=e.message==='source'?'badSource':'failed';}
        finally{if(scope===this.session)this.pending=false;}
    }

    saveFile(){
        if(!this.actor || this.actor!==auth.currentUser?.uid || !this.complete || this.pending)return;
        const text=worksheetText(this.area,this.result,this.result.sourceTitle);
        const url=URL.createObjectURL(new Blob([text+'\n'],{type:'text/plain;charset=utf-8'}));
        const link=document.createElement('a');link.href=url;link.download=this.w.downloadName+'-'+this.area.id+'.txt';link.click();
        setTimeout(()=>URL.revokeObjectURL(url),2000);
        this.notice='exported';
    }

    handoff(){
        if(!this.actor || this.actor!==auth.currentUser?.uid || !this.complete || this.pending || (this.result.mode==='model' && !this.approvedId))return;
        const home=this.closest('professor-app');
        if(this.area.id==='project'){
            const editor=home?.querySelector('project-editor');
            if(!editor?.canReceiveMilestones){this.notice='projectMissing';return;}
            const {profile}=this.result;
            const milestones=orderedSections(this.area,this.result).map(s=>({
                title:this.area.steps[s.id][this.language][0],description:profile.objective,tasks:[s.text]
            }));
            editor.dispatchEvent(new CustomEvent('ante-project-suggestion',{detail:{milestones}}));this.dismiss();
        }else if(this.area.id==='growth'){
            const growth=home?.querySelector('teacher-growth');
            if(typeof growth?.draftEvidence!=='function'){this.notice='growthMissing';return;}
            this.dismiss();
            growth.draftEvidence({title:this.result.profile.objective.slice(0,120),fields:{performance:'development',category:'reflection',nextStep:this.result.sections.find(s=>s.id==='classroom')?.text.slice(0,500) || ''}});
        }
    }

    renderOutput(){
        const r=this.result;
        if(!r)return nothing;
        const w=this.w,area=this.area;
        const project=area.id==='project',growth=['adaptio','growth-portfolio'].includes(this.view);
        const mayHandoff=r.mode!=='model'||this.approvedId;
        return html`<section class="output"><p class="tag">${r.mode==='model'?w.modelResult:w.manual}</p>
            <h3 tabindex="-1">${w.result}</h3><p class="hint">${w.review}</p>
            ${orderedSections(area,r).map(s=>html`<label for=${'output-'+s.id}>${area.steps[s.id][this.language][0]}</label>
                <textarea id=${'output-'+s.id} rows="5" maxlength="1500" .value=${s.text} ?readonly=${Boolean(this.approvedId)} ?disabled=${this.pending} @input=${e=>this.editSection(s.id,e.target.value)}></textarea>
                ${s.quote?html`<details><summary>${w.quote}</summary><blockquote>${s.quote}</blockquote></details>`:nothing}`)}
            <div class="group">
                ${r.source&&!this.approvedId?html`<button type="button" class="action primary" ?disabled=${this.pending || !this.complete} @click=${this.approve}>${w.approve}</button>`:nothing}
                ${project||growth?html`<button type="button" class="action" ?disabled=${this.pending || !this.complete || !mayHandoff} @click=${this.handoff}>${project?w.nextMilestone:w.toGrowth}</button>`:nothing}
                <button type="button" class="action" ?disabled=${!this.complete || this.pending} @click=${this.saveFile}>${w.download}</button>
            </div>
            ${!mayHandoff && (project||growth)? html`<p class="hint">${w.firstApprove}</p>`:nothing}
            ${this.approvedId?html`<a class="saved" href=${(this.draftRoute || '#editor/')+encodeURIComponent(this.approvedId)} @click=${this.dismiss}>${w.openDraft}</a>`:nothing}
        </section>`;
    }

    render(){
        if(!this.actor)return nothing;
        const area=this.area,w=this.w,online=this.availability==='online';
        return html`<button type="button" class="launcher" aria-label=${w.launch} aria-haspopup="dialog" @click=${this.openPanel}><span>${w.launch}</span></button>
            <dialog aria-labelledby="companion-title" @click=${e=>{if(e.target===this.dialog && e.clientX<this.dialog.getBoundingClientRect().left)this.dismiss();}}>
            <header><strong>${w.title}</strong><button class="close" type="button" aria-label=${w.close} @click=${this.dismiss}>×</button></header>
            <main><h2 id="companion-title">${area.title}</h2>
                <label for="workGoal">${area.question}</label>
                <textarea id="workGoal" rows="3" maxlength="500" .value=${this.goal} ?disabled=${this.pending} @input=${e=>this.change('goal',e.target.value)}></textarea>
                ${this.sources.length?html`<label for="source">${w.source}</label><select id="source" .value=${this.sourceId} ?disabled=${this.pending} @change=${e=>this.change('sourceId',e.target.value)}>
                    <option value="">${w.noSource}</option>${this.sources.map(s=>html`<option value=${s.id} .selected=${s.id===this.sourceId}>${s.title||s.topic||s.id}</option>`)}</select>
                    ${this.source?html`<details><summary>${w.excerpt}</summary><pre>${sourceText(this.source)}</pre></details>`:nothing}`:nothing}
                <p class="hint">${online?(this.source?w.cloudOn:w.needSource):(this.availability==='loading'?w.loadingModel:w.cloudOff)}</p>
                <div class="group"><button type="button" class="action primary" ?disabled=${this.pending} @click=${()=>this.prepare('template')}>${area.action} ${w.fromTemplate}</button>
                    ${online?html`<button type="button" class="action" ?disabled=${this.pending || !this.source} @click=${()=>this.prepare('model')}>${w.model}</button>`:nothing}
                </div>
                ${this.renderOutput()}<p class="status" role="status">${this.pending?w.busy:w[this.notice]||''}</p>
            </main></dialog>`;
    }
}

customElements.define('ante-teaching-companion',TeachingCompanion);
