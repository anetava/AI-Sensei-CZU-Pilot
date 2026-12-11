const test = require('node:test');
const assert = require('node:assert/strict');

process.env.GCLOUD_PROJECT = 'demo-ante-functions';
process.env.FIREBASE_CONFIG = JSON.stringify({ projectId: process.env.GCLOUD_PROJECT });

const functions = require('../lib/index');
const {
  documentId, hasAssignedGroup, isPracticalPhoto, requireCourseFile,
  requireLegacyAdmin, requireProfessor
} = require('../lib/legacy-access');
const { storageBucketName } = require('../lib/storage-project');

const learner = { uid: 'student', token: { role: 'student' } };
const faculty = { uid: 'teacher', token: { role: 'professor' } };
const bucket = 'demo-ante-functions.firebasestorage.app';

test('staff actions check Firebase claims before any I/O', async () => {
  for (const name of ['getGlobalAnalytics', 'getAiStudentSummary', 'sendMessageToStudent', 'generateContent']) {
    await assert.rejects(functions[name].run({ data: {} }), { code: 'unauthenticated' });
    await assert.rejects(functions[name].run({ auth: learner, data: {} }), { code: 'permission-denied' });
  }
  assert.equal(requireProfessor(faculty), faculty);
});

test('general chat requires a signed-in caller without a lesson context', async () => {
  await assert.rejects(functions.getAiAssistantResponse.run({ data: {} }), { code: 'unauthenticated' });
});

test('global administrator operations require the explicit server-issued privilege', async () => {
  const historical = { uid: 'principal', token: { role: 'professor', email: 'profesor@profesor.cz', email_verified: true } };
  const operator = { uid: 'operator', token: { role: 'professor', platformAdmin: true } };
  assert.throws(() => requireLegacyAdmin(historical), { code: 'permission-denied' });
  assert.equal(requireLegacyAdmin(operator), operator);
  for (const name of ['admin_setUserRole', 'admin_migrateFileMetadata', 'emergency_restoreProfessors',
    'admin_nuke_all_files', 'admin_migrateStudentRoles']) {
    await assert.rejects(functions[name].run({ auth: historical, data: {} }), { code: 'permission-denied' });
  }
});

test('legacy UI reads Firebase token claims for admin visibility and historical library reads', async () => {
  const access = await import('../../public/js/utils/legacy-access.mjs');
  const account = { email: 'profesor@profesor.cz' };
  const claims = { email: account.email, role: 'professor' };
  assert.equal(access.isPlatformAdmin(account), false);
  access.rememberLegacyClaims(account, claims);
  assert.equal(access.canReadLegacyLibrary(account), false);
  access.rememberLegacyClaims(account, { ...claims, email_verified: true });
  assert.equal(access.canReadLegacyLibrary(account), true);
  assert.equal(access.isPlatformAdmin(account), false);
  access.rememberLegacyClaims(account, { platformAdmin: true });
  assert.equal(access.isPlatformAdmin(account), true);
});

test('webhook rejects missing and invalid credentials before reading a message', async () => {
  async function response(secret, header, method = 'POST') {
    if (secret === undefined) delete process.env.TELEGRAM_WEBHOOK_SECRET;
    else process.env.TELEGRAM_WEBHOOK_SECRET = secret;
    const req = { headers: {}, get: () => header, method,
      get body() { throw new Error('Rejected request must not read the message'); } };
    const res = { status(code) { this.code = code; return this; }, send() {} };
    await functions.telegramBotWebhook(req, res);
    return res.code;
  }
  assert.equal(await response(undefined, undefined), 403);
  assert.equal(await response('gate_A', undefined), 403);
  assert.equal(await response('gate_A', 'gate_B'), 403);
  assert.equal(await response('gate_A', 'gate_A', 'GET'), 405);
  delete process.env.TELEGRAM_WEBHOOK_SECRET;
});

test('authenticated webhook quietly skips non-private and non-text updates', async () => {
  process.env.TELEGRAM_WEBHOOK_SECRET = 'gate_A';
  for (const body of [{}, { message: { chat: { id: 8, type: 'group' }, text: 'group' } },
    { message: { chat: { id: 8, type: 'private' }, photo: [] } }]) {
    const req = { headers: {}, get: () => 'gate_A', method: 'POST', body };
    const res = { status(code) { this.code = code; return this; }, send() {} };
    await functions.telegramBotWebhook(req, res);
    assert.equal(res.code, 200);
  }
  delete process.env.TELEGRAM_WEBHOOK_SECRET;
});

test('lesson enrollment uses a shared group ID and valid document IDs', () => {
  assert.equal(hasAssignedGroup(['A', 'B'], ['C', 'B']), true);
  assert.equal(hasAssignedGroup(['A'], ['B']), false);
  assert.equal(hasAssignedGroup(null, []), false);
  assert.equal(documentId('lesson-1'), 'lesson-1');
  assert.throws(() => documentId('group/lesson'), { code: 'invalid-argument' });
});

test('legacy RAG accepts the owner’s local media and verifies its gs:// bucket', () => {
  const path = 'courses/teacher/media/poznámky.pdf';
  assert.equal(requireCourseFile(path, bucket, faculty), path);
  assert.equal(requireCourseFile(`gs://${bucket}/${encodeURI(path)}`, bucket, faculty), path);
  assert.throws(() => requireCourseFile(path, bucket, learner), { code: 'permission-denied' });
  const reader = { uid: 'principal', token: { role: 'professor', email_verified: true, email: 'profesor@profesor.cz' } };
  const shared = 'courses/main-course/media/archive.pdf';
  assert.equal(requireCourseFile(shared, bucket, reader), shared);
  assert.throws(() => requireCourseFile(shared, bucket, faculty), { code: 'permission-denied' });
  assert.throws(() => requireCourseFile(`gs://other/${path}`, bucket, faculty), { code: 'permission-denied' });
});

test('practical upload binds the photo to its student and session', () => {
  const path = 'practical_uploads/group-1/student_123456789.jpg';
  assert.ok(isPracticalPhoto(path, 'group-1', 'student'));
  assert.equal(isPracticalPhoto(path, 'group-1', 'student2'), false);
  assert.equal(isPracticalPhoto(path, 'group-2', 'student'), false);
  assert.equal(isPracticalPhoto(path, 'group-1', null), false);
});

test('a fresh project always uses its own Storage bucket; legacy bucket suffixes remain supported', () => {
  const env = { GCLOUD_PROJECT: 'demo-ante-functions' };
  assert.equal(storageBucketName(env), bucket);
  assert.equal(storageBucketName({ ...env, FIREBASE_CONFIG: '{"storageBucket":"demo-ante-functions.appspot.com"}' }),
    'demo-ante-functions.appspot.com');
  assert.throws(() => storageBucketName({ ...env, STORAGE_BUCKET: 'unrelated.firebasestorage.app' }));
  assert.throws(() => storageBucketName({ ...env, FIREBASE_CONFIG: '{"projectId":"another-project"}' }));
  assert.throws(() => storageBucketName({}));
});
