const test = require('node:test');
const assert = require('node:assert/strict');
const { runtime, validate, reserve, LIMITS, LEASE_MS, OBJECTIVE } = require('../policy.cjs');
const provider = require('../provider.cjs');

const sample = { auth: { uid: 'teacher' },
  data: { institutionId: 'linhart', classId: 'seminar', assignmentId: 'overovani-zdroju', instructions: 'Ověřte tvrzení.' } };

test('only the isolated deployed project or the loopback demo can run', () => {
  const local = { GCLOUD_PROJECT: 'demo-ante-institution', FUNCTIONS_EMULATOR: 'true', FIRESTORE_EMULATOR_HOST: '127.0.0.1:8188' };
  const live = { GCLOUD_PROJECT: 'ante-institution-stage', K_SERVICE: 'suggestinstitutioninstructions' };
  assert.equal(runtime(local).simulated, true);
  assert.equal(runtime(live).simulated, false);
  for (const env of [{}, { ...local, GCLOUD_PROJECT: 'ai-sensei-prod' }, { ...live, FIREBASE_CONFIG: '{"projectId":"another"}' },
    { ...live, FIRESTORE_EMULATOR_HOST: '127.0.0.1:8188' }, { ...live, FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9198' },
    { ...live, FUNCTION_REGION: 'us-west1' },
    { ...local, FIRESTORE_EMULATOR_HOST: 'external:8188' }, { ...local, FUNCTIONS_EMULATOR: 'false' }]) {
    assert.throws(() => runtime(env), { code: 'failed-precondition' });
  }
});

test('rejects unknown fields, nested IDs and oversized input before database access', () => {
  assert.equal(validate(sample).uid, 'teacher');
  assert.throws(() => validate({ data: sample.data }), { code: 'unauthenticated' });
  for (const change of [{ model: 'client-model' }, { instructions: 'a'.repeat(4001) }, { classId: 'bad/path' },
    { instructions: {} }, { studentResult: 100 }]) {
    assert.throws(() => validate({ ...sample, data: { ...sample.data, ...change } }), { code: 'invalid-argument' });
  }
});

test('daily limits reset at UTC midnight; active leases survive it and expired leases release capacity', () => {
  const before = Date.UTC(2026, 11, 11, 23, 59, 59);
  const first = reserve({}, LIMITS.user, before, 'first');
  assert.equal(first.count, 1);
  assert.throws(() => reserve(first, LIMITS.user, before + 2000, 'next'), { code: 'resource-exhausted' });
  const next = reserve(first, LIMITS.user, before + LEASE_MS + 1, 'next');
  assert.equal(next.count, 1);
  assert.deepEqual(Object.keys(next.leases), ['next']);
  for (const limit of [LIMITS.user, LIMITS.institution]) {
    assert.throws(() => reserve({ ...next, count: limit.daily, leases: {} }, limit, before + LEASE_MS + 1, 'x'),
      { code: 'resource-exhausted' });
  }
});

test('provider sends only the bounded teacher text and objective to a pinned EU model', async () => {
  const credential = { getAccessToken: async () => ({ access_token: 'fixture' }) };
  let body;
  const output = await provider.generate(credential, 'Koncept učitele', OBJECTIVE, async (url, opts) => {
    assert.equal(new URL(url).hostname, 'aiplatform.eu.rep.googleapis.com');
    assert.ok(url.includes('/projects/ante-institution-stage/locations/eu/'));
    assert.ok(url.endsWith('/gemini-3.5-flash-lite:generateContent'));
    body = JSON.parse(opts.body);
    assert.deepEqual(JSON.parse(body.contents[0].parts[0].text), { cil: OBJECTIVE, koncept: 'Koncept učitele' });
    assert.equal(body.generationConfig.maxOutputTokens, 700);
    assert.equal(body.generationConfig.candidateCount, 1);
    return { ok: true, json: async () => ({ candidates: [{ finishReason: 'STOP',
      content: { parts: [{ thought: true, text: 'omit internal part' }, { text: 'Výsledek' }] } }] }) };
  });
  assert.equal(output, 'Výsledek');
  await assert.rejects(provider.generate(credential, 'Koncept', OBJECTIVE, async () => ({
    ok: true, json: async () => ({ candidates: [{ finishReason: 'MAX_TOKENS' }] })
  })), { code: 'unavailable' });
});
