import {scorePercent} from './score-units.mjs';

const round = value => Math.round(value * 10) / 10;
const metric = () => ({sum:0,count:0,contributors:new Set()});

export function classAccumulator(classId, roster, lessons) {
    const quiz=metric(), test=metric(), time=metric(), topics=new Map();
    function observe(kind,row) {
        const lesson=lessons.get(row.lessonId);
        if (!roster.has(row.studentId) || !lesson) return;
        // An older record may omit its class. Only an unambiguous single assignment can be attributed.
        if (row.classId != null ? row.classId !== classId : new Set(lesson.assignedToGroups).size !== 1) return;
        let value, bucket;
        if(kind==='duration'){
            if(!Number.isFinite(row.durationMs)||row.durationMs<0) return;
            value=row.durationMs/1000;bucket=time;
        }else{
            value=scorePercent(row);if(value===null)return;
            bucket=kind==='quiz'?quiz:test;
            if(!topics.has(row.lessonId))topics.set(row.lessonId,{count:0,below:0});
            const topic=topics.get(row.lessonId);
            topic.count++;
            if(value<50)topic.below++;
        }
        bucket.sum+=value;bucket.count++;bucket.contributors.add(row.studentId);
    }
    function result() {
        const knowledgeHeatmap=Array.from(topics,([id,t])=>({topic:lessons.get(id).title||lessons.get(id).topic||id,
            failureRate:round(100*t.below/t.count),attempts:t.count})).sort((a,b)=>b.failureRate-a.failureRate||b.attempts-a.attempts).slice(0,5);
        const mean=m=>m.count?round(m.sum/m.count):null;
        const report={version:2,metrics:{cognitive:{avgQuizScore:mean(quiz),quizCount:quiz.count,avgTestScore:mean(test),testCount:test.count,knowledgeHeatmap},
            behavioral:{avgCrisisResolutionSeconds:mean(time),crisisCount:time.count}},meta:{studentCount:roster.size}};
        // All exported text labels come from this fixed set. No member, lesson, or free-text fields cross this boundary.
        const summary=[['quiz_score_percent',quiz],['test_score_percent',test],['crisis_resolution_seconds',time]].filter(([,m])=>m.contributors.size>=5)
            .map(([measure,m])=>({measure,contributors:m.contributors.size,measurements:m.count,mean:mean(m)}));
        return {report,summary};
    }
    return {observe,result};
}

export function formatSummary(rows,format) {
    const columns=['measure','contributors','measurements','mean'];
    const content=format==='json'?JSON.stringify(rows,null,2):[columns.join(','),...rows.map(row=>columns.map(c=>row[c]).join(','))].join('\r\n');
    return {content,fileName:'ante-class-summary.'+format,contentType:format==='json'?'application/json':'text/csv'};
}
