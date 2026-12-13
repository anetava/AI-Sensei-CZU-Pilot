import {doc,getDoc,runTransaction,setDoc,updateDoc} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import {auth,db} from '../firebase-init.js';
import {assessmentChangeNeeded,prepareAssessmentWrite} from '../shared/assessment-document.mjs';

export async function writeLessonFields(ref,fields,uid,{create=false,expected={}}={}){
  if(auth.currentUser?.uid!==uid)throw Error('Přihlášený účet se změnil.');
  if(!assessmentChangeNeeded(fields)){
    if(create)await setDoc(ref,fields);else await updateDoc(ref,fields);
    return {};
  }
  return runTransaction(db,async tx=>{
    const snapshot=create?null:await tx.get(ref);
    const current=snapshot?.data()||{};
    if(auth.currentUser?.uid!==uid || (snapshot&&(!snapshot.exists()||current.ownerId!==uid)))throw Error('K této přípravě nemáte oprávnění.');
    for(const kind of ['quiz','test']){
      if((Object.hasOwn(fields,kind)||Object.hasOwn(fields,kind+'Data')) && Object.hasOwn(expected,kind) && (current[kind+'KeyRevision']||null)!==expected[kind])
        throw Error('Otázky byly mezitím změněny. Otevřete aktuální verzi před dalším uložením.');
    }
    const {patch,keys}=prepareAssessmentWrite(fields,current);
    if(create)tx.set(ref,patch);else tx.update(ref,patch);
    writeKeys(tx,ref,uid,keys);
    return keys;
  });
}
function writeKeys(tx,ref,uid,keys){
  for(const [kind,key] of Object.entries(keys)){
    tx.set(doc(ref,'assessmentKeys',kind),{...key,ownerId:uid});
  }
}

export function protectPublishedAssessments(ref,uid){
  return runTransaction(db,async tx=>{
    const current=(await tx.get(ref)).data();
    if(auth.currentUser?.uid!==uid||current?.ownerId!==uid||current.isPublished!==true){
      throw Error('Oddělit klíče lze pouze ve vlastní zveřejněné lekci.');
    }
    const {patch,keys}=prepareAssessmentWrite({},current,undefined,{protectExisting:true});
    if(Object.keys(keys).length){
      tx.update(ref,{...patch,updatedAt:new Date().toISOString()});
      writeKeys(tx,ref,uid,keys);
    }
    const lesson={...current,...patch};
    return {
      keys,
      assessmentFields:Object.fromEntries(['quiz','test','quizData','testData','content','quizKeyRevision','testKeyRevision']
        .filter(field=>Object.hasOwn(lesson,field)).map(field=>[field,lesson[field]]))
    };
  });
}
export async function readAssessmentKey(id,kind){
  return (await getDoc(doc(db,'lessons',id,'assessmentKeys',kind))).data();
}
