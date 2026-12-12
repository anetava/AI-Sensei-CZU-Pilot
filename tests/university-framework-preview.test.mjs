import assert from 'node:assert/strict';
import test from 'node:test';
import * as sdk from '../staging/original/preview-sdk.mjs';

function memory() {
  const rows=new Map();
  return {getItem:key=>rows.get(key)??null,setItem:(key,value)=>rows.set(key,value),removeItem:key=>rows.delete(key)};
}

test('an existing demo keeps its local work during the university edition upgrade and limits framework access through the preview SDK',async()=>{
  const storage=memory();
  Object.defineProperties(globalThis,{localStorage:{value:storage,configurable:true},sessionStorage:{value:memory(),configurable:true}});
  const previous={['institutions/horizont/members/'+sdk.accounts.professor.uid]:{role:'teacher'}};
  previous['institutions/horizont/members/'+sdk.accounts.director.uid]={role:'admin'};
  previous['institutions/horizont/members/'+sdk.accounts.student.uid]={role:'student'};
  previous['groups/preserved']={name:'Změněná ukázková třída'};
  storage.setItem('ante-original-preview-documents-v1',JSON.stringify(previous));
  storage.setItem('ante-original-preview-courses-edition','3');
  await sdk.initializeFirebase();
  const base='institutions/horizont/';
  const id='horizont-seminar';
  const draft=sdk.doc(sdk.db,base+'academicFrameworkDrafts/'+id);
  const approved=sdk.doc(sdk.db,base+'academicFrameworks/'+id);
  const list=sdk.collection(sdk.db,base+'academicFrameworks');
  const revision=sdk.doc(approved,'revisions','2');
  const denied=promise=>assert.rejects(promise,{code:'permission-denied'});
  const login=actor=>sdk.signInWithEmailAndPassword(sdk.auth,sdk.accounts[actor].email,sdk.previewPassword);
  await login('professor');
  assert.equal((await sdk.getDocs(list)).size,2);
  assert.equal((await sdk.getDoc(revision)).get('id'),id);
  assert.equal((await sdk.getDoc(sdk.doc(sdk.db,'groups/preserved'))).get('name'),'Změněná ukázková třída');
  await denied(sdk.getDoc(draft));
  await denied(sdk.runTransaction(sdk.db,tx=>tx.get(draft)));
  await denied(sdk.setDoc(approved,{title:'Přímý zápis'}));
  await login('director');
  assert.equal((await sdk.getDoc(draft)).get('status'),'approved');
  await denied(sdk.deleteDoc(revision));
  await login('student');
  await denied(sdk.getDocs(list));
  await denied(sdk.getDoc(approved));
  await denied(sdk.getDoc(revision));
});
