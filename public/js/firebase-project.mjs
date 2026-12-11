// Firebase Hosting environment boundary for ANTE Academy.
const PILOT = 'ai-sensei-czu-pilot';
const PROD = 'ai-sensei-prod';
export const CABINET_EMULATOR_PROJECT = 'demo-ante-cabinet';
const LEGACY = 'via-academy-prod-3f4e1';

export function isLocalFirebaseHost(hostname) {
  const host = String(hostname || '').toLowerCase();
  return host === 'localhost' || host === '127.0.0.1';
}

export function expectedFirebaseProject(hostname) {
  const host = String(hostname || '').toLowerCase().replace(/\.$/, '');
  if (isLocalFirebaseHost(host)) return PILOT;
  if (host === 'ante.academy' || host === 'www.ante.academy') return PROD;
  for (const project of [PILOT, PROD, LEGACY]) {
    if (host === `${project}.web.app` || host === `${project}.firebaseapp.com`) return project;
  }
  return null;
}

export function assertFirebaseConfig(config, hostname) {
  if (!config || typeof config !== 'object' ||
      typeof config.projectId !== 'string' || !config.projectId.trim() ||
      typeof config.apiKey !== 'string' || !config.apiKey.trim()) {
    throw new Error('Invalid Firebase configuration.');
  }
  if (config.projectId === CABINET_EMULATOR_PROJECT) {
    if (!isLocalFirebaseHost(hostname)) throw new Error('Emulator configuration requires a local host.');
    return config;
  }
  const expected = expectedFirebaseProject(hostname);
  if (expected && config.projectId !== expected) {
    throw new Error('Firebase project does not match the deployment environment.');
  }
  return config;
}

export function assertFirebaseAppProject(app, config) {
  if (!app || app.options?.projectId !== config.projectId) {
    throw new Error('Existing Firebase app belongs to a different project.');
  }
  return app;
}
