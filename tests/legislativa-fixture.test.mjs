import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('public Czech practice set contains forty independent cases and only learner fields', async () => {
  const url = new URL('../public/js/case-studio/assets/legislativa.students.json', import.meta.url);
  const set = JSON.parse(await readFile(url, 'utf8'));
  assert.deepEqual(Object.keys(set).sort(), ['cards', 'source', 'subject', 'title', 'topic', 'year']);
  assert.match(set.title, /cvičná sada/i);
  assert.equal(set.cards.length, 10);
  const titles = new Set();
  const questions = new Set();
  for (const card of set.cards) {
    assert.deepEqual(Object.keys(card).sort(), ['cases', 'title']);
    assert.equal(card.cases.length, 4);
    for (const item of card.cases) {
      assert.deepEqual(Object.keys(item).sort(), ['hint', 'questions', 'sources', 'story', 'title']);
      assert.ok(item.story.trim() && item.hint.trim() && item.title.trim());
      assert.equal(item.questions.length, 3);
      assert.ok(item.sources.length > 0);
      for (const source of item.sources) {
        const locator = new URL(source);
        assert.equal(locator.origin, 'https://e-sbirka.gov.cz');
        assert.match(locator.pathname, /^\/sb\/(2004\/(435|561|563)|2006\/262)$/);
      }
      titles.add(item.title);
      for (const question of item.questions) {
        assert.match(question, /\?$/);
        questions.add(question);
      }
    }
  }
  assert.equal(titles.size, 40);
  assert.equal(questions.size, 120);
});
