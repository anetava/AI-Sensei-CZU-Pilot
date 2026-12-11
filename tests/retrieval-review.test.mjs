import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { AGAIN_MS, makeDeck, rateCard, reviewQueue } from '../public/js/views/student/retrieval-schedule.mjs';

test('legacy card formats, duplicate prompts and teacher edits preserve the right review identities', async () => {
  const authors = [
    { front: 'A', back: '1' },
    { front: 'B', back: '2' },
    { front: 'A', back: '1' },
  ];
  const cards = await makeDeck(JSON.stringify({ cards: authors }), webcrypto);
  assert.deepEqual(
    cards.map((c) => c.front),
    ['A', 'B', 'A'],
  );
  assert.equal(cards[0].id, cards[2].id);
  const updated = await makeDeck(
    [
      { question: 'B', answer: '2' },
      { term: 'A', definition: 'new answer' },
    ],
    webcrypto,
  );
  assert.equal(updated[0].id, cards[1].id);
  assert.notEqual(updated[1].id, cards[0].id);
  assert.deepEqual(await makeDeck('bad json', webcrypto), []);
  assert.deepEqual(await makeDeck([null, { front: 'x', back: '' }], webcrypto), []);
  assert.deepEqual(
    reviewQueue(cards, {}, 100).map((c) => c.id),
    [cards[0].id, cards[1].id],
  );
  const records = { [cards[0].id]: rateCard(null, true, 100), [cards[1].id]: rateCard(null, true, 100) };
  assert.deepEqual(
    reviewQueue(updated, records, 100).map((c) => c.id),
    [updated[1].id],
  );
});

test('wrong answers return after ten minutes, accurate recalls advance, and parallel early ratings do not double count', () => {
  const start = Date.UTC(2026, 11, 11, 12),
    day = 86400000;
  let state = rateCard(null, false, start);
  assert.equal(state.dueAt, start + AGAIN_MS);
  for (const days of [1, 3, 7, 14, 30, 30]) {
    assert.equal(rateCard(state, true, state.dueAt - 1), state);
    const reviewed = state.dueAt;
    state = rateCard(state, true, reviewed);
    assert.equal(state.dueAt, reviewed + days * day);
  }
  state = rateCard(state, false, state.dueAt);
  assert.equal(state.level, 0);
  assert.equal(state.dueAt - state.reviewedAt, AGAIN_MS);
});
