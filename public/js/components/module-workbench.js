import {workedExample} from '../shared/worked-examples.mjs';
import {LitElement, html, css, nothing} from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import {Localized} from '../utils/localization-mixin.js';
import {moduleGroups, moduleExamples, moduleLabels, visibleModule} from '../shared/module-directory.mjs';

const fold = value => String(value).normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();

class ModuleWorkbench extends Localized(LitElement) {
  static properties = {group:{state:true}, chosen:{state:true}, search:{state:true}};
  constructor() {
    super();
    this.group = 'teach';
    this.chosen = 'practice';
    this.search = '';
  }
  static styles = css`
    :host {display:block;min-width:0;container-type:inline-size;color:var(--studio-ink,#242132);font-family:var(--studio-sans,system-ui,sans-serif);
      --line:var(--academy-rule,#d7d6cf);--text:var(--academy-ink,#262826);--muted:var(--academy-muted,#595c56);--surface:var(--academy-surface,#fffefa);--selected:var(--academy-tint,#efe2e3);--action:var(--academy-wine-deep,#602635);--field:var(--academy-surface,#fffefa);--frame:var(--academy-rail,#222725);--stroke:var(--academy-rule,#d7d6cf);}
    *{box-sizing:border-box} a,button,input{font:inherit} button{cursor:pointer} button:focus-visible,a:focus-visible,input:focus-visible{outline:3px solid #ca7b21;outline-offset:3px;z-index:1}
    h2,h3,p,dl,dd{margin:0} section{color:var(--text)} .toolbar,.categories,.heading,.search,.row,.sampletop,.panel-foot{display:flex;align-items:center}
    .toolbar{justify-content:space-between;gap:1rem;flex-wrap:wrap;margin-bottom:.9rem}.toolbar h2{font-size:clamp(1.4rem,3cqi,2rem);letter-spacing:-.045em;line-height:1.08;font-weight:720}
    .search{gap:.65rem;background:var(--field);border:1px solid var(--line);border-radius:.5rem;padding:.45rem .7rem;max-width:100%;width:17rem;color:var(--muted)}
    .search svg,.arrow{width:1.15rem;height:1.15rem;flex:none}.search input{padding:0;border:0;background:transparent;min-width:0;width:100%;color:var(--text);font-size:.88rem;line-height:1.6}.search input:focus{outline:none}.search:focus-within{outline:2px solid var(--action)}
    .categories{gap:1.3rem;flex-wrap:wrap;border-bottom:1px solid var(--line);margin-bottom:1.1rem}
    .categories button{border:0;border-bottom:3px solid transparent;padding:.45rem .05rem .55rem;background:transparent;color:var(--muted);font-size:.88rem;font-weight:640}
    .categories button[aria-pressed=true]{color:var(--action);border-bottom-color:currentColor}
    .body{display:grid;grid-template-columns:minmax(15rem,.86fr) minmax(0,1.42fr);gap:clamp(.85rem,2cqi,1.6rem);align-items:start}
    .choices{border-top:1px solid var(--line);min-width:0}
    .row{background:var(--surface);border:1px solid var(--line);border-top:0;position:relative}
    .row:first-child{border-radius:.5rem .5rem 0 0}.row:last-child{border-radius:0 0 .5rem .5rem}.row:only-child{border-radius:.5rem}
    .row.current{background:var(--selected)}.row.current::before{content:'';position:absolute;inset:0 auto 0 0;width:4px;background:var(--action)}
    .choice{flex:1;min-width:0;border:0;background:transparent;text-align:start;padding:.66rem .8rem .66rem 1rem;display:block;color:var(--text)}
    .choice strong,.choice small{display:block;overflow-wrap:anywhere}.choice strong{font-size:.97rem;line-height:1.27;font-weight:680;letter-spacing:-.015em}
    .choice small{margin-top:.15rem;font-size:.78rem;color:var(--muted);line-height:1.25}
    .row a{width:42px;height:42px;display:grid;place-items:center;margin-right:.25rem;color:var(--muted);border-radius:.35rem}
    .row a:hover,.choice:hover strong{color:var(--action)}.row a:hover{background:var(--selected)}
    .panel{border-radius:.78rem;overflow:hidden;background:var(--frame);color:white;min-width:0;box-shadow:0 4px 16px #21142c13}
    .sampletop{justify-content:space-between;gap:1rem;padding:.82rem 1.15rem;color:#efe9ff;font-size:.73rem;font-weight:660;letter-spacing:.045em}
    .sampletop span:first-child{display:flex;align-items:center;gap:.45rem}.sampletop span:first-child::before{content:'';width:.55rem;height:.55rem;border-radius:50%;background:#d7acb4}
    .paper{margin:0 .6rem;border-radius:.37rem;background:#fffdf8;color:#292330;overflow:hidden}.illustrated{display:grid;grid-template-columns:minmax(0,1fr) minmax(7rem,37%);background:#e8e2d6}
    .paper-head{background:#efebe2;padding:1.25rem 1.3rem 1.1rem}.illustrated .paper-head{background:transparent;align-self:center}
    .paper-head h3{font-size:clamp(1.65rem,3.8cqi,3.2rem);line-height:1.02;letter-spacing:-.048em;font-weight:730;text-wrap:balance}
    .paper-head small{display:block;font-size:.76rem;line-height:1.3;font-weight:650;color:#514660;margin-bottom:.55rem}
    .illustrated img{width:100%;height:100%;min-height:8.7rem;object-fit:cover}
    .worked-example{display:inline-block;margin:0 1.3rem .8rem;font-size:.81rem;font-weight:720;color:#753547;text-decoration:underline;text-underline-offset:.18em}.samplelines{padding:.12rem 1.3rem .55rem}.samplelines div{padding:.62rem 0;border-bottom:1px solid #e6e1d8}.samplelines div:last-child{border:0}
    dt{margin:0 0 .12rem;font-size:.75rem;line-height:1.3;font-weight:750;color:#655774}dd{font-size:.87rem;line-height:1.4}
    .panel-foot{padding:.85rem 3.6rem .95rem 1.15rem;align-items:start;gap:.8rem;flex-wrap:wrap}
    .rolelist{flex:1 1 16rem;display:grid;gap:.35rem;font-size:.78rem;line-height:1.34;color:#e3dbef}
    .rolelist b{font-weight:690;color:white;margin-inline-end:.4rem}.open,.clear{display:inline-flex;align-items:center;justify-content:center;gap:.75rem;text-decoration:none;border-radius:.42rem;padding:.65rem .85rem;font-size:.82rem;line-height:1.2;font-weight:750}
    .open{background:#eee7ff;color:#2d174b;align-self:end}.open:hover{background:white}.clear{color:var(--action);background:var(--surface);border:1px solid var(--line);margin-top:.6rem}
    .switch-choice{display:none}.empty{color:var(--muted);padding:1.2rem 0}.more{display:none}.rolelist p{margin:0}
    @container(max-width:700px){.body{grid-template-columns:1fr}.categories{gap:.15rem .9rem}.categories button{font-size:.79rem}.toolbar{gap:.6rem}
       .search{flex:1 1 12rem}.panel{grid-row:1}.choices{grid-row:2}.sampletop{padding:.65rem .85rem}.paper-head{padding:.85rem 1rem}.paper-head h3{font-size:1.85rem}
       .illustrated img{min-height:6.8rem}.panel-foot{padding:.7rem 2.85rem .7rem .85rem}.choices .row{min-height:3.3rem}.samplelines{padding:0 .9rem .25rem}
       .switch-choice{display:inline-flex;align-items:center;color:#fff;background:transparent;border:1px solid #b9aaca;padding:.55rem .65rem;border-radius:.42rem;font-size:.8rem;margin-left:auto}.more{display:block;color:var(--muted);font-size:.8rem;margin-bottom:.5rem}.choices{border:0}.choices .row:first-of-type{border-top:1px solid var(--line)}}
  `;
  selectGroup(id) {
    this.group = id;
    this.search = '';
    this.chosen = moduleGroups.find(item => item.id === id).routes[0];
  }
  async preview(id) {
    this.chosen = id;
    await this.updateComplete;
    if (this.getBoundingClientRect().width <= 700) {
      const title=this.renderRoot.querySelector('.paper-head h3');
      title?.focus({preventScroll:true});
      this.renderRoot.querySelector('.panel')?.scrollIntoView({block:'start'});
    }
  }
  get routes() {
    const term = fold(this.search);
    const groups = term ? moduleGroups : moduleGroups.filter(item => item.id === this.group);
    return groups.flatMap(group => group.routes).filter(route => visibleModule(route,location.hostname) &&
      (!term || fold(this.t(moduleLabels[route]) + ' ' + this.t('workbench.actions.'+route)).includes(term)));
  }
  render() {
    const routes = this.routes;
    const selected = routes.includes(this.chosen) ? this.chosen : routes[0];
    const guide = selected && moduleExamples(this._currentLang)[selected];
    const ex = guide?.example;
    const picture = ex?.media;
    const artifact = workedExample(selected,this._currentLang);
    const arrow = html`<svg aria-hidden="true" class="arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M5 12h14m-6-6 6 6-6 6"/></svg>`;
    return html`<section aria-labelledby="activity-title">
      <div class="toolbar"><h2 id="activity-title">${this.t('workbench.title')}</h2>
      <label class="search"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/></svg><input type="search" aria-label=${this.t('workbench.search')} placeholder=${this.t('workbench.search')} .value=${this.search} @input=${e=>this.search=e.target.value}></label></div>
      <nav class="categories" aria-label=${this.t('workbench.title')}>${moduleGroups.map(group=>html`<button type="button" aria-pressed=${String(!this.search && this.group===group.id)} @click=${()=>this.selectGroup(group.id)}>${this.t(group.label)}</button>`)}</nav>
      ${guide && ex ? html`<div class="body">
        <div class="choices"><p class="more">${this.t('workbench.available')}</p>${routes.map(id=>html`<div class=${id===selected?'row current':'row'}>
          <button type="button" class="choice" data-preview=${id} aria-controls="activity-example" aria-pressed=${String(id===selected)} @click=${()=>this.preview(id)}>
            <strong>${this.t('workbench.actions.'+id)}</strong><small>${this.t(moduleLabels[id])}</small></button>
          <a href=${'#'+id} aria-label=${this.t('workbench.open')+' · '+this.t(moduleLabels[id])} title=${this.t('workbench.open')}>${arrow}</a></div>`)}</div>
        <article class="panel" id="activity-example" aria-live="polite" aria-atomic="true" data-example=${selected}>
          <div class="sampletop"><span>${this.t('workbench.model')}</span><span>${this.t(moduleLabels[selected])}</span></div>
          <div class="paper" lang=${guide.language || 'cs'}>
            <div class=${picture?'illustrated':''}><div class="paper-head"><small>${guide.title}</small><h3 tabindex="-1">${ex.title}</h3></div>
              ${picture ? html`<img src=${picture.src} alt=${picture.alt}>` : nothing}</div>
            <dl class="samplelines">${ex.rows.slice(0,3).map(row=>html`<div><dt>${row.label}</dt><dd>${row.value}</dd></div>`)}</dl>
            ${artifact ? html`<a class="worked-example" href=${artifact.href} target="_blank" rel="noopener noreferrer">${artifact.label} <span aria-hidden="true">↗︎</span></a>` : nothing}
          </div>
          <div class="panel-foot"><div class="rolelist"><p><b>${guide.teacherLabel || this.t('workbench.teacher')}</b>${guide.teacher}</p><p><b>${guide.learnerLabel || this.t('workbench.learner')}</b>${guide.learner}</p></div>
            <button type="button" class="switch-choice" @click=${()=>this.renderRoot.querySelector('.row.current .choice')?.focus()}>${this.t('workbench.available')}</button>
            <a class="open" href=${'#'+selected}>${this.t('workbench.open')} ${arrow}</a></div>
        </article></div>` : html`<div class="empty" role="status">${this.t('workbench.empty')}<br><button class="clear" @click=${()=>this.search=''}>${this.t('workbench.clear')}</button></div>`}
    </section>`;
  }
}
customElements.define('ante-module-workbench',ModuleWorkbench);
