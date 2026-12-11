import {collection, doc, getDocs, limit, orderBy, query, runTransaction, serverTimestamp, setDoc} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import {httpsCallable} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-functions.js';
import {auth, db, functions} from '../firebase-init.js';
import {lessonBody, sourceText, validSections, validateProfile} from './agent-workflow.mjs';

function requireOwner(uid) {
    if (!uid || auth.currentUser?.uid !== uid) throw new Error('account');
}

function studioCollection(uid, path) {
    requireOwner(uid);
    return collection(db, 'users', uid, path);
}

export async function listStudio(uid, path, field) {
    const snapshots = await getDocs(query(studioCollection(uid, path), orderBy(field, 'desc'), limit(40)));
    requireOwner(uid);
    return snapshots.docs.map(record => ({...record.data(), id: record.id}));
}

export async function saveStudioProfile(uid, id, fields) {
    const profiles = studioCollection(uid, 'studioProfiles');
    const ref = id ? doc(profiles, id) : doc(profiles);
    await setDoc(ref, {...validateProfile(fields), updatedAt: serverTimestamp()});
    return ref.id;
}

export async function studioAvailable() {
    if (!functions?.app) return false;
    try {
        return (await httpsCallable(functions, 'studioAgent')({action:'availability'})).data?.available === true;
    } catch { return false; }
}

export async function prepareWithModel(uid, profile, source, language) {
    requireOwner(uid);
    const {lessonId, objective, instructions, tools} = profile;
    const {data} = await httpsCallable(functions, 'studioAgent')({action:'prepare', lessonId, objective, instructions, tools, source, language});
    requireOwner(uid);
    if (data?.provider !== 'vertex' || data?.lessonId !== lessonId || !validSections(profile, data.sections, source)) throw new Error('proposal');
    return data.sections;
}

export async function approveStudioDraft(uid, proposal) {
    requireOwner(uid);
    const {id, profile, sections, source, mode, language} = proposal;
    if (!validSections(profile, sections, source)) throw new Error('proposal');
    const receipt = doc(studioCollection(uid, 'studioApprovals'), id);
    const draftId = 'studio-' + id;
    const draft = doc(db, 'lessons', draftId);
    const sourceDoc = doc(db, 'lessons', profile.lessonId);
    return runTransaction(db, async tx => {
        requireOwner(uid);
        const previous = await tx.get(receipt);
        if (previous.exists()) return previous.data().draftId;
        const [material, existingDraft] = await Promise.all([tx.get(sourceDoc), tx.get(draft)]);
        if (existingDraft.exists()) throw new Error('conflict');
        const original = material.data();
        if (original?.ownerId !== uid || sourceText(original) !== source) throw new Error('source');
        const title = original.title || original.topic || profile.lessonId;
        const content = lessonBody(profile, sections, title, language);
        const now = serverTimestamp();
        tx.set(draft, {ownerId:uid, title:profile.name, topic:profile.objective, subject:original.subject || '',
            status:'draft', isPublished:false, assignedToGroups:[], contentType:'text', text_content:content,
            content:{text_content:content, blocks:[]}, createdAt:now, updatedAt:now});
        tx.set(receipt, {name:profile.name, objective:profile.objective, sourceId:profile.lessonId, sourceTitle:title,
            mode, language, tools:profile.tools, sections, draftId, createdAt:now});
        return draftId;
    });
}
