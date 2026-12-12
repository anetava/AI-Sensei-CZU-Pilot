import { LitElement, html, nothing } from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import { signInWithEmailAndPassword, updateProfile } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { httpsCallable } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-functions.js";
import { auth, functions } from '../firebase-init.js';
import { showToast } from '../utils/utils.js';
import { translationService, SUPPORTED_LANGUAGES } from '../utils/translation-service.js';
import { Localized } from '../utils/localization-mixin.js';

export class LoginView extends Localized(LitElement) {
    static properties = {
        _selectedRole: { state: true, type: String },
        _isRegistering: { state: true, type: Boolean },
        _isLoading: { state: true, type: Boolean },
        _error: { state: true, type: String }
    };

    constructor() {
        super();
        this._selectedRole = null; // null | 'professor' | 'student'
        this._isRegistering = false;
        this._isLoading = false;
        this._error = '';
    }

    createRenderRoot() { return this; }

    _selectRole(role) {
        this._selectedRole = role;
        this._isRegistering = false;
        this._error = '';
    }

    _backToRoles() {
        this._selectedRole = null;
        this._error = '';
    }

    _toggleMode(e) {
        e.preventDefault();
        if (this._selectedRole !== 'student') {
            this._isRegistering = false;
            return;
        }
        this._isRegistering = !this._isRegistering;
        this._error = '';
    }

    async _handleLogin(e) {
        e.preventDefault();
        const email = this.renderRoot.querySelector('#login-email').value;
        const password = this.renderRoot.querySelector('#login-password').value;

        this._isLoading = true;
        this._error = '';

        try {
            await signInWithEmailAndPassword(auth, email, password);
            // onAuthStateChanged in app.js handles redirect
        } catch (error) {
            console.error("Error signing in:", error);
            let message = this.t('auth.error_login_generic');
            switch (error.code) {
                case 'auth/invalid-credential':
                case 'auth/user-not-found':
                case 'auth/wrong-password':
                    message = this.t('auth.error_invalid_credential');
                    break;
                case 'auth/invalid-email':
                    message = this.t('auth.error_invalid_email');
                    break;
                case 'auth/too-many-requests':
                    message = this.t('auth.error_too_many_requests');
                    break;
                case 'auth/user-disabled':
                    message = this.t('auth.error_user_disabled');
                    break;
            }
            this._error = message;
        } finally {
            this._isLoading = false;
        }
    }

    async _handleRegister(e) {
        e.preventDefault();
        if (this._selectedRole !== 'student') return;
        const email = this.renderRoot.querySelector('#register-email').value;
        const password = this.renderRoot.querySelector('#register-password').value;
        const name = this.renderRoot.querySelector('#register-name').value;

        if (!name || name.trim().length < 2) {
            this._error = this.t('auth.error_name_required');
            return;
        }

        const role = 'student';

        this._isLoading = true;
        this._error = '';

        try {
            const registerUserWithRole = httpsCallable(functions, 'registerUserWithRole');
            await registerUserWithRole({ email, password, role, displayName: name });
            
            const userCredential = await signInWithEmailAndPassword(auth, email, password);
            
            // Okamžitá aktualizácia profilu
            await updateProfile(userCredential.user, {
                displayName: name
            });

            // Force refresh token to get the new custom claims (role) immediately
            if (auth.currentUser) {
                await auth.currentUser.getIdToken(true);
            }
            showToast(this.t('auth.success_register'), 'success');
        } catch (error) {
            console.error("Error during registration:", error);
            let message = this.t('auth.error_register_generic');
            const errorCode = error.details?.errorCode;
            switch (errorCode) {
                case 'auth/email-already-in-use':
                    message = this.t('auth.error_email_in_use');
                    break;
                case 'auth/weak-password':
                    message = this.t('auth.error_weak_password');
                    break;
                case 'auth/invalid-email':
                    message = this.t('auth.error_invalid_email');
                    break;
                default:
                    message = error.message || message;
            }
            this._error = message;
        } finally {
            this._isLoading = false;
        }
    }

    renderRoleSelection() {
        return html`<section class="studio-role-picker" aria-labelledby="studio-role-heading">
            <h2 id="studio-role-heading">${this.t('auth.role_selection')}</h2>
            <div class="studio-roles">
                <button type="button" class="studio-role-button" @click=${() => this._selectRole('professor')}>
                    <span>${this.t('auth.role_professor')}</span><span aria-hidden="true">→</span>
                </button>
                <button type="button" class="studio-role-button" @click=${() => this._selectRole('student')}>
                    <span>${this.t('auth.role_student')}</span><span aria-hidden="true">→</span>
                </button>
            </div>
        </section>`;
    }

    renderLoginForm() {
        const isProfessor = this._selectedRole === 'professor';
        const accentColor = isProfessor ? 'indigo' : 'green';
        const titleKey = isProfessor ? 'auth.login_as_professor' : 'auth.login_as_student';

        return html`
            <div class="w-full max-w-md space-y-8 animate-fade-in">
                <button @click=${this._backToRoles} class="text-sm font-bold text-slate-400 hover:text-slate-700 flex items-center transition-colors mb-4">
                    <svg class="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg>
                    ${this.t('auth.back_to_roles')}
                </button>

                <div class="text-center lg:text-left">
                     <h2 class="text-3xl font-bold text-slate-900">${this._isRegistering ? this.t('auth.create_account') : this.t(titleKey)}</h2>
                     <p class="text-slate-500 mt-2">${this._isRegistering ? '' : this.t('auth.welcome_desc')}</p>
                </div>

                <div class="${this._isRegistering ? 'hidden' : 'block'} animate-fade-in">
                    <form @submit=${this._handleLogin} class="space-y-5">
                        <div class="space-y-1">
                            <label for="login-email" class="text-sm font-medium text-slate-700">${this.t('auth.email_label')}</label>
                            <input type="email" id="login-email" placeholder="${this.t('auth.email_placeholder')}" autocomplete="email" required
                                class="${isProfessor ? 'focus:ring-indigo-500' : 'focus:ring-green-500'} w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:border-transparent transition-all">
                        </div>
                        <div class="space-y-1">
                            <label for="login-password" class="text-sm font-medium text-slate-700">${this.t('auth.password_label')}</label>
                            <input type="password" id="login-password" placeholder="${this.t('auth.password_placeholder')}" autocomplete="current-password" required
                                class="${isProfessor ? 'focus:ring-indigo-500' : 'focus:ring-green-500'} w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:border-transparent transition-all">
                        </div>

                        ${this._error ? html`
                        <div class="bg-red-50 text-red-600 text-sm p-3 rounded-lg flex items-center gap-2">
                            <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                            <span>${this._error}</span>
                        </div>` : ''}

                        <button type="submit" ?disabled=${this._isLoading}
                            class="${isProfessor ? 'bg-gradient-to-r from-indigo-600 to-indigo-500 hover:from-indigo-700 hover:to-indigo-600' : 'bg-gradient-to-r from-green-600 to-green-500 hover:from-green-700 hover:to-green-600'} w-full text-white font-bold py-3 px-4 rounded-xl shadow-lg hover:shadow-xl transform hover:-translate-y-0.5 transition-all duration-200 disabled:opacity-50">
                            ${this._isLoading ? this.t('common.loading') : this.t('auth.login_btn')}
                        </button>
                    </form>

                    <div class="mt-6 text-center">
                        ${isProfessor ? html`<p class="text-sm text-slate-600">${this.t('studio.teacher_account')}</p>` : html`
                        <p class="text-slate-600">
                            ${this.t('auth.no_account')}
                            <a href="#" @click=${this._toggleMode} class="text-green-700 hover:text-green-800 font-bold hover:underline transition-colors">${this.t('auth.register_link')}</a>
                        </p>`}
                    </div>
                </div>

                <div class="${this._isRegistering ? 'block' : 'hidden'} animate-fade-in">
                    <form @submit=${this._handleRegister} class="space-y-5">
                        
                        <div class="space-y-1">
                            <label for="register-name" class="text-sm font-medium text-slate-700">${this.t('auth.name_label')}</label>
                            <input type="text" id="register-name" placeholder="${this.t('auth.name_placeholder')}" autocomplete="name" required
                                class="${isProfessor ? 'focus:ring-indigo-500' : 'focus:ring-green-500'} w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:border-transparent transition-all">
                        </div>

                        <div class="space-y-1">
                            <label for="register-email" class="text-sm font-medium text-slate-700">${this.t('auth.email_label')}</label>
                            <input type="email" id="register-email" placeholder="${this.t('auth.email_placeholder')}" autocomplete="email" required
                                class="${isProfessor ? 'focus:ring-indigo-500' : 'focus:ring-green-500'} w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:border-transparent transition-all">
                        </div>
                        <div class="space-y-1">
                            <label for="register-password" class="text-sm font-medium text-slate-700">${this.t('auth.password_label')}</label>
                            <input type="password" id="register-password" placeholder="${this.t('auth.password_placeholder')}" autocomplete="new-password" required
                                class="${isProfessor ? 'focus:ring-indigo-500' : 'focus:ring-green-500'} w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:border-transparent transition-all">
                        </div>

                        ${this._error ? html`
                        <div class="bg-red-50 text-red-600 text-sm p-3 rounded-lg flex items-center gap-2">
                                <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                            <span>${this._error}</span>
                        </div>` : ''}

                        <button type="submit" ?disabled=${this._isLoading}
                            class="${isProfessor ? 'bg-gradient-to-r from-amber-600 to-amber-500 hover:from-amber-700 hover:to-amber-600' : 'bg-gradient-to-r from-green-600 to-green-500 hover:from-green-700 hover:to-green-600'} w-full text-white font-bold py-3 px-4 rounded-xl shadow-lg hover:shadow-xl transform hover:-translate-y-0.5 transition-all duration-200 disabled:opacity-50">
                            ${this._isLoading ? this.t('common.loading') : this.t('auth.register_btn')}
                        </button>
                    </form>
                        <div class="mt-6 text-center">
                        <p class="text-slate-600">
                            ${this.t('auth.have_account')}
                            <a href="#" @click=${this._toggleMode} class="${isProfessor ? 'text-indigo-700 hover:text-indigo-800' : 'text-green-700 hover:text-green-800'} font-bold hover:underline transition-colors">${this.t('auth.login_link')}</a>
                        </p>
                    </div>
                </div>

                <p class="text-center text-xs text-slate-400 mt-8">
                    ${this.t('auth.footer_rights')}
                </p>
            </div>
        `;
    }

    render() {
        return html`<div class="studio-entry">
            <header class="ante-login-identity">
                <span class="studio-brand"><i class="via-sigil" aria-hidden="true"></i><strong>${this.t('common.app_name')}</strong></span>
                <div class="growth-actions"><ante-theme-switch></ante-theme-switch><label class="ante-language">
                    <span>${this.t('studio.language')}</span>
                    <select aria-label=${this.t('studio.language')} @change=${event => translationService.changeLanguage(event.target.value)}>
                        ${SUPPORTED_LANGUAGES.map(lang => html`<option value=${lang.code} ?selected=${lang.code === this._currentLang}>${lang.name}</option>`)}
                    </select>
                </label></div>
            </header>
            <main class="studio-entry-main" data-form=${this._selectedRole ? 'open' : 'closed'}>
                <div class="studio-entry-content">
                    ${this._selectedRole ? this.renderLoginForm() : html`
                        <h1>${this.t('auth.entry_heading')}</h1>
                        <p class="studio-lede">${this.t('auth.branding_desc')}</p>
                        ${this.renderRoleSelection()}
                    `}
                </div>
                <div class="studio-entry-photo" aria-hidden="true">
                    <img src="/ante-classroom.webp" width="1500" height="1000" alt="" fetchpriority="high">
                </div>
            </main>
        </div>`;
    }
}
customElements.define('login-view', LoginView);
