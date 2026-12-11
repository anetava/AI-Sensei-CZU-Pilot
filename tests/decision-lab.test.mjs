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

test('capacity model covers the original shortfall, exact fit, spare time and all valid slider settings', async () => {
  const { capacityResult, standardCapacity, capacityEvidence, validCapacity } = await import(
    '../public/js/views/shared/workshop-capacity.mjs'
  );
  assert.equal(capacityResult(standardCapacity).required, 135);
  assert.equal(capacityResult(standardCapacity).margin, -45);
  assert.equal(capacityResult({ available: 135, repair: 45 }).margin, 0);
  assert.match(capacityEvidence({ available: 180, repair: 15 }, 'en'), /spare time 75 min/);
  assert.match(capacityEvidence({ available: 60, repair: 90 }, 'cs'), /chybí 120 min/);
  for (let available = 60; available <= 180; available += 5)
    for (let repair = 15; repair <= 90; repair += 5) {
      const result = capacityResult({ available, repair });
      assert.equal(result.required + result.margin, available);
      assert.equal(result.required, 90 + repair);
    }
  for (const settings of [
    null,
    { available: 135 },
    { available: 61, repair: 45 },
    { available: 135, repair: 10 },
    { available: 135, repair: 45, extra: 1 },
  ]) {
    assert.equal(validCapacity(settings), false);
    assert.throws(() => capacityResult(settings), RangeError);
  }
  assert.equal(
    validDecision(cases.workshop, [], {
      choice: 'inspect',
      source: 'card',
      capacity: standardCapacity,
      reason: '',
    }),
    false,
  );
  assert.equal(
    validDecision(cases.guidance, [], {
      choice: 'explore',
      source: 'client',
      capacity: standardCapacity,
      reason: 'Text',
    }),
    false,
  );
});
