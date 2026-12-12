import { LitElement, html, nothing } from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import { auth } from '../../firebase-init.js';
import { handleLogout } from '../../auth.js';
import { professionalWorkspace } from '../../services/professional-growth.js';
import './growth-leadership.js';
import './growth-school.js';

const preview = typeof __ANTE_LOCAL_PREVIEW__ !== 'undefined' && __ANTE_LOCAL_PREVIEW__;

class SchoolProfessionalPortal extends LitElement {
    static properties={desk:{type:String},uid:{type:String},school:{state:true},error:{state:true}};
    createRenderRoot(){return this;}
    updated(changed){if(changed.has('uid')||changed.has('desk'))this.open();}
    async open(){
        const uid=this.uid;
        if(!uid)return;
        this.school=null;this.error='';
        try{
            const api=professionalWorkspace(uid),school=await api.school();
            if(uid!==auth.currentUser?.uid||!this.isConnected)return;
            if(!school || school.role!==({leadership:'admin',partner:'instructor',placement:'student'})[this.desk])throw Error('K této části potřebujete odpovídající členství ve škole.');
            this.api=api;this.school=school;
        }catch(e){this.error=e.message;}
    }
    render(){
        return html`<div class="growth-workspace"><header class="growth-actions"><strong>ANTE Studio</strong><span>${this.school?.displayName}</span>
        <ante-theme-switch></ante-theme-switch>
        ${preview && this.school?.role==='admin' ? html`<a class="growth-secondary" href="/institution/?role=admin">Správa ukázkové školy</a>` : nothing}
        <a class="growth-secondary" href="./">Úvod</a><button type="button" class="growth-secondary" @click=${handleLogout}>Odhlásit se</button></header>
        ${this.error?html`<p class="growth-error" role="alert">${this.error}</p>`:!this.school?html`<p role="status">Ověřování členství…</p>`:
        this.desk==='leadership'?html`<growth-leadership .school=${this.school} .uid=${this.uid} .api=${this.api}></growth-leadership>`:
        html`<h1 class="growth-title">${this.desk==='partner'?'Pracoviště odborné praxe':'Moje provázení při praxi'}</h1>
          <growth-school .school=${this.school} .uid=${this.uid} .api=${this.api} .view=${this.desk==='partner'?'placements':'mentor'}></growth-school>`}
        </div>`;
    }
}
customElements.define('school-professional-portal',SchoolProfessionalPortal);
