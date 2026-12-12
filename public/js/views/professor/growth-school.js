import { LitElement, html, nothing } from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import '../../components/module-guide.js';
import { professionalJourneys } from '../../shared/journeys/professional.mjs';

const fieldsOf = form => Object.fromEntries(new FormData(form));
const roleLabel = {induction:'Uvádění začínajícího učitele',placement:'Provázení při pedagogické praxi'};
const materialTypes = {material:'Metodický materiál','lesson-study':'Lesson Study',workshop:'Interní workshop',project:'Společný projekt'};
const uuid = () => crypto.randomUUID();

export class GrowthSchool extends LitElement {
    static properties = {api:{attribute:false},school:{attribute:false},uid:{type:String},view:{type:String},
        archive:{state:true},pairs:{state:true},selected:{state:true},rows:{state:true},opened:{state:true},comments:{state:true},
        busy:{state:true},loading:{state:true},error:{state:true},status:{state:true},term:{state:true}};
    createRenderRoot(){return this;}
    constructor(){super();this.archive=[];this.pairs=[];this.rows=[];this.comments=[];this.term='';this.selected='';this.opened='';this.epoch=0;}
    updated(changed){if(['api','school','view'].some(k=>changed.has(k)) && this.school && this.api){this.selected='';this.opened='';this.load();}}
    disconnectedCallback(){this.epoch++;super.disconnectedCallback();}
    async load(){
        const ticket=++this.epoch;
        this.error='';this.loading=true;
        try{
            let pairs=[],rows=[],comments=[],archive=[];
            if(this.view==='mentor'){
                pairs=await this.api.pairs(this.school);
                const pair=pairs.find(p=>p.teacherId===this.selected) || pairs[0];
                if(pair) rows=await this.api.meetings(this.school,pair);
                const allOwn=await this.api.ownMeetings(this.school);
                const active=pairs.find(p=>p.teacherId===this.uid);
                archive=allOwn.filter(r=>!active || active.mentorId!==r.mentorId || (active.assignedAt?.toMillis()||0)!==(r.pairedAt?.toMillis()||0));
                if(ticket===this.epoch)this.selected=pair?.teacherId || '';
            }else if(this.view==='community'){
                rows=await this.api.community(this.school);
                if(this.opened && rows.some(r=>r.id===this.opened)) comments=await this.api.comments(this.school,this.opened);
            }else rows=await this.api.offers(this.school);
            if(ticket===this.epoch){this.pairs=pairs;this.rows=rows;this.comments=comments;this.archive=archive;}
        }catch(e){if(ticket===this.epoch)this.error=e.message || 'Načtení se nezdařilo.';}
        finally{if(ticket===this.epoch)this.loading=false;}
    }
    async act(task,text,form){
        if(this.busy)return;this.busy=true;this.error='';this.status='';
        try{await task();if(!this.isConnected)return;form?.reset();this.status=text;await this.load();}
        catch(e){if(this.isConnected)this.error=e.message || 'Uložení se nezdařilo.';}
        finally{this.busy=false;}
    }
    label(text,name,value='',required=false,tag='textarea'){
        return html`<label>${text}${tag==='textarea' ? html`<textarea name=${name} maxlength="4000" ?required=${required} .value=${value}></textarea>` :
            html`<input name=${name} type=${tag} maxlength="200" ?required=${required} .value=${value}>`}</label>`;
    }
    choose(id){this.selected=id;this.load();}
    mentor(){
        const pair=this.pairs.find(p=>p.teacherId===this.selected);
        if(!pair)return html`<p class="growth-note">Zatím nemáte přiřazenou mentorskou dvojici. Přiřazení provádí vedení školy.</p>`;
        const own=pair.teacherId===this.uid;
        return html`<p class="growth-note">Sdílený zápis čtete Vy a osoba v této dvojici. Soukromé rozvojové záznamy zůstávají ve Vašem kabinetu.</p>
        <label>Mentorská dvojice<select .value=${this.selected} @change=${e=>this.choose(e.target.value)}>
            ${this.pairs.map(p=>html`<option value=${p.teacherId}>${roleLabel[p.kind]} · ${p.teacherId===this.uid?(p.mentorName || 'můj plán'):(p.teacherName || 'přidělený účastník')}</option>`)}
        </select></label>
        ${own ? html`<form class="growth-form" @submit=${e=>{e.preventDefault();const f=e.currentTarget,fields=fieldsOf(f);this.act(()=>this.api.newMeeting(this.school,pair,uuid(),fields),'Zápis byl zpřístupněn přidělenému mentorovi.',f);}}>
        <h3>Nový sdílený zápis</h3>${this.label('Téma setkání','title','',true,'text')}
        ${this.label('Cíl a kritérium pozorování','criterion','',true)}${this.label('Co bylo pozorováno','observation')}
        ${this.label('Reflexe určená mentorovi','reflection')}${this.label('Dohodnutý krok','step')}
        ${this.label('Termín dalšího setkání','due','','','date')}
        <button class="growth-primary" ?disabled=${this.busy}>Sdílet s přiděleným mentorem</button></form>`:nothing}
        <h3>Společné zápisy</h3>${!this.rows.length?html`<p>Zatím nebyl sdílen žádný zápis.</p>`:nothing}
        ${this.rows.map(row=>html`<article class="growth-record"><h4>${row.title}</h4>
        <dl>${Object.entries({criterion:'Cíl',observation:'Pozorování',reflection:'Reflexe',step:'Dohodnutý krok',due:'Termín',feedback:'Zpětná vazba mentora',recommendation:'Doporučení',verification:'Ověření pokroku'}).filter(([k])=>row[k]).map(([k,v])=>html`<dt>${v}</dt><dd>${row[k]}</dd>`)}</dl>
        <details><summary>${own?'Upravit sdílený krok':'Připojit zpětnou vazbu'}</summary>
        <form class="growth-form" @submit=${e=>{e.preventDefault();this.act(()=>this.api.editMeeting(this.school,pair,row,fieldsOf(e.target)),'Společný zápis byl aktualizován.');}}>
        ${(own?[['reflection','Reflexe'],['step','Dohodnutý krok'],['due','Termín']]:[['feedback','Zpětná vazba'],['recommendation','Doporučený krok'],['verification','Jak byl pokrok ověřen']]).map(([k,v])=>this.label(v,k,row[k],false,k==='due'?'date':'textarea'))}
        <button class="growth-primary" ?disabled=${this.busy}>Uložit společný zápis</button></form></details>
        ${own?html`<details><summary>Ukončit sdílení</summary><p>Tím odstraníte tento společný zápis včetně reakcí z obou kabinetů.</p><button class="growth-secondary" ?disabled=${this.busy} @click=${()=>this.act(()=>this.api.withdraw(this.school,pair,row),'Sdílený zápis byl odstraněn.')}>Odstranit společný zápis</button></details>`:nothing}</article>`)}`;
    }
    community(){
        const needle=this.term.trim().toLocaleLowerCase('cs');
        const rows=this.rows.filter(r=>[r.title,r.body,materialTypes[r.category]].join(' ').toLocaleLowerCase('cs').includes(needle));
        return html`<label>Hledat ve školních materiálech<input type="search" .value=${this.term} @input=${e=>{this.term=e.target.value;}}></label>
        <form class="growth-form" @submit=${e=>{e.preventDefault();const f=e.currentTarget;this.act(()=>this.api.saveMaterial(this.school,uuid(),0,fieldsOf(f)),'Příspěvek je dostupný pedagogům této školy.',f);}}>
        <h3>Sdílet s pedagogickým týmem</h3>${this.label('Název příspěvku','title','',true,'text')}
        <label>Druh spolupráce<select name="category">${Object.entries(materialTypes).map(([v,l])=>html`<option value=${v}>${l}</option>`)}</select></label>
        ${this.label('Materiál nebo plán společné práce','body','',true)}
        <button class="growth-primary" ?disabled=${this.busy}>Zveřejnit ve sborovně</button></form>
        <h3>Školní materiály a spolupráce</h3>${!rows.length?html`<p>Žádný sdílený příspěvek neodpovídá výběru.</p>`:nothing}
        ${rows.map(r=>html`<article class="growth-record"><p class="growth-meta">${materialTypes[r.category]}</p><h4>${r.title}</h4><p>${r.body}</p>
        <button class="growth-secondary" @click=${()=>{this.opened=this.opened===r.id?'':r.id;this.load();}}>${this.opened===r.id?'Zavřít diskusi':'Otevřít diskusi'}</button>
        ${r.authorId===this.uid ? html`<details><summary>Správa příspěvku</summary><button class="growth-secondary" @click=${()=>this.act(()=>this.api.removeMaterial(this.school,r),'Příspěvek už není dostupný ve sborovně.')}>Stáhnout můj příspěvek</button></details>`:nothing}
        ${this.opened===r.id?html`<ul>${this.comments.map(c=>html`<li>${c.message}</li>`)}</ul>
        <form class="growth-form" @submit=${e=>{e.preventDefault();const f=e.currentTarget;this.act(()=>this.api.comment(this.school,r.id,fieldsOf(f).message),'Reakce byla uložena.',f);}}>
        ${this.label('Kolegiální zpětná vazba','message','',true)}<button class="growth-primary" ?disabled=${this.busy}>Přidat reakci</button></form>`:nothing}</article>`)}`;
    }
    placements(){
        const partner=this.school.role==='instructor';
        return html`${partner?html`<form class="growth-form" @submit=${e=>{e.preventDefault();const f=e.currentTarget;this.act(()=>this.api.createOffer(this.school,uuid(),fieldsOf(f)),'Nabídka čeká na schválení vedením školy.',f);}}>
        <h3>Nabídnout odbornou stáž nebo školení</h3>${this.label('Název nabídky','title','',true,'text')}${this.label('Pracoviště, náplň a domluva účasti','body','',true)}${this.label('Termín','date','','','date')}
        <button class="growth-primary" ?disabled=${this.busy}>Předat škole ke schválení</button></form>`:nothing}
        <h3>${partner?'Moje nabídky':'Schválené nabídky partnerských pracovišť'}</h3>
        ${!this.rows.length?html`<p>Zatím nejsou dostupné žádné nabídky.</p>`:nothing}
        ${this.rows.map(r=>html`<article class="growth-record"><h4>${r.title}</h4><p>${r.body}</p><p class="growth-meta">${r.date} · ${({proposed:'Čeká na schválení',approved:'Schváleno školou',declined:'Vráceno firmě'})[r.status]}</p></article>`)}`;
    }
    guide(){
        const role=this.school?.role;
        const pair=this.pairs.find(p=>p.teacherId===this.selected);
        let guide,step;
        if(this.view==='mentor'){
            if(pair && pair.teacherId!==this.uid){
                guide=professionalJourneys.mentorReview;step=this.rows.length?'respond':'read';
            }else{
                guide=role==='student'?professionalJourneys.trainee:professionalJourneys.mentor;
                step=!pair?'pair':this.rows.length?'follow':'share';
            }
        }else if(this.view==='community'){
            guide=professionalJourneys.community;step=this.opened?'discuss':'write';
        }else if(role==='instructor'){
            guide=professionalJourneys.partner;step=this.rows.length?'check':'propose';
        }else{
            guide=professionalJourneys.placements;step=this.rows.length?'arrange':'find';
        }
        return html`<ante-module-guide .guide=${guide} .step=${step} audience=${role==='student'?'student':'teacher'}></ante-module-guide>`;
    }
    render(){
        if(!this.school)return html`${this.guide()}<p class="growth-note">Pro tuto část je potřeba členství ve škole.</p>`;
        return html`${this.loading?nothing:this.guide()}<div class="growth-section"><p class="growth-meta">${this.school.name}</p>
        ${this.error?html`<p role="alert" class="growth-error">${this.error} <button type="button" class="growth-secondary" @click=${this.load}>Obnovit</button></p>`:nothing}
        <p role="status" class="growth-status">${this.loading?'Načítání…':this.status}</p>
        ${this.loading?nothing:this.view==='mentor'?html`${this.mentor()}${this.archive.length?html`<section class="growth-section"><h3>Moje zápisy z ukončeného mentoringu</h3>${this.archive.map(r=>html`<details><summary>${r.title}</summary><p>${r.reflection}</p><p>${r.feedback}</p><button class="growth-secondary" @click=${()=>this.act(()=>this.api.withdraw(this.school,{teacherId:this.uid},r),'Zápis byl odstraněn.')}>Odstranit můj archivovaný zápis</button></details>`)}</section>`:nothing}`:this.view==='community'?this.community():this.placements()}</div>`;
    }
}
customElements.define('growth-school',GrowthSchool);
