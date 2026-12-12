import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { initializeApp, deleteApp } from 'firebase/app';
import {
  connectAuthEmulator, initializeAuth, inMemoryPersistence, signInWithEmailAndPassword, signOut
} from 'firebase/auth';
import { connectFirestoreEmulator, doc, getDoc, getFirestore } from 'firebase/firestore/lite';
import { LOCAL_PROJECT, STAGING_PROJECT, resolveInstitutionConfig, workspaceRoute } from '../institution-stage/environment.mjs';
import { validateProvisionTarget } from './provision-institution.mjs';

// Only the registered test origin can supply the API configuration. The command
// never accepts a project URL or a credential as a command-line argument.
export async function inspectStageHosting(request = fetch) {
  const host = STAGING_PROJECT + '.web.app';
  return resolveInstitutionConfig(host, async path => {
    const response = await request('https://' + host + path, {
      redirect: 'error', cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(12000)
    });
    if (!response.ok) throw new Error('Testovací Firebase Hosting vrátil HTTP ' + response.status + '.');
    return response;
  });
}

export async function inspectSchoolAccounts(config, scope, credentials, env = process.env) {
  validateProvisionTarget(config.projectId, env);
  const local = config.projectId === LOCAL_PROJECT;
  const accounts = [];
  for (const role of ['teacher', 'student']) {
    const app = initializeApp(config, 'institution-check-' + randomUUID());
    const auth = initializeAuth(app, {persistence: inMemoryPersistence});
    const db = getFirestore(app);
    try {
      if (local) {
        connectAuthEmulator(auth, 'http://127.0.0.1:9198', {disableWarnings:true});
        connectFirestoreEmulator(db, '127.0.0.1', 8188);
      }
      const {email, password} = credentials[role];
      const {user} = await signInWithEmailAndPassword(auth, email, password);
      const {claims} = await user.getIdTokenResult();
      if (claims.iss !== 'https://securetoken.google.com/' + config.projectId ||
          claims.aud !== config.projectId || claims.sub !== user.uid) throw new Error('Identita nepatří testovacímu projektu.');
      const member = await getDoc(doc(db, 'institutions', scope.institutionId, 'members', user.uid));
      const membership = member.data();
      if (membership?.role !== role || !Array.isArray(membership.classIds) || !membership.classIds.includes(scope.classId)) {
        throw new Error('Testovací účet nemá příslušnou roli a členství ve třídě.');
      }
      const classroom = await getDoc(doc(db, 'institutions', scope.institutionId, 'classes', scope.classId));
      if (!classroom.exists() || (role === 'teacher' && classroom.data().teacherId !== user.uid)) {
        throw new Error('Učitel a student musí mít přístup ke stejné testovací třídě.');
      }
      accounts.push(user.uid);
    } finally {
      try { await signOut(auth); } finally { await deleteApp(app); }
    }
  }
  if (new Set(accounts).size !== 2) throw new Error('Kontrola vyžaduje dva samostatné účty.');
  return {accounts: accounts.length, roles: ['teacher','student']};
}

async function main() {
  const config = await inspectStageHosting();
  console.log('Firebase Hosting poskytuje ověřenou konfiguraci projektu ' + config.projectId + '.');
  const env = process.env;
  const keys = ['ANTE_STAGE_INSTITUTION', 'ANTE_STAGE_CLASS', 'ANTE_STAGE_TEACHER_EMAIL', 'ANTE_STAGE_TEACHER_PASSWORD',
    'ANTE_STAGE_STUDENT_EMAIL', 'ANTE_STAGE_STUDENT_PASSWORD'];
  if (keys.every(key => !env[key])) {
    console.log('Přihlášení učitele a studenta nebylo v tomto běhu ověřeno.');
    return;
  }
  if (keys.some(key => !env[key])) throw new Error('Doplňte instituci, třídu a oba testovací účty podle návodu.');
  const scope = workspaceRoute(new URLSearchParams({institution: env.ANTE_STAGE_INSTITUTION, class: env.ANTE_STAGE_CLASS}));
  await inspectSchoolAccounts(config, scope, {
    teacher: {email: env.ANTE_STAGE_TEACHER_EMAIL, password: env.ANTE_STAGE_TEACHER_PASSWORD},
    student: {email: env.ANTE_STAGE_STUDENT_EMAIL, password: env.ANTE_STAGE_STUDENT_PASSWORD}
  });
  console.log('Dva samostatně přihlášené účty načetly svou roli a stejnou třídu ze serveru.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    console.error(error.code ? 'Kontrola selhala (' + error.code + ').' : error.message);
    process.exitCode = 1;
  });
}
