import {
    collection,
    doc,
    runTransaction,
    serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { compressImage } from '../utils/image-utils.js';

export async function preparePhoto(file) {
    if (!file || !['image/jpeg', 'image/webp', 'image/png'].includes(file.type) || file.size > 15 * 1024 * 1024)
        throw Error('file');
    let blob = await compressImage(file, 1400, 0.8);
    if (blob.size > 240000) blob = await compressImage(blob, 1000, 0.65);
    if (blob.size > 240000) blob = await compressImage(blob, 720, 0.55);
    if (blob.size > 240000 || !blob.size || blob.type !== 'image/jpeg') throw Error('file');
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result.split(',')[1]);
        reader.onerror = () => reject(Error('file'));
        reader.readAsDataURL(blob);
    });
}

export async function saveResponse(db, task, uid, name, input, attempt, version, submit) {
    const answer = doc(task, 'answers', uid),
        draft = doc(task, 'drafts', uid);
    const archived = doc(collection(answer, 'history'));
    await runTransaction(db, async (tx) => {
        const [assignment, current, saved] = await Promise.all([tx.get(task), tx.get(answer), tx.get(draft)]);
        const prior = current.data();
        if (
            !assignment.exists() ||
            assignment.data().closed ||
            (prior && prior.state !== 'revise') ||
            attempt !== (prior?.attempt || 0) + 1 ||
            (saved.data()?.version || 0) !== version
        )
            throw Error('stale');
        const needsPreparation = Boolean(assignment.data().preparationQuestion);
        if (('readiness' in input && (!needsPreparation || typeof input.readiness !== 'string' || input.readiness.length > 1600))
            || (submit && needsPreparation && !input.readiness?.trim())) throw Error('readiness');
        if (!submit) {
            tx.set(draft, { ...input, attempt, version: version + 1 });
            return;
        }
        if (prior) tx.set(archived, prior);
        tx.set(answer, {
            ...input,
            name,
            attempt,
            state: 'submitted',
            submittedAt: serverTimestamp(),
            ...(prior ? { previous: archived.id } : {}),
        });
        if (saved.exists()) tx.delete(draft);
    });
}

export async function saveReflection(db, task, uid, attempt, version, text) {
    const reflection = text.trim();
    if (!reflection || reflection.length > 1600) throw Error('reflection');
    const answer = doc(task, 'answers', uid);
    await runTransaction(db, async tx => {
        const row = (await tx.get(answer)).data();
        if (!row?.feedback || !['revise', 'accepted'].includes(row.state) || row.attempt !== attempt ||
            (row.reflectionVersion || 0) !== version) throw Error('stale');
        tx.update(answer, { reflection, reflectionVersion: version + 1, reflectedAt: serverTimestamp() });
    });
}
