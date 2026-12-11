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

test('administrator account requires verified identity or provisioned professor privilege', () => {
  const account = { uid: 'principal', token: { email: 'profesor@profesor.cz', role: 'student' } };
  assert.throws(() => requireLegacyAdmin(account), { code: 'permission-denied' });
  assert.throws(() => requireLegacyAdmin(faculty), { code: 'permission-denied' });
  for (const credential of [{ email_verified: true }, { role: 'professor' }]) {
    const principal = { ...account, token: { ...account.token, ...credential } };
    assert.equal(requireLegacyAdmin(principal), principal);
  }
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
