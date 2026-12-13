import '../../public/js/app.js';
import { studioExamples } from '../../public/js/project-lab/studio-examples.mjs';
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
    title: 'Testovací ANTE Studio', note: 'Ukázková data v tomto prohlížeči. Cloudová AI je vypnutá.',
    professor: 'Vstoupit jako ukázkový učitel', student: 'Vstoupit jako ukázkový student',
    institution: 'Správa ukázkové školy', openStudent: 'Otevřít studenta ve druhé kartě', openTeacher: 'Otevřít učitele ve druhé kartě'
  },
  en: {
    title: 'ANTE Studio preview', note: 'Sample data on this browser. Cloud AI is off.',
    professor: 'Enter as the sample teacher', student: 'Enter as the sample student',
    institution: 'Manage sample school', openStudent: 'Open student view in another tab', openTeacher: 'Open teacher view in another tab'
  },
  'pt-br': {
    title: 'Ambiente de teste do ANTE Studio', note: 'Dados de exemplo neste navegador. A IA na nuvem está desativada.',
    professor: 'Entrar como professor de exemplo', student: 'Entrar como estudante de exemplo',
    institution: 'Administrar a escola de exemplo', openStudent: 'Abrir a visão do estudante em outra aba', openTeacher: 'Abrir a visão do professor em outra aba'
  }
};
const pageUrl = new URL(location.href);
const pendingRoleKey = 'ante-original-preview-pending-role';
const [entry, roleInLink, ...path] = pageUrl.hash.slice(1).split('/');
const preset = entry === 'ukazka' && Object.hasOwn(accounts,roleInLink) ? roleInLink : null;
const templates = new Set(studioExamples.map(example=>example.id));
const roleRoutes = new Set(['dashboard','teaching','learners','resources','adaptio','adaptio/mentor','case-studio','university','practice','project-editor','student/dashboard','student/practice','student/cases','leadership','partner','career','talent']);
function defaultRoute(role) {
  if (accounts[role]?.careerDesk) return role === 'employer' ? 'talent' : 'career';
  if (role === 'director') return 'leadership';
  if (role === 'instructor') return 'partner';
  return accounts[role]?.role === 'professor' ? 'dashboard' : 'student/dashboard';
}
function roleLink(role,route='') {
  return '/#ukazka/'+role+(route ? '/'+route : '');
}
if (preset) {
  // Retain the requested sample identity across a reload until the original sign-in completes.
  sessionStorage.setItem(pendingRoleKey,preset);
  const target=path.join('/');
  const state={...history.state};
  if (preset === 'professor' && templates.has(target)) {
    state.anteProjectTemplate=target;
    pageUrl.hash='project-editor';
  } else {
    delete state.anteProjectTemplate;
    pageUrl.hash=roleRoutes.has(target) ? target : defaultRoute(preset);
  }
  history.replaceState(state,'',pageUrl);
}
window.addEventListener('hashchange',()=>{
  if (location.hash.startsWith('#ukazka/') || location.hash==='#career-join' || location.hash==='#open-career') location.reload();
});
const linkedRole = preset || pageUrl.searchParams.get('previewRole') || sessionStorage.getItem(pendingRoleKey);
let requestedRole = Object.hasOwn(accounts, linkedRole) ? linkedRole : null;
function clearRoleLink() {
  if (sessionStorage.getItem(pendingRoleKey) === linkedRole) sessionStorage.removeItem(pendingRoleKey);
  const url = new URL(location.href);
  if (!url.searchParams.has('previewRole')) return;
  url.searchParams.delete('previewRole');
  history.replaceState(history.state, '', url);
}
if (!requestedRole || auth.currentUser?.uid === accounts[requestedRole].uid) {
  requestedRole = null;
  clearRoleLink();
} else if (auth.currentUser) {
  sessionStorage.removeItem('ante-original-preview-account-v1');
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
  institution.hidden = user?.uid !== accounts.director.uid;
  institution.textContent = language.institution;
  if (user && ([accounts.candidate.uid,accounts.employer.uid].includes(user.uid)||pageUrl.searchParams.get('careerDesk')==='1')){
    const candidate=user.uid!==accounts.employer.uid;
    secondRole.href=roleLink(candidate?'employer':'candidate');
    const words={cs:['Otevřít firmu ve druhé kartě','Otevřít zájemce ve druhé kartě'],en:['Open employer in another tab','Open candidate in another tab'],'pt-br':['Abrir empresa em outra aba','Abrir candidato em outra aba']};
    secondRole.textContent=(words[translationService.currentLanguage]||words.cs)[candidate?0:1];
  } else if (user) {
    const target = user.role === 'professor' ? 'student' : 'professor';
    secondRole.href = roleLink(target);
    secondRole.textContent = target === 'student' ? language.openStudent : language.openTeacher;
  }
}
let demoChoice=null;
function prepareForm(view) {
  const identity = accounts[demoChoice || view?._selectedRole];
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
  demoChoice=role;
  view._selectRole(accounts[role].role);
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
onAuthStateChanged(auth, user => {
  if (user && user.uid === accounts[linkedRole]?.uid) clearRoleLink();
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

const schoolRoles=document.querySelector('#school-roles');
schoolRoles.addEventListener('change',()=>{
  const key=schoolRoles.value;
  if(!Object.hasOwn(accounts,key))return;
  const desk=({director:'leadership',instructor:'partner'})[key];
  const route=accounts[key].careerDesk ? defaultRoute(key) : desk || (key==='mentor'?'adaptio/mentor':accounts[key].role==='professor'?'adaptio':'student/practice');
  schoolRoles.value='';
  window.open(roleLink(key,route),'_blank','noopener,noreferrer');
});
