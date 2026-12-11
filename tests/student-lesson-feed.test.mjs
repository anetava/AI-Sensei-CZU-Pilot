import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

const bundled = await build({
    stdin:{contents:`export { watchStudentLessons } from './public/js/services/student-lesson-feed.js'; export { fixture } from './public/js/firebase-init.js'`,
        resolveDir:fileURLToPath(new URL('../',import.meta.url))},
    bundle:true,write:false,format:'esm',plugins:[{name:'feed-listener-fixture',setup(builder) {
        builder.onResolve({filter:/firebase-init\.js$/},() => ({path:'firebase',namespace:'test'}));
        builder.onResolve({filter:/utils\/utils\.js$/},() => ({path:'paths',namespace:'test'}));
        builder.onResolve({filter:/^https:.*firebase-firestore\.js$/},() => ({path:'store',namespace:'test'}));
        builder.onLoad({filter:/.*/,namespace:'test'},args => ({contents:args.path==='paths' ? 'export const getCollectionPath=x=>x;' : args.path==='firebase' ? `
            export const fixture={list:[],authListener:null};
            export const auth={currentUser:null,onAuthStateChanged(callback){fixture.authListener=callback;return ()=>{fixture.authListener=null};}};
            fixture.setUser=uid=>{auth.currentUser=uid?{uid}:null;fixture.authListener(auth.currentUser?{...auth.currentUser}:null);};
            export const db={};` : `
            import {fixture} from './firebase-init.js';
            export const collection=(_db,path)=>({path}); export const doc=(_db,path,id)=>({path,id});
            export const where=(key,op,value)=>({key,op,value}); export const query=(base,...constraints)=>({...base,constraints});
            export const onSnapshot=(target,next,fail)=>{const entry={target,next,fail,stopped:false};fixture.list.push(entry);return ()=>{entry.stopped=true;};};
        `}));
    }}]
});
const {watchStudentLessons,fixture} = await import('data:text/javascript;base64,'+Buffer.from(bundled.outputFiles[0].contents).toString('base64'));
const data = (id,createdAt)=>({id,data:()=>({title:id,id:'old-payload-'+id,isPublished:true,createdAt})});

test('scoped memberships beyond ten share one sorted lesson per physical ID and discard revoked or superseded batches',()=>{
    let state,account;
    const stop=watchStudentLessons('A',{profile:value=>account=value,reset:()=>state=[],ready:rows=>state=rows,error:()=>state=[]});
    // The preview creates an equivalent new User for each access, like reconnecting an authenticated client.
    const groups = Array.from({length:23},(_,i)=>'group-'+String(i).padStart(2,'0'));
    fixture.setUser('A');
    const profile=fixture.list.at(-1), emit=(entry,docs)=>entry.next({docs});
    profile.next({data:()=>({memberOfGroups:[...groups,groups[5]]})});
    const batches=fixture.list.filter(x=>x.target.constraints);
    assert.deepEqual(batches.map(x=>x.target.constraints[0].value.length),[10,10,3]);
    assert.ok(batches.every(x=>x.target.constraints[1].key==='isPublished' && x.target.constraints[1].value===true));
    emit(batches[2],[data('from-last','2026-03-19'),data('same','2025-01-02')]);
    emit(batches[0],[data('first','2024-01-01'),data('same','2025-01-02')]);
    assert.deepEqual(state,[]);
    emit(batches[1],[data('z','2026-03-19')]);
    assert.deepEqual(state.map(x=>x.id),['from-last','z','same','first']);
    emit(batches[0],[]); assert.deepEqual(state.map(x=>x.id),['from-last','z','same']);
    emit(batches[2],[data('from-last','2026-03-19')]); assert.deepEqual(state.map(x=>x.id),['from-last','z']);
    profile.next({data:()=>({memberOfGroups:[groups[15]]})}); assert.deepEqual(state,[]);
    assert.ok(batches.every(x=>x.stopped)); emit(batches[2],[data('old',null)]); assert.deepEqual(state,[]);
    const later=fixture.list.at(-1); emit(later,[data('only',null)]); assert.deepEqual(state.map(x=>x.id),['only']);
    profile.next({data:()=>({memberOfGroups:[]})}); emit(later,[data('late','2026-10-10')]); assert.deepEqual(state,[]);
    fixture.setUser('B'); profile.next({data:()=>({memberOfGroups:groups})});
    assert.equal(account,null); assert.deepEqual(state,[]);
    stop();
});
