import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LESSON, restoreProgress, answerQuestion, advanceLesson, lessonResult } from '../public/institution/lesson.mjs';

const next = (state, choice) => advanceLesson(answerQuestion(state, choice));
const initial = () => restoreProgress(null);

test('correct diagnostic unlocks interpretation, then an independent transfer task', () => {
    const withDiagnosis = next(initial(), 1);
    const afterInterpretation = next(withDiagnosis, 0);
    const completion = next(afterInterpretation, 1);
    assert.deepEqual(lessonResult(completion), {
        lessonId: LESSON.id, completed: true, score: 100, correct: 3, total: 3, path: 'challenge',
    });
    assert.deepEqual(restoreProgress(JSON.parse(JSON.stringify(completion))), completion);
});

test('misdiagnosis routes to guided calculation, correction preserves first-attempt score', () => {
    let state = next(initial(), 0);
    state = next(state, 0);
    assert.equal(state.page, 1);
    assert.equal(answerQuestion(state, 0), state);
    state = next(state, 2);
    assert.equal(state.page, 2);
    state = next(state, 1);
    assert.deepEqual(lessonResult(state), {
        lessonId: LESSON.id, completed: true, score: 33, correct: 1, total: 3, path: 'guided',
    });
});

test('unfinished transfer cannot complete, including on restore', () => {
    let state = next(next(initial(), 2), 2);
    state = answerQuestion(state, 2);
    assert.equal(state.page, 2);
    assert.equal(advanceLesson(state), state);
    assert.equal(lessonResult(state), null);
    assert.deepEqual(restoreProgress({ ...state, page: 3 }), state);
    assert.equal(lessonResult(next(restoreProgress(state), 1)).score, 33);
});

test('results cannot be rewritten by later attempts or by advancing past completion', () => {
    const started = answerQuestion(initial(), 2);
    assert.equal(answerQuestion(started, 1), started);
    const completed = next(next(advanceLesson(started), 2), 1);
    assert.equal(advanceLesson(completed), completed);
    assert.equal(answerQuestion(completed, 0), completed);
});

test('normalization rejects unknown lessons and malformed stages, preserving valid partial work', () => {
    const partial = answerQuestion(next(initial(), 1), 2);
    assert.deepEqual(restoreProgress(partial), partial);
    assert.deepEqual(restoreProgress({ ...partial, lessonId: 'old' }), initial());
    assert.deepEqual(restoreProgress({ ...partial, version: 8 }), initial());
    assert.deepEqual(restoreProgress({ ...partial, page: '1' }), initial());
    assert.deepEqual(restoreProgress({ ...partial, page: 3, answers: [[1], [2, 2, null], [1]] }), partial);
    assert.deepEqual(restoreProgress({ ...partial, page: 0, answers: [[], [0], [1]] }), initial());
    for (const invalid of [-1, 3, Infinity, '0', null]) assert.deepEqual(answerQuestion(initial(), invalid), initial());
});

test('each saved step survives round trip on both branches, including before feedback is acknowledged', () => {
    for (const choices of [[1, 0, 1], [0, 2, 1]]) {
        let state = initial();
        for (const choice of choices) {
            state = answerQuestion(state, choice);
            assert.deepEqual(restoreProgress(state), state);
            state = advanceLesson(state);
            assert.deepEqual(restoreProgress(state), state);
        }
    }
});
