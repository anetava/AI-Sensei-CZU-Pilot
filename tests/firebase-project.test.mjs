import { test } from 'node:test';
import assert from 'node:assert/strict';
import { expectedFirebaseProject, isLocalFirebaseHost, assertFirebaseConfig, assertFirebaseAppProject } from '../public/js/firebase-project.mjs';
const config = projectId => ({ projectId, apiKey: 'test-key-not-a-real-credential' });

test('ANTE production custom domains use the production project', () => {
  for (const host of ['ante.academy','www.ante.academy','WWW.ANTE.ACADEMY.']) {
    assert.equal(expectedFirebaseProject(host), 'ai-sensei-prod');
    assert.doesNotThrow(() => assertFirebaseConfig(config('ai-sensei-prod'), host));
  }
});
test('pilot and legacy hosting addresses remain distinct', () => {
  assert.equal(expectedFirebaseProject('ai-sensei-czu-pilot.web.app'), 'ai-sensei-czu-pilot');
  assert.equal(expectedFirebaseProject('via-academy-prod-3f4e1.firebaseapp.com'), 'via-academy-prod-3f4e1');
  assert.equal(expectedFirebaseProject('ai-sensei-prod.web.app'), 'ai-sensei-prod');
});
test('production rejects pilot and legacy configuration', () => {
  for (const project of ['ai-sensei-czu-pilot','via-academy-prod-3f4e1']) {
    assert.throws(() => assertFirebaseConfig(config(project), 'ante.academy'), /does not match/);
  }
});
test('pilot rejects production configuration', () => {
  assert.throws(() => assertFirebaseConfig(config('ai-sensei-prod'), 'ai-sensei-czu-pilot.web.app'), /does not match/);
});
test('hardcoded fallback is allowed only on local hosts', () => {
  assert.equal(isLocalFirebaseHost('localhost'), true);
  assert.equal(isLocalFirebaseHost('127.0.0.1'), true);
  for (const host of ['ante.academy','www.ante.academy','ante.academy.example.org','localhost.example.org','ai-sensei-czu-pilot.web.app']) assert.equal(isLocalFirebaseHost(host), false);
});
test('unknown custom domain does not match an environment by substring', () => {
  assert.equal(expectedFirebaseProject('ante.academy.example.org'), null);
  assert.equal(expectedFirebaseProject('ai-sensei-prod.example.org'), null);
});
test('invalid configurations are rejected', () => {
  for (const value of [null, {}, { projectId: 'ai-sensei-prod' }, { projectId: '', apiKey: 'x' }]) assert.throws(() => assertFirebaseConfig(value, 'ante.academy'), /Invalid/);
});
test('existing Firebase app must agree with the selected config', () => {
  assert.throws(() => assertFirebaseAppProject({options:{projectId:'ai-sensei-czu-pilot'}}, config('ai-sensei-prod')), /different project/);
  const app = {options:{projectId:'ai-sensei-prod'}};
  assert.equal(assertFirebaseAppProject(app, config('ai-sensei-prod')), app);
});

test('the original cabinet can use its dedicated demo project only on loopback', () => {
  const local = config('demo-ante-cabinet');
  for (const host of ['127.0.0.1', 'localhost']) assert.equal(assertFirebaseConfig(local, host), local);
  for (const host of ['ante.academy', 'ai-sensei-czu-pilot.web.app', 'stage.example']) {
    assert.throws(() => assertFirebaseConfig(local, host), /local host/);
  }
});
