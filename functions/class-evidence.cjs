const { HttpsError } = require('firebase-functions/v2/https');
const { FieldValue } = require('firebase-admin/firestore');
const { requireProfessor, documentId } = require('./lib/legacy-access');

async function classEvidence(db, uid, classId) {
    const group = db.collection('groups').doc(classId);
    if ((await group.get()).get('ownerId') !== uid) throw new HttpsError('permission-denied','K této třídě nemáte přístup.');
    const {classAccumulator} = await import('./class-evidence.mjs');
    const [members,owned] = await Promise.all([
        db.collection('users').where('memberOfGroups','array-contains',classId).select('role').get(),
        db.collection('lessons').where('ownerId','==',uid).select('assignedToGroups','title','topic').get()
    ]);
    const roster = new Set(members.docs.filter(doc=>doc.get('role')==='student').map(doc=>doc.id));
    const lessons = new Map(owned.docs.filter(doc=>Array.isArray(doc.get('assignedToGroups')) && doc.get('assignedToGroups').includes(classId))
        .map(doc=>[doc.id,doc.data()]));
    const ids = [...lessons.keys()];
    const accumulator=classAccumulator(classId,roster,lessons);
    for(let i=0;i<ids.length && roster.size;i+=30){
        const scope=ids.slice(i,i+30);
        const snapshots=await Promise.all(['quiz_submissions','test_submissions','crisis_logs'].map(name=>
            db.collection(name).where('lessonId','in',scope).select('lessonId','classId','studentId','score','scorePercent','scoreUnit','totalQuestions','durationMs').get()));
        snapshots.forEach((snapshot,kind)=>{
            for(const doc of snapshot.docs) accumulator.observe(['quiz','test','duration'][kind],doc.data());
        });
    }
    return {group,...accumulator.result()};
}

async function generate(db,request) {
    const {uid}=requireProfessor(request.auth);
    const id=documentId(request.data?.classId);
    const {group,report}=await classEvidence(db,uid,id);
    await db.runTransaction(async tx=>{
        if((await tx.get(group)).get('ownerId')!==uid)throw new HttpsError('permission-denied','Oprávnění ke třídě se změnilo.');
        tx.set(group.collection('analytics').doc('latest_report'),{...report,generatedAt:FieldValue.serverTimestamp()});
    });
    return {success:true,report:{...report,generatedAt:new Date().toISOString()}};
}

async function download(db,request) {
    const {uid}=requireProfessor(request.auth);
    const id=documentId(request.data?.classId),format=request.data?.format;
    if(!['csv','json'].includes(format))throw new HttpsError('invalid-argument','Zvolte CSV nebo JSON.');
    const {group,summary}=await classEvidence(db,uid,id);
    if ((await group.get()).get('ownerId')!==uid)throw new HttpsError('permission-denied','Oprávnění ke třídě se změnilo.');
    if(!summary.length)throw new HttpsError('failed-precondition','Pro export jedné metriky je potřeba alespoň pět různých účastníků s měřením.');
    const {formatSummary}=await import('./class-evidence.mjs');
    const data=formatSummary(summary,format);
    // Previous clients download the url field. Keep that contract without creating a shared remote file.
    return {...data,url:'data:'+data.contentType+';charset=utf-8,'+encodeURIComponent(data.content)};
}

module.exports={generate,download};
