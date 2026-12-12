import {LitElement,html,nothing} from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import {moduleLabels} from '../../shared/module-directory.mjs';
import {teacherSpaceFor,isTeacherNotice} from '../../shared/teacher-spaces.mjs';
import {studioIcon} from '../../components/studio-icon.js';
import {handleLogout} from '../../auth.js';
import {auth} from '../../firebase-init.js';
import {Localized} from '../../utils/localization-mixin.js';
import {translationService,SUPPORTED_LANGUAGES} from '../../utils/translation-service.js';
import '../../components/teaching-companion.js';

class ProfessorHeader extends Localized(LitElement) {
  static properties={menuOpen:{type:Boolean},currentView:{type:String},record:{attribute:false},lessons:{attribute:false}};
  createRenderRoot(){return this;}
  render(){
    const space=teacherSpaceFor(this.currentView), user=auth.currentUser;
    const current=isTeacherNotice(this.currentView)?this.t('cabinet.notifications'):space?.id===this.currentView?this.t('cabinet.'+space.id):moduleLabels[this.currentView]?this.t(moduleLabels[this.currentView]):this.t('studio.title');
    const label=user?.displayName || user?.email || this.t('header.roleProfessor');
    return html`<header data-tour="header-start" class="cabinet-bar">
      <div class="cabinet-location"><button class="cabinet-menu-toggle" @click=${()=>this.dispatchEvent(new CustomEvent('open-teacher-menu',{bubbles:true}))} aria-label=${this.t('teacher_tools.menu')} aria-haspopup="dialog" aria-controls="teacher-mobile-menu" aria-expanded=${String(!!this.menuOpen)}>${studioIcon('menu')}</button>
      <nav class="workbench-trail" aria-label=${this.t('studio.title')}>${space && space.id!==this.currentView?html`<a href=${space.href}>${this.t('cabinet.'+space.id)}</a><span aria-hidden="true">/</span>`:nothing}<strong aria-current="page">${current}</strong></nav></div>
      <div class="cabinet-tools"><ante-teaching-companion .view=${this.currentView} .record=${this.record} .lessons=${this.lessons}></ante-teaching-companion>
        <a class="cabinet-bell" href="#notifications" aria-label=${this.t('cabinet.notifications')} title=${this.t('cabinet.notifications')}>${studioIcon('bell')}</a>
        <details class="cabinet-account" @keydown=${e=>{if(e.key==='Escape'){e.currentTarget.open=false;e.currentTarget.querySelector('summary')?.focus();}}}><summary aria-label=${this.t('cabinet.account')} title=${label}>${(label.trim()[0]||'A').toUpperCase()}</summary>
          <div class="cabinet-account-panel"><strong>${label}</strong><small>${user?.email}</small><label>${this.t('studio.language')}<select aria-label=${this.t('studio.language')} @change=${e=>translationService.changeLanguage(e.target.value)}>${SUPPORTED_LANGUAGES.map(l=>html`<option value=${l.code} ?selected=${l.code===this._currentLang}>${l.name}</option>`)}</select></label>
            <ante-theme-switch></ante-theme-switch><button type="button" @click=${handleLogout}>${studioIcon('signout')}${this.t('header.logout')}</button></div>
        </details></div>
    </header>`;
  }
}
customElements.define('professor-header',ProfessorHeader);
