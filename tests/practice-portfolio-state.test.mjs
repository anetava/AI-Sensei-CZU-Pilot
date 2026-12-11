import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

// Exercise the real component's state transitions with controlled authentication, writes and callable responses.
const dependencies = {
    'lit-core.min.js': 'export class LitElement {} export const nothing = ""; export const css = String.raw; export const html = (parts, ...values) => String.raw(parts, ...values.map(value => typeof value === "function" ? "" : value));',
    'localization-mixin.js': 'export const Localized = Base => class extends Base { t(key) { return key; } };',
    'practice-service.js': 'export class PracticeService {}',
    'firebase-init.js': 'export const auth = { currentUser: null };',
    'firebase-auth.js': 'export const onAuthStateChanged = () => () => {};',
    'gemini-api.js': 'export let respond; export const setResponse = fn => { respond = fn; }; export const generatePortfolioFeedback = data => respond(data);',
    'pdf-font-utils.js': 'export const addCzechFont = () => {};',
    'jspdf@2.5.1/+esm': 'export class jsPDF {}',
    'jspdf-autotable@3.8.2/+esm': 'export default () => {};'
};
const { outputFiles } = await build({
    stdin: {
        contents: `export { PortfolioView } from './public/js/views/professor/pedagogical-practice/portfolio-view.js';
            export { auth } from './public/js/firebase-init.js'; export { setResponse } from './public/js/gemini-api.js';`,
        resolveDir: fileURLToPath(new URL('../', import.meta.url))
    },
    bundle: true, write: false, format: 'esm',
    banner: { js: 'const customElements = {define() {}};' },
    plugins: [{
        name: 'portfolio-test-dependencies',
        setup(builder) {
            builder.onResolve({ filter: /.*/ }, ({ path }) => {
                const key = Object.keys(dependencies).find(name => path.endsWith('/' + name));
                if (key) return { namespace: 'stub', path: key };
            });
            builder.onLoad({ filter: /.*/, namespace: 'stub' }, ({ path }) => ({ contents: dependencies[path] }));
        }
    }]
});
const { PortfolioView, auth, setResponse } = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));

function deferred() {
    let resolve, reject;
    const promise = new Promise((onSuccess, onFailure) => { resolve = onSuccess; reject = onFailure; });
    return { promise, resolve, reject };
}
const data = studentId => ({ portfolio: { id: 'legacy-' + studentId, studentId, swot: {} }, analyses: [], observations: [] });
function setup() {
    auth.currentUser = { uid: 'professor' };
    const view = new PortfolioView();
    const writes = [];
    view.practiceService = {
        openPortfolio: async id => data(id),
        updatePortfolio: async (id, patch) => writes.push({ id, patch })
    };
    return { view, writes };
}

test('switching portfolios flushes only fields edited on the originating record', async () => {
    const { view, writes } = setup();
    view.studentId = 'a';
    await view._openPortfolio();
    view._handleSwotChange('strengths', 'První verze');
    view._handleSwotChange('strengths', 'Upravená');
    view._handleReflectionChange('Reflexe A');
    view.studentId = 'b';
    await view._openPortfolio();
    assert.deepEqual(writes, [{ id: 'legacy-a', patch: { 'swot.strengths': 'Upravená', selfReflection: 'Reflexe A' } }]);
    assert.deepEqual(view.portfolio, data('b').portfolio);
});

test('signing out or switching accounts prevents previous pending writes and stale loads', async () => {
    const { view, writes } = setup();
    await view._openPortfolio();
    view._handleReflectionChange('Nevyřízená změna');
    auth.currentUser = null;
    await view._openPortfolio();
    assert.equal(view.portfolio, null);
    assert.deepEqual(writes, []);
    assert.match(view.render(), /portfolio\.sign_in_required/);
    const stale = deferred();
    view.practiceService.openPortfolio = id => id === 'previous' ? stale.promise : Promise.resolve(data(id));
    auth.currentUser = { uid: 'previous' };
    const previousLoad = view._openPortfolio();
    auth.currentUser = { uid: 'current' };
    await view._openPortfolio();
    stale.resolve(data('previous'));
    await previousLoad;
    assert.equal(view.portfolio.studentId, 'current');
});

test('failed loads and writes surface retry, preserving the newest edits made during an in-flight write', async () => {
    const { view, writes } = setup();
    view.practiceService.openPortfolio = async () => { throw new Error('unavailable'); };
    await view._openPortfolio();
    assert.equal(view.loading, false);
    assert.match(view.render(), /portfolio\.retry_load/);
    view.practiceService.openPortfolio = async id => data(id);
    await view._openPortfolio(true);
    assert.equal(view.loadError, false);
    const firstWrite = deferred();
    const save = view.practiceService.updatePortfolio;
    view.practiceService.updatePortfolio = () => firstWrite.promise;
    view._handleReflectionChange('První text');
    const inFlight = view._flushEdits(view._edits);
    view._handleReflectionChange('Novější text');
    view._handleSwotChange('weaknesses', 'Tempo');
    firstWrite.reject(new Error('unavailable'));
    await inFlight;
    assert.match(view.render(), /portfolio\.retry_save/);
    view.practiceService.updatePortfolio = save;
    await view._flushEdits(view._edits);
    assert.equal(view.saveError, false);
    assert.equal(view.isSaving, false);
    assert.deepEqual(writes, [{ id: 'legacy-professor', patch: { selfReflection: 'Novější text', 'swot.weaknesses': 'Tempo' } }]);
});

test('AI feedback distinguishes unavailable and example results, and ignores results for an earlier portfolio', async () => {
    const { view } = setup();
    await view._openPortfolio();
    const valid = { criticalObservation: 'Žáci formulovali vlastní otázku.', actionableTip: 'Příště jim ponechte více času.' };
    for (const payload of [null, { error: 'unavailable', ...valid }, { ...valid, actionableTip: ' ' }]) {
        setResponse(async () => ({ data: payload }));
        await view._generateAiFeedback();
        assert.equal(view.aiFeedback, null);
        assert.match(view.render(), /portfolio\.feedback_failed/);
    }
    for (const simulated of [true, false]) {
        setResponse(async () => ({ data: { ...valid, simulated } }));
        await view._generateAiFeedback();
        assert.equal(view.feedbackError, false);
        assert.equal(view.render().includes('portfolio.feedback_example'), simulated);
    }
    const stale = deferred();
    setResponse(() => stale.promise);
    const generating = view._generateAiFeedback();
    view.studentId = 'reviewed';
    await view._openPortfolio();
    stale.resolve({ data: valid });
    await generating;
    assert.equal(view.aiFeedback, null);
    assert.equal(view.isGeneratingFeedback, false);
});
