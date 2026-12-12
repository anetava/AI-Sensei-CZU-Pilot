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
const linkedRole = pageUrl.searchParams.get('previewRole');
let requestedRole = Object.hasOwn(accounts, linkedRole) ? linkedRole : null;
function clearRoleLink() {
  const url = new URL(location.href);
  if (url.searchParams.get('previewRole') !== linkedRole || linkedRole === null) return;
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
    secondRole.href=candidate?'/?previewRole=employer&careerDesk=1#talent':'/?previewRole=candidate&careerDesk=1#career';
    const words={cs:['Otevřít firmu ve druhé kartě','Otevřít zájemce ve druhé kartě'],en:['Open employer in another tab','Open candidate in another tab'],'pt-br':['Abrir empresa em outra aba','Abrir candidato em outra aba']};
    secondRole.textContent=(words[translationService.currentLanguage]||words.cs)[candidate?0:1];
  } else if (user) {
    const target = user.role === 'professor' ? 'student' : 'professor';
    secondRole.href = '/?previewRole=' + target;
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
  const url=new URL('/',location.origin);
  url.searchParams.set('previewRole',key);
  url.searchParams.set('institution','horizont');
  if(desk)url.searchParams.set('schoolDesk',desk);
  if(accounts[key].careerDesk)url.searchParams.set('careerDesk','1');
  url.hash=accounts[key].careerDesk?(key==='employer'?'talent':'career'):desk || (key==='mentor'?'adaptio/mentor':accounts[key].role==='professor'?'adaptio':'student/practice');
  schoolRoles.value='';
  window.open(url.href,'_blank','noopener,noreferrer');
});
