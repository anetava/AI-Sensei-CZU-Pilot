import '../components/module-guide.js';
import {supportJourneys} from '../shared/journeys/support.mjs';
import '../case-studio/licence.js';
import { LitElement, html, css, nothing } from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import { repeat } from 'https://cdn.jsdelivr.net/npm/lit-html@3.3.3/directives/repeat.js';
import { functions, auth } from '../firebase-init.js';
import { httpsCallable } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-functions.js';
import { careerCatalog, normalizePreferences, normalizeOffer, reviewOfferWording } from './domain.mjs';
import {professionalWorkspace} from '../services/professional-growth.js';
import '../views/professor/growth-school.js';

const localDemo = typeof __ANTE_LOCAL_PREVIEW__ !== 'undefined' && __ANTE_LOCAL_PREVIEW__;
const dimensions = [
  ['types','type','Druh příležitosti'], ['sectors','sector','Obor'],
  ['regions','region','Oblast pracoviště'], ['modes','mode','Způsob práce'],
];
const statusNames = {match:'Odpovídá',unmet:'Nesplněná podmínka',flexible:'K jednání',unknown:'K upřesnění',unspecified:'Bez preference'};
const introductionNames = {interested:'Zájem odeslán',mutual:'Oboustranný zájem',shared:'Souhlas udělen',revoked:'Odvoláno'};
const eventNames = {interest:'Odeslání vybraných dovedností',mutual:'Firma projevila zájem',consent:'Udělení časově omezeného souhlasu',
  opened:'Firma otevřela povolené údaje',revoked:'Odvolání souhlasu nebo zájmu',blocked:'Ukončení přístupu blokované firmy',
  paused:'Ukončení přístupu při pozastavení porovnávání'};
const roomNames = {yes:'K dispozici',no:'Bez ubytování',unknown:'Neuvedeno',unspecified:'Bez preference',preferred:'Uvítám ubytování',needed:'Potřebuji ubytování'};
const frequencyNames = {manual:'Ručně',weekly:'Jednou týdně',monthly:'Jednou měsíčně'};
const contactNames = {name:'Modelové jméno',email:'Modelový e-mail'};
const stamp = value => {
  const date = new Date(value);
  return value && Number.isFinite(date.getTime()) ? date.toLocaleString('cs-CZ',{dateStyle:'medium',timeStyle:'short'}) : 'Neuvedeno';
};
const dayLabel = value => value ? new Date(value+'T12:00:00Z').toLocaleDateString('cs-CZ',{timeZone:'UTC'}) : 'Neuvedeno';
const payLabel = value => value ? new Intl.NumberFormat('cs-CZ',{style:'currency',currency:value.currency,maximumFractionDigits:2})
  .format(value.amount)+' / '+(value.unit==='hour'?'hod.':'měsíc') : 'Neuvedeno';
const typedPay = data => data.get('amount') === '' ? null : {amount:Number(data.get('amount')),currency:data.get('currency'),unit:data.get('unit')};
const asText = value => Array.isArray(value) ? value.filter(v=>typeof v==='string').join(', ') : typeof value === 'string' ? value : '';
const options = (entries,value,placeholder='') => html`${placeholder ? html`<option value="" ?selected=${!value}>${placeholder}</option>` : nothing}
  ${Object.entries(entries).map(([id,label])=>html`<option value=${id} ?selected=${id===value}>${label}</option>`)}`;

function choices(name,entries,selected=[]) {
  return html`<div class="choices">${Object.entries(entries).map(([id,label])=>html`<label class="choice">
    <input type="checkbox" name=${name} value=${id} ?checked=${selected.includes(id)}><span>${label}</span></label>`)}</div>`;
}
function payFields(pay) {
  return html`<div class="fields">
    <label>Hrubá částka<input name="amount" type="number" step="0.01" min="0" inputmode="decimal" .value=${pay?.amount?.toString() ?? ''} placeholder="Neuvedeno"></label>
    <label>Měna<select name="currency">${options({CZK:'Česká koruna (Kč)',EUR:'Euro (€)'},pay?.currency || 'CZK')}</select></label>
    <label>Období<select name="unit">${options({hour:'Za hodinu',month:'Za měsíc'},pay?.unit || 'hour')}</select></label></div>`;
}
function walletDetails(item) {
  return html`<dl class="facts">${[['Předmět',item.subject],['Vydavatel',item.issuer],['Kritéria',item.criteria],
    ['Původ záznamu',item.source],['Datum vydání',stamp(item.issuedAt)]].map(([label,value])=>
    html`<div><dt>${label}</dt><dd>${asText(value) || 'Neuvedeno'}</dd></div>`)}</dl>`;
}

class AnteCareerWorkspace extends LitElement {
  static properties = {data:{state:true},page:{state:true},busy:{state:true},message:{state:true},fault:{state:true},
    licenceLoaded:{state:true},selected:{state:true},editId:{state:true},events:{state:true},opened:{state:true},offerFilter:{state:true},partnership:{state:true}};
  static styles = css`
    :host{display:block;width:100%;min-width:0;color:var(--studio-ink,#282629);font:1rem/1.5 var(--studio-sans,'Segoe UI',sans-serif);--paper:var(--studio-paper,#fffdf9);--edge:var(--studio-rule,#d8cfc8);--accent:var(--studio-deep,#762b40);--tint:var(--studio-lilac,#f4e8e7);--soft:var(--studio-muted,#605b59)}
    *,*::before,*::after{box-sizing:border-box} .desk{width:100%;min-height:100vh;min-height:100dvh;background:var(--paper);padding:clamp(.85rem,2.4vw,2.4rem)}
    header,.panel{background:transparent;border:1px solid var(--edge);border-radius:.35rem;padding:clamp(1rem,2.2vw,2rem)}
    header{border:0;background:#33262c;color:#fff4e9;border-radius:.32rem;display:flex;gap:1rem;align-items:flex-start;justify-content:space-between}
    h1,h2,h3,h4,p{margin:0} h1{font-size:clamp(2.15rem,4.6vw,4.5rem);line-height:1.13;letter-spacing:-.045em} h2{font-size:clamp(1.35rem,2vw,1.8rem);line-height:1.24;letter-spacing:-.025em} h3{font-size:1.16rem} h4{font-size:1rem} p,.dim,dt{color:var(--soft)} .intro{margin-top:.3rem;color:#efe0dc} header .meta{color:#d5c9c6;max-width:65ch}header a,header .active,header .quiet{color:#f6e1d9}header button{color:#372a2d;background:#f9eee8} .tabs,.bar,.choices,.tokens{display:flex;flex-wrap:wrap;gap:.55rem;align-items:center}
    .next-action{border-inline-start:3px solid var(--accent);padding:.35rem .7rem;background:var(--tint)}.tabs{margin:1rem 0 1.65rem;gap:.45rem 1rem;border-bottom:1px solid var(--edge)}.tabs button{border:0;background:transparent;color:inherit;border-bottom:2px solid transparent;border-radius:0;padding:.6rem 0}.tabs button[aria-current="page"]{color:var(--accent);border-bottom-color:currentColor}button.primary{color:var(--paper);border-color:var(--accent);background:var(--accent)} .bar{margin-top:.35rem}
    button,input,select{font:inherit} button{cursor:pointer;line-height:1.3;font-weight:650;min-height:2.7rem;border:1px solid var(--edge);background:var(--paper);color:var(--accent);border-radius:.28rem;padding:.55rem .85rem}
    button:hover:enabled{box-shadow:0 0 0 1px var(--accent)} button:disabled{opacity:.55;cursor:default}
    :is(button,input,select,summary):focus-visible{outline:3px solid var(--accent);outline-offset:3px} [tabindex="-1"]:focus{outline:none}
    .stack,.card-list,form,fieldset,.field-block{display:grid;align-content:start;gap:1rem;min-width:0} .stack.tight{gap:.5rem}
    .fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,13rem),1fr));gap:.8rem} .fields>label,.input{display:grid;gap:.35rem;align-content:start;font-weight:600;min-width:0}
    input:not([type="checkbox"]),select{width:100%;min-height:2.85rem;padding:.6rem .7rem;border-radius:.3rem;border:1px solid var(--edge);background:var(--paper);color:inherit}
    input[type="checkbox"]{width:1.15rem;height:1.15rem;flex:none;margin:.1rem 0 0;accent-color:var(--accent)}
    fieldset{margin:0;border:1px solid var(--edge);border-radius:.3rem;padding:.8rem 1rem 1rem} legend,summary{font-weight:700} legend{padding:0 .24rem}
    .choice,.tick{display:inline-flex;align-items:flex-start;gap:.5rem;cursor:pointer;font-size:.95rem}.choice{padding:.32rem .5rem;background:var(--tint);border-radius:.4rem} .tick{font-weight:550}
    .offer-layout{display:grid;grid-template-columns:minmax(14rem, .68fr) minmax(0,1.65fr);gap:1rem;align-items:start}
    .card-list{gap:.5rem}.offer-pick{display:grid;text-align:left;gap:.25rem;padding:.85rem 1rem;min-width:0;color:inherit}
    .offer-pick[aria-current="true"]{border-inline-start:3px solid var(--accent);background:var(--tint)} .offer-pick small{color:var(--soft);font-size:.84rem;font-weight:500}
    .meta,.tag{font-size:.86rem} .tag{display:inline-flex;align-self:start;width:max-content;max-width:100%;background:var(--tint);color:var(--accent);border-radius:.4rem;padding:.18rem .48rem;font-weight:650}
    ul{padding-left:1.35rem;margin:0} li+li{margin-top:.45rem} .note,.notice,.issue{padding:.75rem .9rem;border-radius:.3rem;background:var(--tint);color:inherit}
    .issue{color:#812234;background:#fff0f2;border:1px solid #e8bbc1}.notice:empty{display:none}.notice{margin:.5rem 0}.warn{color:#86324c}
    .facts{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,12.5rem),1fr));gap:.6rem 1rem;margin:0}.facts>div{min-width:0}.facts dd{margin:0;font-weight:630;overflow-wrap:anywhere} dt{font-size:.85rem}
    .criteria{border-top:1px solid var(--edge)}.crit{padding:.7rem 0;border-bottom:1px solid var(--edge);display:grid;grid-template-columns:minmax(8rem,.8fr) minmax(0,1.25fr) minmax(0,1fr);gap:.4rem 1rem;align-items:start}
    .crit small{display:block;font-size:.85rem;color:var(--soft)} .line{padding:.7rem 0;border-bottom:1px solid var(--edge)} summary{cursor:pointer;padding:.25rem 0;} details[open]>summary{margin-bottom:.55rem} .panel details+details{margin-top:.5rem}
    .active,.quiet{font-size:.88rem;font-weight:650}.active{color:var(--accent)}.quiet{color:var(--soft)} .nav-main{min-width:0} :is(p,h2,h3,dd,.choice,.tick,.line){overflow-wrap:anywhere}
    .filter{margin:.25rem 0 .45rem}.offer-layout .panel{border:0;border-top:1px solid var(--edge);border-radius:0;padding:1.15rem 0}.offer-layout{gap:clamp(1rem,4vw,4rem)}.offer-pick{background:transparent;border:0;border-bottom:1px solid var(--edge);border-radius:0}.guide{margin:1.5rem 0 0;padding-top:.7rem;border-top:1px solid var(--edge)}.guide>summary{color:var(--accent);text-decoration:underline;text-underline-offset:.18em}
    .panel h2,.panel h3{color:inherit}.stack form{max-width:62rem} :host-context([data-theme=dark]) .issue{color:#fcd7d8;background:#482c30;border-color:#78585c}
    @media(max-width:700px){.offer-layout,.crit{grid-template-columns:1fr}.desk{padding:.65rem}.panel,header{padding:1rem}.tabs button{flex:1 1 auto}.crit{gap:.12rem}.tabs{gap:.35rem}header{flex-wrap:wrap}}
  `;
  constructor() {
    super();
    this.data=null; this.page='offers'; this.busy=false; this.message=''; this.fault=false;
    this.selected=''; this.editId=''; this.events=[]; this.opened=null; this.generation=0;
    this.offerFilter='all';this.preparedType='';this.partnership=null;
    this.onVisibility=()=>{ if (document.hidden) this.clearDisclosure(); };
    this.onStorage=event=>{ if ((this.opened || this.pendingDisclosure) && event.key?.startsWith('ante-original-preview-documents')) this.clearDisclosure(); };
  }
  connectedCallback() {
    super.connectedCallback();
    if(!this.querySelector('[slot="theme"]')) {
      const theme=document.createElement('ante-theme-switch');theme.slot='theme';this.append(theme);
    }
    document.addEventListener('visibilitychange',this.onVisibility);
    window.addEventListener('storage',this.onStorage);
    this.unsubscribe=auth?.onAuthStateChanged(user=>{
      this.generation++; this.clearDisclosure(); this.data=null; this.events=[]; this.selected=''; this.editId=''; this.page='offers';
      this.offerFilter='all';this.partnership=null;this.preparedType='';
      this.busy=false; this.message=''; this.fault=false;
      if (user) void this.refresh();
      else this.notify('Přihlaste se oprávněným modelovým účtem.',true);
    });
    if (!this.unsubscribe) this.notify('Kariérní službu se nepodařilo připojit k přihlášenému účtu.',true);
  }
  disconnectedCallback() {
    super.disconnectedCallback(); this.generation++; this.unsubscribe?.(); this.clearDisclosure();
    document.removeEventListener('visibilitychange',this.onVisibility); window.removeEventListener('storage',this.onStorage);
  }
  clearDisclosure() {
    this.readGeneration=(this.readGeneration || 0)+1; this.pendingDisclosure=false;
    clearTimeout(this.expiryTimer); clearInterval(this.scopeTimer); this.opened=null;
  }
  notify(message,error=false) { this.message=message; this.fault=error; }
  async request(action,payload={}) { return (await httpsCallable(functions,'careerPilot')({action,...payload})).data; }
  async perform(work,success='') {
    if (this.busy) return;
    const version=this.generation;
    this.busy=true; this.notify('');
    try { await work(()=>this.isConnected && this.generation===version);
      if (success && this.isConnected && this.generation===version) this.notify(success);
    } catch (e) { if (this.isConnected && this.generation===version) this.notify(e?.message || 'Operaci se nepodařilo dokončit. Zkuste obnovit údaje.',true); }
    finally { if (this.isConnected && this.generation===version) this.busy=false; }
  }
  async sync(current) {
    const snapshot=await this.request('dashboard');
    if (!current()) return;
    this.data=snapshot;
    if (this.page==='history' && snapshot.role==='candidate') {
      const {events}=await this.request('history');
      if (current()) this.events=events;
    }
  }
  refresh() { this.clearDisclosure();return this.perform(current=>this.sync(current)); }
  mutate(action,payload,message,then) {
    this.clearDisclosure();
    return this.perform(async current=>{await this.request(action,payload);if (!current()) return;
      if (then) then(); await this.sync(current);},message);
  }
  async go(page) {
    if (this.busy) return;
    this.clearDisclosure(); this.notify(''); this.page=page; this.licenceLoaded=false;
    if (page==='history' || page==='shares') await this.refresh();
    if (page==='school' && this.data?.role==='employer') await this.loadPartnership();
    await this.updateComplete; this.renderRoot.querySelector('[data-page-title]')?.focus();
  }
  submit(event,run) {
    event.preventDefault(); this.notify('');
    try {run(new FormData(event.currentTarget));} catch (e) {this.notify(e?.message || 'Zkontrolujte zadané hodnoty.',true);}
  }
  btn(text,run,style='') {
    return html`<button type="button" class=${style} ?disabled=${this.busy} @click=${run}>${text}</button>`;
  }
  savePreferences(prefs,identity,active,frequency,evidenceIds=this.data.settings.evidenceIds||[]) {
    return this.mutate('preferences',{version:this.data.settings.version,prefs,identity,active,activateConsent:active,frequency,evidenceIds},
      active?'Soukromé nastavení je uložené a porovnávání je aktivní.':'Nastavení je uložené. Porovnávání je pozastavené.');
  }
  profile() {
    const settings=this.data.settings,prefs=normalizePreferences(settings.prefs);
    const submit=data=>this.savePreferences(normalizePreferences({
      ...Object.fromEntries(dimensions.map(([key])=>[key,data.getAll(key)])),strict:data.getAll('strict'),
      skills:data.getAll('skills'),availableFrom:data.get('start'),accommodation:data.get('accommodation'),minimumPay:typedPay(data),
    }),this.data.identity,data.has('activate'),data.get('frequency'),data.getAll('proofWallet'));
    return html`<section class="panel stack"><h2 tabindex="-1" data-page-title>Moje podmínky</h2>
      <p>Zaškrtněte vše, co připadá v úvahu. U každé oblasti můžete určit, zda přes ni nechcete ustoupit.</p>
      <form @submit=${e=>this.submit(e,submit)}>
      ${dimensions.map(([key,,label])=>html`<fieldset><legend>${label}</legend>${choices(key,careerCatalog[key],prefs[key])}
        <label class="tick"><input name="strict" value=${key} type="checkbox" ?checked=${prefs.strict.includes(key)}>Tato oblast je nezbytnou podmínkou</label></fieldset>`)}
      <fieldset><legend>Minimální hrubá odměna</legend>${payFields(prefs.minimumPay)}
        <label class="tick"><input name="strict" value="pay" type="checkbox" ?checked=${prefs.strict.includes('pay')}>Trvám na minimální odměně</label></fieldset>
      <div class="fields"><label>Ubytování<select name="accommodation">${options({unspecified:roomNames.unspecified,preferred:roomNames.preferred,needed:roomNames.needed},prefs.accommodation)}</select></label>
        <label>Mohu nastoupit od<input type="date" name="start" .value=${prefs.availableFrom || ''}></label></div>
      <label class="tick"><input type="checkbox" name="strict" value="start" ?checked=${prefs.strict.includes('start')}>Dřívější nástup není možný</label>
      <fieldset><legend>Dovednosti, které sám nebo sama uvádím</legend>${choices('skills',careerCatalog.skills,prefs.skills)}</fieldset>
      ${this.data.wallet.length?html`<fieldset><legend>Doklady pro mé soukromé porovnání</legend><p>Kariérní prostor použije jen vybrané doklady. Firmu vybíráte zvlášť.</p>
      ${this.data.wallet.map(w=>html`<label class="tick"><input type="checkbox" name="proofWallet" value=${w.id} ?checked=${(settings.evidenceIds||[]).includes(w.id)}>${w.title}</label>`)}</fieldset>`:nothing}
      <fieldset><legend>Soukromé porovnávání</legend>
        <label class="input">Interval kontroly<select name="frequency">${options(frequencyNames,settings.frequency)}</select></label>
        <p class="meta">${localDemo?'V této ukázce proběhne plánovaná kontrola při příštím otevření nebo obnovení po uvedeném termínu.':'Termíny může zpracovat samostatná testovací služba. Kontrola se provede také při otevření nebo obnovení po termínu.'}</p>
        <dl class="facts"><div><dt>Poslední plánovaná kontrola</dt><dd>${settings.lastChecked ? stamp(settings.lastChecked) : 'Zatím neproběhla'}</dd></div>
          <div><dt>Příští plánovaná kontrola</dt><dd>${settings.active && settings.nextCheck ? stamp(settings.nextCheck) : 'Bez naplánovaného termínu'}</dd></div></dl>
        <label class="tick"><input type="checkbox" name="activate" ?checked=${settings.active}>Dobrovolně aktivuji soukromé porovnávání nabídek podle těchto podmínek.</label></fieldset>
      ${settings.active?html`<p class="meta">Pozastavením ukončíte existující přístupy firem. Po další aktivaci zvolíte nabídky a příjemce znovu.</p>`:nothing}
      <div class="bar"><button class="primary" type="submit" ?disabled=${this.busy}>Uložit preference</button>
        ${settings.active?this.btn('Pozastavit porovnávání',()=>this.savePreferences(settings.prefs,this.data.identity,false,settings.frequency)):nothing}</div>
      </form></section>`;
  }
  identity() {
    const {settings,identity}=this.data;
    return html`<section class="panel stack"><h2 tabindex="-1" data-page-title>Soukromý kontakt a doklady</h2>
      <p>Vyplňte pouze smyšlený kontakt. K jeho předání se rozhodnete zvlášť pro konkrétní firmu a příležitost.</p>
      <form @submit=${e=>this.submit(e,d=>this.savePreferences(settings.prefs,{name:d.get('name'),email:d.get('email')},settings.active,settings.frequency))}>
        <div class="fields"><label>Modelové jméno<input name="name" maxlength="100" autocomplete="off" .value=${identity.name||''}></label>
        <label>Modelový e-mail<input name="email" type="email" maxlength="140" autocomplete="off" .value=${identity.email||''} placeholder="model@example.invalid"></label></div>
        <p class="meta">Pro test přijímáme adresy na example.invalid nebo ante.test.</p>
        <div><button class="primary" type="submit" ?disabled=${this.busy}>Uložit soukromý kontakt</button></div></form>
      <h3>Moje doklady</h3>${this.data.wallet.length ? this.data.wallet.map(w=>html`<details><summary>${w.title}</summary>${walletDetails(w)}</details>`)
       : html`<p>V peněžence zatím nemáte žádný zařazený výsledek. Projevit zájem můžete i bez dokladu.</p>`}
      </section>`;
  }
  comparison(comparison,offer) {
    const prefs=normalizePreferences(this.data.settings.prefs);
    const values=Object.fromEntries(dimensions.map(([key,field])=>[key,[
      prefs[key].map(id=>careerCatalog[key][id]).join(', ') || 'Bez preference',careerCatalog[key][offer[field]] || 'Neuvedeno',
    ]]));
    values.pay=[prefs.minimumPay?payLabel(prefs.minimumPay):'Bez preference',payLabel(offer.pay)];
    values.accommodation=[roomNames[prefs.accommodation],roomNames[offer.accommodation] || 'Neuvedeno'];
    values.start=[prefs.availableFrom?dayLabel(prefs.availableFrom):'Bez preference',dayLabel(offer.startsOn)];
    return html`<details open><summary>Moje podmínky a tato nabídka</summary><div class="criteria">
      ${comparison.criteria.map(row=>html`<div class="crit"><div><strong>${row.label}</strong><small>${row.required?'Nezbytná podmínka':'Preference'}</small></div>
        <div><small>Moje volba</small>${values[row.key]?.[0]}<small>Nabídka</small>${values[row.key]?.[1]}</div>
        <div><strong>${statusNames[row.status]}</strong><small>${row.detail}</small></div></div>`)}</div></details>
      <details open><summary>Požadavky na dovednosti</summary>
      ${comparison.skills.length?comparison.skills.map(skill=>html`<div class="line"><strong>${skill.label}</strong> · ${skill.required?'Požadováno':'Vítáno'}
        <p>${skill.basisLabel}. ${skill.detail}</p></div>`) : html`<p>Firma nezadala dovednosti ke srovnání.</p>`}</details>
      <div><h3>Co můžete udělat dál</h3><ul>${comparison.nextSteps.map(step=>html`<li>${step}</li>`)}</ul></div>`;
  }
  offerFacts(offer) {
    return html`<dl class="facts">${[['Obor',careerCatalog.sectors[offer.sector]],
      ['Pracoviště',careerCatalog.regions[offer.region]],['Způsob práce',careerCatalog.modes[offer.mode]],['Hrubá odměna',payLabel(offer.pay)],
      ['Nástup',dayLabel(offer.startsOn)],['Ubytování',roomNames[offer.accommodation]]].map(([label,value])=>
      html`<div><dt>${label}</dt><dd>${value || 'Neuvedeno'}</dd></div>`)}</dl>`;
  }
  interested(offer,comparison) {
    const previous=this.data.introductions.find(item=>item.offerId===offer.id && item.status!=='revoked');
    if (previous) return html`<aside class="note"><strong>${introductionNames[previous.status]}</strong>
      <div class="bar">${this.btn('Přejít na sdílení',()=>this.go('shares'))}</div></aside>`;
    const submit=d=>{
      const skills=d.getAll('shareSkill');
      if (skills.length>3) throw Error('Vyberte nejvýše tři dovednosti.');
      return this.mutate('interest',{offerId:offer.id,skills,consent:d.has('allowInterest')},
        'Zájem byl odeslán. Nyní může reagovat firma.',()=>{this.page='shares';});
    };
    const skillChoices=Object.fromEntries(comparison.skills.map(row=>[row.id,row.label+' · '+row.basisLabel]));
    return html`<form class="field-block" @submit=${e=>this.submit(e,submit)}><fieldset><legend>Projevit zájem</legend>
      <p>Firma ${offer.company} uvidí označení zájemce vytvořené pro tuto nabídku. Vyberte nejvýše tři dovednosti, které má vidět. Výběr můžete ponechat prázdný.</p>
      ${choices('shareSkill',skillChoices)}
      <label class="tick"><input type="checkbox" name="allowInterest" required>Souhlasím s předáním tohoto výběru firmě ${offer.company} pro uvedenou nabídku.</label>
      <div><button class="primary" type="submit" ?disabled=${this.busy}>Odeslat zájem</button></div></fieldset></form>`;
  }
  block(companyId) {
    return this.mutate('block',{companyId,version:this.data.settings.version},'Firma byla zablokována. Její dosavadní přístupy byly ukončeny.');
  }
  displayOffer(row) {
    const employer=this.data.role==='employer',offer=employer?row:row.offer,comparison=row.comparison;
    return html`<article class="panel stack"><div class="stack tight">
      <span class="tag">${careerCatalog.types[offer.type] || 'Příležitost'}</span><h2>${offer.title}</h2><p>${offer.company}</p></div>
      ${this.offerFacts(offer)}
      ${employer?html`<div><h3>Požadované dovednosti</h3><p>${offer.requiredSkills.map(id=>careerCatalog.skills[id]).join(', ') || 'Neuvedeno'}</p></div>
        <div><h3>Vítané dovednosti</h3><p>${offer.preferredSkills.map(id=>careerCatalog.skills[id]).join(', ') || 'Neuvedeno'}</p></div>
        <div>${this.btn('Upravit nabídku',()=>this.editOffer(offer),'primary')}</div>`
        : comparison?html`${this.comparison(comparison,offer)}${this.interested(offer,comparison)}
          <details><summary>Blokování firmy</summary><p>Blokováním ukončíte všechny přístupy této firmy a skryjete její nabídky.</p>
          <div class="bar">${this.btn('Blokovat tuto firmu',()=>this.block(offer.companyId),'warn')}</div></details>`
        : html`<div class="note"><p>Pro osobní srovnání a odeslání zájmu aktivujte porovnávání v preferencích.</p>
          <div class="bar">${this.btn('Nastavit moje preference',()=>this.go('profile'),'primary')}</div></div>`}
      </article>`;
  }
  offers() {
    const employer=this.data.role==='employer',offerOf=row=>employer?row:row.offer;
    const rows=this.data.offers.filter(row=>this.offerFilter==='all' || offerOf(row).type===this.offerFilter);
    const selected=rows.find(row=>offerOf(row).id===this.selected)||rows[0];
    return html`<div class="offer-layout"><section class="panel stack"><h2 tabindex="-1" data-page-title>${employer?'Nabídky firmy':'Příležitosti'}</h2>
      ${employer?this.btn('Vytvořit nabídku',()=>this.editOffer(null),'primary'):nothing}
      <label class="input filter">Typ zobrazených příležitostí<select .value=${this.offerFilter} @change=${e=>{this.offerFilter=e.target.value;this.selected='';}}>
        <option value="all">Všechny druhy</option>${Object.entries(careerCatalog.types).filter(([id])=>this.data.offers.some(row=>offerOf(row).type===id))
          .map(([id,label])=>html`<option value=${id}>${label}</option>`)}</select></label>
      <nav class="card-list" aria-label="Výběr nabídky">
      ${rows.map(row=>{const offer=offerOf(row);return html`<button type="button" class="offer-pick" aria-current=${selected===row?'true':'false'}
        ?disabled=${this.busy} @click=${()=>{this.selected=offer.id;this.notify('');}}>
        <strong>${offer.title}</strong><small>${careerCatalog.types[offer.type]} · ${careerCatalog.regions[offer.region]}${employer && typeof offer.active==='boolean' ? ' · '+(offer.active?'Zveřejněná':'Koncept') : ''}</small>
        </button>`;})}</nav></section>
      ${selected ? html`<div class="nav-main">${repeat([selected],row=>offerOf(row).id,row=>this.displayOffer(row))}</div>`
      : html`<div class="panel"><p>${employer?'Zatím nemáte žádné nabídky.':'Není zde žádná dostupná nabídka.'}</p></div>`}</div>`;
  }
  editOffer(offer,type='') {
    this.preparedType=offer?.type || type;this.editId=offer?.id || '';this.newOfferId=offer?.id || crypto.randomUUID();this.go('editor');
  }
  offerEditor() {
    const existing=this.data.offers.find(row=>row.id===this.editId),offer=existing || normalizeOffer({type:this.preparedType});
    const submit=d=>{
      const next=normalizeOffer({id:this.newOfferId,title:d.get('title'),...Object.fromEntries(dimensions.map(([,field])=>[field,d.get(field)])),
        startsOn:d.get('start'),accommodation:d.get('accommodation'),pay:typedPay(d),requiredSkills:d.getAll('requiredSkills'),preferredSkills:d.getAll('preferredSkills')});
      const warnings=reviewOfferWording(next.title);
      if (warnings.length) throw Error(warnings.join(' '));
      const id=this.newOfferId;return this.mutate('offer',{offerId:id,version:existing?.version || 0,offer:next,active:d.has('publish')},
        'Nabídka byla uložena.',()=>{this.selected=id;this.offerFilter='all';this.page='offers';});
    };
    return html`<section class="panel stack"><h2 tabindex="-1" data-page-title>${existing?'Upravit nabídku':'Nová příležitost'}</h2>
      <form @submit=${e=>this.submit(e,submit)}><label class="input">Název příležitosti<input name="title" maxlength="160" required .value=${offer.title}
          placeholder="Např. Odborná stáž na recepci"></label><div class="fields">
      ${dimensions.map(([key,field,label])=>html`<label>${label}<select name=${field} required>${options(careerCatalog[key],offer[field],'Vyberte možnost')}</select></label>`)}
      <label>Termín nástupu<input name="start" type="date" .value=${offer.startsOn || ''}></label>
      <label>Ubytování<select name="accommodation">${options({unknown:roomNames.unknown,yes:roomNames.yes,no:roomNames.no},offer.accommodation)}</select></label></div>
      <fieldset><legend>Nabízená hrubá odměna</legend>${payFields(offer.pay)}</fieldset>
      <fieldset><legend>Požadované dovednosti</legend>${choices('requiredSkills',careerCatalog.skills,offer.requiredSkills)}</fieldset>
      <fieldset><legend>Vítané dovednosti</legend>${choices('preferredSkills',careerCatalog.skills,offer.preferredSkills)}</fieldset>
      <label class="tick"><input name="publish" type="checkbox" ?checked=${existing?.active===true}>Zveřejnit nabídku v modelovém prostoru pro dospělé zájemce.</label>
      <div class="bar"><button class="primary" type="submit" ?disabled=${this.busy}>Uložit nabídku</button>${this.btn('Zpět k nabídkám',()=>this.go('offers'))}</div></form></section>`;
  }
  consentForm(intro) {
    const identity=this.data.identity;
    const submit=d=>{
      const fields=d.getAll('contactField'),walletIds=d.getAll('wallet');
      if (!fields.length && !walletIds.length) throw Error('Vyberte alespoň jeden údaj nebo doklad.');
      if (walletIds.length>3) throw Error('Zvolte nejvýše tři doklady.');
      return this.mutate('consent',{id:intro.id,companyId:intro.companyId,days:Number(d.get('days')),fields,walletIds,consent:d.has('allowShare')},
        'Souhlas je uložený. Firma může otevřít pouze vybrané údaje po stanovenou dobu.');
    };
    return html`<details><summary>Vybrat údaje pro tuto firmu</summary>
      <form @submit=${e=>this.submit(e,submit)}><p>Příjemcem je <strong>${intro.company}</strong> pro nabídku <strong>${intro.offerTitle}</strong>.
        Účelem je domluvit další postup k této jediné příležitosti.</p>
        <fieldset><legend>Přístup ke kontaktu</legend>
          ${Object.entries(contactNames).map(([field,label])=>html`<label class="tick"><input type="checkbox" name="contactField" value=${field} ?disabled=${!identity[field]}>
            ${label} · ${identity[field] || 'Dosud nevyplněno'}</label>`)}
          ${!identity.name && !identity.email ? html`<div>${this.btn('Doplnit soukromý kontakt',()=>this.go('identity'))}</div>` : nothing}
        </fieldset>
        <fieldset><legend>Vybrané doklady</legend>
          ${this.data.wallet.length ? repeat(this.data.wallet,w=>w.id,w=>html`<div><label class="tick">
            <input type="checkbox" name="wallet" value=${w.id}>${w.title}</label><details><summary>Přesné údaje předávaného dokladu</summary>${walletDetails(w)}</details></div>`)
           : html`<p>V peněžence zatím nemáte žádný zařazený výsledek.</p>`}
        </fieldset>
        <label class="input">Platnost souhlasu od udělení<select name="days">${options({1:'1 den',3:'3 dny',7:'7 dní'},'1')}</select></label>
        <p class="meta">Udělením nového souhlasu nahradíte předchozí výběr pro tuto nabídku. Již přečtené nebo uložené kopie příjemce nelze vždy vzít zpět.</p>
        <label class="tick"><input type="checkbox" name="allowShare" required>Výslovně souhlasím s předáním označených údajů této firmě na zvolenou dobu.</label>
        <div><button class="primary" type="submit" ?disabled=${this.busy}>Udělit časově omezený souhlas</button></div></form></details>`;
  }
  showContact(intro) {
    this.clearDisclosure();
    const readGeneration=this.readGeneration;
    this.pendingDisclosure=true;
    return this.perform(async current=>{
      const result=await this.request('contact',{id:intro.id});
      if (!current() || document.hidden || readGeneration!==this.readGeneration) return;
      this.opened={id:intro.id,...result};
      const expiresIn=result.expires-Date.now();
      if (expiresIn<=0) {this.clearDisclosure();throw Error('Doba přístupu vypršela.');}
      this.expiryTimer=setTimeout(()=>{this.clearDisclosure();this.notify('Doba přístupu vypršela.');},expiresIn);
      // Recheck the scope without re-opening the contact or producing another audit event.
      this.scopeTimer=setInterval(async ()=>{
        try {
          const dashboard=await this.request('dashboard');
          if (current() && this.opened?.id===intro.id && !dashboard.introductions.some(i=>
            i.id===intro.id && i.status==='shared' && i.scopeVersion===this.opened.scopeVersion)) {
            this.clearDisclosure();this.data=dashboard;
          }
        } catch { if (current()) this.clearDisclosure(); }
      },10000);
    }).finally(()=>{ if (readGeneration===this.readGeneration) this.pendingDisclosure=false; });
  }
  disclosureAction(intro,expired) {
    const employer=this.data.role==='employer';
    if (expired) return employer ? 'Platnost souhlasu skončila. K dalšímu otevření potřebujete nový souhlas.'
      : 'Předchozí souhlas vypršel. Nové otevření povolíte jen dalším výběrem rozsahu a doby.';
    switch (intro.status) {
      case 'interested': return employer ? 'Posuďte vybrané dovednosti a rozhodněte, zda potvrdíte zájem firmy.'
        : 'Vyčkejte na rozhodnutí firmy. Svůj projevený zájem můžete odvolat.';
      case 'mutual': return employer ? 'Zájemce nyní rozhoduje, zda vám povolí přístup ke konkrétním údajům.'
        : 'Vyberte, co smí tato firma otevřít a na jak dlouho. Předání potvrďte samostatným souhlasem.';
      case 'shared': return employer ? (this.opened?.id===intro.id ? 'Máte otevřený povolený výběr. Po kontrole jej zavřete.' : 'Otevřete povolený výběr údajů v době platnosti souhlasu.')
        : 'Zkontrolujte rozsah a konec platnosti. Výběr můžete změnit nebo přístup odvolat.';
      case 'revoked': return 'Přístup je ukončený.';
      default: return 'Obnovte údaje a ověřte stav této nabídky.';
    }
  }
  shareCard(intro) {
    const employer=this.data.role==='employer',shared=intro.status==='shared';
    const skills=employer?intro.skills:intro.preview?.skills;
    const expired=shared && Number.isFinite(intro.expires) && intro.expires<=Date.now();
    return html`<article class="panel stack"><div class="stack tight">
      <span class="tag">${expired?'Souhlas vypršel':introductionNames[intro.status] || 'Změněný stav'}</span>
      <h3>${intro.offerTitle}</h3>
      <p class="next-action"><strong>Další krok</strong> · ${this.disclosureAction(intro,expired)}</p>
      <p>${employer ? intro.alias : html`${intro.company} · Vaše označení pro tuto nabídku <strong>${intro.alias}</strong>`}</p></div>
      <div><h4>Dovednosti vybrané pro tuto nabídku</h4>${skills?.length
        ? html`<ul>${skills.map(s=>html`<li>${s.label} · ${s.basisLabel}</li>`)}</ul>`
        : html`<p>Žádná dovednost nebyla zpřístupněna.</p>`}</div>
      ${employer ? html`
        ${intro.status==='interested' ? html`<div>${this.btn('Potvrdit zájem firmy',()=>this.mutate('mutual',{id:intro.id},'Potvrzeno. O výběru a předání údajů nyní rozhoduje zájemce.'),'primary')}</div>` : nothing}

        ${shared && !expired && this.opened?.id!==intro.id ? html`<div>${this.btn('Otevřít povolené údaje',()=>this.showContact(intro),'primary')}</div>` : nothing}
        ${this.opened?.id===intro.id ? html`<div class="stack note"><h4>Povolené údaje</h4>
          <dl class="facts">${Object.entries(contactNames).filter(([field])=>this.opened.contact[field]).map(([field,label])=>
            html`<div><dt>${label}</dt><dd>${this.opened.contact[field]}</dd></div>`)}</dl>
          ${this.opened.selected.map(w=>html`<details><summary>${w.title}</summary>${walletDetails(w)}</details>`)}
          <p>Platnost do ${stamp(this.opened.expires)}.</p><div>${this.btn('Zavřít povolené údaje',()=>this.clearDisclosure())}</div></div>` : nothing}`
      : html`${shared ? html`<div><p>Platnost posledního souhlasu do ${stamp(intro.expires)}.</p>
        ${Array.isArray(intro.fields)?html`<p>Kontaktní údaje · ${intro.fields.map(key=>contactNames[key]).filter(Boolean).join(', ') || 'Žádné'}</p>`:nothing}
        ${Number.isInteger(intro.selectedCount)?html`<p>Počet zpřístupněných dokladů · ${intro.selectedCount}</p>`:nothing}</div>` : nothing}
        ${this.data.settings.active && ['mutual','shared'].includes(intro.status) ? this.consentForm(intro) : nothing}
        ${intro.status!=='revoked' ? html`<div class="bar">${this.btn('Odvolat zájem a přístup',()=>this.mutate('revoke',{id:intro.id},'Zájem byl odvolán a další čtení bylo ukončeno.'),'warn')}</div>` : nothing}`}
      </article>`;
  }
  shares() {
    const employer=this.data.role==='employer',intros=this.data.introductions;
    return html`<div class="stack"><div class="panel stack tight"><h2 tabindex="-1" data-page-title>${employer?'Zájemci o nabídky':'Moje sdílení'}</h2>
      <p>${employer?'U každé nabídky vidíte pouze výběr, který Vám chce zájemce ukázat.':'Na jednom místě vidíte svůj odeslaný zájem, stav odpovědi firmy a platnost souhlasu.'}</p></div>
      ${intros.length ? repeat(intros,intro=>intro.id+':'+intro.status+':'+(intro.scopeVersion || intro.expires || ''),intro=>this.shareCard(intro)) : html`<p class="panel">${employer?'Zatím Vám nikdo neposlal zájem.':'Zatím jste o žádnou nabídku neprojevili zájem.'}</p>`}
      ${!employer ? this.blockList() : nothing}</div>`;
  }
  blockList() {
    const {settings,offers,introductions}=this.data;
    const names=new Map([...offers.map(r=>[r.offer.companyId,r.offer.company]),...introductions.map(r=>[r.companyId,r.company])]);
    return html`<section class="panel stack"><h3>Blokování firem</h3>
      <p>Blokovaná organizace nemůže otevřít Vaše předchozí sdílení. Její nabídky se Vám skryjí.</p>
      ${settings.blocked.length ? html`<ul>${settings.blocked.map(id=>html`<li>${names.get(id)||id} ${this.btn('Odblokovat firmu',()=>
        this.mutate('unblock',{companyId:id,version:settings.version},'Firma byla odblokována. Odvolané přístupy je potřeba nově schválit.'))}</li>`)}</ul>`
        : html`<p>Nemáte žádnou blokovanou firmu.</p>`}
      ${settings.version>0 && offers.length ? html`<form @submit=${e=>this.submit(e,d=>this.block(d.get('company')))}>
        <label class="input">Firma, kterou chcete skrýt<select name="company" required>${options(Object.fromEntries(offers.map(r=>[r.offer.companyId,r.offer.company])),'','Vyberte firmu')}</select></label>
        <div><button type="submit" class="warn" ?disabled=${this.busy}>Blokovat vybranou firmu</button></div></form>` : nothing}</section>`;
  }
  history() {
    const {introductions,offers}=this.data;
    const title=new Map([...offers.map(r=>[r.offer.id,r.offer.title]),...introductions.map(r=>[r.offerId,r.offerTitle])]);
    const company=new Map([...offers.map(r=>[r.offer.companyId,r.offer.company]),...introductions.map(r=>[r.companyId,r.company])]);
    return html`<section class="panel stack"><h2 tabindex="-1" data-page-title>Historie přístupů</h2>
      ${this.events.length?html`<ol>${[...this.events].sort((a,b)=>b.at-a.at).map(event=>html`<li><strong>${eventNames[event.event] || 'Změna přístupu'}</strong>
        <div>${company.get(event.companyId) || 'Modelová firma'} · ${title.get(event.offerId) || 'Modelová příležitost'}</div><small>${stamp(event.at)}</small></li>`)}</ol>`
        : html`<p>U Vašeho účtu zatím není evidováno žádné sdílení.</p>`}</section>`;
  }
  workflowGuide() {
    const employer=this.data.role==='employer';
    const licence=this.page==='licence';
    const guide=licence ? supportJourneys['talent-licence'] : employer ? supportJourneys.talent : supportJourneys.career;
    let step=this.page;
    if (licence) step=this.licenceLoaded ? 'issue' : 'load';
    if (step==='offers' && !employer && !this.data.settings.active) step='profile';
    if (step==='offers' && employer && !this.data.offers.length) step='editor';
    if(this.page==='school')return nothing;
    return html`<details class="guide"><summary>Postup a příklad výsledku</summary><ante-module-guide .guide=${guide} .step=${step} audience=${employer?'teacher':'student'}></ante-module-guide></details>`;
  }
  async loadPartnership() {
    const uid=auth.currentUser?.uid,gen=this.generation;
    this.partnership=null;
    if(!uid || this.data?.role!=='employer')return;
    try {
      const api=professionalWorkspace(uid), school=await api.school();
      if(this.generation===gen && this.isConnected && this.page==='school' && auth.currentUser?.uid===uid) {
        this.partnership=school?.role==='instructor' ? {api,school,uid} : {unassigned:true};
      }
    }catch{
      if(this.generation===gen && this.isConnected && this.page==='school' && auth.currentUser?.uid===uid)this.partnership={failed:true};
    }
  }
  schoolProjects() {
    if(this.data?.role!=='employer')return nothing;
    const projects=this.data.offers.filter(row=>['thesis','project'].includes(row.type));
    const p=this.partnership;
    return html`<div class="offer-layout"><section class="panel stack"><h2 tabindex="-1" data-page-title>Spolupráce se školami</h2>
      <p>Založte odborný projekt nebo téma závěrečné práce. Uveďte, které dovednosti účastníci využijí.</p>
      ${this.btn('Připravit odborný projekt',()=>this.editOffer(null,'project'),'primary')}
      ${this.btn('Vypsat závěrečnou práci',()=>this.editOffer(null,'thesis'))}
      </section><section class="panel stack"><h2>Projekty a témata firmy</h2>
      ${projects.length?html`<div class="card-list">${projects.map(row=>html`<article class="line"><small>${careerCatalog.types[row.type]} · ${row.active?'Zveřejněná nabídka':'Koncept'}</small>
        <h3>${row.title}</h3><p>${row.requiredSkills.map(id=>careerCatalog.skills[id]).filter(Boolean).join(' · ')}</p>
        <div class="bar">${this.btn('Otevřít nabídku',()=>{this.selected=row.id;this.offerFilter='all';this.go('offers');})}</div></article>`)}</div>`:html`<p>Nemáte žádný uložený odborný projekt ani téma závěrečné práce.</p>`}
      <h3>Partnerská praxe ve škole</h3>
      ${p?.school ? html`<p>${p.school.name}</p><growth-school .api=${p.api} .school=${p.school} .uid=${p.uid} .view=${'placements'}></growth-school>`
        : p?.unassigned ? html`<p>Tento účet nemá přiřazené partnerské pracoviště. Nabídku konkrétní škole může podat její schválený instruktor.</p>`
        : p?.failed ? html`<p role="alert">Členství pracoviště se nepodařilo ověřit.</p>${this.btn('Ověřit členství znovu',()=>this.loadPartnership())}`:html`<p role="status">Ověřuji členství pracoviště…</p>`}</section></div>`;
  }
  render() {
    const employer=this.data?.role==='employer';
    const nav=employer?{offers:'Nabídky firmy',shares:'Zájemci',school:'Spolupráce se školami',licence:'Testovací licence'}:{offers:'Příležitosti',profile:'Preference',identity:'Soukromý kontakt',shares:'Sdílení',history:'Historie'};
    const pages={school:()=>this.schoolProjects(),licence:()=>html`<section class="panel"><h2 data-page-title tabindex="-1">Testovací licence firmy</h2><pilot-licence scope="employer" @licence-loaded=${()=>{this.licenceLoaded=true;}}></pilot-licence></section>`,offers:()=>this.offers(),profile:()=>this.profile(),identity:()=>this.identity(),editor:()=>this.offerEditor(),shares:()=>this.shares(),history:()=>this.history()};
    return html`<main class="desk" lang="cs"><header><div><h1>${employer?'ANTE Talent':this.data?'ANTE Career':'Kariérní prostor'}</h1>
      <p class="intro">${employer?this.data.company:this.data?'Příležitosti pro dospělé zájemce':'Modelová zkouška pro dospělé zájemce a zaměstnavatele'}</p>
      <p class="meta">${localDemo?'Fiktivní role a data v tomto prohlížeči. Ukázka používá pravidla porovnání bez cloudové AI.':'Oddělený pilot pro povolené fiktivní účty. Nabídky se porovnávají podle zadaných pravidel.'}</p></div>
      <div class="stack tight">${localDemo&&!employer?html`<a href="/#career-join" target="_blank" rel="noopener noreferrer">Založit samostatný modelový účet</a>`:nothing}
      <div class="bar"><slot name="theme"></slot>${this.btn('Obnovit údaje',()=>this.refresh())}</div>
      ${this.data?.role==='candidate'?html`<span class=${this.data.settings.active?'active':'quiet'}>${this.data.settings.active?'Porovnávání aktivní':'Porovnávání pozastaveno'}</span>`:nothing}</div>
      </header><div class=${this.fault?'notice issue':'notice'} aria-live="polite" role=${this.fault?'alert':'status'}>${this.message}</div>
      ${this.data ? html`<nav class="tabs" aria-label="Kariérní prostor">${Object.entries(nav).map(([page,label])=>
        html`<button type="button" aria-current=${this.page===page?'page':nothing} ?disabled=${this.busy} @click=${()=>this.go(page)}>${label}</button>`)}</nav>
        <div aria-busy=${this.busy?'true':'false'}>${pages[this.page]()}</div>${this.workflowGuide()}` : !this.fault ? html`<p class="notice">Načítání oprávnění…</p>` : nothing}
      </main>`;
  }
}

customElements.define('ante-career-workspace',AnteCareerWorkspace);
