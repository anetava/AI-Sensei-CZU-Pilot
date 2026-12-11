import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {randomUUID} from 'node:crypto';
import {initializeApp,deleteApp} from 'firebase/app';
import {getFirestore,connectFirestoreEmulator,doc,getDoc,setDoc} from 'firebase/firestore';
const host=/^127\.0\.0\.1:(\d+)$/.exec(process.env.FIRESTORE_EMULATOR_HOST||'');
const projectId='demo-ante-practice';
assert.ok(host && process.env.GCLOUD_PROJECT===projectId,'Local Firestore emulator is required.');
const server=createRequire(new URL('../functions/package.json',import.meta.url));
const {initializeApp:initAdmin,deleteApp:deleteAdmin}=server('firebase-admin/app');
const {getFirestore:adminDB}=server('firebase-admin/firestore');
const {generate,download}=server('./class-evidence.cjs');
function client(t,uid,role) {
    const app=initializeApp({projectId,apiKey:'local'},randomUUID());t.after(()=>deleteApp(app));
    const db=getFirestore(app);connectFirestoreEmulator(db,'127.0.0.1',Number(host[1]),{mockUserToken:{sub:uid,role}});
    return db;
}

test('only the class owner reads the measured report; old or foreign reports and individual exports stay unavailable', async t=>{
    const app=initAdmin({projectId},randomUUID());t.after(()=>deleteAdmin(app));const db=adminDB(app);
    const group=randomUUID(),other=randomUUID(),owner=randomUUID(),lesson=randomUUID(),foreignLesson=randomUUID(),prefix=randomUUID();
    const req=(uid,format='json')=>({auth:{uid,token:{role:'professor'}},data:{classId:group,format}});
    const batch=db.batch();
    batch.set(db.doc('groups/'+group),{ownerId:owner});
    batch.set(db.doc('lessons/'+lesson),{ownerId:owner,assignedToGroups:[group],title:'Ukázka'});
    batch.set(db.doc('lessons/'+foreignLesson),{ownerId:other,assignedToGroups:[group],title:'Cizí'});
    const path='groups/'+group+'/analytics/latest_report';
    batch.set(db.doc(path),{metrics:{unsafeLegacy:true}});
    for(let i=0;i<5;i++){
        const sid=prefix+i;
        batch.set(db.doc('users/'+sid),{role:'student',memberOfGroups:[group]});
        batch.set(db.doc('quiz_submissions/'+sid),{studentId:sid,lessonId:lesson,score:i/4});
        batch.set(db.doc('quiz_submissions/f-'+sid),{studentId:sid,lessonId:foreignLesson,score:1});
    }
    await batch.commit();
    const teacher=client(t,owner,'professor'), peer=client(t,other,'professor'), student=client(t,prefix+'0','student');
    await assert.rejects(getDoc(doc(teacher,path)),{code:'permission-denied'});
    await assert.rejects(generate(db,req(other)),{code:'permission-denied'});
    await assert.rejects(download(db,req(other)),{code:'permission-denied'});
    const result=await generate(db,req(owner));assert.equal(result.success,true);
    const report=(await getDoc(doc(teacher,path))).data();
    assert.equal(report.metrics.cognitive.quizCount,5);assert.equal(report.metrics.cognitive.avgQuizScore,50);
    assert.equal(report.metrics.cognitive.avgTestScore,null);
    await assert.rejects(getDoc(doc(peer,path)),{code:'permission-denied'});
    await assert.rejects(getDoc(doc(student,path)),{code:'permission-denied'});
    await assert.rejects(setDoc(doc(teacher,path),{version:2}),{code:'permission-denied'});
    const file=await download(db,req(owner));assert.deepEqual(JSON.parse(file.content),[{measure:'quiz_score_percent',contributors:5,measurements:5,mean:50}]);
    await db.doc('users/'+prefix+'0').update({memberOfGroups:[]});
    await assert.rejects(download(db,req(owner,'csv')),{code:'failed-precondition'});
});
