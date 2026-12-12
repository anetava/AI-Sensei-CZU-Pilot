import test from 'node:test';
import assert from 'node:assert/strict';
import {newDesign,designFor,newBlock,publicBlocks,mediaUrl,scaledValue,stageAuthoringIntent,takeAuthoringIntent} from '../public/js/shared/teaching-composition.mjs';
import {parseTeachingObj,geometryFor,validMesh} from '../public/js/shared/teaching-geometry.mjs';
import {lessonPreviewBlocks} from '../public/js/shared/teaching-lesson-preview.mjs';

test('legacy drafts remain intact and role handoffs are single-use and bound to the current account and destination',()=>{
  const existing={subject:'Didaktika',contentType:'project'};
  assert.deepEqual(designFor(existing),{version:1,kind:'project',subject:'Didaktika',blocks:[]});
  assert.equal(existing.learningDesign,undefined);
  stageAuthoringIntent('p',{topic:'Rozpočet',kind:'exam'},'case-studio');
  assert.equal(takeAuthoringIntent('p'),null);
  assert.equal(takeAuthoringIntent('p','case-studio').kind,'exam');
  assert.equal(takeAuthoringIntent('p','case-studio'),null);
  stageAuthoringIntent('p',{topic:'Vlastní materiál'});
  assert.equal(takeAuthoringIntent('s'),null);
  assert.equal(takeAuthoringIntent('p'),null);
});
test('a scene lesson, micro-course and choice simulation use the same public block format',()=>{
  const scene=newDesign('scene','Model'),micro=newDesign('micro','Kontrola'),sim=newDesign('simulation','Rozhodnutí');
  assert.deepEqual(publicBlocks(scene).map(b=>b.type),['scene','question']);
  assert.deepEqual(publicBlocks(micro).map(b=>b.type),['reading','question','reflection']);
  assert.equal(sim.blocks[0].choices.length,2);
  assert.notEqual(newBlock('scene').id,newBlock('scene').id);
  assert.throws(()=>newBlock('teacher_key'));
  assert.equal(scaledValue('1,5','8'),12);
  assert.equal(scaledValue('2',''),null);
  assert.equal(mediaUrl('javascript:alert(1)','https://example.test'),'');
  assert.equal(mediaUrl('https://name:password@example.test/a','https://example.test'),'');
});
test('local OBJ import triangulates faces, normalises geometry and rejects dangling indices without loading external resources',()=>{
  const source='mtllib https://external.invalid/no.mtl\nv -20 0 -3\nv 20 0 -3\nv 20 5 -3\nv -20 5 -3\nf -4 -3 -2 -1';
  const geometry=parseTeachingObj(source);
  assert.ok(validMesh(geometry));assert.equal(geometry.f.length,6);assert.deepEqual(geometryFor({mesh:geometry}),geometry);
  for(const shape of ['cuboid','pyramid','cylinder'])assert.ok(validMesh(geometryFor({shape})));
  assert.throws(()=>parseTeachingObj('v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 77'));
});
test('preview of a legacy assessment contains the learner prompt and options only',()=>{
  const lesson={title:'Zkouška',quizData:JSON.stringify([{question_text:'Který tvar?',options:['A','B'],correct_index:1,explanation:'Privátní zdůvodnění'}]),text_content:'Úvod',files:[{storagePath:'only-the-teacher/source'}]};
  const rows=lessonPreviewBlocks(lesson);
  assert.equal(rows[1].questions[0].question,'Který tvar?');
  assert.deepEqual(rows[1].questions[0].options,['A','B']);
  assert.doesNotMatch(JSON.stringify(rows),/correct|explanation|Privátní|only-the-teacher/);
});

test('publishing an older quiz and newly editing a test keeps only learner data across historical aliases',async()=>{
  const {prepareAssessmentWrite,restoreAssessment}=await import('../public/js/shared/assessment-document.mjs');
  const q={question_text:'Který podklad?',options:['Snímek','Domněnka'],correct_option_index:0,explanation:'Osobní klíč učitele'};
  const current={quizData:JSON.stringify({title:'Opakování',questions:[q]}),content:{body:'Původní výklad',questions:[q]}};
  const {patch,keys}=prepareAssessmentWrite({isPublished:true},current,()=>'k1');
  assert.equal(patch.content.body,'Původní výklad');assert.equal(patch.quiz.title,'Opakování');
  assert.deepEqual(keys.quiz.indices,[0]);assert.deepEqual(keys.test.indices,[0]);
  assert.doesNotMatch(JSON.stringify(patch),/correct_option|Osobní klíč|explanation/);
  assert.deepEqual(restoreAssessment(patch.quiz,keys.quiz,'k1').questions[0],{question_text:q.question_text,options:q.options,correct_option_index:0});
  assert.throws(()=>restoreAssessment(patch.quiz,keys.quiz,'other'));
  assert.deepEqual(prepareAssessmentWrite({title:'Změněný název'},current).keys,{});
});
