import '../../public/js/app.js';
import { translationService } from '../../public/js/utils/translation-service.js';
import {
  accounts,
  auth,
  onAuthStateChanged,
  previewPassword,
} from './preview-sdk.mjs';

const tools = document.getElementById('preview-accounts');
const signedIn = document.getElementById('preview-identity');
const secondRole = document.getElementById('preview-second-role');
const institution = document.getElementById('preview-institution');
const labels = {
  cs: {
    title: 'Testovací ANTE Academy', note: 'Ukázková data v tomto prohlížeči. Cloudová AI je vypnutá.',
    professor: 'Vstoupit jako ukázkový učitel', student: 'Vstoupit jako ukázkový student',
    institution: 'Správa ukázkové školy', openStudent: 'Otevřít studenta ve druhé kartě', openTeacher: 'Otevřít učitele ve druhé kartě'
  },
  en: {
    title: 'ANTE Academy preview', note: 'Sample data on this browser. Cloud AI is off.',
    professor: 'Enter as the sample teacher', student: 'Enter as the sample student',
    institution: 'Manage sample school', openStudent: 'Open student view in another tab', openTeacher: 'Open teacher view in another tab'
  },
  'pt-br': {
    title: 'Ambiente de teste da ANTE Academy', note: 'Dados de exemplo neste navegador. A IA na nuvem está desativada.',
    professor: 'Entrar como professor de exemplo', student: 'Entrar como estudante de exemplo',
    institution: 'Administrar a escola de exemplo', openStudent: 'Abrir a visão do estudante em outra aba', openTeacher: 'Abrir a visão do professor em outra aba'
  }
};
const pageUrl = new URL(location.href);
let requestedRole = pageUrl.searchParams.get('previewRole');
if (requestedRole !== null) {
  pageUrl.searchParams.delete('previewRole');
  history.replaceState(history.state, '', pageUrl);
  if (!Object.hasOwn(accounts, requestedRole) || auth.currentUser) requestedRole = null;
}
function updateBar() {
  const language = labels[translationService.currentLanguage] || labels.cs;
  const user = auth.currentUser;
  document.querySelector('#preview-bar strong').textContent = language.title;
  document.getElementById('preview-note').textContent = language.note;
  for (const button of tools.querySelectorAll('button[data-role]'))
    button.textContent = language[button.dataset.role];
  signedIn.textContent = user ? ' · ' + user.displayName : '';
  secondRole.hidden = !user;
  institution.hidden = user?.role !== 'professor';
  institution.textContent = language.institution;
  if (user) {
    const target = user.role === 'professor' ? 'student' : 'professor';
    secondRole.href = '/?previewRole=' + target;
    secondRole.textContent = target === 'student' ? language.openStudent : language.openTeacher;
  }
}
function prepareForm(view) {
  const identity = accounts[view?._selectedRole];
  const email = view?.querySelector('#login-email'),
    password = view?.querySelector('#login-password');
  if (!identity || !email || !password) return;
  email.readOnly = password.readOnly = true;
  email.value = identity.email;
  password.value = previewPassword;
}
function observeLogin() {
  const view = document.querySelector('login-view');
  tools.hidden = !view || Boolean(auth.currentUser);
  prepareForm(view);
  if (view && requestedRole) {
    const role = requestedRole;
    requestedRole = null;
    enterAs(view, role);
  }
}
async function enterAs(view, role) {
  view._selectRole(role);
  await view.updateComplete;
  prepareForm(view);
  view.querySelector('#login-email')?.form.requestSubmit();
}
const watchLogin = new MutationObserver(observeLogin);
watchLogin.observe(document.getElementById('app-container'), {
  childList: true,
  subtree: true,
});
translationService.subscribe(updateBar);
onAuthStateChanged(auth, () => {
  observeLogin();
  updateBar();
});
tools.addEventListener('click', async (event) => {
  const button = event.target.closest('button[data-role]');
  if (!button) return;
  const view = document.querySelector('login-view');
  if (!view) return;
  await enterAs(view, button.dataset.role);
});

// The original Telegram link addresses the pilot bot. A private UI preview
// may launch Adaptio and REFLEXE but cannot direct a test conversation to that bot.
document.addEventListener(
  'click',
  (event) => {
    const anchor = event
      .composedPath()
      .find((node) => node instanceof HTMLAnchorElement);
    if (anchor && new URL(anchor.href).hostname === 't.me') {
      event.preventDefault();
      alert('Propojení s Telegramem je v testovací verzi vypnuté.');
    }
  },
  true,
);
