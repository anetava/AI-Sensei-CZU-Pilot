import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import { HttpsError, onCall, type CallableRequest } from 'firebase-functions/v2/https';
import { documentId } from './legacy-access';
import { learningRollup } from './school-rollup';

export async function collectSchoolLearning(request:CallableRequest, db:Firestore) {
    if (!request.auth) throw new HttpsError('unauthenticated','Přihlaste se do školy.');
    const org=db.collection('institutions').doc(documentId(request.data?.institutionId));
    const uid=request.auth.uid;
    const sizes={members:1000,classes:20,tasks:12,answers:120};
    function bounded<T>(docs:T[],max:number):T[] {
        if(docs.length>max)throw new HttpsError('resource-exhausted','Rozsah školy překročil limit přehledu. Dílčí výsledky nejsou zobrazeny.');
        return docs;
    }
    return db.runTransaction(async tx=>{
        if((await tx.get(org.collection('members').doc(uid))).get('role')!=='admin')
            throw new HttpsError('permission-denied','Přehled je určen vedení této školy.');
        const membership=await tx.get(org.collection('members').select('role','classIds').limit(sizes.members+1));
        const members=new Map(bounded(membership.docs,sizes.members).map(item=>[item.id,item.data()]));
        const roomList=await tx.get(org.collection('classes').select('teacherId').limit(sizes.classes+1));
        const rooms=bounded(roomList.docs,sizes.classes);
        const counts=learningRollup();let readBudget=0;
        for(const room of rooms){
            const teacher=room.get('teacherId');
            const schoolTasks=await tx.get(room.ref.collection('assignments').where('published','==',true).select('published').limit(sizes.tasks+1));
            counts.classroom(bounded(schoolTasks.docs,sizes.tasks).length);
            if(typeof teacher!=='string' || members.get(teacher)?.role!=='teacher')continue;
            const group=db.collection('groups').doc(room.id);
            if((await tx.get(group)).get('ownerId')!==teacher)continue;
            const photos=await tx.get(group.collection('workshopHosts').doc(teacher).collection('photos').select('title').limit(sizes.tasks+1));
            for(const photo of bounded(photos.docs,sizes.tasks)){
                counts.photo();
                const answers=await tx.get(photo.ref.collection('answers').select('state','reflectedAt').limit(sizes.answers+1));
                readBudget+=answers.size;
                if(readBudget>1600)throw new HttpsError('resource-exhausted','Soubor podkladů je příliš rozsáhlý pro tento přehled.');
                for(const row of bounded(answers.docs,sizes.answers)){
                    const person=members.get(row.id);
                    if(person?.role==='student' && Array.isArray(person.classIds) && person.classIds.includes(room.id)){
                        counts.answer(row.id,row.get('state'),Boolean(row.get('reflectedAt')));
                    }
                }
            }
        }
        return counts.result();
    });
}
export const schoolLearningSummary=onCall({region:'europe-west1',maxInstances:2},req=>collectSchoolLearning(req,getFirestore()));
