export const STAGING_PROJECT = 'ante-institution-stage';
export const LOCAL_PROJECT = 'demo-ante-institution';

export function institutionEnvironment(host) {
  if (['localhost', '127.0.0.1', '[::1]'].includes(host)) return 'emulator';
  if ([STAGING_PROJECT + '.web.app', STAGING_PROJECT + '.firebaseapp.com'].includes(host)) return 'stage';
  throw new Error('Tato adresa není určená pro přístup k testovací instituci.');
}

export async function resolveInstitutionConfig(host, fetchConfig = fetch) {
  if (institutionEnvironment(host) === 'emulator') {
    return { projectId: LOCAL_PROJECT, apiKey: 'demo-local-only', appId: 'demo-local-only' };
  }
  const response = await fetchConfig('/__/firebase/init.json', { cache: 'no-store', credentials: 'omit' });
  if (!response.ok) throw new Error('Konfigurace testovací instituce není dostupná.');
  const config = await response.json();
  if (config?.projectId !== STAGING_PROJECT || !config.apiKey ||
      config.authDomain !== STAGING_PROJECT + '.firebaseapp.com') {
    throw new Error('Konfigurace neodpovídá testovacímu prostředí.');
  }
  return { apiKey: config.apiKey, projectId: config.projectId, authDomain: config.authDomain, appId: config.appId };
}

export function workspaceRoute(search) {
  const params = new URLSearchParams(search);
  const scope = {
    institutionId: params.get('institution') ?? 'linhart',
    classId: params.get('class') ?? 'seminar',
    assignmentId: params.get('assignment') ?? 'overovani-zdroju'
  };
  if (!Object.values(scope).every(value => /^[a-z0-9][a-z0-9_-]{0,62}$/.test(value))) {
    throw new Error('Odkaz na instituci nebo třídu má neplatný formát.');
  }
  return scope;
}
