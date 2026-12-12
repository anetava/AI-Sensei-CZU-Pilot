import { LitElement, html, nothing } from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import { localPicture, sourceURL } from './author-model.mjs';
import { auditCaseGuide } from '../shared/journeys/cases.mjs';
import '../components/module-guide.js';
import '../xr/workplace.js';
import {
  activeStages, aiAllowedIn, auditCaseKey, auditPolicy, auditPolicyOptions, claimKindOptions,
  evidenceCheck, evidenceOptions, hasText, maxClaims, maxEvidence, maxModels, needsInitial,
  publicSamples, readFrozen, safeSourceUrl, validateAuditCheckpoint, validateAuditDraft, verdictOptions,
} from './audit-model.mjs';

const blankModel = () => ({tool:'',model:'',date:'',prompt:'',text:''});
const blankClaim = () => ({text:'',origin:'case',kind:'',verdict:'',reason:'',evidence:[]});
const blankEvidence = () => ({type:'source'});
const asArray = value => Array.isArray(value) ? value : [];
const verdictDescription = type => type === 'search'
  ? 'Uveďte, kde a podle čeho jste hledali, co se podařilo zjistit a co zůstává otevřené.'
  : 'Uveďte podklad, který jste skutečně četli, vypočítali nebo pozorovali.';

export class CaseAuditWorkspace extends LitElement {
  static properties = {
    configuration:{attribute:false}, cases:{attribute:false}, draft:{attribute:false},
    readOnly:{type:Boolean}, lockedInitial:{attribute:false}, frozenModels:{attribute:false}, xrRecords:{attribute:false},
    busy:{type:Boolean}, activityKey:{attribute:false}, _index:{state:true}, _stage:{state:true}, _message:{state:true}, _checking:{state:true},
  };
  constructor() {
    super();
    this.configuration = {};
    this.cases = [];
    this.draft = {};
    this.lockedInitial = {};
    this.frozenModels = {};
    this.xrRecords = {};
    this._index = 0;
    this._stage = 'A';
    this._message = '';
  }
  createRenderRoot() { return this; }
  get item() { return this.cases?.[this._index] || {}; }
  get key() { return auditCaseKey(this._index); }
  get answer() { return this.draft?.answers?.[this.key] || {}; }
  get frozen() { return readFrozen({initial:this.lockedInitial, models:this.frozenModels},this.key); }
  get gated() { return needsInitial(this.configuration,this.item) && !hasText(this.frozen.initial); }
  get viewOnly() { return this.readOnly || this.busy; }
  get stages() { return activeStages(this.configuration,this.item); }
  get stage() {
    if (this.gated) return 'A';
    return this.stages.some(([id]) => id === this._stage) ? this._stage : this.stages[0][0];
  }
  willUpdate(changed) {
    if (changed.has('activityKey')) { this._index=0; this._stage='A'; this._message=''; this._checking=false; }
    if (changed.has('readOnly') && this.readOnly) this._checking=false;
    if (changed.has('cases') && this._index >= (this.cases?.length || 0)) this._index = 0;
  }
  change(fields) {
    if (this.viewOnly) return;
    const updated = {...this.draft, answers:{...this.draft?.answers,[this.key]:{...this.answer,...fields}}};
    this.draft = updated;
    this._message = '';
    this.dispatchEvent(new CustomEvent('case-draft-change',{detail:updated,bubbles:true,composed:true}));
  }
  changeList(name,index,fields) {
    const list = asArray(this.answer[name]).map((row,i) => i === index ? {...row,...fields} : row);
    this.change({[name]:list});
  }
  changeEvidence(claimIndex,index,fields) {
    const claim = this.answer.claims[claimIndex];
    this.changeList('claims',claimIndex,{evidence:asArray(claim.evidence).map((row,i) => i === index ? {...row,...fields} : row)});
  }
  freeze(kind, value) {
    if (this.viewOnly) return;
    const issues = validateAuditCheckpoint(kind,value);
    if (issues.length) { this._message = issues.join(' '); return; }
    this._message = '';
    this.dispatchEvent(new CustomEvent('case-freeze',{
      detail:{kind,caseKey:this.key,stage:this.stage,value:structuredClone(value)}, bubbles:true, composed:true,
    }));
  }
  field(label, value, update, {type='textarea',limit=4000,rows=3,placeholder='',fixed=false} = {}) {
    const readonly = fixed || this.viewOnly;
    return html`<label class="audit-field"><span>${label}</span>${type === 'textarea'
      ? html`<textarea .value=${value ?? ''} rows=${rows} maxlength=${limit} placeholder=${placeholder}
          ?readonly=${readonly} @input=${event => update(event.target.value)}></textarea>`
      : html`<input type=${type} .value=${value ?? ''} maxlength=${limit} placeholder=${placeholder}
          ?readonly=${readonly} @input=${event => update(event.target.value)}>`}</label>`;
  }
  select(label,value,choices,update,required=false) {
    return html`<label class="audit-field"><span>${label}</span><select ?disabled=${this.viewOnly}
      @change=${event => update(event.target.value)}>
      ${required ? html`<option value="" ?selected=${!value}>Vyberte možnost</option>` : nothing}
      ${choices.map(([id,text])=>html`<option value=${id} ?selected=${id===value}>${text}</option>`)}
    </select></label>`;
  }
  button(text,run,primary=false) {
    if (this.readOnly) return nothing;
    return html`<button type="button" class=${primary ? 'growth-primary' : 'growth-secondary'}
      ?disabled=${this.busy} @click=${run}>${text}</button>`;
  }
  go(stage) {
    this._stage = stage;
    this._message = '';
    this.updateComplete.then(() => this.querySelector('.audit-step-heading')?.focus());
  }
  openCase(index, focus = false) {
    if (!this.cases?.[index]) return;
    this._index=index;
    this._stage='A';
    this._message='';
    if (focus) this.updateComplete.then(() => this.querySelector('.audit-case h3')?.focus());
  }
  showCheck() {
    this._checking=true;
    this.updateComplete.then(() => this.querySelector('.audit-check')?.focus());
  }
  handoffCheck() {
    if (!this._checking || this.readOnly) return nothing;
    const frozen={initial:this.lockedInitial, models:this.frozenModels, xr:this.xrRecords};
    const issues=validateAuditDraft(this.draft,this.configuration,this.cases,frozen);
    return html`<section class="audit-check growth-section" tabindex="-1" aria-label="Kontrola před odevzdáním">
      <h3>Kontrola před odevzdáním</h3>
      ${issues.length ? html`<p>Doplňte označené části a potom kartu odevzdejte vyučujícímu.</p>
        ${this.cases.map((item,index) => {
          const prefix='Případ '+(index+1)+' · ';
          const missing=issues.filter(issue => issue.startsWith(prefix));
          if (!missing.length) return nothing;
          return html`<section><h4>${index+1}. ${item.title || 'Kazuistika'}</h4>
            <ul>${missing.map(issue => html`<li>${issue.slice(prefix.length)}</li>`)}</ul>
            <button type="button" class="growth-secondary" @click=${() => this.openCase(index,true)}>Přejít na případ ${index+1}</button></section>`;
        })}` : html`<p>Všechny povinné části jsou vyplněny. Tlačítkem „Odevzdat učiteli“ předejte kartu k odbornému posouzení.</p>`}
    </section>`;
  }
  material() {
    const item = this.item;
    const allowed = this.configuration.allowedSources;
    const sources = [...new Set([...(typeof allowed === 'string' ? allowed.split(/\r?\n/).map(s=>s.trim()) : asArray(allowed)),
      ...asArray(this.configuration.sources),...asArray(item.sources)].filter(hasText))];
    const image = localPicture(item.media);
    const external = !image && sourceURL(item.media);
    return html`<div class="audit-case">
      <h3 tabindex="-1">${item.title || 'Případ '+(this._index+1)}</h3>
      <p class="audit-excerpt">${item.story}</p>
      ${image ? html`<figure><img src=${image} alt=${item.mediaAlt || 'Podklad k případu'} loading="lazy">
        ${item.mediaCaption ? html`<figcaption>${item.mediaCaption}</figcaption>` : nothing}</figure>` : nothing}
      ${external ? html`<a class="audit-source" href=${external} target="_blank" rel="noopener noreferrer">${item.mediaAlt || 'Otevřít přiložený materiál'}</a>` : nothing}
      ${sources.length ? html`<details><summary>Povolené zdroje (${sources.length})</summary><ul>${sources.map(s=>{
        const address = safeSourceUrl(s);
        return html`<li>${address ? html`<a href=${address} target="_blank" rel="noopener noreferrer">${s}</a>` : s}</li>`;
      })}</ul></details>` : nothing}
      ${this.configuration.hints !== false && hasText(item.hint) ? html`<details><summary>Odborná nápověda</summary><p>${item.hint}</p></details>` : nothing}
      ${!this.gated && hasText(item.change || item.transfer) ? html`<aside class="growth-note"><strong>Změna podmínek</strong><p>${item.change || item.transfer}</p></aside>` : nothing}
    </div>`;
  }
  initial() {
    const answer = this.answer;
    const locked = this.frozen.initial;
    return html`${this.field('Podstatné informace a moje pochopení problému',answer.facts,v=>this.change({facts:v}),{rows:4})}
      <div class="audit-pair">${this.field('Moje předpoklady',answer.assumptions,v=>this.change({assumptions:v}))}
      ${this.field('Co zatím nevím',answer.unknowns,v=>this.change({unknowns:v}))}</div>
      ${this.field('Můj prvotní návrh',hasText(locked) ? locked : answer.initial,v=>this.change({initial:v}),{fixed:hasText(locked),rows:4})}
      ${needsInitial(this.configuration,this.item) ? hasText(locked)
        ? html`<p class="growth-status">Prvotní návrh je uložený.${this.readOnly?'':' Nové zdůvodnění doplňte v dalších etapách.'}</p>`
        : html`<p class="growth-meta">Potvrzením uzavřete prvotní návrh a zpřístupníte pokračování této kazuistiky.</p>
          ${this.button('Potvrdit můj prvotní návrh',()=>this.freeze('initial',answer.initial),true)}`
        : nothing}`;
  }
  models() {
    const policy = auditPolicy(this.configuration);
    const originals = this.frozen.models;
    const rows = asArray(originals ?? this.answer.models);
    const samples = publicSamples(this.item);
    const blind = !!this.configuration.blind;
    return html`<section class="audit-models" aria-label="Původní odpovědi a jejich původ">
      ${samples.map((sample,i)=>html`<details class="audit-original" open><summary>Text ${String.fromCharCode(65+i)} · ${sample.kind==='training'?'výukový výrok':'doložená odpověď vložená učitelem'}</summary>
        <blockquote>${sample.text}</blockquote></details>`)}
      ${policy === 'none' ? nothing : html`
        ${!this.readOnly ? html`<p class="growth-meta">${policy === 'assistant' ? 'Při práci s AI žádejte o otázku nebo připomínku k vašemu postupu. ' : ''}
        ${policy==='audit' && !samples.some(s=>s.kind==='source') ? 'Pro povinný audit vložte odpověď, kterou jste skutečně získali v jiném nástroji.' : 'Pro vlastní srovnání můžete vložit odpověď, kterou jste skutečně získali v jiném nástroji.'} Vynechte osobní údaje.</p>` : nothing}
        ${rows.map((entry,i) => {
          const title = 'Odpověď '+String.fromCharCode(65+samples.length+i);
          if (originals) return html`<details class="audit-original" open><summary>${title} · původní záznam</summary>
            ${blind ? nothing : html`<p>${[entry.tool,entry.model,entry.date].filter(Boolean).join(' · ')}</p>`}
            <p><strong>Použitý dotaz</strong></p><p class="audit-excerpt">${entry.prompt}</p>
            <blockquote>${entry.text}</blockquote></details>`;
          const update = (key,v)=>this.changeList('models',i,{[key]:v});
          return html`<fieldset class="audit-sheet"><legend>${title}</legend><div class="audit-pair">
            ${this.field('Nástroj AI',entry.tool,v=>update('tool',v),{type:'text',limit:200})}
            ${this.field('Model, pokud jej znáte',entry.model,v=>update('model',v),{type:'text',limit:160})}
            ${this.field('Datum získání odpovědi',entry.date,v=>update('date',v),{type:'date'})}</div>
            ${!this.viewOnly && !hasText(entry.prompt) ? html`<details><summary>Připravit dotaz pro práci s AI</summary>
              <p>Vyberte východisko a upravte je podle úkolu. Zaznamenejte konečné znění, které jste v nástroji skutečně použili.</p>
              <div class="audit-actions">${[
                ['Sokratovská otázka','Polož mi jednu otázku, která mi pomůže upřesnit můj postup. Vyčkej na mou odpověď.'],
                ['Oponentura','Předlož protiargument k mému postupu a zeptej se, jaký důkaz by mezi možnostmi rozhodl.'],
                ['Kontrola důkazu','Zeptej se na přesné místo v mém zdroji, jeho omezení a vztah k tvrzení.'],
              ].map(([label,prompt])=>this.button(label,()=>update('prompt',prompt+'\n\n'+this.item.title+'\n'+(asArray(this.item.questions)[0] || ''))))}</div>
            </details>` : nothing}${this.field('Skutečně zadaný dotaz',entry.prompt,v=>update('prompt',v))}
            ${this.field('Původní odpověď AI',entry.text,v=>update('text',v),{rows:7,limit:16000})}
            ${this.button('Odebrat tuto odpověď',()=>this.change({models:rows.filter((_r,j)=>i!==j)}))}</fieldset>`;
        })}
        ${!originals && !this.readOnly ? html`<div class="audit-actions">
          ${rows.length<maxModels ? this.button(rows.length?'Přidat další skutečnou odpověď':'Vložit skutečnou odpověď AI',
            ()=>this.change({models:[...rows,{...blankModel(),prompt:rows[0]?.prompt || ''}]})) : nothing}
          ${rows.length ? this.button('Potvrdit původní odpovědi',()=>this.freeze('models',rows),true) : nothing}
        </div>${rows.length ? html`<p class="growth-meta">Před potvrzením vložte všechny odpovědi pro toto srovnání. Jejich původní znění se tím uzavře.</p>` : nothing}` : nothing}
        ${originals?.length ? html`<p class="growth-status">Původní odpovědi jsou uložené. Vaše rozbory a opravy se zapisují samostatně.</p>` : nothing}`}
      ${this.comparison(samples.length+rows.length)}
    </section>`;
  }
  comparison(count) {
    return count>1 ? this.field('Srovnání odpovědí',this.answer.comparison,v=>this.change({comparison:v}),
      {rows:5,placeholder:'Porovnejte konkrétní tvrzení, použitou oporu, předpoklady a přiznanou nejistotu.'}) : nothing;
  }
  originOptions() {
    const samples = publicSamples(this.item);
    const rows = asArray(this.frozen.models);
    return [['case','Zadání nebo odborný materiál'],...samples.map((_s,i)=>['sample-'+i,'Předložený text '+String.fromCharCode(65+i)]),
      ...rows.map((_r,i)=>['model-'+i,'Původní odpověď '+String.fromCharCode(65+samples.length+i)])];
  }
  sourcesForReading() {
    if (this.gated) return nothing;
    const samples = publicSamples(this.item), originals = asArray(this.frozen.models);
    if (!samples.length && !originals.length) return nothing;
    return html`<details class="audit-reading"><summary>Otevřít původní texty k porovnání</summary>
      ${samples.map((r,i)=>html`<p><strong>Text ${String.fromCharCode(65+i)} · ${r.kind==='training'?'výukový výrok':'doložená odpověď'}</strong></p><blockquote>${r.text}</blockquote>`)}
      ${originals.map((r,i)=>html`<p><strong>Odpověď ${String.fromCharCode(65+samples.length+i)}</strong></p><blockquote>${r.text}</blockquote>`)}
    </details>`;
  }
  claimList(withEvidence=false) {
    const claims = asArray(this.answer.claims);
    const showClaimsStage = this.stages.some(([id])=>id==='C');
    return html`${this.sourcesForReading()}${claims.map((claim,i) => {
      const update = (k,v) => this.changeList('claims',i,{[k]:v});
      const evidence = asArray(claim.evidence);
      return html`<fieldset class="audit-sheet"><legend>Tvrzení ${i+1}</legend>
        ${withEvidence && showClaimsStage && hasText(claim.text) ? html`<blockquote>${claim.text}</blockquote>` :
          html`${this.select('Původ tvrzení',claim.origin || 'case',this.originOptions(),v=>update('origin',v))}
          ${this.field('Přesné znění tvrzení',claim.text,v=>update('text',v),{rows:3})}`}
        ${withEvidence ? html`${evidence.map((record,j)=>this.evidence(i,j,record))}
          ${evidence.length<maxEvidence ? this.button('Připojit podklad k tvrzení '+(i+1),()=>update('evidence',[...evidence,blankEvidence()])) : nothing}` :
          html`<div class="audit-pair">${this.select('Druh tvrzení',claim.kind,claimKindOptions,v=>update('kind',v),true)}
            ${this.select('Můj závěr o tvrzení',claim.verdict,verdictOptions,v=>update('verdict',v),true)}</div>
            ${this.field('Proč jsem zvolil/a tento závěr',claim.reason,v=>update('reason',v))}
            ${this.field('Nejasnost, riziko nebo chybějící podmínka',claim.risk,v=>update('risk',v),{rows:2})}`}
        ${(!withEvidence || !showClaimsStage) ? this.button('Odebrat tvrzení '+(i+1),()=>{
          const hasWork = hasText(claim.text) || hasText(claim.reason) || evidence.length>0;
          if (!hasWork || window.confirm('Odebrat toto tvrzení včetně připojených podkladů z konceptu?')) this.change({claims:claims.filter((_r,j)=>i!==j)});
        }) : nothing}</fieldset>`;
    })}${claims.length<maxClaims ? this.button('Přidat tvrzení',()=>this.change({claims:[...claims,blankClaim()]})) : nothing}`;
  }
  evidence(claimIndex,index,record) {
    const value = record || {};
    const type = value.type || 'source';
    const update = (key,v)=>this.changeEvidence(claimIndex,index,{[key]:v});
    const f = (label,key,opts)=>this.field(label,value[key],v=>update(key,v),opts);
    const check = evidenceCheck(value);
    const law = type==='law';
    const method = {calculation:'Postup výpočtu nebo důkazu',experiment:'Metoda a podmínky měření',
      publication:'Použitá metoda a její omezení',practice:'Co bylo skutečně provedeno a pozorováno'}[type];
    return html`<section class="audit-evidence" aria-label=${'Podklad '+(index+1)}>
      <h4>Podklad ${index+1}</h4>
      ${this.select('Druh důkazu',type,evidenceOptions,v=>update('type',v))}
      <p class="growth-meta">${verdictDescription(type)}</p>
      ${f(law?'Název a číslo předpisu':'Název zdroje, práce nebo měření','title',{type:'text',limit:350})}
      <div class="audit-pair">
        ${f(law?'Paragraf, odstavec a případně písmeno':'Přesné místo, strana nebo identifikátor','locator',{type:'text',limit:350})}
        ${f('Datum mé kontroly','checkedAt',{type:'date'})}</div>
      ${f(law?'Odkaz na použité znění předpisu':'Odkaz na zdroj, je-li dostupný','url',{type:'url',limit:1500})}
      ${law ? html`<div class="audit-pair">${f('Rozhodné datum případu','asOf',{type:'date'})}
        ${f('Použité znění účinné od','effectiveFrom',{type:'date'})}</div>` :
        html`<div class="audit-pair">${f('Autor nebo vydávající organizace','author',{type:'text',limit:300})}
        ${f('Datum nebo rok vydání','published',{type:'text',limit:80})}</div>`}
      ${type==='publication' ? f('DOI, pokud je přidělen','doi',{type:'text',limit:400}) : nothing}
      ${method ? f(method,'method') : nothing}
      ${['calculation','experiment'].includes(type) ? f('Jednotky nebo zdůvodnění bezrozměrného výsledku','units',{type:'text',limit:200}) : nothing}
      ${f(law?'Rozhodná pasáž z použitého znění':'Konkrétní pasáž, údaj nebo výsledek','excerpt')}
      ${f('Jak se důkaz vztahuje k tomuto tvrzení','meaning')}
      ${f('Omezení nebo protiargument','counterargument',{rows:2})}
      ${check.warnings.map(w=>html`<p class="growth-note">${w}</p>`)}
      <p class="growth-meta">${check.issues.length ? 'K doplnění · '+check.issues[0] :
        'Záznam má vyplněné požadované části. Odbornou správnost posuzuje vyučující.'}</p>
      ${this.button('Odebrat podklad '+(index+1),()=>{
        if (hasText(value.title) && !window.confirm('Odebrat tento podklad z konceptu?')) return;
        const rows=asArray(this.answer.claims[claimIndex].evidence);
        this.changeList('claims',claimIndex,{evidence:rows.filter((_r,j)=>j!==index)});
      })}</section>`;
  }
  questions() {
    const questions = asArray(this.item.questions);
    if (!questions.length) return nothing;
    return html`<div class="audit-question-list"><h4>${this.configuration.format==='oral' ? 'Opěrné body k ústním otázkám' : 'Otázky k případu'}</h4>${questions.map((question,index)=>
      this.field(question,this.answer.questionAnswers?.[index],v=>{
        const answers=questions.map((_q,i)=>this.answer.questionAnswers?.[i] || '');
        answers[index]=v;
        this.change({questionAnswers:answers});
      },{rows:3}))}</div>`;
  }
  conclusion() {
    return html`${this.field('Moje konečné rozhodnutí',this.answer.decision,v=>this.change({decision:v}),{rows:4})}
      ${this.field('Moje obhajoba a zvážené alternativy',this.answer.defense,v=>this.change({defense:v}),{rows:5})}
      ${this.field('Co zůstává nejisté',this.answer.uncertainty,v=>this.change({uncertainty:v}),{rows:2})}
      ${hasText(this.item.change || this.item.transfer) && hasText(this.frozen.initial) ? html`<details><summary>Porovnat s prvotním návrhem</summary>
        <p class="audit-excerpt">${this.frozen.initial}</p></details>` : nothing}`;
  }
  reflection() {
    return html`${this.field('Moje reflexe',this.answer.reflection,v=>this.change({reflection:v}),
        {rows:5,placeholder:'Co jste ověřovali? Který důkaz ovlivnil Vaše rozhodnutí a co byste příště udělali jinak?'})}
      ${this.field('Přenos do další situace',this.answer.transfer,v=>this.change({transfer:v}),
        {rows:4,placeholder:'Popište jinou situaci. Co lze z Vašeho postupu převzít a co se musí změnit?'})}`;
  }
  comparisonSheet() {
    const policy=auditPolicy(this.configuration);
    if(policy==='none' || this.gated || !this.stages.some(([id])=>id==='B') || (!this.readOnly && this.stage==='A')) return nothing;
    const models=asArray(this.frozen.models ?? this.answer.models).filter(row=>hasText(row?.text));
    const sources=publicSamples(this.item);
    const claims=asArray(this.answer.claims);
    const evidence=claims.flatMap((claim,index)=>asArray(claim.evidence).map(row=>({claim:claim.text,index,row})))
      .filter(({row})=>row && [row.title,row.excerpt,row.meaning].some(hasText));
    const changeStage=(id,label)=>this.stages.some(([available])=>available===id) && this.stage!==id?
      html`<button type="button" class="audit-jump" @click=${()=>this.go(id)}>${label}</button>`:nothing;
    return html`<section class="audit-comparison" aria-label="Srovnávací pracovní list">
      <header><h3>Srovnávací pracovní list</h3></header>
      <div class="audit-spread">
        <article><h4>Zadání</h4><p class="audit-excerpt">${this.item.story}</p>
          ${asArray(this.item.questions).length?html`<ol>${this.item.questions.map(q=>html`<li>${q}</li>`)}</ol>`:nothing}</article>
        <article><h4>Odpověď AI</h4>
          ${models.map((row,i)=>html`<p class="audit-citation">${this.configuration.blind?'Odpověď '+(i+1):[row.tool,row.model,row.date].filter(Boolean).join(' · ') || 'Vložená odpověď'}</p><blockquote>${row.text}</blockquote>`)}
          ${sources.map((s,i)=>html`<p class="audit-citation">${s.kind==='training'?'Cvičný výrok učitele':'Doložený podklad učitele'} · ${i+1}</p><blockquote>${s.text}</blockquote>`)}
          ${!models.length&&!sources.length?html`<p class="growth-meta">Zatím není vložena žádná odpověď.</p>`:nothing}
          ${changeStage('B','Otevřít původní odpovědi')}</article>
        <article><h4>Odborné důkazy</h4>
          ${evidence.map(({claim,index,row})=>html`<section class="audit-citation-row">
            <p class="audit-citation">${claim || 'Tvrzení '+(index+1)}</p><strong>${row.title}</strong>
            ${row.locator || row.checkedAt?html`<p class="growth-meta">${[row.locator,row.checkedAt].filter(Boolean).join(' · ')}</p>`:nothing}
            ${row.excerpt?html`<blockquote>${row.excerpt}</blockquote>`:nothing}
            ${row.meaning?html`<p>${row.meaning}</p>`:nothing}
            ${safeSourceUrl(row.url)?html`<a href=${safeSourceUrl(row.url)} target="_blank" rel="noopener noreferrer">Otevřít ověřovaný zdroj</a>`:nothing}</section>`)}
          ${!evidence.length?html`<p class="growth-meta">Zatím není doložen zdroj ani vlastní měření.</p>`:nothing}
          ${changeStage('D','Otevřít záznam důkazů')}</article>
        <article><h4>Vlastní rozhodnutí</h4>
          <p class="audit-excerpt">${this.answer.decision || 'Závěr zatím není zapsaný.'}</p>
          ${this.answer.defense?html`<blockquote>${this.answer.defense}</blockquote>`:nothing}
          ${this.answer.uncertainty?html`<p><strong>Meze závěru</strong> · ${this.answer.uncertainty}</p>`:nothing}
          ${changeStage('E','Otevřít mou obhajobu')}</article>
      </div></section>`;
  }
  simulation() {
    if (this.gated) return nothing;
    const saved = this.xrRecords?.[this.key];
    const result = saved?.result || saved;
    return html`<section class="audit-simulation"><h4>Odborná simulace</h4>
      <ante-xr-workplace .config=${this.item.xr || this.configuration.xr} .activityKey=${(this.activityKey || this.configuration.id || '')+'/'+this.key} .readOnly=${this.viewOnly || Boolean(result)}
        .progress=${this.answer.xrProgress} .result=${result || this.answer.xrResult}
        @ante-xr-progress=${event=>{ if (!result) this.change({xrProgress:event.detail}); }}
        @ante-xr-result=${event=>{
          if (this.viewOnly || result) return;
          this.change({xrResult:event.detail});
          this.dispatchEvent(new CustomEvent('case-xr-save',{detail:{caseKey:this.key,result:event.detail},bubbles:true,composed:true}));
        }}></ante-xr-workplace>
      ${result ? html`<p class="growth-status">Výsledek simulace je uložený u této práce.</p>` : nothing}</section>`;
  }
  render() {
    const items = asArray(this.cases);
    if (!items.length) return html`<p class="growth-note">K této kartě zatím není přiřazena kazuistika.</p>`;
    const stage = this.stage, stages = this.stages, policy = auditPolicy(this.configuration);
    const canEnterModels=aiAllowedIn(this.configuration,'B');
    const readingCount=this.gated?0:publicSamples(this.item).length+asArray(this.frozen.models).length;
    const guide=auditCaseGuide({stages,active:stage,gated:this.gated,oral:this.configuration.format==='oral',
      index:this._index,total:items.length,canEnterModels,readingCount,answer:this.answer,initial:this.frozen.initial});
    const position = stages.findIndex(([id])=>id===stage);
    const last = position===stages.length-1;
    const ownsQuestions = stage==='E' || (!stages.some(([id])=>id==='E') && last);
    const panels = {A:()=>this.initial(),B:()=>canEnterModels ? this.models() : html`${this.sourcesForReading()}${this.comparison(readingCount)}`,
      C:()=>this.claimList(),D:()=>this.claimList(true),E:()=>this.conclusion(),F:()=>this.reflection()};
    return html`<section class="growth-workspace audit-workspace">
      <style>
        case-audit-workspace { display:block; min-width:0; }
        case-audit-workspace .audit-workspace { gap:1.1rem; padding:0; }
        case-audit-workspace .audit-case, case-audit-workspace .audit-step, case-audit-workspace .audit-sheet, case-audit-workspace .audit-evidence {
          display:grid; min-width:0; align-content:start; gap:1rem; padding:clamp(1rem, 2.4vw, 2rem);
          border:1px solid var(--gr-line); border-radius:1rem; background:var(--gr-paper);
        }
        case-audit-workspace .audit-sheet { margin:.3rem 0; }
        case-audit-workspace .audit-sheet legend, case-audit-workspace .audit-evidence h4 { padding:0 .45rem; color:var(--gr-accent); font-weight:750; }
        case-audit-workspace .audit-evidence { border-inline-start:.26rem solid var(--gr-accent); }
        case-audit-workspace .audit-field { display:grid; min-width:0; gap:.3rem; align-content:start; font-weight:650; }
        case-audit-workspace .audit-field :is(textarea,input,select) { width:100%; min-width:0; background:var(--gr-paper); color:var(--gr-ink);
          font:inherit; font-weight:400; line-height:1.55; padding:.75rem; border:1px solid var(--gr-field); border-radius:.6rem; }
        case-audit-workspace .audit-field textarea { min-height:5.5rem; resize:vertical; }
        case-audit-workspace .audit-field textarea[rows="7"] { min-height:12rem; }
        case-audit-workspace .audit-pair { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,17rem),1fr)); gap:1rem; }
        case-audit-workspace .audit-steps, case-audit-workspace .audit-actions { display:flex; flex-wrap:wrap; gap:.45rem; align-items:center; }
        case-audit-workspace .audit-actions > * { max-width:100%; }
        case-audit-workspace [aria-current="step"] { border-color:var(--gr-accent); background:var(--gr-tint); }
        case-audit-workspace .audit-sheet > button, case-audit-workspace .audit-step > button, case-audit-workspace .audit-evidence > button { justify-self:start; }
        case-audit-workspace :is(details,figure,blockquote) { min-width:0; }
        case-audit-workspace blockquote, case-audit-workspace .audit-excerpt { white-space:pre-wrap; overflow-wrap:anywhere; }
        case-audit-workspace blockquote { margin:.5rem 0; padding:.7rem 1rem; border-inline-start:.2rem solid var(--gr-accent); background:var(--gr-tint); }
        case-audit-workspace .audit-models, case-audit-workspace .audit-question-list { display:grid; gap:1rem; }
        case-audit-workspace .audit-original summary, case-audit-workspace .audit-case summary, case-audit-workspace .audit-reading summary { cursor:pointer; font-weight:650; }
        case-audit-workspace figure { margin:0; }
        case-audit-workspace figure img { max-height:27rem; width:auto; max-width:100%; object-fit:contain; border-radius:.65rem; }
        case-audit-workspace a { color:var(--gr-accent); text-decoration:underline; }
        case-audit-workspace li { margin-inline-start:1.2rem; }
        case-audit-workspace :is(select,button,summary,input,textarea):focus-visible { outline:3px solid var(--gr-ring); outline-offset:2px; }
        case-audit-workspace .audit-step-heading:focus { outline:none; }
        case-audit-workspace .audit-case,case-audit-workspace .audit-step,case-audit-workspace .audit-sheet,case-audit-workspace .audit-evidence{border-radius:.3rem}
        case-audit-workspace .audit-comparison{min-width:0;border:1px solid var(--gr-line);border-top:4px solid var(--gr-accent);background:var(--gr-paper)}
        case-audit-workspace .audit-comparison>header{padding:.75rem 1.2rem;background:var(--gr-tint);border-bottom:1px solid var(--gr-line)}
        case-audit-workspace .audit-comparison>header h3{margin:0;font-size:1.04rem;letter-spacing:-.01em}
        case-audit-workspace .audit-spread{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}
        case-audit-workspace .audit-spread>article{min-width:0;padding:clamp(.9rem,2vw,1.5rem);overflow-wrap:anywhere;border-bottom:1px solid var(--gr-line)}
        case-audit-workspace .audit-spread>article:nth-child(odd){border-right:1px solid var(--gr-line)}
        case-audit-workspace .audit-spread>article:nth-last-child(-n+2){border-bottom:0}
        case-audit-workspace .audit-spread h4{margin:0 0 .65rem;font-size:1.14rem}
        case-audit-workspace .audit-spread ol{list-style:decimal;margin:.8rem 0 0;padding-left:.3rem}
        case-audit-workspace .audit-citation{color:var(--gr-accent);font-weight:650;font-size:.875rem}
        case-audit-workspace .audit-citation-row+.audit-citation-row{padding-top:.6rem;border-top:1px solid var(--gr-line)}
        case-audit-workspace .audit-jump{margin-top:.7rem;min-height:2.6rem;color:var(--gr-accent);font-weight:650;text-align:start;text-decoration:underline;text-underline-offset:.2rem}
        @media(max-width:620px){case-audit-workspace .audit-spread{grid-template-columns:1fr}case-audit-workspace .audit-spread>article:nth-child(n){border-right:0;border-bottom:1px solid var(--gr-line)}case-audit-workspace .audit-spread>article:last-child{border-bottom:0}}
      </style>
      ${items.length>1 ? html`<label class="audit-field"><span>Vyberte případ na kartě</span><select @change=${e=>this.openCase(Number(e.target.value))}>${items.map((item,i)=>html`<option value=${i} ?selected=${i===this._index}>${i+1}. ${item.title || 'Kazuistika'}</option>`)}</select></label>` : nothing}
      ${this.comparisonSheet()}
      ${this.material()}
      <nav class="audit-steps" aria-label="Etapy auditu">${stages.map(([id,label])=>
        html`<button type="button" class="growth-secondary" aria-current=${id===stage?'step':nothing}
          ?disabled=${this.gated && id!=='A'} @click=${()=>this.go(id)}>${id} · ${label}</button>`)}</nav>
      <section class="audit-step">
        <p class="growth-meta">${auditPolicyOptions.find(([id])=>id===policy)?.[1]}</p>
        ${this.readOnly ? html`<h3 class="audit-step-heading" tabindex="-1">${stages[position][1]}</h3><p>Odpovědi v odevzdané práci</p>`
          : html`<div class="audit-step-heading" tabindex="-1"><ante-module-guide .guide=${guide} .step=${stage} audience="student" compact></ante-module-guide></div>`}
        ${panels[stage]()}
        ${ownsQuestions && (this.item.xr || this.configuration.xr) ? this.simulation() : nothing}
        ${stage!=='B' && aiAllowedIn(this.configuration,stage) && !this.gated ? this.models() : nothing}
        ${ownsQuestions ? this.questions() : nothing}
        ${this._message ? html`<p class="growth-error" role="alert">${this._message}</p>` : nothing}
        <div class="audit-actions">${position>0 ? html`<button type="button" class="growth-secondary" @click=${()=>this.go(stages[position-1][0])}>Předchozí etapa</button>` : nothing}
          ${!last && !this.gated ? html`<button type="button" class="growth-primary" @click=${()=>this.go(stages[position+1][0])}>Pokračovat · ${stages[position+1][1]}</button>` : nothing}
          ${last && !this.gated && this._index+1<items.length ? html`<button type="button" class="growth-primary" @click=${()=>this.openCase(this._index+1,true)}>Pokračovat na další případ</button>` : nothing}
          ${last && !this.readOnly && this._index+1===items.length ? this.button('Zkontrolovat úplnost karty',()=>this.showCheck()) : nothing}</div>
      </section>
      ${this.handoffCheck()}
    </section>`;
  }
}

customElements.define('case-audit-workspace', CaseAuditWorkspace);
