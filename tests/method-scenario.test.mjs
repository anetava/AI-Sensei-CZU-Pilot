import test from 'node:test';
import assert from 'node:assert/strict';
import {methods, buildMethodScenario, approvedScenario, validScenario} from '../public/js/pedagogy/method-engine.mjs';
const seed = {topic:'Ověřování zdrojů',objectives:['Určíte původ tvrzení.','Doložíte argument.'],level:'beginner',minutes:37,method:'inquiry'};

test('each method builds a distinct learner sequence in both languages and keeps objectives during transformation', () => {
  assert.equal(methods.length,21);
  for (const language of ['cs','en']) {
    const actions = new Set(), branches = new Set();
    for (const {id} of methods) {
      const scenario = buildMethodScenario({...seed,language,method:id});
      assert.ok(validScenario(scenario));
      assert.ok(!approvedScenario(scenario));
      assert.ok(approvedScenario({...scenario,approvedBy:'teacher',revision:'approved-v1'}));
      assert.deepEqual(scenario.objectives,seed.objectives);
      assert.equal(scenario.steps.reduce((n,step)=>n+step.minutes,0),37);
      for (const option of scenario.pathway.options) branches.add(option.instruction);
      for (const {action,evidence} of scenario.steps) {assert.ok(evidence.length > 10);actions.add(action);}
    }
    assert.equal(actions.size,63);
    assert.equal(branches.size,42);
  }
  assert.notEqual(buildMethodScenario(seed).support,buildMethodScenario({...seed,level:'advanced'}).support);
});

test('scenario validation bounds inputs, time, revisions and learner work paths', () => {
  assert.deepEqual(buildMethodScenario({...seed,minutes:3}).steps.map(s=>s.minutes),[1,1,1]);
  for (const patch of [{minutes:2},{minutes:900},{minutes:4.5},{topic:' '},{objectives:['']},{method:'other'},{level:'other'}])
    assert.throws(()=>buildMethodScenario({...seed,...patch}),RangeError);
  const old = buildMethodScenario(seed);
  assert.equal(validScenario({...old,minutes:38}),false);
  assert.equal(approvedScenario({...old,revision:'path/to',approvedBy:'teacher'}),false);
  assert.equal(validScenario({...old,steps:[{...old.steps[0],id:'abc'},...old.steps.slice(1)]}),false);
});
