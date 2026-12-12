import {LitElement,html,nothing} from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import {collection,doc,getDoc,onSnapshot,runTransaction,serverTimestamp} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import {auth,db} from '../firebase-init.js';
import {translationService} from '../utils/translation-service.js';

const pathId=value=>typeof value==='string' && value.length>0 && !value.includes('/');
class ProjectHandoff extends LitElement {
    static properties={lesson:{attribute:false},roleId:{},teacher:{type:Boolean},opened:{state:true},groups:{state:true},
        group:{state:true},stage:{state:true},rows:{state:true},draft:{state:true},notice:{state:true},busy:{state:true},failed:{state:true}};
    createRenderRoot(){return this;}
    word(cs,en){return translationService.currentLanguage==='en'?en:cs;}
    disconnectedCallback(){this.stop?.();this.scope='';this.listenKey='';super.disconnectedCallback();}
    willUpdate() {
        const uid=auth.currentUser?.uid,id=this.lesson?.id,assigned=(this.lesson?.assignedToGroups||[]).filter(pathId);
        const scope=this.opened && uid && pathId(id)?JSON.stringify([uid,id,assigned,this.teacher]):'';
        if(scope!==this.scope) {
            this.stop?.();this.scope=scope;this.listenKey='';this.rows=null;this.groups=[];this.group='';this.notice='';this.busy=false;this.failed=false;
            this.stage=(this.lesson?.projectData?.milestones||[]).find(m=>pathId(m.id))?.id||'';
            if(scope)this.loadGroups(scope,uid,assigned);
        }
        const key=scope && this.group && pathId(this.stage)?JSON.stringify([scope,this.group,this.stage]):'';
        if(key===this.listenKey) return;
        this.stop?.();this.listenKey=key;this.rows=null;this.draft=undefined;this.version=undefined;this.notice='';this.busy=false;
        if(!key) return;
        const ref=collection(db,'lessons',id,'projectTeams',this.group,'milestones',this.stage,'handoffs');
        this.stop=onSnapshot(ref,snapshot=>{
            if(key!==this.listenKey)return;
            this.rows=snapshot.docs.map(item=>({...item.data(),id:item.id}));this.failed=false;
        },()=>{if(key===this.listenKey){this.failed=true;this.rows=[];}});
    }
    async loadGroups(scope,uid,assigned) {
        try {
            const enrolled=this.teacher?assigned:(await getDoc(doc(db,'users',uid))).data()?.memberOfGroups||[];
            const result=await Promise.all(assigned.filter(id=>enrolled.includes(id)).map(async id=>{
                const group=(await getDoc(doc(db,'groups',id))).data();
                const roster=[...(group?.studentIds||[]),...(group?.students||[])];
                if(group?.ownerId!==this.lesson?.ownerId || !(this.teacher?group.ownerId===uid:roster.includes(uid)))return null;
                return {id,title:group.name||group.title||id};
            }));
            if(scope!==this.scope)return;
            this.groups=result.filter(Boolean);this.group=this.groups[0]?.id||'';this.failed=false;
        } catch { if(scope===this.scope)this.failed=true; }
    }
    async persist(remove=false) {
        const uid=auth.currentUser?.uid,ctx=this.listenKey,text=(this.draft||'').trim();
        if(!ctx||!uid||this.teacher||this.busy||!this.roleId||(!remove&&!text)||this.rows===null)return;
        const own=this.rows.find(row=>row.id===uid);
        if(remove&&!own)return;
        const version=this.version??own?.version??0;
        const ref=doc(db,'lessons',this.lesson.id,'projectTeams',this.group,'milestones',this.stage,'handoffs',uid);
        const role=this.roleId;
        this.busy=true;this.notice='';
        try {
            await runTransaction(db,async tx=>{
                const snap=await tx.get(ref);
                if((snap.data()?.version||0)!==version)throw Error('conflict');
                if(remove)tx.delete(ref);
                else tx.set(ref,{roleId:role,text:text.slice(0,1200),version:version+1,updatedAt:serverTimestamp()});
            });
            if(ctx===this.listenKey){this.draft=undefined;this.version=undefined;this.notice=remove?this.word('Sdílení bylo ukončeno.','Sharing stopped.'):this.word('Předávka byla sdílena ve vybrané třídě.','The update was shared with the selected class.');}
        } catch(err){ if(ctx===this.listenKey)this.notice=err.message==='conflict'?this.word('Předávka se mezitím změnila. Uchovejte svůj text a znovu otevřete tuto etapu.','This update changed. Keep your text and reopen the milestone.'):this.word('Změnu se nepodařilo uložit.','Unable to save this update.'); }
        finally { if(ctx===this.listenKey)this.busy=false; }
    }
    render(){
        const project=this.lesson?.projectData||{},own=this.rows?.find(item=>item.id===auth.currentUser?.uid);
        return html`<details class="pr-sample" @toggle=${e=>this.opened=e.currentTarget.open}><summary>${this.word('Předávání práce v týmu','Team handoffs')}</summary>
            ${this.opened?html`<div class="pr-stack"><p class="pr-muted">${this.word('Zde si členové přiřazené třídy a vyučující předávají dílčí výsledek pro další roli. Písemné obhajoby a hodnocení zůstávají oddělené.','Class members and their teacher can share milestone work for the next role. Individual defences and grades stay separate.')}</p>
                ${this.failed?html`<p role="alert">${this.word('Sdílené předávky nelze načíst.','Shared handoffs could not be loaded.')}</p>`:nothing}
                ${!this.group?html`<p>${this.word('K předávání je potřeba členství v přiřazené třídě.','Membership in an assigned class is required.')}</p>`:html`<div class="pr-fields two">
                    <label class="pr-field">${this.word('Tým třídy','Class team')}<select @change=${e=>this.group=e.target.value}>${this.groups.map(g=>html`<option value=${g.id} ?selected=${g.id===this.group}>${g.title}</option>`)}</select></label>
                    <label class="pr-field">${this.word('Etapa předání','Handoff milestone')}<select @change=${e=>this.stage=e.target.value}>${(project.milestones||[]).filter(m=>pathId(m.id)).map(m=>html`<option value=${m.id} ?selected=${m.id===this.stage}>${m.title}</option>`)}</select></label>
                </div>
                ${this.rows?this.rows.length?this.rows.map(item=>html`<div class="pr-row"><div><strong>${project.roles?.find(r=>r.id===item.roleId)?.title || this.word('Role týmu','Team role')}</strong><p>${item.text}</p></div>${item.id===auth.currentUser?.uid?html`<span class="pr-tag">${this.word('Vaše předávka','Your handoff')}</span>`:nothing}</div>`):html`<p>${this.word('Tým zatím pro tuto etapu nic nesdílel.','No work shared for this milestone yet.')}</p>`:nothing}
                ${!this.teacher && this.rows && !this.failed?html`<label class="pr-field">${this.word('Co předáváte další roli?','What are you handing over to the next role?')}
                    <textarea rows="3" maxlength="1200" .value=${this.draft??own?.text??''} @input=${e=>{if(this.version===undefined)this.version=own?.version||0;this.draft=e.target.value;}}></textarea></label>
                    <div class="pr-actions"><button class="pr-btn primary" ?disabled=${this.busy||!this.draft?.trim()} @click=${()=>this.persist(false)}>${this.word('Sdílet předávku se třídou','Share handoff with class')}</button>
                        ${own?html`<button class="pr-btn" ?disabled=${this.busy} @click=${()=>this.persist(true)}>${this.word('Odvolat sdílení','Withdraw handoff')}</button>`:nothing}</div>`:nothing}`}
                <p role="status">${this.notice}</p></div>`:nothing}</details>`;
    }
}
customElements.define('project-handoff',ProjectHandoff);
