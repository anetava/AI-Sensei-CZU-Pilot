import { collection, doc, getDoc, getDocs, limit, orderBy, query, where, documentId, runTransaction } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { auth, db } from '../firebase-init.js';

const maxGroups = 6;
const maxTasks = 12;
const verifySession = uid => {
    if (!uid || auth?.currentUser?.uid !== uid) throw new Error('Účet se změnil.');
};
const online = result => {
    if (result.metadata?.fromCache || result.metadata?.hasPendingWrites) throw new Error('Čeká se na synchronizaci.');
    return result;
};
export function validAlertSegment(id) {
    return typeof id === 'string' && id.length > 0 && id.length <= 1500 && !id.includes('/') && id !== '.' && id !== '..';
}
function timeOf(stamp) {
    const t = stamp?.toMillis?.() ?? (typeof stamp === 'string' ? Date.parse(stamp) : Number(stamp) || 0);
    return Number.isFinite(t) ? t : 0;
}
async function receiptId(room, task, kind, attempt, time) {
    const bytes = new TextEncoder().encode(JSON.stringify([room, task, kind, attempt, time]));
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    return Array.from(digest.slice(0, 16), n => n.toString(16).padStart(2, '0')).join('');
}

export async function studentAlerts(uid) {
    verifySession(uid);
    if ((await auth.currentUser.getIdTokenResult()).claims.role !== 'student') throw new Error('Je nutný účet studenta.');
    const profileRef = doc(db, 'users', uid);
    const profile = online(await getDoc(profileRef));
    const enrolled = profile.get('memberOfGroups');
    const groups = [...new Set((Array.isArray(enrolled) ? enrolled : []).filter(validAlertSegment))];
    let limited = groups.length > maxGroups;
    const items = (await Promise.all(groups.slice(0, maxGroups).map(async groupId => {
        verifySession(uid);
        const room = online(await getDoc(doc(db, 'groups', groupId)));
        const roster = room.get('studentIds') ?? room.get('students');
        const owner = room.get('ownerId');
        if (!Array.isArray(roster) || !roster.includes(uid) || !validAlertSegment(owner)) return [];
        const tasks = online(await getDocs(query(collection(room.ref, 'workshopHosts', owner, 'photos'), orderBy('createdAt', 'desc'), limit(maxTasks + 1))));
        if (tasks.size > maxTasks) limited = true;
        return Promise.all(tasks.docs.slice(0, maxTasks).map(async task => {
            verifySession(uid);
            const own = online(await getDoc(doc(task.ref, 'answers', uid)));
            const state = own.get('state'), closed = task.get('closed');
            let kind;
            if (closed === false && !own.exists()) kind = 'assignment';
            else if (state === 'revise' && closed === false) kind = 'revision';
            else if (state === 'accepted' || (state === 'revise' && closed === true)) kind = 'feedback';
            else return null;
            const stamp = timeOf(own.exists() ? own.get('reviewedAt') : task.get('createdAt'));
            const id = await receiptId(groupId, task.id, kind, own.get('attempt') || 0, stamp);
            return {
                id, kind, stamp, title: String(task.get('title') || 'Fotografické zadání'),
                feedback: typeof own.get('feedback') === 'string' ? own.get('feedback').trim() : '',
                canReflect: own.exists() && !!own.get('feedback') && !own.get('reflection')?.trim(),
                hasPreparation: !!task.get('preparationQuestion') && !!task.get('preparationText'),
                group: String(room.get('title') || room.get('name') || 'Moje třída'),
                href: '#student/practice-photo/' + encodeURIComponent(groupId) + '/' + encodeURIComponent(task.id)
            };
        }));
    }))).flat().filter(Boolean);
    verifySession(uid);
    const rank = { revision: 0, assignment: 1, feedback: 2 };
    items.sort((a,b) => rank[a.kind]-rank[b.kind] || b.stamp-a.stamp || a.title.localeCompare(b.title, 'cs'));
    const preferences = new Map();
    const records = collection(profileRef, 'noticePreferences');
    for (let index = 0; index < items.length; index += 30) {
        const ids = items.slice(index, index + 30).map(item => item.id);
        const snapshot = online(await getDocs(query(records, where(documentId(), 'in', ids))));
        for (const row of snapshot.docs) preferences.set(row.id, row.data());
    }
    verifySession(uid);
    return { items, limited, preferences };
}

export async function changeAlertPreference(uid, id, action) {
    verifySession(uid);
    if (!/^[a-f0-9]{32}$/.test(id) || !['pin','unpin','snooze','close','restore'].includes(action)) throw new Error('Neplatné upozornění.');
    const ref = doc(db, 'users', uid, 'noticePreferences', id);
    const nextDay = new Date();
    nextDay.setHours(24, 0, 0, 0);
    return runTransaction(db, async tx => {
        const saved = await tx.get(ref);
        verifySession(uid);
        const current = { pin: saved.get('pin') === true, hideUntil: saved.get('hideUntil') || 0 };
        if (action === 'pin' || action === 'unpin') current.pin = action === 'pin';
        if (action === 'snooze') current.hideUntil = nextDay.getTime();
        if (action === 'close') current.hideUntil = -1;
        if (action === 'restore') current.hideUntil = 0;
        if (current.pin || current.hideUntil) tx.set(ref, current);
        else if (saved.exists()) tx.delete(ref);
        return current;
    });
}
