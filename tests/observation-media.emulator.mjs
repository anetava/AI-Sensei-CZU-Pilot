import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { initializeApp, deleteApp } from 'firebase/app';
import { connectFirestoreEmulator, deleteDoc, doc, getDoc, getFirestore, serverTimestamp, setDoc, setLogLevel } from 'firebase/firestore';
import { connectStorageEmulator, deleteObject, getBytes, getStorage, listAll, ref, uploadBytes } from 'firebase/storage';

const projectId = 'demo-ante-practice';
assert.equal(process.env.GCLOUD_PROJECT, projectId);
function localPort(name) {
    const host = /^127\.0\.0\.1:(\d+)$/.exec(process.env[name] || '');
    assert.ok(host, 'Start both local emulators before testing private recordings.');
    return Number(host[1]);
}
const firestorePort = localPort('FIRESTORE_EMULATOR_HOST'), storagePort = localPort('FIREBASE_STORAGE_EMULATOR_HOST');
const root = fileURLToPath(new URL('../', import.meta.url));
const { outputFiles } = await build({
    stdin: { contents: "export * from './public/js/services/observation-media.js';export { use } from './public/js/firebase-init.js';", resolveDir: root },
    bundle: true, write: false, format: 'esm',
    plugins: [{
        name: 'emulated-observation-media', setup(builder) {
            builder.onResolve({filter:/firebase-init\.js$/}, () => ({ path:'user', namespace:'test' }));
            builder.onLoad({filter:/^user$/,namespace:'test'}, () => ({contents:
                'export let auth, db, storage; export function use(uid, database, bucket){ auth={currentUser:{uid}}; db=database; storage=bucket; }'}));
            builder.onResolve({filter:/^https:.*firebase-firestore\.js$/}, () => ({ path:import.meta.resolve('firebase/firestore'), external:true }));
            builder.onResolve({filter:/^https:.*firebase-storage\.js$/}, () => ({path:'sdk',namespace:'test'}));
            // The Node Storage SDK exposes getBytes instead of browser getBlob. Object access still traverses Storage rules.
            builder.onLoad({filter:/^sdk$/,namespace:'test'}, () => ({contents:`
                import {getBytes,uploadBytes as put} from '${import.meta.resolve('firebase/storage')}';
                export {ref,deleteObject} from '${import.meta.resolve('firebase/storage')}';
                export async function getBlob(object,max) {return new Blob([await getBytes(object,max)]);}
                export async function uploadBytes(object,file,meta) {return put(object,await file.arrayBuffer(),meta);}`}));
            builder.onResolve({filter:/^file:\/\//}, ({path})=>({path,external:true}));
        },
    }],
});
const moduleUrl = 'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64');
const apps = [];
setLogLevel('silent');
after(async () => { await Promise.all(apps.map(app=>deleteApp(app))); });
async function client(role, admin = false) {
    const uid = randomUUID();
    const app = initializeApp({projectId,apiKey:'demo',storageBucket:projectId+'.appspot.com'}, uid);
    apps.push(app);
    const db = getFirestore(app), storage = getStorage(app), mockUserToken = {sub:uid,role,platformAdmin:admin};
    connectFirestoreEmulator(db,'127.0.0.1',firestorePort,{mockUserToken});
    connectStorageEmulator(storage,'127.0.0.1',storagePort,{mockUserToken});
    const service = await import(moduleUrl+'#'+uid);
    service.use(uid,db,storage);
    return {uid,db,storage,service};
}
const deniedStorage = e => e.code === 'storage/unauthorized';
const fixtureFile = () => new Blob(['a few seconds from the test fixture'], {type:'audio/wav'});
const pathOf = (teacher,id) => 'teacher_observations/'+teacher.uid+'/'+id;
const docOf = (teacher,id) => doc(teacher.db,'users',teacher.uid,'professionalRecords',id);
async function createRehearsal(teacher,id,fields={}) {
    await setDoc(docOf(teacher,id), {type:'rehearsal',title:'Náslech',version:1,updatedAt:serverTimestamp(),fields:{reflection:'Moje poznámka',...fields}});
}

test('retained audio belongs to its exact teacher and rehearsal, including after interrupted upload or deletion', async () => {
    const [teacher, peer, director, student] = await Promise.all([client('professor'),client('professor'),client('professor',true),client('student')]);
    const id = randomUUID(), file=fixtureFile(), object=ref(teacher.storage,pathOf(teacher,id));
    const hash=createHash('sha256').update(Buffer.from(await file.arrayBuffer())).digest('hex');
    const spec = {contentType:'audio/wav',customMetadata:{sha256:hash}};
    const bytes=await file.arrayBuffer();
    await assert.rejects(uploadBytes(object,bytes,spec),deniedStorage);
    await createRehearsal(teacher,id);
    await assert.rejects(uploadBytes(object,bytes,spec),deniedStorage);
    await assert.rejects(teacher.service.attachObservationMedia(teacher.uid,id,new Blob(['x'],{type:'text/html'})));
    assert.equal((await getDoc(docOf(teacher,id))).data().version,1);

    // Reproduce a dropped client acknowledgement after the initial attachment reservation.
    const fields = {reflection:'Moje poznámka',mediaId:id,mediaType:'audio/wav',mediaStatus:'pending',mediaHash:hash};
    await setDoc(docOf(teacher,id), {fields,version:2,updatedAt:serverTimestamp()},{merge:true});
    await assert.rejects(uploadBytes(object,bytes,{...spec,contentType:'video/mp4'}),deniedStorage);
    await assert.rejects(uploadBytes(object,bytes,{...spec,customMetadata:{sha256:hash,exportable:'yes'}}),deniedStorage);
    await assert.rejects(uploadBytes(object,new Uint8Array(0),spec),deniedStorage);
    await uploadBytes(object,bytes,spec);
    await assert.rejects(uploadBytes(object,bytes,spec),deniedStorage);
    const saved=await teacher.service.attachObservationMedia(teacher.uid,id,file);
    assert.deepEqual([saved.fields.mediaId,saved.fields.mediaStatus,saved.version],[id,'ready',3]);
    const retained = docOf(teacher,id);
    await assert.rejects(setDoc(retained,{type:'rehearsal',title:'Náslech',fields:{reflection:'Moje poznámka'},version:4,updatedAt:serverTimestamp()}),{code:'permission-denied'});
    await assert.rejects(setDoc(retained,{fields:{mediaHash:'0'.repeat(64)},version:4,updatedAt:serverTimestamp()},{merge:true}),{code:'permission-denied'});
    const again=await teacher.service.attachObservationMedia(teacher.uid,id,file);
    assert.equal(again.version,3);
    const blob = await teacher.service.openObservationMedia(teacher.uid,id);
    assert.equal(blob.type,'audio/wav');
    assert.deepEqual(await blob.arrayBuffer(),bytes);
    assert.equal(saved.fields.reflection,'Moje poznámka');
    await assert.rejects(teacher.service.attachObservationMedia(teacher.uid,id,new Blob(['different file'],{type:'audio/wav'})));
    for (const other of [peer,director,student]) {
        const foreign = ref(other.storage,pathOf(teacher,id));
        await assert.rejects(getBytes(foreign),deniedStorage);
        await assert.rejects(deleteObject(foreign),deniedStorage);
        await assert.rejects(uploadBytes(foreign,bytes,spec),deniedStorage);
    }
    await assert.rejects(listAll(ref(teacher.storage,'teacher_observations/'+teacher.uid)),deniedStorage);
    await assert.rejects(deleteDoc(docOf(teacher,id)),{code:'permission-denied'});
    await assert.rejects(deleteObject(object),deniedStorage);
    // The physical object disappeared, but the client did not receive confirmation.
    await setDoc(docOf(teacher,id),{fields:{...saved.fields,mediaStatus:'deleting'},version:4,updatedAt:serverTimestamp()},{merge:true});
    await deleteObject(object);
    const cleared=await teacher.service.removeObservationMedia(teacher.uid,id,hash);
    assert.deepEqual(cleared.fields,{reflection:'Moje poznámka'});
    assert.equal((await teacher.service.removeObservationMedia(teacher.uid,id,hash)).version,cleared.version);
    await deleteDoc(docOf(teacher,id));
});

test('the ordinary attach and remove path uploads one new bounded file and keeps the private text', async () => {
    const teacher=await client('professor'), id=randomUUID();
    await createRehearsal(teacher,id);
    const oversized=new Blob([new Uint8Array(16*1024*1024+1)],{type:'audio/wav'});
    await assert.rejects(teacher.service.attachObservationMedia(teacher.uid,id,oversized),/16 MiB/);
    const saved=await teacher.service.attachObservationMedia(teacher.uid,id,fixtureFile());
    assert.equal(saved.fields.mediaStatus,'ready');
    const cleared=await teacher.service.removeObservationMedia(teacher.uid,id,saved.fields.mediaHash);
    assert.equal(cleared.fields.reflection,'Moje poznámka');
    assert.equal(cleared.fields.mediaId,undefined);
    await assert.rejects(getBytes(ref(teacher.storage,pathOf(teacher,id))),e=>['storage/unauthorized','storage/object-not-found'].includes(e.code));
});
