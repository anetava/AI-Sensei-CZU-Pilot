import test from 'node:test';
import assert from 'node:assert/strict';
import { cases, nextStep, validDecision, validAttempt } from '../public/js/views/shared/decision-cases.mjs';
test('each vocational choice leads to two translated, distinct consequences and a source-based defence', () => {
  for (const [caseId, scenario] of Object.entries(cases)) {
    const paths = new Set();
    for (const first of scenario.initial.options) {
      const firstAnswer = {
        choice: first.id,
        source: scenario.sources[0].id,
        reason: 'A konkrétní údaj z případu.',
      };
      for (const second of nextStep(scenario, [firstAnswer]).options) {
        const secondAnswer = { ...firstAnswer, choice: second.id };
        assert.ok(
          validAttempt({
            caseId,
            version: 1,
            decisions: [firstAnswer, secondAnswer],
            reflection: 'Ověřím dostupnost.',
          }),
        );
        for (const language of ['cs', 'en']) assert.ok(second.consequence[language].length > 20);
        paths.add(second.consequence.en);
      }
      assert.equal(validDecision(scenario, [], { ...firstAnswer, source: 'unavailable' }), false);
      assert.equal(validDecision(scenario, [], { ...firstAnswer, reason: '   ' }), false);
    }
    assert.equal(paths.size, 4);
  }
  assert.equal(validAttempt({ version: 1, caseId: 'constructor', decisions: [] }), false);
});
