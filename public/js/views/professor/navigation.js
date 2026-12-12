import {LitElement, html, nothing} from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import {Localized} from '../../utils/localization-mixin.js';
import {isPlatformAdmin} from '../../utils/legacy-access.mjs';
import {auth} from '../../firebase-init.js';
import {teacherSpaces, teacherSpaceFor} from '../../shared/teacher-spaces.mjs';
import {studioIcon} from '../../components/studio-icon.js';

class ProfessorNavigation extends Localized(LitElement) {
  static properties = {currentView:{type:String}};
  createRenderRoot() { return this; }
  render() {
    const active = teacherSpaceFor(this.currentView)?.id;
    return html`<aside class="cabinet-rail" data-tour="navigation-start">
      <a href="#dashboard" class="cabinet-wordmark" aria-label="ANTE Studio"><span class="cabinet-monogram" aria-hidden="true">A</span><span>ANTE <em>Studio</em></span></a>
      <nav class="cabinet-nav" aria-label=${this.t('cabinet.spaces')}>
        ${teacherSpaces.map(space=>html`<a class="nav-item" data-view=${space.id} aria-current=${active===space.id?'page':nothing} href=${space.href}>${studioIcon(space.icon)}<span>${this.t('cabinet.'+space.id)}</span></a>`)}
      </nav>
      ${isPlatformAdmin(auth.currentUser)?html`<a class="cabinet-admin" href="#admin-dashboard">${studioIcon('settings')}${this.t('nav.admin')}</a>`:nothing}
    </aside>`;
  }
}
customElements.define('professor-navigation', ProfessorNavigation);
