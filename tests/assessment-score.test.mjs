import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {transform} from 'esbuild';
const source = await readFile(new URL('../functions/src/assessment-score.ts',import.meta.url), 'utf8');
const {code} = await transform(source, {loader:'ts',format:'esm'});
const {scoreAssessment, sameAnswers} = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
const questions = [{question_text:'Který zdroj?',options:['Původní','Odvozený'],correct_option_index:0},{question_text:'Které datum?',options:['Včera','Dnes'],correct_option_index:1}];
const answers = [{question:questions[0].question_text,answer:'Původní'},{question:questions[1].question_text,answer:'Včera'}];

test('current and historical quiz/test shapes are marked from the lesson answer key',()=>{
  for(const kind of ['quiz','test']) for(const content of [questions,{title:'Ověření',questions},JSON.stringify(questions)]) {
    const grade=scoreAssessment({[kind+'Data']:content},kind,answers);
    assert.equal(grade.score,0.5); assert.equal(grade.correct,1); assert.equal(grade.scoreUnit,'fraction');
    assert.equal(grade.totalQuestions,2); assert.deepEqual(grade.answers,answers);
  }
});
test('only the exact questions and offered answers can be saved',()=>{
  const grade = supplied => scoreAssessment({quiz:questions},'quiz',supplied);
  for (const supplied of [[],[...answers].reverse(),[answers[0],{...answers[1],answer:'Jindy'}], [{},{}]]) assert.throws(()=>grade(supplied));
  assert.throws(()=>scoreAssessment({quiz:[{...questions[0],correct_option_index:-1}]},'quiz',answers.slice(0,1)));
  assert.ok(sameAnswers(answers,grade(answers).answers)); assert.equal(sameAnswers([],answers),false);
});

test('private scoring rejects absent and stale keys, ignores any embedded legacy answer on a protected revision, and returns no keys',()=>{
  const publicQuestions=questions.map(({correct_option_index,...q})=>q);
  const lesson={quiz:publicQuestions,quizKeyRevision:'r2'};
  assert.throws(()=>scoreAssessment(lesson,'quiz',answers));
  assert.throws(()=>scoreAssessment(lesson,'quiz',answers,{revision:'r1',indices:[0,1]}));
  const result=scoreAssessment(lesson,'quiz',answers,{revision:'r2',indices:[0,1]});
  assert.equal(result.correct,1);assert.equal(result.score,.5);
  assert.doesNotMatch(JSON.stringify(result),/correct_option|indices|r2/);
});

test('historical tests saved by the original editor still accept submissions',()=>{
  for(const lesson of [{test:JSON.stringify({test:questions})},{test:[],content:{questions}},{content:{questions}}]){
    assert.equal(scoreAssessment(lesson,'test',answers).score,0.5);
  }
});
