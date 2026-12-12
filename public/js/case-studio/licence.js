import {LitElement,html,nothing} from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import {httpsCallable} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-functions.js';
import {auth,functions} from '../firebase-init.js';

class PilotLicence extends LitElement {
  static properties={scope:{type:String},school:{type:String},data:{state:true},error:{state:true},busy:{state:true},total:{state:true}};
  createRenderRoot(){return this;}
  constructor(){super();this.total=0;this.scope='institution';}
  async call(action,params={}){
    const who=auth.currentUser?.uid;if(!who)throw Error('Přihlaste se.');
    const {data}=await httpsCallable(functions,'caseStudio')({action,scope:this.scope,school:this.school||'',...params});
    if(who!==auth.currentUser?.uid)throw Error('Přihlášený účet se změnil.');
    return data;
  }
  async load(){
    if(this.busy)return;this.error='';this.busy=true;
    try {
      this.data=await this.call('licence');
      this.dispatchEvent(new CustomEvent('licence-loaded'));
    } catch(e) { this.error=e.message; } finally { this.busy=false; }
  }
  async issue(e){
    e.preventDefault();if(this.busy)return;
    const f=new FormData(e.currentTarget);
    const params={plan:f.get('plan'),seats:Number(f.get('seats')),seatPrice:Number(f.get('seatPrice')),basePrice:Number(f.get('basePrice')),testConfirmation:f.has('confirm'),version:this.data.version};
    const fingerprint=JSON.stringify(params);
    if(this.pending?.fingerprint!==fingerprint)this.pending={fingerprint,id:crypto.randomUUID()};
    this.busy=true;this.error='';
    try{await this.call('licenceIssue',{...params,requestId:this.pending.id});this.pending=null;this.data=await this.call('licence');}
    catch(e){this.error=e.message;}finally{this.busy=false;}
  }
  render(){const data=this.data;
    const amount=n=>new Intl.NumberFormat('cs-CZ',{style:'currency',currency:'CZK',maximumFractionDigits:0}).format(n);
    return html`<details class="growth-section"><summary>Modelová licence a vyúčtování</summary>
      <p>Ceny zadáváte pro tento test. Vystavení vytvoří záznam v modelovém účtu, žádná částka se nestrhne.</p>
      <button type="button" class="growth-secondary" ?disabled=${this.busy} @click=${this.load}>Načíst testovací licenci</button>
      ${this.error?html`<p role="alert">${this.error}</p>`:nothing}
      ${data?html`<form class="growth-form" @submit=${this.issue} @input=${e=>{
        const f=new FormData(e.currentTarget);this.total=Number(f.get('basePrice'))+Number(f.get('seats'))*Number(f.get('seatPrice'));
      }}>
      <label>Typ licence<select name="plan">${Object.entries(data.plans).map(([v,t])=>html`<option value=${v}>${t}</option>`)}</select></label>
      <label>Počet míst<input name="seats" type="number" value="1" min="1" max="10000" required></label>
      <label>Základ za období v Kč<input name="basePrice" type="number" value="0" min="0" max="1000000" required></label>
      <label>Cena za jedno místo v Kč<input name="seatPrice" type="number" value="0" min="0" max="100000" required></label>
      <p>Modelový součet · ${amount(this.total)}</p><label><input name="confirm" type="checkbox" required> Potvrzuji vystavení modelového dokladu</label>
      <button class="growth-secondary" ?disabled=${this.busy}>Vystavit testovací doklad</button></form>
      ${data.receipts.length?html`<ul>${data.receipts.map(x=>html`<li>${data.plans[x.plan]} · ${x.seats} míst · ${amount(x.total)} · ${new Date(x.createdAt).toLocaleDateString('cs-CZ')}</li>`)}</ul>`:nothing}`:nothing}</details>`;}
}
customElements.define('pilot-licence',PilotLicence);
