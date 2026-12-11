import { collection, doc, onSnapshot, query, where } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { auth, db } from '../firebase-init.js';
import { getCollectionPath } from '../utils/utils.js';

function lessonDate(value) {
    if (value == null) return null;
    const date = value.toDate ? value.toDate() : new Date(value);
    return Number.isFinite(date.getTime()) ? date.toISOString() : null;
}

// A feed belongs to one mounted account, even if a stale profile or query callback arrives later.
export function watchStudentLessons(uid, { profile, reset, ready, error }) {
    let active = true, epoch = 0, actorVersion = 0, membership = null, stopProfile;
    let stopBatches = [];
    function clearBatches() {
        epoch++;
        stopBatches.forEach(stop => stop());
        stopBatches = [];
        membership = null;
    }
    const current = () => active && Boolean(uid) && auth.currentUser?.uid === uid;

    const stopAuth = auth.onAuthStateChanged(user => {
        if (!active) return;
        const version = ++actorVersion;
        stopProfile?.();
        clearBatches();
        profile?.(null);
        reset();
        if (!current() || user?.uid !== uid) { ready([],false); return; }
        const sameAccount = () => current() && version === actorVersion;
        const fail = err => {
            if (!sameAccount()) return;
            clearBatches();
            error(err);
        };
        stopProfile = onSnapshot(doc(db, getCollectionPath('users'), uid), snap => {
            if (!sameAccount()) return;
            const data = snap.data() || null;
            profile?.(data);
            const groups = [...new Set((Array.isArray(data?.memberOfGroups) ? data.memberOfGroups : [])
                .filter(id => typeof id === 'string' && id.length))].sort();
            const key = JSON.stringify(groups);
            if (membership === key) return;
            clearBatches();
            membership = key;
            reset();
            if (!groups.length) { ready([],false); return; }

            const generation = epoch;
            const chunks = [];
            for (let i=0; i<groups.length; i+=10) chunks.push(groups.slice(i,i+10));
            // Keep the latest version of any row present in overlapping query snapshots.
            const batches = new Map(), byId = new Map();
            const valid = () => sameAccount() && generation === epoch;
            chunks.forEach((batch,index) => {
                if (!valid()) return;
                const q = query(collection(db,getCollectionPath('lessons')),
                    where('assignedToGroups','array-contains-any',batch),where('isPublished','==',true));
                stopBatches.push(onSnapshot(q,snapshot => {
                    if (!valid()) return;
                    const ids = new Set();
                    for (const doc of snapshot.docs) {
                        const data = doc.data();
                        ids.add(doc.id);
                        byId.set(doc.id,{...data,id:doc.id,createdAt:lessonDate(data.createdAt),availableAt:lessonDate(data.availableAt)});
                    }
                    const previous = batches.get(index);
                    batches.set(index,ids);
                    for (const oldId of previous || []) {
                        if (![...batches.values()].some(set => set.has(oldId))) byId.delete(oldId);
                    }
                    if (batches.size !== chunks.length) return;
                    const lessons = [...byId.values()].sort((a,b) =>
                        (b.createdAt || '').localeCompare(a.createdAt || '') || a.id.localeCompare(b.id));
                    ready(lessons,true);
                }, err => { if (valid()) fail(err); }));
            });
        },fail);
    });
    return () => { active = false; stopAuth(); stopProfile?.(); clearBatches(); };
}
