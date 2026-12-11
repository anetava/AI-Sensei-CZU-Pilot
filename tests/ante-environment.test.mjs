import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { institutionEnvironment, LOCAL_PROJECT, resolveInstitutionConfig, STAGING_PROJECT, workspaceRoute } from '../institution-stage/environment.mjs';
import { validateProvisionTarget } from '../tools/provision-institution.mjs';
const stageHost = STAGING_PROJECT + '.web.app';
test('institution app only initializes on its own hosting or loopback emulator', async () => {
  for (const host of ['ante.academy', 'ai-sensei-czu-pilot.web.app', 'ai-sensei-prod.firebaseapp.com', stageHost + '.example.org']) {
    assert.throws(() => institutionEnvironment(host));
  }
  const local = await resolveInstitutionConfig('localhost', () => { throw Error('unexpected network call'); });
  assert.equal(local.projectId, LOCAL_PROJECT);
  const config = { apiKey:'test', authDomain:STAGING_PROJECT+'.firebaseapp.com', projectId:STAGING_PROJECT, appId:'test' };
  const loader = data => async () => ({ ok:true, json:async () => data });
  assert.deepEqual(await resolveInstitutionConfig(stageHost, loader(config)), config);
  await assert.rejects(resolveInstitutionConfig(stageHost, loader({...config, projectId:'ai-sensei-prod'})));
  await assert.rejects(resolveInstitutionConfig(stageHost, loader({...config, authDomain:'ai-sensei-prod.firebaseapp.com'})));
});
test('institution, class and assignment in deep links must each be a single identifier', () => {
  assert.equal(workspaceRoute('?institution=school-b').institutionId, 'school-b');
  for (const search of ['?institution=','?class=a%2Fb','?assignment=..']) assert.throws(() => workspaceRoute(search));
});
test('provisioning checks both emulator addresses and refuses all existing school projects', () => {
  const local = { FIRESTORE_EMULATOR_HOST:'127.0.0.1:8188', FIREBASE_AUTH_EMULATOR_HOST:'127.0.0.1:9198' };
  assert.doesNotThrow(() => validateProvisionTarget(LOCAL_PROJECT, local));
  assert.doesNotThrow(() => validateProvisionTarget(STAGING_PROJECT, {}));
  assert.throws(() => validateProvisionTarget(LOCAL_PROJECT, {}));
  assert.throws(() => validateProvisionTarget(STAGING_PROJECT, local));
  for (const project of ['ai-sensei-prod','ai-sensei-czu-pilot','via-academy-prod-3f4e1']) assert.throws(() => validateProvisionTarget(project, {}));
});
test('staging deploy hooks reject default project aliases and accept the dedicated target', () => {
  for (const [project, expected] of [['ai-sensei-czu-pilot',1], ['ai-sensei-prod',1], [STAGING_PROJECT,0]]) {
    assert.equal(spawnSync(process.execPath,['tools/guard-institution-deploy.mjs'],{ env:{...process.env,GCLOUD_PROJECT:project} }).status, expected);
  }
});
