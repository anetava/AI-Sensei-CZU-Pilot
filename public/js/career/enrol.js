import '../components/module-guide.js';
import {supportJourneys} from '../shared/journeys/support.mjs';
import {LitElement,html,nothing} from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import {signInAnonymously} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import {httpsCallable} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-functions.js';
import {auth,functions} from '../firebase-init.js';

class CareerPilotEntry extends LitElement {
  static properties={busy:{state:true},error:{state:true}};
  createRenderRoot(){return this;}
  enabled(){
    return Boolean(document.querySelector('#preview-bar')) ||
      (auth?.emulatorConfig?.host==='127.0.0.1' && /^demo-ante-/.test(auth.app?.options.projectId||''));
  }
  async enroll(e){
    e.preventDefault();if(!this.enabled()||this.busy)return;
    const data=new FormData(e.currentTarget);this.busy=true;this.error='';
    try{
      if(auth.currentUser && !auth.currentUser.isAnonymous)throw Error('Otevřete odkaz v nové kartě pro testovací účet bez školní role.');
      const {user}=await signInAnonymously(auth);
      const result=await httpsCallable(functions,'careerPilot')({action:'enroll',invite:data.get('invite'),adult:data.has('adult'),synthetic:data.has('synthetic')});
      if(!result.data.enrolled || user.uid!==auth.currentUser?.uid)throw Error('Testovací účet se nepodařilo založit.');
      location.replace('?careerDesk=1#career');
    }catch(error){this.error=error.message;}finally{this.busy=false;}
  }
  render(){return html`<main class="growth-workspace" lang="cs"><h1 class="growth-title">Samostatný kariérní účet</h1>
    ${this.enabled()?html`<ante-module-guide .guide=${supportJourneys['career-enrol']} step="join" audience="student"></ante-module-guide><form class="growth-form growth-section" @submit=${this.enroll}>
      <p>Vyzkoušejte si kariérní prostor jako dospělý člověk mimo školu. Tento účet používá pouze fiktivní údaje. V prohlížečové ukázce se k němu vrátíte obnovením stejné karty.</p>
      <label>Pozvánka do testu<input name="invite" value="horizont-pokus" required maxlength="140"></label>
      <label><input name="adult" type="checkbox" required> V této ukázce zastupuji dospělého zájemce.</label>
      <label><input name="synthetic" type="checkbox" required> Použiji pouze modelové kontakty a dovednosti.</label>
      <button class="growth-primary" ?disabled=${this.busy}>Založit testovací účet</button></form>`:html`<p>Registrace modelových účtů je dostupná v oddělené testovací sestavě.</p>`}
    ${this.error?html`<p role="alert" class="growth-error">${this.error}</p>`:nothing}</main>`;}
}
customElements.define('career-pilot-entry',CareerPilotEntry);
