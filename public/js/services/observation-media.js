import { auth, db, storage } from '../firebase-init.js';
import { doc, getDoc, runTransaction, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { deleteObject, getBlob, ref, uploadBytes } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-storage.js';

const localPreview = typeof __ANTE_LOCAL_PREVIEW__ !== 'undefined' && __ANTE_LOCAL_PREVIEW__;
export const maxObservationBytes = 16 * 1024 * 1024;
const mediaTypes = new Set([
    'audio/mpeg', 'audio/mp4', 'audio/ogg', 'audio/wav', 'audio/x-wav', 'audio/webm',
    'video/mp4', 'video/ogg', 'video/webm', 'video/quicktime',
]);
const recordIdPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const attachmentKeys = ['mediaId', 'mediaStatus', 'mediaHash', 'mediaType'];

export function observationMediaAvailable(uid) {
    return Boolean(!localPreview && storage?.app && uid && !uid.includes('/') && uid !== '.' && uid !== '..' && auth?.currentUser?.uid === uid);
}

function locations(uid, id) {
    if (!observationMediaAvailable(uid)) throw Error('Úložiště je dostupné pouze ve vašem přihlášeném učitelském účtu.');
    if (!recordIdPattern.test(id)) throw Error('Pro záznam je potřeba uložený pokus s platným identifikátorem.');
    return { document: doc(db, 'users', uid, 'professionalRecords', id), object: ref(storage, 'teacher_observations/' + uid + '/' + id) };
}

function requireRehearsal(snapshot) {
    if (!snapshot.exists() || snapshot.data().type !== 'rehearsal') throw Error('Tento uložený pokus již není dostupný.');
    return { ...snapshot.data(), id: snapshot.id };
}

async function digest(blob) {
    const buffer = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
    return Array.from(new Uint8Array(buffer), byte => byte.toString(16).padStart(2, '0')).join('');
}

function attachmentMatches(row, hash) {
    return row.fields?.mediaId === row.id && row.fields.mediaHash === hash;
}

// Each transition reads the current document so unrelated reflections and later edits survive a retry.
async function updateAttachment(uid, id, update) {
    const { document } = locations(uid, id);
    return runTransaction(db, async tx => {
        const row = requireRehearsal(await tx.get(document));
        locations(uid, id);
        const fields = update(row);
        if (fields) tx.update(document, { fields, updatedAt: serverTimestamp(), version: row.version + 1 });
        return row;
    });
}

export async function observationRecord(uid, id) {
    const { document } = locations(uid, id);
    const row = requireRehearsal(await getDoc(document));
    locations(uid, id);
    return row;
}

export async function attachObservationMedia(uid, id, file) {
    const { object } = locations(uid, id);
    const mediaType = file?.type?.split(';')[0].trim().toLowerCase();
    if (!mediaTypes.has(mediaType) || !file.size || file.size > maxObservationBytes) {
        throw Error('Použijte zvuk nebo video do 16 MiB ve formátu MP4, WebM, Ogg, MP3, WAV nebo QuickTime.');
    }
    const hash = await digest(file);
    const existing = await updateAttachment(uid, id, row => {
        const fields = row.fields;
        if (!fields.mediaId) return { ...fields, mediaId: id, mediaHash: hash, mediaType, mediaStatus: 'pending' };
        if (!attachmentMatches(row, hash) || fields.mediaType !== mediaType || !['pending','ready'].includes(fields.mediaStatus)) {
            throw Error('K pokusu patří jiný nebo rozpracovaný soubor. Před novým přiložením dokončete jeho odebrání.');
        }
    });
    if (existing.fields.mediaStatus === 'ready') return observationRecord(uid, id);
    locations(uid, id);
    try {
        await uploadBytes(object, file, { contentType: mediaType, cacheControl: 'private, no-store', customMetadata: { sha256: hash } });
    } catch (uploadError) {
        // An interrupted acknowledgement or another tab can leave the very same immutable object in place.
        let prior;
        try { prior = await getBlob(object, maxObservationBytes); } catch { throw uploadError; }
        if (prior.size !== file.size || await digest(prior) !== hash) throw uploadError;
    }
    await updateAttachment(uid, id, row => {
        if (!attachmentMatches(row, hash) || !['pending','ready'].includes(row.fields.mediaStatus)) {
            throw Error('Přiložení souboru se mezitím změnilo. Ověřte aktuální stav pokusu.');
        }
        if (row.fields.mediaStatus === 'pending') return { ...row.fields, mediaStatus: 'ready' };
    });
    return observationRecord(uid, id);
}

export async function openObservationMedia(uid, id) {
    const row = await observationRecord(uid, id);
    if (row.fields.mediaId !== id || row.fields.mediaStatus !== 'ready' || !mediaTypes.has(row.fields.mediaType)) {
        throw Error('Nahrávka ještě není připravena k přehrání.');
    }
    const blob = await getBlob(locations(uid, id).object, maxObservationBytes);
    locations(uid, id);
    if (await digest(blob) !== row.fields.mediaHash) throw Error('Kontrola uložené nahrávky se nezdařila.');
    locations(uid, id);
    return blob.slice(0, blob.size, row.fields.mediaType);
}

export async function removeObservationMedia(uid, id, expectedHash) {
    const previous = await updateAttachment(uid, id, row => {
        if (!row.fields.mediaId) return;
        if (!attachmentMatches(row, expectedHash)) throw Error('Příloha se mezitím změnila. Ověřte aktuální stav pokusu.');
        if (row.fields.mediaStatus !== 'deleting') return { ...row.fields, mediaStatus: 'deleting' };
    });
    if (!previous.fields.mediaId) return observationRecord(uid, id);
    try { await deleteObject(locations(uid, id).object); }
    catch (error) { if (error.code !== 'storage/object-not-found') throw error; }
    await updateAttachment(uid, id, row => {
        if (!row.fields.mediaId) return;
        if (row.fields.mediaStatus !== 'deleting' || !attachmentMatches(row, expectedHash)) throw Error('Příloha se mezitím změnila.');
        const fields = { ...row.fields };
        for (const key of attachmentKeys) delete fields[key];
        return fields;
    });
    return observationRecord(uid, id);
}
