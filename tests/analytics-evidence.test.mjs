import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {overviewMetrics} from '../public/js/services/analytics-overview.mjs';
import {scorePercent} from '../public/js/services/score-units.mjs';
import {classAccumulator,formatSummary} from '../public/js/services/class-evidence.mjs';

test('scores represent measured percentages; zero is retained and ambiguous/missing data is excluded',async ()=>{
    assert.deepEqual([0,1,.75,null,'0.5',NaN,Infinity,-1,125,4].map(score=>scorePercent({score})),[0,100,75,null,null,null,null,null,null,null]);
    assert.equal(scorePercent({score:75,scoreUnit:'percent'}),75);
    assert.equal(scorePercent({score:2,totalQuestions:8,scoreUnit:'points'}),25);
    assert.equal(scorePercent({score:9,totalQuestions:8,scoreUnit:'points'}),null);
    assert.equal(scorePercent({scorePercent:87.5}),87.5);
    for(const file of ['score-units.mjs','class-evidence.mjs']){
        const [client,server]=await Promise.all(['../public/js/services/','../functions/'].map(dir=>readFile(new URL(dir+file,import.meta.url))));
        assert.deepEqual(client,server,'Client and independently deployed server must use identical evidence definitions.');
    }
});
test('global overview uses current roster, actual scored attempts, real calendar days, and no inferred grades',()=>{
    const now=new Date('2026-12-11T12:00:00Z'), past='2026-12-10T12:00:00Z', later='2026-12-12T12:00:00Z';
    const students=['a','b','c'].map(id=>({id}));
    const data=[{studentId:'a',score:0,submittedAt:past},{studentId:'a',score:1,submittedAt:past},{studentId:'b',score:null,submittedAt:past},
        {studentId:'b',score:'invalid',submittedAt:later},{studentId:'c',score:.5,submittedAt:null},{studentId:'outsider',score:1,submittedAt:past}];
    const m=overviewMetrics(students,data,now);
    assert.equal(m.submissions,5);assert.equal(m.scored,3);assert.equal(m.average,50);assert.equal(m.recent,3);
    assert.equal(m.active,2);assert.equal(m.engagement,67);assert.equal(m.missingDates,2);
    assert.deepEqual(m.charts.grades,[0,0,0,0,2]);assert.equal(m.charts.activity.reduce((a,b)=>a+b),3);
    const empty=overviewMetrics([],[],now);assert.equal(empty.average,null);assert.equal(empty.engagement,null);
    assert.equal(overviewMetrics([{id:'a'}],[],now).engagement,0);
});
test('reports cover only attributable lesson and class work; aggregate export uses distinct contributors per measure',()=>{
    const roster=new Set(['a','b','c','d','e']), lessons=new Map([
        ['own',{assignedToGroups:['group'],title:'Čtení'}],['shared',{assignedToGroups:['group','other'],title:'Společná'}]]);
    const acc=classAccumulator('group',roster,lessons);
    for(let i=0;i<8;i++)acc.observe('quiz',{studentId:'a',lessonId:'own',score:0});
    acc.observe('quiz',{studentId:'z',lessonId:'own',score:1});
    acc.observe('quiz',{studentId:'b',lessonId:'foreign',score:1});
    acc.observe('quiz',{studentId:'b',lessonId:'shared',score:1});
    acc.observe('quiz',{studentId:'b',lessonId:'own',classId:'other',score:1});
    acc.observe('test',{studentId:'c',lessonId:'own',score:'88'});
    acc.observe('duration',{studentId:'a',lessonId:'own',durationMs:0});
    const first=acc.result();assert.deepEqual(first.summary,[]);
    assert.equal(first.report.metrics.cognitive.quizCount,8);assert.equal(first.report.metrics.cognitive.avgTestScore,null);
    assert.equal(first.report.metrics.behavioral.crisisCount,1);assert.equal(first.report.metrics.behavioral.avgCrisisResolutionSeconds,0);
    for(const studentId of ['b','c','d','e'])acc.observe('quiz',{studentId,lessonId:'shared',classId:'group',score:1});
    const measured=acc.result();assert.equal(measured.report.metrics.cognitive.quizCount,12);
    assert.deepEqual(measured.summary,[{measure:'quiz_score_percent',contributors:5,measurements:12,mean:33.3}]);
    assert.deepEqual(JSON.parse(formatSummary(measured.summary,'json').content),measured.summary);
    assert.ok(formatSummary(measured.summary,'csv').content.endsWith('quiz_score_percent,5,12,33.3'));
});
