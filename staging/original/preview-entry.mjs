import '../../public/js/app.js';
import {
  accounts,
  auth,
  onAuthStateChanged,
  previewPassword,
} from './preview-sdk.mjs';

const tools = document.getElementById('preview-accounts');
const signedIn = document.getElementById('preview-identity');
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
}
const watchLogin = new MutationObserver(observeLogin);
watchLogin.observe(document.getElementById('app-container'), {
  childList: true,
  subtree: true,
});
onAuthStateChanged(auth, (user) => {
  observeLogin();
  signedIn.textContent = user ? ' · ' + user.displayName : '';
});
tools.addEventListener('click', async (event) => {
  const button = event.target.closest('button[data-role]');
  if (!button) return;
  const view = document.querySelector('login-view');
  if (!view) return;
  view._selectRole(button.dataset.role);
  await view.updateComplete;
  prepareForm(view);
  view.querySelector('#login-email')?.form.requestSubmit();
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
