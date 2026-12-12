import {LitElement, html, css, nothing} from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import {onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import {auth} from '../../firebase-init.js';
import {translationService} from '../../utils/translation-service.js';
import {steps, defaultSteps, copy, sourceText, validateProfile, templateSections, validSections} from '../../services/agent-workflow.mjs';
import {listStudio, saveStudioProfile, prepareWithModel, approveStudioDraft, studioAvailable} from '../../services/agent-studio-service.js';

import '../../components/module-guide.js';
import { classroomJourneys, previewExcerpt } from '../../shared/journeys/classroom.mjs';

const messages = {
    cs: {
        title:'Studio agentů', intro:'Sestavte učební činnost z vlastní lekce, ověřte její oporu ve zdroji a schvalte nový koncept.',
        setup:'Nastavení agenta', profiles:'Uložené nastavení', fresh:'Nový agent', name:'Název agenta a konceptu', nameHint:'Například Badatelská dílna',
        objective:'Co mají studenti dokázat?', objectiveHint:'Například doložit své tvrzení dvěma údaji z textu.',
        source:'Povolený zdroj', choose:'Vyberte vlastní lekci s textem', excerpt:'Zobrazit povolený výňatek',
        sourceNote:'Zpracuje se pouze zobrazený výňatek z vybrané lekce (nejvýše 3 500 znaků).',
        tools:'Povolené operace (nejvýše tři)', instructions:'Další pokyny pro model (volitelné)', save:'Uložit nastavení', saved:'Nastavení bylo uloženo.',
        template:'Připravit ze šablony', model:'Vytvořit pomocí AI', offline:'Cloudová AI není pro tento účet k dispozici. Šablona funguje bez modelu.',
        online:'Při použití AI obdrží školní model vybraný výňatek, cíl, operace a vaše pokyny.',
        review:'Kontrola návrhu', templated:'Metodická šablona', generated:'Návrh AI', evidence:'Opora v podkladu', sourceCheck:'Citace odpovídají výňatku. Posuďte věcnou správnost a vhodnost každé aktivity.',
        decision:'Schválit a uložit nový koncept', cancel:'Zahodit návrh', audit:'Schválené koncepty', none:'Zatím jste žádný koncept neschválili.', open:'Otevřít v editoru', approved:'Koncept byl uložen do knihovny lekcí.',
        invalid:'Doplňte název, cíl o alespoň třech znacích, vlastní zdroj a nejméně jednu operaci.',
        error:'Operace se nezdařila. Zkontrolujte připojení a zkuste to znovu.', stale:'Podklad se změnil. Znovu načtěte kabinet a připravte nový návrh.',
        quality:'Každá část potřebuje text a dohledatelnou citaci z původního podkladu.',
        waiting:'Probíhá zpracování…', unavailable:'Návrh AI se nepodařilo získat. Zkontrolujte připojení, dostupnost modelu nebo denní limit.',
        na:'Lekce už není dostupná', loading:'Načítám nastavení…', selected:'Vybrané nastavení', lesson:'Lekce', retry:'Načíst znovu', nothingToRead:'Ve vlastní knihovně zatím nemáte lekci s textem.', library:'Otevřít knihovnu'
    },
    en: {
        title:'Agent studio', intro:'Build an activity from your own lesson, review its evidence and approve a new draft.',
        setup:'Agent settings', profiles:'Saved configuration', fresh:'New agent', name:'Agent and draft name', nameHint:'For example, Inquiry workshop',
        objective:'What will learners be able to do?', objectiveHint:'For example, support a claim with two details from the text.',
        source:'Allowed source', choose:'Choose one of your lessons with text', excerpt:'Show allowed extract',
        sourceNote:'Only the displayed extract of the selected lesson is used (up to 3,500 characters).',
        tools:'Allowed operations (up to three)', instructions:'Additional model instructions (optional)', save:'Save configuration', saved:'Configuration saved.',
        template:'Prepare from template', model:'Create with AI', offline:'Cloud AI is unavailable for this account. The template works offline from the model.',
        online:'When you use AI, your school model receives the selected extract, objective, operations and your instructions.',
        review:'Review proposal', templated:'Teaching template', generated:'AI proposal', evidence:'Source evidence', sourceCheck:'The quotations match the extract. Check the accuracy and suitability of each activity.',
        decision:'Approve and save a new draft', cancel:'Discard proposal', audit:'Approved drafts', none:'You have not approved a draft yet.', open:'Open in editor', approved:'Draft saved to your lesson library.',
        invalid:'Provide a name, an objective of at least three characters, your own source and at least one operation.',
        error:'The request failed. Check your connection and try again.', stale:'The source changed. Reload the cabinet and prepare a new proposal.',
        quality:'Every section needs an activity and a verifiable quotation from the original source.',
        waiting:'Working…', unavailable:'AI could not prepare a proposal. Check the connection, model availability or daily limit.',
        na:'Lesson no longer available', loading:'Loading configurations…', selected:'Selected configuration', lesson:'Lesson', retry:'Reload', nothingToRead:'Your library does not yet contain a lesson with text.', library:'Open library'
    }
};
const blank = () => ({name:'', objective:'', instructions:'', lessonId:'', tools:[...defaultSteps]});

class AgentStudioView extends LitElement {
    static properties = {lessons:{attribute:false}, form:{state:true}, profileId:{state:true}, profiles:{state:true}, receipts:{state:true},
        proposal:{state:true}, available:{state:true}, busy:{state:true}, notice:{state:true}, loadFailed:{state:true}, lang:{state:true}};

    static styles = css`
        :host{display:block;color:#182135;font-family:inherit;min-width:0;margin:0;padding-bottom:3rem}
        *{box-sizing:border-box} h1,h2,h3,p{margin:0} header{margin-bottom:1.75rem} h1{font-size:clamp(1.7rem,4vw,2.1rem);letter-spacing:-.04em}
        h2{font-size:1.15rem;letter-spacing:-.025em} h3,legend{font-size:.95rem;font-weight:700} p,small,summary{line-height:1.55}
        header p,.hint,.empty{color:#49576b;font-size:.92rem;margin-top:.4rem} .layout{display:grid;grid-template-columns:minmax(0,1.4fr) minmax(15rem,.8fr);gap:1rem;align-items:start}
        section,aside{border:1px solid #dfe4ec;border-radius:12px;background:white;padding:clamp(1rem,3vw,1.55rem)} section+section{margin-top:1rem}
        label{display:block;font-size:.9rem;font-weight:650;margin-top:1rem} input:not([type=checkbox]),textarea,select{width:100%;margin-top:.35rem;padding:.65rem .7rem;border:1px solid #aeb8c9;border-radius:7px;background:white;font:inherit;color:inherit;line-height:1.45}
        ante-module-guide{margin:.8rem 0 1.15rem} textarea{resize:vertical;min-height:7rem} select{max-width:100%} fieldset{margin:1rem 0 0;padding:0;border:0} .options{display:flex;flex-wrap:wrap;gap:.45rem}
        .check{display:inline-flex;align-items:center;gap:.4rem;border:1px solid #d6dce7;border-radius:6px;padding:.4rem .55rem;margin-top:.35rem;font-weight:500} input[type=checkbox]{accent-color:#4338ca}
        button,a{font:inherit;font-weight:650;color:#4338ca} button{padding:.62rem .85rem;border:1px solid #b9c3d6;border-radius:7px;background:white;cursor:pointer}
        a{overflow-wrap:anywhere} button.primary{background:#4338ca;color:white;border-color:#4338ca} button:disabled{opacity:.55;cursor:default}
        :is(a,button,input,textarea,select,summary):focus-visible{outline:3px solid #6366f1;outline-offset:3px}
        .actions{display:flex;gap:.6rem;flex-wrap:wrap;margin-top:1rem}.hint{font-size:.85rem} details{margin:.65rem 0} summary{cursor:pointer;color:#4338ca}
        pre,blockquote{white-space:pre-wrap;overflow-wrap:anywhere;background:#f4f6fb;padding:.65rem;margin:.5rem 0;font:inherit;font-size:.85rem}
        .notice{color:#334155;margin:.6rem 0;font-weight:600;min-height:1.4rem}.output{border-top:1px solid #e4e8f0;margin-top:1rem}
        .records{list-style:none;padding:0;margin:0}.records li{display:grid;gap:.3rem;padding:.8rem 0;border-bottom:1px solid #e5e9f1}.records a{width:fit-content}.records small{color:#506078}
        @media(max-width:800px){.layout{grid-template-columns:1fr}}
    `;

    constructor() {
        super();
        this.lessons=[]; this.form=blank(); this.profiles=[]; this.receipts=[]; this.profileId='';
        this.busy=false; this.notice=''; this.proposal=null; this.lang='cs'; this.available=false; this.loadFailed=false;
    }

    connectedCallback() {
        super.connectedCallback();
        this.unLang=translationService.subscribe(lang => {this.lang=lang==='en'?'en':'cs';});
        this.unAuth=onAuthStateChanged(auth, user => this.load(user?.uid));
    }
    disconnectedCallback() { this.unAuth?.(); this.unLang?.(); this.scope=null; super.disconnectedCallback(); }
    async load(uid) {
        const scope={uid}; this.scope=scope;
        this.form=blank(); this.profileId=''; this.proposal=null; this.notice=''; this.available=false;
        this.profiles=[]; this.receipts=[]; this.loadFailed=false; this.busy=Boolean(uid);
        if (!uid) return;
        try {
            const [profiles, receipts, available]=await Promise.all([listStudio(uid,'studioProfiles','updatedAt'),listStudio(uid,'studioApprovals','createdAt'),studioAvailable()]);
            if(this.scope!==scope) return;
            this.profiles=profiles; this.receipts=receipts; this.available=available;
        } catch { if(this.scope===scope){this.loadFailed=true;this.notice='error';} }
        finally { if(this.scope===scope)this.busy=false; }
    }
    get m(){return messages[this.lang];}
    get sources(){return (this.lessons || []).filter(l=>l.ownerId===this.scope?.uid && sourceText(l).length >= 8);}
    get selected(){return this.sources.find(l=>l.id===this.form.lessonId);}
    change(field,value) {this.form={...this.form,[field]:value};this.proposal=null;this.notice='';}
    selectProfile(id) {
        const p=this.profiles.find(item=>item.id===id);
        this.profileId=id; this.form=p?{name:p.name,objective:p.objective,instructions:p.instructions,lessonId:p.lessonId,tools:[...p.tools]}:blank();
        this.proposal=null;this.notice='';
    }
    async act(task) {
        if(this.busy || !this.scope?.uid || this.scope.uid!==auth.currentUser?.uid) return;
        const scope=this.scope;
        this.busy=true;this.notice='';
        try {
            const profile=validateProfile(this.form), source=sourceText(this.selected);
            if(source.length<8) throw new Error('profile');
            if(task==='save'){
                const id=await saveStudioProfile(scope.uid,this.profileId,profile);
                if(this.scope!==scope)return;
                this.profileId=id;this.profiles=[{...profile,id},...this.profiles.filter(p=>p.id!==id)].slice(0,40);this.notice='saved';
            } else if(task==='approve'){
                const p=this.proposal;
                if(!p || !validSections(p.profile,p.sections,p.source))throw new Error('proposal');
                const draftId=await approveStudioDraft(scope.uid,p);
                if(this.scope!==scope)return;
                this.proposal=null;this.notice='approved';
                const receipt={id:p.id,name:p.profile.name,sourceTitle:this.selected?.title || this.selected?.topic || p.profile.lessonId,draftId,mode:p.mode,createdAt:new Date()};
                this.receipts=[receipt,...this.receipts.filter(r=>r.id!==p.id)].slice(0,40);
                this.dispatchEvent(new CustomEvent('studio-lesson-created',{bubbles:true,composed:true}));
            } else {
                if(task==='model' && !this.available)return;
                const language=this.lang;
                const sections=task==='model'?await prepareWithModel(scope.uid,profile,source,language):templateSections(profile,source,language);
                if(this.scope!==scope)return;
                if(!validSections(profile,sections,source))throw new Error('proposal');
                this.proposal={id:crypto.randomUUID(),profile,source,sections,mode:task,language};
                await this.updateComplete; this.renderRoot.querySelector('#review')?.focus();
            }
        } catch(e) {
            if(this.scope===scope)this.notice=e.message==='profile'?'invalid':e.message==='source'?'stale':e.message==='proposal'?'quality':task==='model'?'unavailable':'error';
        } finally { if(this.scope===scope)this.busy=false; }
    }
    startReadingMethod() {
        if(this.profileId || this.form.name || this.form.objective) return;
        const en=this.lang==='en';
        this.form={...this.form, name:en?'Reading with evidence':'Čtení s důkazem',
            objective:en?'Support a claim with a passage from the source and explain how they connect.':'Doložit tvrzení úryvkem z podkladu a vysvětlit, jak spolu souvisejí.'};
        this.updateComplete.then(()=>this.renderRoot.querySelector('select[data-source]')?.focus());
    }
    editOutput(id,text){this.proposal={...this.proposal,sections:this.proposal.sections.map(s=>s.id===id?{...s,text}:s)};this.notice='';}
    render(){
        const m=this.m,c=copy[this.lang],f=this.form,p=this.proposal;
        const approved=this.notice==='approved' && this.receipts[0];
        const studioGuide=classroomJourneys(this.lang).agent;
        const guide=p ? {...studioGuide,example:{kind:'live', title:p.profile.name, rows:[
            {label:m.objective,value:previewExcerpt(p.profile.objective)}, {label:copy[p.language][p.sections[0].id],value:previewExcerpt(p.sections[0].text)}
        ]}} : approved ? {...studioGuide,example:{kind:'live',title:approved.name,rows:[
            {label:m.source,value:approved.sourceTitle},
            {label:this.lang==='en'?'Status':'Stav lekce',value:this.lang==='en'?'Private draft in your lesson library.':'Soukromý koncept v knihovně lekcí.'}
        ]}} : studioGuide;
        return html`<header><h1>${m.title}</h1></header>
        <ante-module-guide .guide=${guide} .step=${p?'review':approved?'draft':'setup'} audience="teacher"></ante-module-guide>
        <div class="layout"><div><section aria-busy=${this.busy}><h2>${m.setup}</h2>
        <fieldset ?disabled=${this.busy || this.loadFailed}>
        <label>${m.profiles}<select .value=${this.profileId} @change=${e=>this.selectProfile(e.target.value)}>
          <option value="">${m.fresh}</option>${this.profiles.map(v=>html`<option value=${v.id} .selected=${this.profileId===v.id}>${v.name}</option>`)}
        </select></label>
        ${!this.profileId && !f.name && !f.objective ? html`<button type="button" @click=${this.startReadingMethod}>
            ${this.lang==='en'?'Use the reading-with-evidence method':'Použít metodu Čtení s důkazem'}</button>`:nothing}
        <label>${m.name}<input part="short-field" maxlength="80" placeholder=${m.nameHint} .value=${f.name} @input=${e=>this.change('name',e.target.value)}></label>
        <label>${m.objective}<textarea part="writing-field" maxlength="500" placeholder=${m.objectiveHint} .value=${f.objective} @input=${e=>this.change('objective',e.target.value)}></textarea></label>
        <label>${m.source}<select data-source .value=${f.lessonId} @change=${e=>this.change('lessonId',e.target.value)}>
           <option value="">${m.choose}</option>${this.sources.map(l=>html`<option value=${l.id} .selected=${f.lessonId===l.id}>${l.title || l.topic || l.id}</option>`)}
        </select></label>
        ${!this.sources.length && !this.busy?html`<p class="hint">${m.nothingToRead} <a href="#library">${m.library}</a></p>`:nothing}
        ${this.selected?html`<details><summary>${m.excerpt}</summary><pre>${sourceText(this.selected)}</pre></details><p class="hint">${m.sourceNote}</p>`:nothing}
        <fieldset><legend>${m.tools}</legend><div class="options">${steps.map(id=>html`<label class="check"><input type="checkbox" ?disabled=${!f.tools.includes(id) && f.tools.length >= 3} .checked=${f.tools.includes(id)} @change=${e=>this.change('tools',e.target.checked?[...f.tools,id]:f.tools.filter(x=>x!==id))}>${c[id]}</label>`)}</div></fieldset>
        <label>${m.instructions}<textarea part="writing-field" maxlength="400" .value=${f.instructions} @input=${e=>this.change('instructions',e.target.value)}></textarea></label>
        <p class="hint">${this.available?m.online:m.offline}</p>
        <div class="actions"><button @click=${()=>this.act('save')}>${m.save}</button>
        <button class="primary" @click=${()=>this.act('template')}>${m.template}</button>
        <button ?disabled=${!this.available} @click=${()=>this.act('model')}>${m.model}</button></div></fieldset></section>
        ${p?html`<section><h2 id="review" tabindex="-1">${m.review}</h2><p class="hint">${p.mode==='model'?m.generated:m.templated} · ${m.sourceCheck}</p>
            ${p.sections.map(s=>html`<div class="output"><label>${copy[p.language][s.id]}<textarea part="writing-field" rows="4" maxlength="1500" ?disabled=${this.busy} .value=${s.text} @input=${e=>this.editOutput(s.id,e.target.value)}></textarea></label>
            <details><summary>${m.evidence}</summary><blockquote>${s.quote}</blockquote></details></div>`)}
            <div class="actions"><button class="primary" ?disabled=${this.busy || !validSections(p.profile,p.sections,p.source)} @click=${()=>this.act('approve')}>${m.decision}</button>
            <button ?disabled=${this.busy} @click=${()=>{this.proposal=null;this.notice='';}}>${m.cancel}</button></div></section>`:nothing}
        <p class="notice" role="status">${this.busy?m.waiting:m[this.notice]||''}</p>
        ${this.loadFailed?html`<button @click=${()=>this.load(auth.currentUser?.uid)}>${m.retry}</button>`:nothing}
        </div><aside><h2>${m.audit}</h2>${this.receipts.length?html`<ul class="records">${this.receipts.map(r=>html`<li><strong>${r.name}</strong>
            <small>${r.mode==='model'?m.generated:m.templated} · ${r.sourceTitle}</small>
            <small>${(r.createdAt?.toDate?.() || (r.createdAt instanceof Date?r.createdAt:null))?.toLocaleString(this.lang==='cs'?'cs-CZ':'en-GB')}</small>
            <a href=${'#editor/'+encodeURIComponent(r.draftId)}>${m.open}</a></li>`)}</ul>`:html`<p class="empty">${m.none}</p>`}</aside></div>`;
    }
}
customElements.define('agent-studio-view',AgentStudioView);
