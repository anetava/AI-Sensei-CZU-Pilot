import { doc, onSnapshot } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

// Each profile or inbox has its own server authorization. An outdated enrollment
// must not block other students or leave a revoked row visible.
export function watchRosterDocuments(db, name, ids, changed, failed) {
    const roster = [...new Set(ids)].filter(id => typeof id === 'string' && id && !id.includes('/'));
    const records = new Map();
    let active = true;
    if (!roster.length) changed([]);
    const stops = roster.map(id => onSnapshot(doc(db, name, id), {includeMetadataChanges:true}, snapshot => {
        if (!active) return;
        if (!snapshot.metadata?.fromCache && snapshot.exists()) records.set(id, {...snapshot.data(), id});
        else records.delete(id);
        changed([...records.values()]);
    }, error => {
        if (!active) return;
        records.delete(id);
        changed([...records.values()]);
        failed?.(error, id);
    }));
    return () => { active = false; stops.forEach(stop => stop()); };
}
