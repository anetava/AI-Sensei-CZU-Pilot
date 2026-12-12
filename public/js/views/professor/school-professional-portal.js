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
    willUpdate(changed){if(changed.has('uid')||changed.has('desk'))this.open();}
    disconnectedCallback(){this.requestId=(this.requestId||0)+1;super.disconnectedCallback();}
    async open(){
        const uid=this.uid,desk=this.desk,id=this.requestId=(this.requestId||0)+1;
        this.school=null;this.api=null;this.error='';
        if(!uid)return;
        const current=()=>this.isConnected && this.requestId===id && this.uid===uid && this.desk===desk && uid===auth.currentUser?.uid;
        try{
            const api=professionalWorkspace(uid),school=await api.school();
            if(!current())return;
            if(!school || school.role!==({leadership:'admin',partner:'instructor',placement:'student'})[desk])throw Error('K této části potřebujete odpovídající členství ve škole.');
            this.api=api;this.school=school;
        }catch(e){if(current())this.error=e.message;}
    }
    render(){
        return html`<div class="growth-workspace role-portal"><style>
        school-professional-portal{display:block;min-height:100dvh;background:var(--studio-paper,#fffdf9);color:var(--studio-ink,#282628)}
        .role-portal>header{display:flex;align-items:center;gap:.55rem;border-bottom:1px solid var(--studio-rule,#d6cfca);padding-bottom:.8rem;margin-bottom:1rem}
        .role-portal>header>strong{margin-inline-end:auto;letter-spacing:-.03em}.role-portal .school-account{position:relative;font-size:.94rem}
        .school-account summary{cursor:pointer;padding:.5rem}.school-account summary:focus-visible{outline:2px solid currentColor}
        .school-account[open] .school-session{position:absolute;inset-inline-end:0;top:100%;min-width:9rem;display:grid;gap:.5rem;z-index:5;padding:.6rem;background:var(--studio-paper,#fffdf9);border:1px solid var(--studio-rule,#d6cfca)}
        .role-portal .school-areas{display:flex;gap:.3rem 1rem;flex-wrap:wrap;border-bottom:1px solid var(--studio-rule,#d8d1c9);padding-bottom:0}
        .role-portal .school-areas button{border:0;border-bottom:2px solid transparent;border-radius:0;padding:.6rem .1rem;background:transparent;color:inherit}
        .role-portal .school-areas button[aria-current=page]{border-bottom-color:currentColor;color:var(--studio-deep,#782d43)}.role-portal .school-area-choice{display:none}
        @media(max-width:700px){.role-portal>header{flex-wrap:wrap}.role-portal>header>strong{flex-basis:100%}.role-portal .school-areas{display:none}.role-portal .school-area-choice{display:grid;gap:.25rem;font-weight:650}.school-area-choice select{font:inherit;padding:.5rem;background:var(--studio-paper,#fffdf9);color:inherit;border:1px solid var(--studio-rule,#d6cfca);border-radius:.3rem}}
        </style><header><strong>ANTE Studio</strong>
        <ante-theme-switch></ante-theme-switch>
        ${preview && this.school?.role==='admin' ? html`<a class="growth-secondary" href="/institution/?role=admin">Správa ukázkové školy</a>` : nothing}
        <details class="school-account"><summary>${this.school?.displayName || 'Můj účet'}</summary><div class="school-session"><a class="growth-secondary" href="./">Úvod</a><button type="button" class="growth-secondary" @click=${handleLogout}>Odhlásit se</button></div></details></header>
        ${this.error?html`<p class="growth-error" role="alert">${this.error}</p>`:!this.school?html`<p role="status">Ověřování členství…</p>`:
        this.desk==='leadership'?html`<growth-leadership .school=${this.school} .uid=${this.uid} .api=${this.api}></growth-leadership>`:
        html`<h1 class="growth-title">${this.desk==='partner'?'Pracoviště odborné praxe':'Moje provázení při praxi'}</h1>
          <growth-school .school=${this.school} .uid=${this.uid} .api=${this.api} .view=${this.desk==='partner'?'placements':'mentor'}></growth-school>`}
        </div>`;
    }
}
customElements.define('school-professional-portal',SchoolProfessionalPortal);
