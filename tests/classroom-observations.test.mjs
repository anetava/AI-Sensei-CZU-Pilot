import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {transform} from 'esbuild';
const source = await readFile(new URL('../functions/src/observer-observations.ts',import.meta.url), 'utf8');
const {code} = await transform(source, {loader:'ts',format:'esm'});
const {classroomObservations} = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));

test('classroom audio returns only localized observable event codes and supported estimates', () => {
  const known = {talkRatio:{teacher:62.4,student:37.6}, observedSequence:['question','pause','reply'], methodology:['questioning'], suggestions:['evidence']};
  const result = classroomObservations({...known, emotionalTone:'Legacy text', methodology:['questioning','other'], suggestions:['evidence','unknown']}, 'en');
  assert.deepEqual(result, {talkRatio:{teacher:62,student:38}, observedSequence:['Question','Pause','Reply'], methodology:['Questioning'], suggestions:['Follow up an answer by asking for an example or a reason.']});
  assert.equal(classroomObservations(known, 'pt-br').observedSequence[0],'Pergunta');
  assert.equal(classroomObservations(known).observedSequence[0],'Otázka');
  assert.equal(classroomObservations({...known,talkRatio:{teacher:15,student:100}}).talkRatio,null);
  assert.deepEqual(classroomObservations({...known,observedSequence:[]}).suggestions,[]);
  assert.throws(() => classroomObservations({error:true}),/unavailable/);
});
