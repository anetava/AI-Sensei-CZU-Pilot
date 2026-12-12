import {LitElement,html,css,nothing} from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import {doc,onSnapshot,runTransaction} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import {auth,db} from '../firebase-init.js';
import {MAX_BLOCKS,activityKinds,blockKinds,designFields,label,newBlock,publicBlocks,mediaUrl,scaledValue} from '../shared/teaching-composition.mjs';
import {parseTeachingObj} from '../shared/teaching-geometry.mjs';
import {lessonPreviewBlocks} from '../shared/teaching-lesson-preview.mjs';
import {renderLessonMarkdown} from '../utils/lesson-markdown.mjs';
import './teaching-object.js';

const baseStyles=css`
  :host{display:block;--paper:#fffdf9;--ink:#252528;--muted:#665f61;--line:#cfc7c4;--accent:#83334d;--tint:#f5eeeb;color:var(--ink);font:inherit;line-height:1.55;min-width:0}
  :host-context([data-theme=dark]){--paper:#242324;--ink:#f6eeeb;--muted:#c9bbbd;--line:#575053;--accent:#efabc2;--tint:#342c30;--object-stage:#dad0c9;color-scheme:dark}
  *{box-sizing:border-box}h2,h3,p{margin:0}h2{font-size:clamp(1.45rem,2.1vw,2.1rem);letter-spacing:-.04em;line-height:1.2}h3{font-size:1.15rem;line-height:1.3}
  button,input,select,textarea{font:inherit}button{cursor:pointer}button:disabled{opacity:.5;cursor:default}
  button,.pill{min-height:42px;border:1px solid var(--line);border-radius:4px;padding:.45rem .8rem;background:var(--paper);color:var(--ink);font-weight:550}
  button:hover:not(:disabled){border-color:var(--accent)}button[aria-pressed=true]{border-color:var(--accent);color:var(--accent);background:var(--tint)}
  .primary{background:var(--accent);color:var(--paper);border-color:var(--accent)}.link{border:0;background:transparent;color:var(--accent);padding-inline:.4rem}
  label{display:grid;gap:.32rem;font-size:.95rem;font-weight:600;min-width:0}input,select,textarea{min-width:0;width:100%;border:1px solid var(--line);background:var(--paper);color:var(--ink);border-radius:4px;padding:.7rem;font-weight:400}
  textarea{min-height:6rem;resize:vertical}.row{display:flex;align-items:center;gap:.65rem;flex-wrap:wrap}.spread{justify-content:space-between}
  .stack{display:grid;gap:1rem;min-width:0}.muted{color:var(--muted);font-size:.92rem}.meta{color:var(--accent);font-weight:650;font-size:.83rem}
  :focus-visible{outline:3px solid var(--accent);outline-offset:3px}.message{color:var(--accent);font-weight:550}
  .surface{border-block:1px solid var(--line);padding:clamp(1rem,2.3vw,2rem) 0}
  .flow{display:grid;grid-template-columns:minmax(12rem,.65fr) minmax(0,1.8fr);gap:clamp(1rem,2.5vw,2.2rem);align-items:start}
  .list{padding:0;margin:0;list-style:none;border-top:1px solid var(--line)}.list li{border-bottom:1px solid var(--line)}.list button{display:block;text-align:left;width:100%;border:0;border-left:3px solid transparent;border-radius:0;background:transparent;padding:.65rem}
  .list button[aria-current=step]{background:var(--tint);border-left-color:var(--accent)}
  .pair{display:grid;gap:.8rem;grid-template-columns:repeat(2,minmax(0,1fr))}details>summary{cursor:pointer;font-weight:600}details[open]>summary{margin-bottom:1rem}
  img,video,audio{max-width:100%;display:block}img,video{max-height:28rem;object-fit:contain;background:var(--tint)}
  .copy{white-space:pre-line;overflow-wrap:anywhere}.stage{padding:clamp(1rem,3vw,2rem);background:var(--paper);border:1px solid var(--line);border-radius:5px}
  .micro{display:grid;gap:.75rem;max-width:38rem;margin-inline:auto;max-height:min(65vh,43rem);overflow-y:auto;scroll-snap-type:y proximity;padding:.2rem .4rem}
  .micro article{display:grid;gap:1rem;scroll-snap-align:start;min-height:15rem;align-content:space-between}
  .divider{padding-top:.8rem;border-top:1px solid var(--line)}.narrow{max-width:46rem}
  @media(max-width:720px){.flow,.pair{grid-template-columns:1fr}.stage{padding:.85rem}.list{max-height:14rem;overflow:auto}.surface{padding:.9rem 0}.micro{max-height:74svh}}
`;

class TeachingBase extends LitElement {
  static styles=baseStyles;
  constructor(){super();this.locale='cs';}
  w(cs,en){return String(this.locale).startsWith('en')?en:cs;}
  name(b){return b.title?.trim()||label(blockKinds[b.type],this.locale);}
}

class TeachingSequence extends TeachingBase {
  static properties={design:{attribute:false},rehearsal:{attribute:false},locale:{},learner:{type:Boolean},activityId:{},active:{state:true},answers:{state:true},local:{state:true},notice:{state:true},saving:{state:true}};
  constructor(){super();this.answers={};this.local={};this.active='';this.notice='';}
  get blocks(){return [...publicBlocks(this.design),...(!this.learner&&this.rehearsal?lessonPreviewBlocks(this.rehearsal,this.locale):[])];}
  willUpdate(changed){
    if(changed.has('activityId')||changed.has('learner'))this.connectWork();
    if(changed.has('design')&&!this.blocks.some(b=>b.id===this.active))this.active=this.blocks[0]?.id||'';
  }
  disconnectedCallback(){this.stop?.();super.disconnectedCallback();}
  connectedCallback(){super.connectedCallback();if(this.hasUpdated)this.connectWork();}
  connectWork(){
    this.stop?.();this.stop=null;this.answers={};this.local={};this.notice='';this.saving=null;
    const uid=auth.currentUser?.uid,id=this.activityId;
    this.scope={uid,id};
    if(!this.isConnected||!this.learner||!uid||!id)return;
    const context=this.scope;
    this.stop=onSnapshot(doc(db,'students',uid,'progress',id),snap=>{
      if(this.scope===context && uid===auth.currentUser?.uid)this.answers=snap.data()?.compositionResponses||{};
    },()=>{if(this.scope===context)this.notice=this.w('Uložené odpovědi se nepodařilo načíst.','Could not read saved responses.');});
  }
  answer(b){return {...(this.answers[b.id]||{}),...(this.local[b.id]||{})};}
  change(b,data){this.notice='';this.local={...this.local,[b.id]:{...this.local[b.id],...data}};}
  async record(b,extra={}){
    if(this.saving)return;
    const a=this.answer(b),response={text:String(a.text||'').slice(0,3200),choice:Number.isInteger(a.choice)?a.choice:-1,confidence:extra.confidence||a.confidence||'',number:String(a.number||'').slice(0,48)};
    const scope=this.scope;
    if(this.learner){
      if(!scope?.uid || !scope.id || scope.uid!==auth.currentUser?.uid){this.notice=this.w('Pro uložení se přihlaste znovu.','Sign in again to save.');return;}
      this.saving=b.id;
      try{
        const ref=doc(db,'students',scope.uid,'progress',scope.id);
        await runTransaction(db,async tx=>{
          const docSnap=await tx.get(ref);
          tx.set(ref,{compositionResponses:{...(docSnap.data()?.compositionResponses||{}),[b.id]:response}},{merge:true});
        });
      }catch{if(this.scope===scope)this.notice=this.w('Odpověď se nepodařilo uložit. Můžete to zopakovat.','Could not save your response. Please retry.');return;}
      finally{if(this.scope===scope)this.saving=null;}
    }
    if(this.scope!==scope)return;
    this.answers={...this.answers,[b.id]:response};
    this.local={...this.local,[b.id]:{...this.local[b.id],...extra}};
    this.notice=this.learner?this.w('Uloženo do vašeho průchodu.','Saved to your own progress.'):this.w('Odpověď v tomto náhledu.','Response in this preview.');
  }
  response(b){
    const val=this.answer(b);
    return html`<label>${this.w('Vaše odpověď','Your response')}<textarea maxlength="3200" .value=${val.text||''} @input=${e=>this.change(b,{text:e.target.value})}></textarea></label>
      <div><button type="button" class="primary" ?disabled=${!!this.saving||!val.text?.trim()} @click=${()=>this.record(b)}>${this.learner?this.w('Uložit odpověď','Save response'):this.w('Vyzkoušet odpověď','Try response')}</button></div>`;
  }
  single(b){
    const a=this.answer(b),url=mediaUrl(b.url,location.origin);
    const media=['video','audio','image'].includes(b.type);
    const slides=Array.isArray(b.slides)?b.slides:[],index=Math.min(Math.max(0,Number(a.slide)||0),Math.max(0,slides.length-1)),slide=slides[index];
    return html`<div class="stack"><div><p class="meta">${label(blockKinds[b.type],this.locale)}</p><h3>${this.name(b)}</h3></div>
      ${b.body?(b.markdown?html`<div class="copy">${renderLessonMarkdown(b.body)}</div>`:html`<p class="copy">${b.body}</p>`):nothing}
      ${b.type==='presentation'&&slide?html`<div class="stage stack"><div class="meta">${index+1} / ${slides.length}</div><h3>${slide.title}</h3><p class="copy">${slide.body}</p>
        ${mediaUrl(slide.url,location.origin)?html`<img alt=${slide.title} src=${mediaUrl(slide.url,location.origin)}>`:nothing}<div class="row"><button type="button" ?disabled=${!index} @click=${()=>this.change(b,{slide:index-1})}>${this.w('Předchozí snímek','Previous slide')}</button><button type="button" ?disabled=${index>=slides.length-1} @click=${()=>this.change(b,{slide:index+1})}>${this.w('Další snímek','Next slide')}</button></div></div>`:nothing}
      ${b.type==='questionnaire'?html`<div class="stack">${b.questions.map((q,j)=>html`<fieldset><legend>${q.question}</legend>${q.options.length?q.options.map(opt=>html`<label class="row"><input style="width:auto" type="radio" name=${b.id+'-'+j}>${opt}</label>`):html`<textarea aria-label=${q.question}></textarea>`}</fieldset>`)}</div>`:nothing}
      ${b.type==='studyCards'?b.cards.map(c=>html`<details><summary>${c.front}</summary><p class="copy">${c.back}</p></details>`):nothing}
      ${b.youtube?html`<a href=${'https://www.youtube.com/watch?v='+b.youtube} rel="noreferrer" target="_blank">${this.w('Přehrát výukové video','Play teaching video')}</a>`:nothing}
      ${b.type==='scene'?html`<teaching-object .block=${b} .locale=${this.locale}></teaching-object>`:nothing}
      ${media && url ? b.type==='image'?html`<img loading="lazy" src=${url} alt=${b.alt||this.name(b)}>`:b.type==='video'?html`<video controls playsinline preload="none" src=${url} aria-label=${this.name(b)}></video>`:html`<audio controls preload="none" src=${url} aria-label=${this.name(b)}></audio>`:nothing}
      ${media && !url && !b.youtube?html`<p class="muted">${this.w('Médium zatím nebylo přiloženo.','No media attached yet.')}</p>`:nothing}
      ${b.type==='choice'?html`<div class="stack">${(b.choices||[]).map((c,i)=>c.name?html`<button type="button" aria-pressed=${String(a.choice===i)} @click=${()=>this.change(b,{choice:i})}>${c.name}</button>`:nothing)}
        ${b.choices?.[a.choice]?.feedback?html`<p class="copy divider" aria-live="polite">${b.choices[a.choice].feedback}</p>`:nothing}</div>
        ${this.response(b)}`:nothing}
      ${b.type==='calculation'?html`<label>${this.w('Vstupní hodnota','Input value')}<input inputmode="decimal" maxlength="48" .value=${a.number||''} @input=${e=>this.change(b,{number:e.target.value})}></label>
        <p><strong>${this.w('Výsledek','Result')}</strong> <output>${scaledValue(b.factor,a.number??'')?.toLocaleString(this.locale==='en'?'en':'cs-CZ',{maximumFractionDigits:6})??'—'} ${b.unit||''}</output></p>
        <div><button type="button" ?disabled=${!!this.saving||scaledValue(b.factor,a.number??'')===null} @click=${()=>this.record(b)}>${this.w('Uložit výpočet','Save calculation')}</button></div>`:nothing}
      ${['question','reflection','team','case','audit','check','safety'].includes(b.type)?this.response(b):nothing}
    </div>`;
  }
  render(){
    const items=this.blocks;if(!items.length)return html`<p class="muted">${this.w('Osnova je zatím prázdná.','No blocks yet.')}</p>`;
    const current=items.find(b=>b.id===this.active)||items[0],pos=items.indexOf(current);
    const title=this.design?.goal, again=items.filter(b=>this.answer(b).confidence==='again');
    return html`<section class="stack" aria-label=${this.w('Průchod výukou','Learning sequence')}>
      ${title?html`<p><strong>${this.w('Cíl','Goal')}</strong> · ${title}</p>`:nothing}
      ${this.design?.assignment?html`<p class="copy">${this.design.assignment}</p>`:nothing}
      ${this.design?.kind==='micro'?html`<div class="micro" aria-label=${this.w('Karty mikrolekce','Micro-lesson cards')}>
        ${items.map((b,i)=>html`<article class="stage" id=${'card-'+b.id}><span class="meta">${i+1} / ${items.length}</span>${this.single(b)}
        <div class="row divider">${[['again',this.w('Ještě procvičit','Revisit')],['done',this.w('Zvládám','Got it')]].map(([k,v])=>html`<button type="button" ?disabled=${!!this.saving} aria-pressed=${String(this.answer(b).confidence===k)} @click=${()=>this.record(b,{confidence:k})}>${v}</button>`)}</div></article>`)}</div>
        ${again.length?html`<div class="row"><strong>${this.w('K zopakování','Review next')}</strong>${again.map(b=>html`<button type="button" class="link" @click=${()=>this.renderRoot.getElementById('card-'+b.id)?.scrollIntoView({block:'nearest'})}>${this.name(b)}</button>`)}</div>`:nothing}`:
        html`<div class="flow"><ol class="list">${items.map((b,i)=>html`<li><button type="button" aria-current=${b.id===current.id?'step':'false'} @click=${()=>{this.notice='';this.active=b.id;}}>${i+1}. ${this.name(b)}</button></li>`)}</ol>
          <article class="stage stack">${this.single(current)}<div class="row spread divider"><span class="muted">${this.w('Blok','Block')} ${pos+1} / ${items.length}</span>
          ${pos<items.length-1?html`<button type="button" @click=${()=>{this.notice='';this.active=items[pos+1].id;}}>${this.w('Další blok','Next block')}</button>`:nothing}</div></article></div>`}
      <div role="status" aria-live="polite" class="message">${this.notice}</div>
      ${['criteria','aiPolicy','sources','reflection','evidence'].some(k=>this.design?.[k])?html`<details><summary>${this.w('Podklady a hodnocení','Sources and assessment')}</summary>
      ${['criteria','aiPolicy','sources','reflection','evidence'].filter(k=>this.design[k]).map(k=>html`<p class="copy"><strong>${label(designFields[k],this.locale)}</strong> · ${this.design[k]}</p>`)}</details>`:nothing}
    </section>`;
  }
}
customElements.define('teaching-sequence',TeachingSequence);

class TeachingComposer extends TeachingBase {
  static properties={design:{attribute:false},lesson:{attribute:false},locale:{},active:{state:true},type:{state:true},preview:{state:true},notice:{state:true},scope:{}};
  constructor(){super();this.active='';this.type='reading';this.preview=false;this.notice='';}
  get blocks(){return publicBlocks(this.design);}
  willUpdate(changed){
    if(changed.has('scope')){this.preview=false;this.active='';this.notice='';this.removed=null;}
    if(!this.blocks.some(b=>b.id===this.active))this.active=this.blocks[0]?.id||'';
  }
  change(fields){
    const design={version:1,kind:'lesson',blocks:[],...this.design,...fields};
    if(new TextEncoder().encode(JSON.stringify(design)).length>600000){this.notice=this.w('Osnova je příliš rozsáhlá. Zmenšete vlastní 3D objekt nebo zkraťte materiál.','The plan is too large. Reduce the size of the 3D model or shorten the material.');return;}
    this.design=design;
    this.dispatchEvent(new CustomEvent('design-change',{detail:{design:this.design},bubbles:true,composed:true}));
  }
  editBlock(id,changes){const rows=this.design?.blocks||[];this.change({blocks:rows.map(b=>b.id===id?{...b,...changes}:b)});}
  add(){if((this.design?.blocks||[]).length>=MAX_BLOCKS)return;const b=newBlock(this.type);this.change({blocks:[...(this.design?.blocks||[]),b]});this.active=b.id;this.preview=false;this.notice='';this.updateComplete.then(()=>this.renderRoot.querySelector('[data-block-title]')?.focus());}
  move(id,delta){const rows=[...(this.design?.blocks||[])],i=rows.findIndex(b=>b.id===id),j=i+delta;if(i<0||j<0||j>=rows.length)return;[rows[i],rows[j]]=[rows[j],rows[i]];this.change({blocks:rows});}
  async importMesh(e,b){
    const f=e.target.files?.[0];if(!f)return;const scope=this.scope;
    try{if(f.size>120000)throw Error();const mesh=parseTeachingObj(await f.text());if(scope!==this.scope||!this.blocks.some(x=>x.id===b.id))return;this.editBlock(b.id,{mesh,meshName:f.name.slice(0,120)});this.notice=this.w('Vlastní objekt byl vložen.','Model attached.');}
    catch{this.notice=this.w('Vyberte soubor OBJ do 120 kB obsahující až 400 vrcholů a 800 trojúhelníků.','Choose an OBJ up to 120 kB with at most 400 vertices and 800 triangles.');}
    finally{e.target.value='';}
  }
  author(b){
    const media=['image','video','audio'].includes(b.type),i=this.blocks.indexOf(b);
    return html`<article class="stage stack"><div class="row spread"><strong>${label(blockKinds[b.type],this.locale)}</strong><span class="muted">${i+1} / ${this.blocks.length}</span></div>
      <label>${this.w('Název bloku','Block title')}<input data-block-title maxlength="180" .value=${b.title||''} @input=${e=>this.editBlock(b.id,{title:e.target.value})}></label>
      <label>${this.w('Obsah nebo pokyn pro studenta','Content or student instructions')}<textarea rows="4" maxlength="8000" .value=${b.body||''} @input=${e=>this.editBlock(b.id,{body:e.target.value})}></textarea></label>
      ${media?html`<label>${this.w('Odkaz na mediální soubor','Media file URL')}<input type="url" .value=${b.url||''} maxlength="1800" @input=${e=>this.editBlock(b.id,{url:e.target.value})}></label>
      ${b.type==='image'?html`<label>${this.w('Popis obrázku','Image description')}<input .value=${b.alt||''} maxlength="240" @input=${e=>this.editBlock(b.id,{alt:e.target.value})}></label>`:nothing}`:nothing}
      ${b.type==='scene'?html`<div class="pair"><label>${this.w('Výchozí objekt','Built-in model')}<select .value=${b.shape||'cuboid'} @change=${e=>this.editBlock(b.id,{shape:e.target.value,mesh:null,meshName:''})}>${[['cuboid','Kvádr','Cuboid'],['pyramid','Jehlan','Pyramid'],['cylinder','Válec','Cylinder']].map(([key,cs,en])=>html`<option value=${key}>${this.w(cs,en)}</option>`)}</select></label>
      <label>${this.w('Vlastní model OBJ','Custom OBJ model')}<input type="file" accept=".obj" @change=${e=>this.importMesh(e,b)}></label></div>
      ${b.meshName?html`<p class="muted">${b.meshName}</p>`:nothing}<teaching-object .block=${b} .locale=${this.locale}></teaching-object>`:nothing}
      ${b.type==='presentation'?html`<div class="stack">${(b.slides||[]).map((sl,j)=>html`<div class="pair"><label>${this.w('Snímek','Slide')} ${j+1}<input maxlength="180" .value=${sl.title||''} @input=${e=>this.editBlock(b.id,{slides:b.slides.map((s,k)=>k===j?{...s,title:e.target.value}:s)})}></label><label>${this.w('Obsah snímku','Slide text')}<textarea maxlength="1500" .value=${sl.body||''} @input=${e=>this.editBlock(b.id,{slides:b.slides.map((s,k)=>k===j?{...s,body:e.target.value}:s)})}></textarea></label></div>`)}
        <div class="row"><button type="button" ?disabled=${(b.slides||[]).length>=16} @click=${()=>this.editBlock(b.id,{slides:[...(b.slides||[]),{title:'',body:''}]})}>${this.w('Přidat snímek','Add slide')}</button><button type="button" ?disabled=${(b.slides||[]).length<=1} @click=${()=>this.editBlock(b.id,{slides:b.slides.slice(0,-1)})}>${this.w('Odebrat poslední snímek','Remove last slide')}</button></div></div>`:nothing}
      ${b.type==='choice'?html`<div class="stack">${(b.choices||[]).map((c,j)=>html`<div class="pair"><label>${this.w('Možnost','Choice')} ${j+1}<input maxlength="180" .value=${c.name||''} @input=${e=>this.editBlock(b.id,{choices:b.choices.map((x,k)=>k===j?{...x,name:e.target.value}:x)})}></label><label>${this.w('Důsledek volby','Consequence')}<textarea rows="2" maxlength="800" .value=${c.feedback||''} @input=${e=>this.editBlock(b.id,{choices:b.choices.map((x,k)=>k===j?{...x,feedback:e.target.value}:x)})}></textarea></label></div>`)}</div>`:nothing}
      ${b.type==='calculation'?html`<div class="pair"><label>${this.w('Násobitel vstupu','Input multiplier')}<input type="number" step="any" .value=${String(b.factor??1)} @input=${e=>this.editBlock(b.id,{factor:e.target.value})}></label><label>${this.w('Jednotka výsledku','Output unit')}<input maxlength="40" .value=${b.unit||''} @input=${e=>this.editBlock(b.id,{unit:e.target.value})}></label></div>`:nothing}
      <div class="row divider"><button type="button" ?disabled=${i===0} @click=${()=>this.move(b.id,-1)}>${this.w('Posunout výše','Move up')}</button><button type="button" ?disabled=${i===this.blocks.length-1} @click=${()=>this.move(b.id,1)}>${this.w('Posunout níže','Move down')}</button>
      <button class="link" type="button" @click=${()=>{this.removed={block:b,index:(this.design.blocks||[]).findIndex(x=>x.id===b.id)};this.change({blocks:this.design.blocks.filter(x=>x.id!==b.id)});}}>${this.w('Odebrat blok','Remove block')}</button></div></article>`;
  }
  render(){
    const items=this.blocks,current=items.find(b=>b.id===this.active)||items[0];
    if((this.design?.version||1)>1)return html`<p>${this.w('Pro úpravu této osnovy otevřete novější verzi studia.','Open a newer studio version to edit this plan.')}</p>`;
    return html`<section aria-label=${this.w('Osnova výuky','Learning plan')} class="stack surface">
      <div class="row spread"><div><p class="meta">${label(activityKinds[this.design?.kind]||activityKinds.lesson,this.locale)}</p><h2>${this.w('Osnova výuky','Learning plan')}</h2></div>
      <div class="row"><button type="button" aria-pressed=${String(!this.preview)} @click=${()=>this.preview=false}>${this.w('Pohled učitele','Teacher view')}</button>
      <button type="button" aria-pressed=${String(this.preview)} @click=${()=>this.preview=true}>${this.w('Pohled studenta','Student view')}</button></div></div>
      ${this.preview?html`<teaching-sequence .design=${this.design} .locale=${this.locale} .activityId=${this.scope||''} .rehearsal=${this.lesson}></teaching-sequence>`:
        html`<details><summary>${this.w('Cíl, zadání a kritéria','Goal, assignment and criteria')}</summary><div class="pair">${Object.entries(designFields).map(([k,n])=>html`<label>${label(n,this.locale)}${k==='subject'?html`<input maxlength="200" .value=${this.design?.[k]||''} @input=${e=>this.change({[k]:e.target.value})}>`:html`<textarea maxlength="4000" rows="2" .value=${this.design?.[k]||''} @input=${e=>this.change({[k]:e.target.value})}></textarea>`}</label>`)}</div></details>
        <div class="flow"><div class="stack"><ol class="list">${items.map((b,i)=>html`<li><button type="button" aria-current=${b.id===current?.id?'step':'false'} @click=${()=>this.active=b.id}>${i+1}. ${this.name(b)}</button></li>`)}</ol>
        <label>${this.w('Typ bloku','Block type')}<select .value=${this.type} @change=${e=>this.type=e.target.value}>${Object.entries(blockKinds).map(([k,v])=>html`<option value=${k}>${label(v,this.locale)}</option>`)}</select></label>
        <button type="button" class="primary" @click=${this.add} ?disabled=${(this.design?.blocks||[]).length>=MAX_BLOCKS}>${this.w('Přidat blok','Add block')}</button>
        ${this.removed?html`<button type="button" class="link" @click=${()=>{const rows=[...(this.design.blocks||[])];if(rows.length>=MAX_BLOCKS)return;rows.splice(this.removed.index,0,this.removed.block);this.active=this.removed.block.id;this.removed=null;this.change({blocks:rows});}}>${this.w('Vrátit odebraný blok','Restore removed block')}</button>`:nothing}</div>
        ${current?this.author(current):html`<div class="stage stack"><h3>${this.w('Čím výuka začne?','How will learning begin?')}</h3><p class="muted">${this.w('Vyberte blok pro první činnost studenta. Další blok přidáte do stejné osnovy.','Choose a block for the first student activity. Add further blocks to the same plan.')}</p></div>`}</div>`}
      ${this.notice?html`<p role="status" class="message">${this.notice}</p>`:nothing}</section>`;
  }
}
customElements.define('teaching-composer',TeachingComposer);
