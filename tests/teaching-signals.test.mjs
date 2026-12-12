import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import * as sdk from '../staging/original/preview-sdk.mjs';

const source = new URL('../public/js/services/teaching-signals.js', import.meta.url);
const previewSdk = new URL('../staging/original/preview-sdk.mjs', import.meta.url).href;
const { outputFiles } = await build({
    entryPoints: [fileURLToPath(source)], write: false, format: 'esm', bundle: true,
    plugins: [{
        name: 'same-local-cabinet-data',
        setup(builder) {
            builder.onResolve({ filter: /firebase-init\.js$|\/firebase-firestore\.js$/ }, () => ({ path: previewSdk, external: true }));
        }
    }]
});
const { teachingSignals } = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));

function memory() {
    const values = new Map();
    return {
        getItem: key => values.get(key) ?? null,
        setItem: (key, value) => values.set(key, value),
        removeItem: key => values.delete(key)
    };
}
async function cabinet() {
    Object.defineProperties(globalThis, {
        localStorage: { configurable: true, value: memory() },
        sessionStorage: { configurable: true, value: memory() }
    });
    await sdk.initializeFirebase();
    await sdk.signInWithEmailAndPassword(sdk.auth, sdk.accounts.professor.email, sdk.previewPassword);
    return sdk.accounts.professor.uid;
}
const insert = (path, data) => sdk.setDoc(sdk.doc(sdk.db, path), data);

test('teacher support counts current submissions and teacher decisions, distinguishes sources and omits private text', async () => {
    const uid = await cabinet(), room = 'ukazkova-trida';
    const task = 'groups/' + room + '/workshopHosts/' + uid + '/photos/spoj';
    await insert(task, { title: 'Přesnost spoje', createdAt: sdk.Timestamp.now() });
    await insert(task + '/drafts/sid-soukromy', { observation: 'soukromý koncept' });
    assert.deepEqual(await teachingSignals(uid), []);
    for (const [id, state, attempt] of [['one','submitted',1], ['two','revise',2], ['three','revise',1], ['four','accepted',1]]) {
        await insert(task + '/answers/sid-' + id, { state, attempt, name: 'Jméno žáka', observation: 'osobní sdělení' });
    }
    await insert(task + '/answers/sid-one/history/stare', { state: 'submitted', attempt: 1 });
    await insert('groups/cizi', { title: 'Cizí třída', ownerId: 'jiny-ucitel' });
    await insert('practical_sessions/cizi', { groupId: 'cizi', professorId: 'jiny-ucitel', task:'Cizí zadání', status:'ended', startTime: sdk.Timestamp.now() });
    await insert('practical_submissions/cizi', { sessionId: 'cizi', studentId: 'sid-cizi', storagePath: 'cizi' });
    await insert('practical_sessions/praxe', { groupId: room, professorId: uid, task:'Dokončení výcviku', status:'ended', startTime: sdk.Timestamp.now() });
    await insert('practical_submissions/foto', { sessionId: 'praxe', studentId: 'sid-archiv', storagePath: 'soukromy-soubor', status: 'evaluated', feedback:'návrh AI' });
    await insert('practical_submissions/posouzena', { sessionId:'praxe', studentId:'sid-jiny', imageUrl:'https://example.test/privatni', humanReview:{ grade:'A', feedback:'osobní hodnocení' } });
    await insert('practical_sessions/ziva', { groupId: room, professorId: uid, task:'Živý výcvik', status:'active', startTime: sdk.Timestamp.now() });
    await insert('practical_submissions/starsi', { sessionId:'ziva', studentId:sdk.accounts.student.uid, storagePath:'starsi', submittedAt:'2026-03-01' });
    await insert('practical_submissions/aktualni', { sessionId:'ziva', studentId:sdk.accounts.student.uid, storagePath:'aktualni', submittedAt:'2026-03-03', humanReview:{ grade:'A', feedback:'hotovo' } });
    await insert('practical_submissions/odebrany', { sessionId:'ziva', studentId:'sid-odebrany', storagePath:'foto' });
    await insert('groups/' + room + '/analytics/latest_report', {
        version: 2, generatedAt: sdk.Timestamp.now(), metrics: { cognitive: { knowledgeHeatmap: [
            { topic:'Odvození ceny', attempts:4, failureRate:75 }, { topic:'Jediný pokus', attempts:1, failureRate:100 }
        ] } }
    });
    const got = await teachingSignals(uid);
    assert.deepEqual(got.map(s => s.count).sort((a,b) => a-b), [1,1,2,4]);
    assert.deepEqual(new Set(got.map(s => s.id)).size, 4);
    assert.deepEqual(got.map(s => s.id), (await teachingSignals(uid)).map(s => s.id));
    assert.ok(got.every(s => /^support-[a-f0-9]{32}$/.test(s.id) && s.source && s.limit && s.next && s.title));
    assert.ok(got.find(s => s.count === 4 && s.href === '#analytics' && s.title.includes('75 %')));
    assert.ok(got.find(s => s.count === 2 && s.href === '#practice/photo/'+room && s.title.includes('dopracování')));
    assert.doesNotMatch(JSON.stringify(got), /sid-|Jméno žáka|Cizí třída|cizí zadání|soukrom|osobní sdělení|osobní hodnocení|návrh AI|privatni|Jediný pokus|Živý výcvik/i);
    await assert.rejects(teachingSignals('cizi-uid'), /Účet učitele/);
    await sdk.signOut();
    await sdk.signInWithEmailAndPassword(sdk.auth, sdk.accounts.student.email, sdk.previewPassword);
    await assert.rejects(teachingSignals(sdk.accounts.student.uid), /pouze přihlášený učitel/);
});

test('coverage notice reports capped evidence; unavailable reads are never reported as zero', async () => {
    const uid = await cabinet(), task = 'groups/ukazkova-trida/workshopHosts/' + uid + '/photos/u';
    await insert(task, { title:'Kontrola', createdAt:sdk.Timestamp.now() });
    for (let i=0; i<26; i++) await insert(task + '/answers/s' + i, { state:'accepted', attempt:1 });
    const got = await teachingSignals(uid);
    assert.equal(got.length, 1);
    assert.equal(got[0].count, 1);
    assert.match(got[0].title, /přesahuje rozsah/);
    localStorage.getItem = () => { throw new Error('Úložiště je nedostupné.'); };
    await assert.rejects(teachingSignals(uid), /nedostupné/);
});

test('historical class reports are visibly excluded and leave current practical evidence available', async () => {
    const uid = await cabinet();
    const group = 'groups/ukazkova-trida';
    await insert(group + '/analytics/latest_report', { metrics: { old: 'neověřitelný údaj' } });
    const got = await teachingSignals(uid);
    assert.equal(got.length, 1);
    assert.match(got[0].title, /přehled výsledků vyžaduje ověření/);
    assert.equal(got[0].href, '#analytics');
    assert.doesNotMatch(JSON.stringify(got), /neověřitelný údaj/);
});

test('only published projects in the owner’s classes contribute defenses waiting for the teacher',async()=>{
    const uid=await cabinet();
    const own={ownerId:uid,type:'project',assignedToGroups:['ukazkova-trida'],isPublished:true,title:'Recepce hotelu'};
    await insert('lessons/hotel',own);
    await insert('lessons/draft',{...own,isPublished:false});
    await insert('lessons/foreign',{...own,ownerId:'another-professor'});
    await insert('lessons/hotel/projectEvidence/a',{teacherId:uid,defense:'soukromý text první obhajoby'});
    await insert('lessons/hotel/projectEvidence/b',{teacherId:uid,roundState:'requested'});
    await insert('lessons/hotel/projectEvidence/c',{teacherId:uid,review:{feedback:'soukromý komentář'}});
    await insert('lessons/hotel/projectEvidence/d',{teacherId:uid,roundState:'submitted',review:{feedback:'předchozí posouzení'}});
    await insert('lessons/draft/projectEvidence/x',{teacherId:uid});
    await insert('lessons/foreign/projectEvidence/x',{teacherId:uid});
    const signals=await teachingSignals(uid);
    assert.equal(signals.length,1);
    assert.equal(signals[0].count,2);
    assert.equal(signals[0].href,'#project-editor/hotel');
    assert.doesNotMatch(JSON.stringify(signals),/soukromý|předchozí posouzení|foreign/);
});
