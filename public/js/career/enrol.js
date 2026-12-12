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
      if (typeof __ANTE_LOCAL_PREVIEW__ !== 'undefined' && __ANTE_LOCAL_PREVIEW__) {
        history.replaceState(history.state,'','/#open-career');
        location.reload();
      } else location.replace('?careerDesk=1#career');
    }catch(error){this.error=error.message;}finally{this.busy=false;}
  }
  render(){return html`<main class="growth-workspace career-entry" lang="cs"><style>
    career-pilot-entry{display:block;min-height:100dvh;background:var(--studio-paper,#fffdf9);color:var(--studio-ink,#282628)}
    .career-entry{width:min(100%,65rem);margin-inline:auto;padding:clamp(1rem,5vw,4rem);line-height:1.55}.career-entry header{display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid var(--studio-rule,#d6cfca);padding-bottom:.8rem;margin-bottom:clamp(1.7rem,5vw,4rem)}
    .career-entry header strong{font-size:1.3rem;letter-spacing:-.04em}.career-entry .career-form-layout{display:grid;grid-template-columns:1fr 1.15fr;gap:clamp(1.5rem,5vw,4.4rem);align-items:start}
    .career-entry .career-intro{display:grid;gap:.8rem}.career-entry .career-intro .growth-title{line-height:1.05;font-size:clamp(2rem,4vw,3.8rem);letter-spacing:-.048em}
    .career-entry .growth-section{border:0;border-top:3px solid var(--studio-deep,#782d43);border-radius:0;padding:1.2rem 0;background:transparent}
    .career-entry form input:not([type=checkbox]){width:100%;margin-bottom:.55rem}.career-entry .career-guide{margin-top:2rem;border-top:1px solid var(--studio-rule,#d6cfca);padding-top:.75rem}
    @media(max-width:650px){.career-entry .career-form-layout{grid-template-columns:1fr}}
    </style><header><strong>ANTE Career</strong><ante-theme-switch></ante-theme-switch></header><div class="career-form-layout"><div class="career-intro">
    <h1 class="growth-title">Samostatný kariérní účet</h1>
    <p>Prozkoumejte jako dospělý zájemce nabídky podle vlastních preferencí. U každé firmy rozhodnete, které údaje a doklady smí otevřít.</p></div>
    ${this.enabled()?html`<form class="growth-form growth-section" @submit=${this.enroll}>
      <p>Testovací účet používá fiktivní údaje. V prohlížečové ukázce se k němu vrátíte obnovením stejné karty.</p>
      <label>Pozvánka do testu<input name="invite" value="horizont-pokus" required maxlength="140"></label>
      <label><input name="adult" type="checkbox" required> V této ukázce zastupuji dospělého zájemce.</label>
      <label><input name="synthetic" type="checkbox" required> Použiji pouze modelové kontakty a dovednosti.</label>
      <button class="growth-primary" ?disabled=${this.busy}>Založit testovací účet</button></form>`:html`<p>Registrace modelových účtů je dostupná v oddělené testovací sestavě.</p>`}
    </div>${this.error?html`<p role="alert" class="growth-error">${this.error}</p>`:nothing}
    ${this.enabled()?html`<details class="career-guide"><summary>Jak funguje zkušební účet</summary><ante-module-guide .guide=${supportJourneys['career-enrol']} step="join" audience="student"></ante-module-guide></details>`:nothing}</main>`;}
}
customElements.define('career-pilot-entry',CareerPilotEntry);
