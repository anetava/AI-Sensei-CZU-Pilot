import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const component = fileURLToPath(new URL('../public/js/views/student/mission-comms.js', import.meta.url));
// Control the two asynchronous boundaries independently: the initial student write and the AI response.
const dependencies = {
  'lit-core.min.js': 'export class LitElement {} export const html = String.raw;',
  'firebase-init.js': 'export const db = {}, functions = {}, auth = fixture.auth = { currentUser: { uid: "student-A" } };',
  'firebase-functions.js': 'export const httpsCallable = () => payload => fixture.ask(payload);',
  'firebase-firestore.js': `
    export const collection = (_db, path) => path;
    export const query = (...args) => args;
    export const where = (...args) => args;
    export const orderBy = (...args) => args;
    export const serverTimestamp = () => 1;
    export const onSnapshot = (_q, next, error) => { fixture.listeners.push({next, error}); return () => {}; };
    export const addDoc = (path, data) => fixture.write(path, data);`,
  'translation-service.js': 'export const translationService = { t: key => key };',
  'lesson-markdown.mjs': 'export const renderLessonMarkdown = text => text;',
  'utils.js': 'export const showToast = () => {};'
};
const { outputFiles } = await build({
  entryPoints: [component], bundle: true, write: false, format: 'esm',
  banner: { js: 'const customElements = {define() {}}; export const fixture = {listeners: []};' },
  plugins: [{
    name: 'mission-test-dependencies',
    setup(builder) {
      builder.onResolve({ filter: /.*/ }, ({ path }) => {
        const name = path.split('/').pop();
        if (Object.hasOwn(dependencies, name)) return { namespace: 'stub', path: name };
      });
      builder.onLoad({ filter: /.*/, namespace: 'stub' }, ({ path }) => ({ contents: dependencies[path] }));
    }
  }]
});

async function setup(name) {
  const script = 'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64');
  const { MissionComms, fixture } = await import(script + '#' + encodeURIComponent(name));
  const chat = new MissionComms();
  const input = { value: 'Otázka k první lekci' };
  const writes = [], requests = [];
  chat.currentUserData = { id: 'student-A' };
  chat.querySelector = selector => selector === '#mission-chat-input' ? input : null;
  const open = (lesson, role) => {
    chat.lessonId = lesson;
    chat.role = role;
    chat._loadChatHistory();
  };
  open('lesson-A', 'editor');
  fixture.write = async (path, data) => { writes.push({ path, ...data }); };
  fixture.ask = payload => {
    const reply = Promise.withResolvers();
    requests.push({ ...payload, ...reply });
    return reply.promise;
  };
  return { chat, fixture, open, writes, requests };
}

test('a late student write and AI response retain the original lesson, student and role', async t => {
  const { chat, fixture, open, writes, requests } = await setup(t.name);
  const write = Promise.withResolvers();
  const recordWrite = fixture.write;
  fixture.write = async (path, data) => {
    await recordWrite(path, data);
    if (data.sender === 'student') await write.promise;
  };
  const sending = chat._sendMessage();
  open('lesson-B', 'reporter');
  const newer = [{ sender: 'ai-typing' }];
  chat.chatHistory = newer;
  write.resolve();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(requests.length, 1);
  assert.deepEqual([requests[0].lessonId, requests[0].role], ['lesson-A', 'editor']);
  requests[0].resolve({ data: { answer: 'Odpověď k první lekci' } });
  await sending;
  assert.deepEqual(writes.map(item => [item.path, item.lessonId, item.sender]), [
    ['conversations/student-A/messages', 'lesson-A', 'student'], ['conversations/student-A/messages', 'lesson-A', 'ai']
  ]);
  assert.equal(chat.chatHistory, newer);
});

test('each lesson can open its own briefing while another response and history listener are pending', async t => {
  const { chat, fixture, open, writes, requests } = await setup(t.name);
  const empty = { docs: [] };
  await fixture.listeners[0].next(empty);
  const first = chat._checkAndTriggerKickstart();
  open('lesson-B', 'reporter');
  await fixture.listeners[1].next(empty);
  const second = chat._checkAndTriggerKickstart();
  const current = chat.chatHistory;
  await fixture.listeners[0].next({ docs: [{ data: () => ({ text: 'Old lesson' }) }] });
  fixture.listeners[0].error(new Error('Old listener'));
  assert.equal(chat._historyFailed, false);
  assert.equal(chat.chatHistory, current);
  assert.deepEqual(requests.map(r => [r.lessonId, r.role]), [['lesson-A', 'editor'], ['lesson-B', 'reporter']]);
  requests[0].resolve({ data: { error: 'unavailable' } });
  await first;
  assert.equal(chat.chatHistory, current);
  requests[1].resolve({ data: { answer: 'Druhá lekce' } });
  await second;
  assert.deepEqual(writes.map(r => [r.lessonId, r.sender]), [['lesson-A', 'system-error'], ['lesson-B', 'ai']]);
});

test('a late reply cannot be saved after a change of signed-in student', async t => {
  const { chat, fixture, open, writes, requests } = await setup(t.name);
  await fixture.listeners[0].next({ docs: [] });
  const first = chat._checkAndTriggerKickstart();
  fixture.auth.currentUser = { uid: 'student-B' };
  chat.currentUserData = { id: 'student-B' };
  open('lesson-B', 'reporter');
  requests[0].resolve({ data: { answer: 'První student' } });
  await first;
  assert.deepEqual(writes, []);
  assert.deepEqual(chat.chatHistory, []);
});
