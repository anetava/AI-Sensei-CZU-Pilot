import {collection,doc,getDoc,runTransaction,serverTimestamp} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import {auth,db} from '../firebase-init.js';

export function methodSubmissions(lessonId,teacher,revision) {
  return collection(db,'lessons',lessonId,'methodOwners',teacher,'methodRevisions',revision,'submissions');
}

export function submissionReceipt(scope) {
  return getDoc(doc(methodSubmissions(scope.lessonId,scope.teacher,scope.revision),scope.actor));
}

// Submit only the three saved records that the learner explicitly previewed.
export async function submitMethodWork(scope,preview) {
  if (auth.currentUser?.uid !== scope.actor) throw Error('unavailable');
  const submission=doc(methodSubmissions(scope.lessonId,scope.teacher,scope.revision),scope.actor);
  return runTransaction(db,async tx=>{
    const ref=doc(db,'lessons',scope.lessonId);
    const savedRef=id=>doc(db,'students',scope.actor,'progress',scope.lessonId,'methodWork',scope.revision,'steps',id);
    const [existing,lesson,profile,...saved]=await Promise.all([
      tx.get(submission),tx.get(ref),tx.get(doc(db,'users',scope.actor)),...['p1','p2','p3'].map(id=>tx.get(savedRef(id)))
    ]);
    if (auth.currentUser?.uid!==scope.actor) throw Error('unavailable');
    const data=lesson.data(),user=profile.data();
    if (!data?.isPublished || data.ownerId!==scope.teacher || data.methodScenario?.revision!==scope.revision ||
        !data.assignedToGroups?.some(id=>user?.memberOfGroups?.includes(id))) throw Error('unavailable');
    if(existing.exists()) return;
    const steps={};
    for(const [i,snap] of saved.entries()){
      const id='p'+(i+1),record=snap.data();
      if (!record?.text?.trim() || record.text!==preview[id]?.text || record.choice!==preview[id]?.choice) throw Error('changed');
      steps[id]=record;
    }
    const studentName=typeof user.name==='string' && user.name.trim() && user.name.length<=160 ? user.name : scope.actor;
    tx.set(submission,{studentName,steps,submittedAt:serverTimestamp()});
  });
}
