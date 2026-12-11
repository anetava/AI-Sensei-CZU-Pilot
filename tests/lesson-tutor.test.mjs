import test from 'node:test';
import assert from 'node:assert/strict';
import {lessonPassages, lessonTutor} from '../functions/src/lesson-tutor.ts';
const lesson={text_content:{sections:[{title:'Prameny',content:'Tento dopis vznikl roku 1925.'},{content:'Dotazník oslovil čtyřicet účastníků.'}]},
  quiz:[{correctAnswer:'private-answer'}], internalNotes:'private-notes'};
test('tutor verifies source IDs against published learner text and declines unsupported model hints',async()=>{
  const question='Kolik účastníků oslovil dotazník?';
  const options=lessonPassages(lesson);
  assert.equal(options.length,2);
  assert.equal((await lessonTutor(lesson,question,'cs')).reference.id,options[1].id);
  let called=false;
  const model=await lessonTutor(lesson,question,'cs',async(system,input)=>{
    called=true; assert.match(system,/Socratic/); assert.doesNotMatch(input,/private-/);
    return JSON.stringify({hint:'Vyhledejte údaj o vzorku.',question:'Co víte o jeho výběru?',passageId:options[1].id});
  });
  assert.equal(called,true);assert.equal(model.mode,'model');assert.equal(model.reference.number,2);
  for(const payload of ['{}','not JSON',JSON.stringify({hint:'x',question:'y',passageId:'invented'})]) {
    const result=await lessonTutor(lesson,question,'cs',async()=>payload);
    assert.equal(result.mode,'source-prompt');assert.equal(result.reference.id,options[1].id);
  }
  assert.equal((await lessonTutor({text_content:null},question,'en',()=>{throw Error('not called');})).mode,'no-material');
  assert.notEqual(lessonPassages({text_content:'Changed passage'})[0].id,options[0].id);
});
