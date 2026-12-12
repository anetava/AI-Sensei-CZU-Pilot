import {LitElement,html,css,nothing} from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import {workplaceTemplates,normalizeWorkplaceConfig,hotspotIds,fmt,pointText,layoutItems,evaluateLayout,describeLayout} from './scene.mjs';
import {roomMesh,paintRoom} from './renderer.mjs';
import {supportedImmersiveModes,openImmersive} from './immersive.mjs';

const theme=css`
  :host{display:block;min-width:0;font:inherit;color:var(--xr-ink,#29203c);container-type:inline-size}
  :host-context([data-theme=dark]){--xr-ink:#f3eefb;--xr-paper:#251e31;--xr-row:#312a40;--xr-note:#e0d1ef;--xr-border:#786b8f;--xr-accent:#d9bdff;--xr-fill:#5e378c}
  *{box-sizing:border-box}
  section,fieldset,figure,p,h2,h3,h4,ol,ul,dl,dd{margin:0}
  .space{display:grid;gap:1.15rem;min-width:0;padding:clamp(.9rem,2.4vw,2rem);background:var(--xr-paper,#fff);border:1px solid var(--xr-border,#d9d3e2);border-radius:1rem}
  h3{line-height:1.15;font-size:clamp(1.35rem,3vw,2rem);letter-spacing:-.025em}
  h4{font-size:1.08rem;line-height:1.35}
  p,li,dd,label,summary{line-height:1.5;overflow-wrap:anywhere}
  .note{font-size:.94rem;color:var(--xr-note,#53495e)}
  header,.column,.stack,.plan,form{display:grid;align-content:start;gap:.72rem;min-width:0}
  .workflow{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(0,1fr);align-items:start;gap:clamp(.8rem,2vw,1.7rem)}
  figure{border:1px solid var(--xr-border,#d8d0e1);border-radius:.85rem;overflow:hidden}
  canvas{display:block;width:100%;aspect-ratio:1.65;height:auto;background:#f8f6fa;touch-action:manipulation}
  figcaption{padding:.75rem 1rem}
  .controls{display:flex;align-items:center;gap:.5rem;flex-wrap:wrap}
  button,input,select,textarea{font:inherit;color:inherit}
  button,select,input,textarea{border:1px solid var(--xr-border,#a29aa9);background:var(--xr-paper,#fff);border-radius:.55rem}
  button{font-weight:680;cursor:pointer;padding:.61rem .85rem;line-height:1.22}
  button:hover,button[aria-pressed=true]{border-color:var(--xr-accent,#62319c);background:var(--xr-row,#f2edf8)}
  button.primary{background:var(--xr-fill,#59318c);color:#fff;border-color:transparent}
  button:disabled{opacity:.55;cursor:default}
  :is(button,input,select,textarea,summary):focus-visible{outline:3px solid var(--xr-accent,#593397);outline-offset:3px}
  label{display:grid;gap:.29rem;font-weight:650;align-content:start;min-width:0}
  select,input,textarea{display:block;width:100%;min-width:0;max-width:100%;font-weight:400;padding:.65rem .72rem}
  textarea{min-height:8rem;resize:vertical;line-height:1.5}
  .ack{padding:.75rem 1rem;border-inline-start:4px solid var(--xr-accent,#69409a);background:var(--xr-row,#f5f1fa);border-radius:0 .5rem .5rem 0}
  .ack p+p,.ack ul{margin-top:.4rem}
  .fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.8rem}
  summary{cursor:pointer;font-weight:680}
  details[open]>summary{margin-bottom:.55rem}
  ul,ol{padding-inline-start:1.2rem}
  .legend{display:flex;gap:.6rem 1.2rem;flex-wrap:wrap}
  .legend span{display:inline-flex;gap:.35rem;align-items:center}
  i.line{width:1.6rem;border-block-start:3px solid #6740a2}.line.dashed{border-color:#00675c;border-block-start-style:dashed}
  :host-context([data-theme=dark]) i.line{border-color:#c49be8}:host-context([data-theme=dark]) i.dashed{border-color:#7ed9c0}
  .saved dd{white-space:pre-wrap;margin:0 0 .65rem}.saved dt{font-weight:690}
  @container(max-width:670px){.workflow,.fields{grid-template-columns:minmax(0,1fr)}.space{padding:.9rem}.camera button{padding:.55rem .65rem}}
  @media(max-width:600px){.workflow,.fields{grid-template-columns:minmax(0,1fr)}}
`;
const validPoint = value => Number.isInteger(value) && value>=0 && value<3;
const count = value => Number.isSafeInteger(value) && value>=0 && value<=10000 ? value : 0;
const textValue = (value,max) => typeof value==='string'?value.slice(0,max):'';
const events = (name,detail) => new CustomEvent(name,{detail,bubbles:true,composed:true});
const same = (left,right) => JSON.stringify(left)===JSON.stringify(right);
const statusTitle={identify:'Najděte pracovní místo',arrange:'Uvolněte obě trasy',transfer:'Vyřešte změnu provozu',reflect:'Vysvětlete výsledek'};

export class AnteXrWorkplace extends LitElement {
  static styles=theme;
  static properties={config:{attribute:false},activityKey:{attribute:false},readOnly:{type:Boolean,attribute:'readonly'},preview:{type:Boolean},progress:{attribute:false},
    result:{attribute:false},_phase:{state:true},_feedback:{state:true},_checks:{state:true},_camera:{state:true},
    _modes:{state:true},_activeMode:{state:true},_mediaNotice:{state:true},_saveMessage:{state:true}};
  constructor() {
    super();
    this._camera={angle:150,zoom:100,top:false};
    this._modes=[];this._activeMode='';this._mediaNotice='';
    this._epoch=0;this._mount=0;this._initialize(normalizeWorkplaceConfig());
  }
  get template(){return workplaceTemplates[this._config.environment];}
  _initialize(config){
    this._config=config;this._first=config.first;this._second=config.second;
    this._phase='identify';this._chosen='';this._base=null;this._attempts=[0,0];this._mistakes=0;
    this._feedback='';this._checks=[];this._saveMessage='';this._reflection='';this._next='';
    this._lastSent=null;this._rebuild();
  }
  _rebuild(){
    const t=this.template;
    this._items=layoutItems(t,this._first,this._second);
    this._routes=['transfer','reflect'].includes(this._phase)?t.transfer:t.routes;
    this._mesh=roomMesh(this._items,this._routes);
  }
  connectedCallback(){
    super.connectedCallback();
    const mount=++this._mount;
    supportedImmersiveModes().then(m=>{if(this._mount===mount && this.isConnected)this._modes=m;});
    this.updateComplete.then(()=>{
      if(!this.isConnected || this._mount!==mount)return;
      const canvas=this.renderRoot.querySelector('canvas');
      if(canvas && typeof ResizeObserver!=='undefined'){
        this._observer=new ResizeObserver(()=>this._paint());this._observer.observe(canvas);
      }
    });
  }
  disconnectedCallback(){
    this._epoch++;this._mount++;this._observer?.disconnect();this._observer=null;
    this._immersive?.close();this._immersive=null;this._activeMode='';super.disconnectedCallback();
  }
  willUpdate(changed){
    if(changed.has('config') || changed.has('activityKey') || (changed.has('progress') && changed.get('progress') && !this.progress)){
      const config=normalizeWorkplaceConfig(this.config);
      if(!same(config,this._config) || changed.has('activityKey') || (changed.has('progress') && changed.get('progress') && !this.progress)){
        this._epoch++;this._immersive?.close();this._activeMode='';this._initialize(config);
      }
    }
    if((changed.has('progress') || changed.has('config') || changed.has('activityKey')) && this.progress && !same(this.progress,this._lastSent))this._restore(this.progress);
  }
  updated(){this._paint();}
  _paint(){
    const canvas=this.renderRoot.querySelector('canvas');
    if(canvas)this._pick=paintRoom(canvas,this._items,this._routes,this._camera,
      {labels:true,highlight:this._chosen,mesh:this._mesh});
  }
  _progress(){
    return {environment:this._config.environment,hotspot:this._config.hotspot,initial:[this._config.first,this._config.second],
      first:this._first,second:this._second,identified:this._phase!=='identify',
      base:this._base?[...this._base]:null,transferChecked:this._phase==='reflect',
      attempts:[...this._attempts],mistakes:this._mistakes,reflection:this._reflection,nextStep:this._next};
  }
  _restore(s){
    if(s.environment!==this._config.environment || s.hotspot!==this._config.hotspot
        || !same(s.initial,[this._config.first,this._config.second]) || !validPoint(s.first) || !validPoint(s.second))return;
    this._first=s.first;this._second=s.second;
    const validBase=Array.isArray(s.base) && s.base.length===2 && s.base.every(validPoint)
      && evaluateLayout(layoutItems(this.template,...s.base),this.template.routes).every(r=>r.clear);
    this._base=s.identified && validBase?[...s.base]:null;
    const validTransfer=this._base && s.transferChecked && evaluateLayout(layoutItems(this.template,s.first,s.second),this.template.transfer).every(r=>r.clear);
    this._phase=validTransfer?'reflect':this._base?'transfer':s.identified?'arrange':'identify';
    this._attempts=[count(s.attempts?.[0]),count(s.attempts?.[1])];this._mistakes=count(s.mistakes);
    this._reflection=textValue(s.reflection,1200);this._next=textValue(s.nextStep,650);
    this._checks=[];this._feedback='';this._chosen=this._phase==='identify'?'':this._config.hotspot;
    this._rebuild();
  }
  _remember(){
    const state=this._progress();this._lastSent=state;this._saveMessage='';
    if(!this.preview && !this.readOnly)this.dispatchEvent(events('ante-xr-progress',state));
    this.requestUpdate();
  }
  _selectObject(id){
    if(this.readOnly || !hotspotIds.includes(id))return;
    const i=hotspotIds.indexOf(id),part=this.template.objects[i];
    this._chosen=id;
    if(this._phase==='identify'){
      if(this._config.hotspot===id){
        this._phase='arrange';this._feedback=[part.explanation,this._config.hotspotNote].filter(Boolean).join(' ');
        this._rebuild();
      }else{
        this._mistakes++;
        this._feedback=part.name+' má v modelu jinou úlohu. '+(this._mistakes>1?'Otevřete textový půdorys a porovnejte, který předmět odpovídá popisu.':part.explanation);
      }
      this._remember();return;
    }
    if(i<2 && ['arrange','transfer'].includes(this._phase)){
      this._position(i,(this._index(i)+1)%part.places.length);
    }else{
      this._feedback=part.explanation;this.requestUpdate();
    }
  }
  _index(i){return i?this._second:this._first;}
  _position(i,p){
    if(this.readOnly || this._phase==='identify' || !validPoint(p) || (i!==0 && i!==1))return;
    if(i===0)this._first=p;else this._second=p;
    if(this._phase==='reflect')this._phase='transfer';
    this._checks=[];this._feedback='Poloha se změnila. Ověřte obě trasy.';this._rebuild();this._remember();
  }
  _verify(){
    if(this.readOnly)return;
    if(this._phase==='identify'){this._feedback='Vyberte některý ze tří označených předmětů.';return;}
    if(this._phase==='reflect'){this._feedback='Obě uspořádání jste ověřili. Vraťte se k reflexi.';return;}
    const second=this._phase==='transfer';
    this._attempts[second?1:0]++;
    this._checks=evaluateLayout(this._items,this._routes);
    if(this._checks.every(r=>r.clear)){
      if(second){this._phase='reflect';this._feedback='I při změně provozu jsou obě trasy průchodné.';}
      else {this._base=[this._first,this._second];this._phase='transfer';this._checks=[];
        this._feedback='První uspořádání vyhovělo oběma trasám. Nyní zkuste změněnou situaci.';this._rebuild();}
    }else {
      this._feedback='Jedna z podmínek zatím není splněna. '+(this._attempts[second?1:0]>1?
        'V půdorysu sledujte odbočení a porovnejte rozměr předmětu s volným místem.':'Najděte úsek, kde je odstup od osy příliš malý nebo se překrývá nábytek.');
    }
    this._remember();
  }
  _instruction(){
    const t=this.template;
    if(this._phase==='identify')return t.objects[hotspotIds.indexOf(this._config.hotspot)].prompt;
    if(this._phase==='arrange')return t.goal;
    if(this._phase==='transfer')return t.change;
    return 'Vysvětlete změnu a určete, co budete potřebovat ověřit na skutečném pracovišti.';
  }
  _updateText(field,event){
    this[field]=event.target.value;this._remember();
  }
  _save(event){
    event.preventDefault();
    if(this.readOnly || this.preview || this._phase!=='reflect')return;
    for(const name of ['reflection','next']){
      const el=this.renderRoot.querySelector('[name="'+name+'"]');
      if(!el.value.trim()){el.value='';el.reportValidity();return;}
    }
    const checks=evaluateLayout(this._items,this.template.transfer);
    if(!this._base || !checks.every(r=>r.clear))return;
    const values={scene:this._config.environment,
      configuration:'Simulovaný výkon. Původní zadání: '+describeLayout(this.template,...this._base)+'. Po změně: '+describeLayout(this.template,this._first,this._second)+'.',
      checks:'Určený bod: '+this.template.objects[hotspotIds.indexOf(this._config.hotspot)].name+'. Kontroly prvního a změněného uspořádání: '+this._attempts.join(' / ')+'. '+checks.map(c=>c.text).join(' '),
      reflection:this._reflection.trim(),nextStep:this._next.trim()};
    this.dispatchEvent(events('ante-xr-result',values));
    this._saveMessage='Výsledek simulace byl připojen k rozpracovanému řešení.';
  }
  _view(change) {
    const c=this._camera;
    this._camera={angle:(c.angle+(change==='left'?-30:change==='right'?30:0)+360)%360,
      zoom:Math.max(70,Math.min(130,c.zoom+(change==='in'?15:change==='out'?-15:0))),
      top:change==='top'?!c.top:c.top};
  }
  async _start(mode){
    if(this._activeMode || this.readOnly)return;
    this._activeMode=mode;this._mediaNotice='';
    const epoch=this._epoch;
    try{
      const view=await openImmersive(mode,{
        state:()=>({title:this.template.title+' · '+statusTitle[this._phase],instruction:this._instruction(),items:this._items,mesh:this._mesh,
          feedback:this._checks.find(check=>!check.clear)?.text || this._feedback || 'Zaměřte předmět a potvrďte výběr ovladačem nebo dotykem. Výběr pohyblivého předmětu při uspořádání změní jeho polohu.',
          action:this._phase==='identify'?'Pokyny k výběru':'Ověřit obě trasy'}),
        select:id=>this._selectObject(id),verify:()=>this._verify(),isCurrent:()=>this.isConnected && this._epoch===epoch && !this.readOnly,
        onEnd:()=>{if(this._epoch===epoch){this._immersive=null;this._activeMode='';}}
      });
      if(!this.isConnected || this._epoch!==epoch || this.readOnly)view.close();else this._immersive=view;
    }catch(error){
      if(this._epoch===epoch){
        this._activeMode='';this._mediaNotice=error?.name==='NotAllowedError'?'Spuštění XR nebylo povoleno. V nácviku můžete pokračovat na obrazovce.':'XR se na tomto zařízení nepodařilo spustit. V nácviku můžete pokračovat na obrazovce.';
      }
    }
  }
  _cameraControls(){return html`<div class="controls camera" role="group" aria-label="Pohled na pracoviště">
    <button type="button" aria-label="Otočit model doleva" @click=${()=>this._view('left')}>↶</button>
    <button type="button" aria-label="Otočit model doprava" @click=${()=>this._view('right')}>↷</button>
    <button type="button" aria-label="Oddálit model" ?disabled=${this._camera.zoom<=70} @click=${()=>this._view('out')}>−</button>
    <button type="button" aria-label="Přiblížit model" ?disabled=${this._camera.zoom>=130} @click=${()=>this._view('in')}>+</button>
    <button type="button" aria-pressed=${String(this._camera.top)} @click=${()=>this._view('top')}>Půdorys 2D</button>
    ${this.readOnly?nothing:this._modes.map(mode=>html`<button type="button" ?disabled=${Boolean(this._activeMode)} @click=${()=>this._start(mode)}>${mode==='immersive-vr'?'Otevřít ve VR':'Otevřít v AR'}</button>`)}
  </div>`;}
  _positionFields(){
    return this.template.objects.slice(0,2).map((obj,i)=>html`<label>${'Poloha · '+obj.name}
      <select aria-label=${'Poloha · '+obj.name} ?disabled=${this.readOnly} @change=${e=>this._position(i,Number(e.target.value))}>
        ${obj.places.map((p,j)=>html`<option value=${j} ?selected=${this._index(i)===j}>${p.name}</option>`)}</select></label>`);
  }
  _map(){return html`<details class="plan"><summary>Textový půdorys a trasy</summary>
      <p class="note">Půdorys tvoří 8 × 6 modelových políček. Souřadnice udávají (x / y) od horního levého rohu při nulovém otočení.</p>
      <ul>${this._routes.map(r=>html`<li><strong>${r.name}</strong> · ${r.points.map(pointText).join(' → ')}. Odstup od osy musí být větší než ${fmt(r.radius)} políčka.</li>`)}
      ${this._items.map((it,i)=>html`<li>${i+1}. ${it.name} · střed ${pointText([it.x,it.y])}, půdorys ${fmt(it.width)} × ${fmt(it.depth)} políčka.</li>`)}</ul></details>`;}
  _saved(){const s=this.result;return s && s.scene===this._config.environment?html`<dl class="saved">
    ${[['Uspořádání',s.configuration],['Ověření v modelu',s.checks],['Vaše reflexe',s.reflection],['Další krok',s.nextStep]].map(([k,v])=>html`<dt>${k}</dt><dd>${v}</dd>`)}</dl>`:nothing;}
  render(){
    const t=this.template,editing=!this.readOnly;
    return html`<section class="space" aria-labelledby="xr-title"><header>
      <h3 id="xr-title">${t.title} · prostorový nácvik</h3>
      <p>${this._config.brief || t.goal}</p></header>
      <div class="workflow"><div class="column"><figure><canvas role="img" aria-label=${'Model pracoviště '+t.title+'. Čísla předmětů odpovídají výběru a textovému půdorysu.'}
        @click=${e=>{const box=e.target.getBoundingClientRect(),id=this._pick?.(e.clientX-box.left,e.clientY-box.top);if(id)this._selectObject(id);}}></canvas>
      <figcaption class="stack"><div class="legend">${this._routes.map(r=>html`<span><i class=${r.dashed?'line dashed':'line'} aria-hidden="true"></i>${r.name}</span>`)}</div>
        ${this._cameraControls()}<span class="note" role="status">${this._camera.top?'Půdorys':'Prostorový pohled'} · ${this._camera.angle}° · ${this._camera.zoom} %</span>
      </figcaption></figure>${this._map()}${this._mediaNotice?html`<p role="status" class="note">${this._mediaNotice}</p>`:nothing}</div>
      <section class="column"><h4>${editing?statusTitle[this._phase]:'Záznam prostorového nácviku'}</h4>
        ${editing?html`<p class="objective">${this._instruction()}</p>
          ${this._phase==='identify'?html`<div class="controls" role="group" aria-label="Označené předměty">
            ${t.objects.map((obj,i)=>html`<button type="button" @click=${()=>this._selectObject(hotspotIds[i])}>${i+1}. ${obj.name}</button>`)}</div>`
          :html`<p class="note">Okraj nábytku musí být od osy plné trasy dál než 0,35 políčka a od osy přerušované trasy dál než 0,40 políčka. Půdorysy nábytku se nesmějí překrývat. Tyto rozměry platí pro tuto simulaci.</p>
            ${this._positionFields()}${this._phase!=='reflect'?html`<button class="primary" type="button" @click=${()=>this._verify()}>Ověřit obě trasy</button>`:nothing}`}
          <div role="status" aria-live="polite">${this._feedback?html`<div class="ack"><p>${this._feedback}</p>
            ${this._checks.length?html`<ul>${this._checks.map(row=>html`<li>${row.text}</li>`)}</ul>`:nothing}</div>`:nothing}</div>`:
          html`${this._saved() || nothing}${!this.result?html`<p class="note">K této kazuistice zatím není připojen výsledek simulace.</p>`:nothing}`}
      </section></div>
      ${editing && this._phase==='reflect'?html`<form @submit=${e=>this._save(e)}>
        <div class="fields"><label>Co se v nové situaci změnilo a čím zdůvodníte svou volbu?
          <textarea name="reflection" maxlength="1200" required .value=${this._reflection} @input=${e=>this._updateText('_reflection',e)}></textarea></label>
        <label>Co ověříte při přenosu na skutečné pracoviště?
          <textarea name="next" maxlength="650" required .value=${this._next} @input=${e=>this._updateText('_next',e)}></textarea></label></div>
        ${this.preview?html`<p class="note">Autorský náhled. Výsledek se zde neodevzdává.</p>`:
          html`<div class="controls"><button type="submit" class="primary">Připojit výsledek simulace k řešení</button></div>`}
        ${this._saveMessage?html`<p role="status">${this._saveMessage}</p>`:nothing}
      </form>`:nothing}
    </section>`;
  }
}
customElements.define('ante-xr-workplace',AnteXrWorkplace);

class AnteXrAuthor extends LitElement {
  static styles=theme;
  static properties={config:{attribute:false},disabled:{type:Boolean},_open:{state:true}};
  constructor(){super();this._open=false;}
  _set(key,value) {
    if(this.disabled)return;
    this.config=normalizeWorkplaceConfig({...normalizeWorkplaceConfig(this.config),[key]:value});
    this.dispatchEvent(events('ante-xr-config',this.config));
  }
  render(){
    const c=normalizeWorkplaceConfig(this.config),t=workplaceTemplates[c.environment];
    return html`<div class="stack"><div class="fields">
      <label>Modelové pracoviště<select ?disabled=${this.disabled} @change=${e=>this._set('environment',e.target.value)}>
        ${Object.entries(workplaceTemplates).map(([k,v])=>html`<option value=${k} ?selected=${k===c.environment}>${v.title}</option>`)}</select></label>
      <label>Interaktivní bod k určení<select ?disabled=${this.disabled} @change=${e=>this._set('hotspot',e.target.value)}>
        ${t.objects.map((o,i)=>html`<option value=${hotspotIds[i]} ?selected=${hotspotIds[i]===c.hotspot}>${o.name}</option>`)}</select></label>
      ${t.objects.slice(0,2).map((o,i)=>html`<label>${'Výchozí poloha · '+o.name}
        <select ?disabled=${this.disabled} @change=${e=>this._set(hotspotIds[i],Number(e.target.value))}>
        ${o.places.map((p,k)=>html`<option value=${k} ?selected=${k===c[hotspotIds[i]]}>${p.name}</option>`)}</select></label>`)}
      <label>Vlastní pokyn k tomuto pracovišti<textarea ?disabled=${this.disabled} maxlength="600" .value=${c.brief} placeholder=${t.goal}
        @change=${e=>this._set('brief',e.target.value)}></textarea></label>
      <label>Vysvětlení po nalezení bodu<textarea ?disabled=${this.disabled} maxlength="600" .value=${c.hotspotNote}
        @change=${e=>this._set('hotspotNote',e.target.value)}></textarea></label>
    </div><div class="controls"><button type="button" @click=${()=>{this._open=!this._open;}} aria-expanded=${String(this._open)}>
      ${this._open?'Zavřít náhled pracoviště':'Vyzkoušet upravené pracoviště'}</button></div>
    ${this._open?html`<ante-xr-workplace .config=${c} .preview=${true}></ante-xr-workplace>`:nothing}</div>`;
  }
}
customElements.define('ante-xr-author',AnteXrAuthor);
