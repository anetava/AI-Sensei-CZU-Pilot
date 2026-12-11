import { initializeApp } from 'firebase/app';
import { initializeAuth, browserSessionPersistence, signInWithEmailAndPassword, onAuthStateChanged, signOut, connectAuthEmulator } from 'firebase/auth';
import * as sdk from 'firebase/firestore';
import { getFunctions, connectFunctionsEmulator, httpsCallable } from 'firebase/functions';
import { createFirebaseWorkspace } from '../public/institution/firebase-workspace.mjs';
import { createInstitutionManagement, mountAdminManagement, registerInstitutionIdentity } from '../public/institution/admin-management.mjs';
import { mountWorkspace } from '../public/institution/workspace.mjs';
import { institutionEnvironment, resolveInstitutionConfig, workspaceRoute } from './environment.mjs';

const access = document.getElementById('access');
const credentials = document.getElementById('credentials');
const status = document.getElementById('access-status');
const workspace = document.getElementById('workspace');
const leave = document.getElementById('leave');

async function start() {
  const hostname = location.hostname;
  const scope = workspaceRoute(location.search);
  const config = await resolveInstitutionConfig(hostname);
  const app = initializeApp(config, 'institution');
  const auth = initializeAuth(app, { persistence: browserSessionPersistence });
  const db = sdk.getFirestore(app);
  const functions = getFunctions(app, 'europe-west1');
  const local = institutionEnvironment(hostname) === 'emulator';
  if (local) {
    connectFunctionsEmulator(functions, '127.0.0.1', 5198);
    connectAuthEmulator(auth, 'http://127.0.0.1:9198', { disableWarnings: true });
    sdk.connectFirestoreEmulator(db, '127.0.0.1', 8188);
  }

  const requestDraft = httpsCallable(functions, 'suggestInstitutionInstructions', { timeout: 50000 });
  async function suggestInstructions({ instructions }) {
    const { data } = await requestDraft({ ...scope, instructions });
    if (typeof data?.instructions !== 'string' || typeof data?.simulated !== 'boolean' || (data.simulated && !local)) {
      throw new Error('Služba vrátila neplatný návrh.');
    }
    return { instructions: data.instructions, simulated: data.simulated };
  }

  credentials.addEventListener('submit', async event => {
    event.preventDefault();
    const button = credentials.querySelector('button');
    button.disabled = true;
    status.textContent = 'Ověřování přihlášení…';
    try {
      await signInWithEmailAndPassword(auth, credentials.email.value.trim(), credentials.password.value);
      credentials.password.value = '';
    } catch {
      status.textContent = 'Přihlášení se nezdařilo. Zkontrolujte údaje a zkuste to znovu.';
    } finally { button.disabled = false; }
  });
  const logout = () => signOut(auth);
  leave.addEventListener('click', logout);
  let dispose;
  let revision = 0;
  onAuthStateChanged(auth, async user => {
    const current = ++revision;
    dispose?.();
    dispose = undefined;
    workspace.replaceChildren();
    workspace.hidden = true;
    access.hidden = false;
    credentials.hidden = Boolean(user);
    leave.hidden = !user;
    status.textContent = user ? 'Načítání Vaší třídy…' : '';
    if (!user) return;
    try {
      await registerInstitutionIdentity({ db, auth, sdk, hostname });
      if (current !== revision) return;
      const store = createFirebaseWorkspace({ db, auth, sdk, hostname, ...scope });
      // Keep old async mounts detached when the user signs out or changes account.
      const host = document.createElement('div');
      const management = createInstitutionManagement({ db, auth, sdk, hostname, institutionId: scope.institutionId });
      const release = await mountWorkspace(store, host, {
        onSignOut: logout, suggestInstructions,
        mountAdminPanel: (element, _store, snapshot, refresh) => mountAdminManagement(element, management, snapshot, refresh)
      });
      if (current !== revision) { release?.(); return; }
      dispose = release;
      workspace.replaceChildren(host);
      workspace.hidden = false;
      access.hidden = true;
    } catch {
      if (current === revision) status.textContent = 'Třídu nelze otevřít. Zkontrolujte odkaz a požádejte správce o ověření členství. Vaše UID je ' + user.uid + '.';
    }
  });
}
start().catch(error => { status.textContent = error.message || 'Připojení není dostupné.'; });
