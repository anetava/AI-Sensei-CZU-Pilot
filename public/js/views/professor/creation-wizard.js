import {html,nothing} from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import {BaseView} from './base-view.js';
import {Localized} from '../../utils/localization-mixin.js';
import * as firebaseInit from '../../firebase-init.js';
import {httpsCallable} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-functions.js';
import {ProfessorDataService} from '../../services/professor-data-service.js';
import {uploadSingleFile} from '../../utils/upload-handler.js';
import {translationService} from '../../utils/translation-service.js';
import {activityKinds,label,newDesign,stageAuthoringIntent,takeAuthoringIntent} from '../../shared/teaching-composition.mjs';

const examples={
  lesson:['Čtení grafu návštěvnosti','Student porovná dva měsíce, uvede hodnoty a vysvětlí rozdíl.','Reading attendance data','The learner compares two months and explains the difference using the values.'],
  project:['Snídaně pro konferenci','Tým odevzdá harmonogram obsluhy a doloží, jak vyřešil změnu počtu hostů.','Conference breakfast','The team delivers a service schedule and defends how it handled a change in guest numbers.'],
  practice:['Přejímka výrobku','Student označí na snímku kontrolní místo a popíše způsob ověření. Učitel posoudí jeho druhý pokus.','Product inspection','The learner marks the inspection point and explains how to check it. The teacher reviews the revision.'],
  case:['Rozhodnutí poradce','Student posoudí situaci, opře rozhodnutí o zdroj a obhájí postup při změně podmínek.','Guidance decision','The student supports a decision with evidence and defends it after circumstances change.'],
  exam:['Ústní obhajoba případu','Vylosovaná karta obsahuje příběh a otázky. Vyučující má samostatná kritéria a řešení.','Oral case defence','The selected card contains the story and questions. The examiner has separate criteria and explanations.'],
  audit:['Ověření doporučení AI','Student porovná konkrétní odpověď AI s odborným zdrojem a zdůvodní opravu tvrzení.','Checking an AI recommendation','The student compares an actual AI output with a source and justifies a correction.'],
  simulation:['Nekompletní podklady','Student vybere postup, uvidí jeho důsledek a obhájí své rozhodnutí.','Incomplete evidence','The learner chooses an action, examines its consequences and defends the decision.'],
  scene:['Prostorová geometrie','Student otočí kvádr, porovná dvě stěny a zapíše, co díky změně pohledu ověřil.','Spatial geometry','The learner rotates a cuboid, compares two faces and records what the new view reveals.'],
  micro:['Krátké procvičení','Student projde vysvětlení, odpoví na otázku a vybere kartičku k opakování.','Short practice','The learner reads a short explanation, answers one question and chooses a card to revisit.'],
  test:['Ověření porozumění','Student vyplní zveřejněné otázky. Vyučující uvidí výsledek pokusu.','Checking understanding','The student answers the published questions. The teacher can review the result.']
};
const nativeRoute={practice:'practice',case:'case-studio',exam:'case-studio',audit:'case-studio'};
function privateSource(source){
  if(!source || typeof source!=='object')return null;
  const id=source.fileId||source.id,name=source.fileName||source.name,storagePath=source.storagePath||source.fullPath;
  if(![id,name,storagePath].every(x=>typeof x==='string'&&x.length>0))return null;
  return {id,name,storagePath,url:'',uploadedAt:new Date().toISOString()};
}

export class CreationWizard extends Localized(BaseView) {
  static properties={kind:{state:true},title:{state:true},topic:{state:true},source:{state:true},file:{state:true},busy:{state:true},problem:{state:true},_isUploading:{state:true},_isAnalyzing:{state:true},_knowledgeBaseId:{state:true},_graphData:{state:true},_expeditionTopic:{state:true}};
  constructor(){super();this.kind='lesson';this.title='';this.topic='';this.problem='';this.dataService=new ProfessorDataService();}
  get en(){return translationService.currentLanguage==='en';}
  w(cs,en){return this.en?en:cs;}
  connectedCallback(){
    super.connectedCallback();
    const intent=takeAuthoringIntent(firebaseInit.auth.currentUser?.uid);
    if(intent){this.kind=intent.kind||'lesson';this.title=intent.topic;this.file=intent.file;this.source=privateSource(intent.source);this._expeditionTopic=intent.topic;}
  }
  async create(){
    if(this.busy||!this.title.trim())return;
    const uid=firebaseInit.auth.currentUser?.uid;if(!uid)return;
    const same=()=>this.isConnected && firebaseInit.auth.currentUser?.uid===uid;
    this.busy=true;this.problem='';
    try{
      if(this.file){
        const source=await uploadSingleFile(this.file,uid);
        if(!same())return;
        this.source=privateSource(source);
        if(!this.source)throw Error(this.w('Podklad se nepodařilo připojit.','Could not attach the source.'));
        this.file=null;
      }
      const kind=this.kind,title=this.title.trim(),topic=this.topic.trim(),route=nativeRoute[kind];
      if(route){
        stageAuthoringIntent(uid,{kind,topic:title,source:this.source?{fileId:this.source.id,fileName:this.source.name,storagePath:this.source.storagePath}:null},route);
        this.dispatchEvent(new CustomEvent('navigate',{detail:{view:route},bubbles:true,composed:true}));return;
      }
      const learningDesign=newDesign(kind,title,this.en?'en':'cs');
      if(topic)learningDesign.assignment=topic;
      const isProject=kind==='project';
      const data={title,topic,learningDesign,files:this.source?[this.source]:[],type:isProject?'project':'standard',
        contentType:isProject?'project':kind==='test'?'test':'text',isPublished:false,assignedToGroups:[],status:'draft'};
      if(isProject&&this._graphData)Object.assign(data,{graphData:this._graphData,knowledgeBaseId:this._knowledgeBaseId,isExpedition:true});
      const result=await this.dataService.createLesson(data);
      if(!same())return;
      if(!result)throw Error(this.w('Koncept se nepodařilo uložit.','Could not save this draft.'));
      if(kind==='test')stageAuthoringIntent(uid,{kind},'lesson-editor/'+result.id);
      this.dispatchEvent(new CustomEvent('navigate',{detail:{...result,view:isProject?'project-editor':'editor'},bubbles:true,composed:true}));
    }catch(error){if(same())this.problem=error?.message||this.w('Vytvoření se nezdařilo.','Creation failed.');}
    finally{if(same())this.busy=false;}
  }
    async _handleFileUpload(e) {
        const file = e.target.files[0];
        if (!file) return;

        if (file.type !== 'application/pdf') {
            alert(this.t('editor.pdf_only'));
            return;
        }

        this._isUploading = true;
        this._statusMessage = this.t('architect.processing_status');

        // Auto-fill topic from filename if empty
        if (!this._expeditionTopic) {
            this._expeditionTopic = file.name.replace('.pdf', '');
        }

        try {
            const text = await this._extractTextFromPdf(file);

            // Call Backend
            const generateEmbeddings = httpsCallable(firebaseInit.functions, 'generateEmbeddings');
            const result = await generateEmbeddings({
                text: text,
                title: file.name
            });

            this._knowledgeBaseId = result.data.id;

            this.dispatchEvent(new CustomEvent('toast-message', {
                detail: { message: this.t('common.success'), type: 'success' },
                bubbles: true,
                composed: true
            }));
        } catch (error) {
            console.error('Architect Upload Error:', error);
            this.dispatchEvent(new CustomEvent('toast-message', {
                detail: { message: this.t('common.upload_error'), type: 'error' },
                bubbles: true,
                composed: true
            }));
        } finally {
            this._isUploading = false;
            this._statusMessage = '';
            e.target.value = ''; // Reset input
        }
    }

    async _extractTextFromPdf(file) {
        if (!window.pdfjsLib) {
             throw new Error("PDF.js library not loaded");
        }
        const arrayBuffer = await file.arrayBuffer();
        const pdf = await window.pdfjsLib.getDocument({ data: arrayBuffer }).promise;
        let fullText = '';

        for (let i = 1; i <= pdf.numPages; i++) {
            const page = await pdf.getPage(i);
            const textContent = await page.getTextContent();
            const pageText = textContent.items.map(item => item.str).join(' ');
            fullText += pageText + '\n';
        }

        return fullText;
    }

    async _generateMap() {
        if (!this._knowledgeBaseId) return;

        this._isAnalyzing = true;
        this._statusMessage = this.t('architect.analyzing');

        try {
            const analyzeSyllabus = httpsCallable(firebaseInit.functions, 'analyzeSyllabus');
            const result = await analyzeSyllabus({ knowledgeBaseId: this._knowledgeBaseId });

            this._graphData = result.data.data;

            // Wait for render update then init graph
            await this.updateComplete;
            await this._renderGraph();

        } catch (error) {
            console.error('Analysis Error:', error);
            this.dispatchEvent(new CustomEvent('toast-message', {
                detail: { message: this.t('architect.error_analysis'), type: 'error' },
                bubbles: true,
                composed: true
            }));
        } finally {
            this._isAnalyzing = false;
            this._statusMessage = '';
        }
    }

    async _renderGraph() {
        if (!this._graphData) return;

        try {
            // Dynamic Import via CDN
            const cytoscape = (await import('https://cdn.jsdelivr.net/npm/cytoscape@3.28.1/dist/cytoscape.esm.min.js')).default;

            const container = this.renderRoot.querySelector('#competency-map-wizard');
            if (!container) {
                console.warn('Cytoscape container not found');
                return;
            }

            // Transform data for Cytoscape
            const elements = [
                ...this._graphData.nodes.map(n => ({
                    data: {
                        ...n,
                        id: n.id,
                        label: n.label,
                        bloomLevel: n.bloom_level || n.bloomLevel,
                        eqfLevel: n.eqf_level || n.eqfLevel
                    }
                })),
                ...this._graphData.edges.map(e => ({
                    data: { source: e.source, target: e.target }
                }))
            ];

            const bloomColors = {
                1: '#86efac', 2: '#4ade80', 3: '#60a5fa', 4: '#3b82f6', 5: '#fb923c', 6: '#f97316'
            };

            const cy = cytoscape({
                container: container,
                elements: elements,
                style: [
                    {
                        selector: 'node',
                        style: {
                            'background-color': (ele) => bloomColors[ele.data('bloomLevel')] || '#94a3b8',
                            'label': 'data(label)',
                            'color': '#1e293b',
                            'font-size': '10px',
                            'text-valign': 'center',
                            'text-halign': 'center',
                            'width': 'label',
                            'height': 'label',
                            'padding': '8px',
                            'shape': 'round-rectangle',
                            'text-wrap': 'wrap',
                            'text-max-width': '80px',
                            'border-width': 1,
                            'border-color': '#e2e8f0'
                        }
                    },
                    {
                        selector: 'edge',
                        style: {
                            'width': 1,
                            'line-color': '#cbd5e1',
                            'target-arrow-color': '#cbd5e1',
                            'target-arrow-shape': 'triangle',
                            'curve-style': 'bezier'
                        }
                    }
                ],
                layout: {
                    name: 'breadthfirst',
                    directed: true,
                    padding: 20,
                    spacingFactor: 1.25
                }
            });

            // Re-center on resize (hacky but works for wizard transitions)
            cy.resize();
            cy.center();

        } catch (e) {
            console.error("Failed to load or init Cytoscape:", e);
        }
    }

  render(){
    const sample=examples[this.kind],title=this.title.trim(),locale=this.en?'en':'cs';
    const local=typeof __ANTE_LOCAL_PREVIEW__!=='undefined'&&__ANTE_LOCAL_PREVIEW__;
    return html`<section class="ante-author-studio" aria-labelledby="author-title">
      <header><h1 id="author-title">${this.w('Připravit novou výuku','Prepare a new activity')}</h1></header>
      <div class="author-layout"><form @submit=${e=>{e.preventDefault();this.create();}} aria-busy=${String(!!this.busy)}>
        <label>${this.w('Druh výuky','Activity type')}<select .value=${this.kind} ?disabled=${this.busy} @change=${e=>{this.kind=e.target.value;this.problem='';}}>${Object.entries(activityKinds).map(([id,n])=>html`<option value=${id}>${label(n,locale)}</option>`)}</select></label>
        <label>${this.w('Název přípravy','Activity title')}<input required maxlength="200" .value=${this.title} ?disabled=${this.busy} @input=${e=>this.title=e.target.value}></label>
        ${!nativeRoute[this.kind]?html`<label>${this.w('Zadání pro studenta','Student brief')}<textarea maxlength="4000" rows="4" .value=${this.topic} @input=${e=>this.topic=e.target.value}></textarea></label>`:nothing}
        <details ?open=${!!(this.file||this.source)}><summary>${this.w('Podklad k přípravě','Source material')}</summary>
          ${this.file||this.source?html`<div class="author-file">${this.file?.name||this.source.name}<button type="button" class="quiet" ?disabled=${this.busy} @click=${()=>{this.file=null;this.source=null;}}>${this.w('Odebrat','Remove')}</button></div>`:nothing}
          <label>${this.w('Připojit PDF','Attach a PDF')}<input type="file" accept="application/pdf,.pdf" ?disabled=${this.busy} @change=${e=>{const f=e.target.files?.[0];if(f){this.file=f;this.source=null;}e.target.value='';}}></label></details>
        ${this.kind==='project'?html`<details><summary>${this.w('Odvodit osnovu ze sylabu','Build an outline from a syllabus')}</summary>
          ${local?html`<p>${this.w('Cloudová analýza sylabu je v této ukázce vypnutá. Osnovu projektu můžete upravit v editoru.','Cloud syllabus analysis is off in this preview. You can edit the project plan manually.')}</p>`:
            html`<label>${this.w('Sylabus ve formátu PDF','Syllabus PDF')}<input type="file" accept="application/pdf" @change=${this._handleFileUpload} ?disabled=${this.busy||this._isUploading||this._isAnalyzing}></label>
            <button type="button" @click=${this._generateMap} ?disabled=${!this._knowledgeBaseId||this._isAnalyzing||this._isUploading}>${this.w('Analyzovat sylabus','Analyse syllabus')}</button>
            ${this._graphData?html`<div id="competency-map-wizard" style="height:16rem"></div>`:nothing}`}</details>`:nothing}
        ${this.problem?html`<p role="alert">${this.problem}</p>`:nothing}
        <button class="author-action" type="submit" ?disabled=${this.busy||!title||this._isUploading||this._isAnalyzing}>${this.busy?this.w('Ukládání…','Saving…'):this.w('Otevřít editor','Open editor')}</button>
      </form><aside aria-label=${this.w('Modelová ukázka výsledku','Worked example')}>
        <div class="author-example-type">${label(activityKinds[this.kind],locale)}</div>
        <h2>${this.en?sample[2]:sample[0]}</h2><p>${this.en?sample[3]:sample[1]}</p>
        ${title?html`<section aria-label=${this.w('Náhled z vaší práce','Your current draft')}><span>${this.w('Vaše příprava','Your activity')}</span><h3>${title}</h3>${this.topic&&!nativeRoute[this.kind]?html`<p>${this.topic}</p>`:nothing}</section>`:nothing}
      </aside></div>
      <style>
        .ante-author-studio{padding:clamp(1.2rem,4vw,4rem);width:100%;margin:0 auto;color:var(--studio-ink,#282628)}
        .ante-author-studio h1{font-size:clamp(2rem,4vw,3.8rem);line-height:1.04;letter-spacing:-.055em;font-weight:650;margin:0 0 2rem}
        .author-layout{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,.8fr);gap:clamp(2rem,6vw,6rem);align-items:start}
        .author-layout form{display:grid;gap:1.15rem;min-width:0}.author-layout label{display:grid;gap:.45rem;font-weight:600}
        .author-layout input,.author-layout textarea,.author-layout select{width:100%;border:1px solid #bfb6b5;border-radius:4px;padding:.7rem .8rem;font:inherit;background:var(--studio-paper,#fffdf9);color:inherit}
        .author-layout textarea{min-height:8rem;resize:vertical}.author-layout summary{cursor:pointer;font-weight:600}.author-layout details[open]>*:not(summary){margin-top:.7rem}
        .author-layout aside{border-top:4px solid #7b354a;background:#ece5df;color:#2c2527;padding:clamp(1.25rem,3vw,2.4rem)}
        .author-layout aside h2,.author-layout aside h3{letter-spacing:-.035em;line-height:1.12;font-weight:650;margin:.5rem 0 .85rem}
        .author-layout aside h2{font-size:clamp(1.6rem,2.8vw,2.7rem)}.author-layout aside h3{font-size:1.35rem}
        .author-layout aside section{margin-top:1.8rem;padding-top:1rem;border-top:1px solid #c9b9b9}
        .author-layout aside span,.author-example-type{font-size:.875rem;font-weight:650;color:#742d43}
        .author-layout .author-action{border:0;border-radius:4px;justify-self:start;min-height:48px;color:white;background:#7c334c;padding:.65rem 1.4rem;font-weight:600}
        .author-layout .author-action:disabled{opacity:.55}.author-file{display:flex;align-items:center;gap:1rem;overflow-wrap:anywhere}
        .author-file .quiet{text-decoration:underline}.author-layout :focus-visible{outline:3px solid #ac586e;outline-offset:3px}
        [data-theme=dark] .ante-author-studio{color:#f5ece9}[data-theme=dark] .author-layout input,[data-theme=dark] .author-layout select,[data-theme=dark] .author-layout textarea{background:#272526;border-color:#63575a}
        [data-theme=dark] .author-layout aside{background:#362c30;color:#f5edef}[data-theme=dark] .author-layout aside span,[data-theme=dark] .author-example-type{color:#f3b2c7}
        @media(max-width:760px){.author-layout{grid-template-columns:1fr;gap:1.4rem}.ante-author-studio{padding:1.25rem .9rem}.ante-author-studio h1{margin-bottom:1.4rem}}
      </style></section>`;
  }
}
customElements.define('creation-wizard',CreationWizard);
