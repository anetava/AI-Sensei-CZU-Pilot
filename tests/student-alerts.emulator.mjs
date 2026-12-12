import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { initializeApp, deleteApp } from 'firebase/app';
import { getFirestore, connectFirestoreEmulator, doc, collection, getDoc, getDocs, setDoc } from 'firebase/firestore';
import { initializeApp as initAdmin, deleteApp as dropAdmin } from 'firebase-admin/app';
import { getFirestore as adminStore } from 'firebase-admin/firestore';

const projectId='demo-ante-practice';
const host=/^127\.0\.0\.1:(\d+)$/.exec(process.env.FIRESTORE_EMULATOR_HOST || '');
assert.ok(host && process.env.GCLOUD_PROJECT === projectId, 'Test vyžaduje místní emulátor odborného výcviku.');
const { outputFiles }=await build({
    stdin:{contents:"export * from './public/js/services/student-alerts.js'; export { setSession } from './public/js/firebase-init.js';",resolveDir:fileURLToPath(new URL('../',import.meta.url))},
    platform:'node', format:'esm', bundle:true, write:false,
    plugins:[{name:'emulator-session',setup(builder){
        builder.onResolve({filter:/firebase-init\.js$/},()=>({path:'test-actor',namespace:'session'}));
        builder.onLoad({filter:/.*/,namespace:'session'},()=>({contents:'export let db; export const auth={}; export function setSession(store,uid,role){ db=store; auth.currentUser={uid,getIdTokenResult:async()=>({claims:{role}})}; }'}));
        builder.onResolve({filter:/^https:.*firebase-firestore\.js$/},()=>({path:import.meta.resolve('firebase/firestore'),external:true}));
    }}]
});
const { setSession, studentAlerts, changeAlertPreference }=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));

test('personal student alerts use enrolled classes and own answers; preferences are cross-device and student-only',async t=>{
    const seed=initAdmin({projectId},randomUUID());t.after(()=>dropAdmin(seed));
    const store=adminStore(seed), uid=randomUUID(), peer=randomUUID(), teacher=randomUUID(), classroom=randomUUID(), outside=randomUUID();
    function client(id,role) {
        const app=initializeApp({projectId,apiKey:'local'},randomUUID());t.after(()=>deleteApp(app));
        const db=getFirestore(app);connectFirestoreEmulator(db,'127.0.0.1',Number(host[1]),{mockUserToken:{sub:id,role}});
        return db;
    }
    const mine=client(uid,'student'), secondDevice=client(uid,'student'), other=client(peer,'student'), staff=client(teacher,'professor');
    const root='groups/'+classroom+'/workshopHosts/'+teacher+'/photos/';
    const batch=store.batch(); const put=(path,data)=>batch.set(store.doc(path),data);
    put('users/'+uid,{role:'student',memberOfGroups:[classroom,outside]});
    put('users/'+peer,{role:'student',memberOfGroups:[classroom]});
    put('groups/'+classroom,{ownerId:teacher,title:'Dílna',studentIds:[uid,peer]});
    put('groups/'+outside,{ownerId:teacher,title:'Cizí třída',studentIds:[peer]});
    put('groups/'+outside+'/workshopHosts/'+teacher+'/photos/other',{title:'Nedostupné',closed:false,createdAt:new Date()});
    const exercise={title:'První úkol',closed:false,createdAt:new Date()};
    put(root+'a',exercise);put(root+'b',{...exercise,title:'Odevzdáno'});
    put(root+'a/answers/'+peer,{state:'revise',attempt:1,feedback:'Cizí komentář',reviewedAt:new Date()});
    put(root+'b/answers/'+uid,{state:'submitted',attempt:1});
    await batch.commit();
    setSession(mine,uid,'student');
    const initial=await studentAlerts(uid);
    assert.deepEqual(initial.items.map(i=>[i.title,i.kind]),[['První úkol','assignment']]);
    assert.ok(!JSON.stringify(initial).includes('Cizí komentář'));
    const id=initial.items[0].id;
    const myPrefs=db=>doc(db,'users',uid,'noticePreferences',id);
    await changeAlertPreference(uid,id,'snooze');
    setSession(secondDevice,uid,'student');
    const second=await studentAlerts(uid);
    assert.ok(second.preferences.get(id).hideUntil > Date.now());
    await changeAlertPreference(uid,id,'pin');
    assert.equal((await getDoc(myPrefs(mine))).get('pin'),true);
    await changeAlertPreference(uid,id,'close');
    assert.equal((await getDoc(myPrefs(mine))).get('hideUntil'),-1);
    await changeAlertPreference(uid,id,'restore');
    await changeAlertPreference(uid,id,'unpin');
    assert.equal((await getDoc(myPrefs(mine))).exists(),false);
    await changeAlertPreference(uid,id,'close');
    const denied=action=>assert.rejects(action,{code:'permission-denied'});
    await denied(getDoc(myPrefs(other)));await denied(getDoc(myPrefs(staff)));
    await denied(getDocs(collection(staff,'users',uid,'noticePreferences')));
    await denied(setDoc(myPrefs(other),{pin:true,hideUntil:0}));
    await denied(setDoc(myPrefs(mine),{pin:true,hideUntil:0,assessment:'nesmí se uložit'}));
    await denied(setDoc(myPrefs(mine),{pin:true,hideUntil:9999999999999}));
    await denied(setDoc(doc(staff,'users',teacher,'noticePreferences',id),{pin:true,hideUntil:0}));
    await store.doc(root+'a/answers/'+uid).set({state:'revise',attempt:1,feedback:'Upravte postup.',reviewedAt:new Date()});
    const next=await studentAlerts(uid);
    assert.equal(next.items[0].kind,'revision');
    assert.notEqual(next.items[0].id,id);
    assert.equal(next.preferences.has(next.items[0].id),false);
    await store.doc('groups/'+classroom).update({studentIds:[peer]});
    assert.deepEqual((await studentAlerts(uid)).items,[]);
});
