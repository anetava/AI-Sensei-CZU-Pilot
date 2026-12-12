import {LitElement, html, nothing} from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import {httpsCallable} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-functions.js';
import {auth,functions} from '../firebase-init.js';

const criteria={evidence:'Práce s důkazy',argument:'Vlastní argumentace',transfer:'Přenos do jiné situace',accuracy:'Odborné řešení'};

class CaseSchoolSummary extends LitElement {
  static properties={school:{type:String},result:{state:true},error:{state:true},busy:{state:true}};
  createRenderRoot(){return this;}
  willUpdate(changed){if(changed.has('school')){this.result=null;this.error='';}}
  async load(){
    const school=this.school,owner=auth.currentUser?.uid;if(!owner||!school||this.busy)return;
    this.busy=true;this.error='';
    try{
      const response=await httpsCallable(functions,'caseStudio')({action:'schoolLiteracy',school});
      if(auth.currentUser?.uid===owner && school===this.school)this.result=response.data;
    }catch(error){if(this.school===school)this.error=error.message;}finally{this.busy=false;}
  }
  render(){return html`<section class="growth-section"><h3>Kazuistiky a práce s důkazy</h3>
    <p>Souhrn vychází z posledního hodnocení každého aktuálního studenta. Pro zobrazení je potřeba alespoň pět studentů.</p>
    <button class="growth-secondary" ?disabled=${this.busy} @click=${this.load}>Načíst školní souhrn kazuistik</button>
    ${this.error?html`<p class="growth-error" role="alert">${this.error}</p>`:nothing}
    ${this.result?this.result.students===null?html`<p>Dosud není dost posouzených prací pro souhrn školy.</p>`:
      html`<p>Počet studentů · ${this.result.students}</p><ul>${Object.entries(criteria).map(([k,label])=>html`<li>${label} ·
        ${this.result.needs[k]===null?'Podrobnost skryta kvůli malé skupině.':'Podporu potřebuje '+this.result.needs[k]+' studujících.'}</li>`)}</ul>`:nothing}</section>`;}
}
customElements.define('case-school-summary',CaseSchoolSummary);
