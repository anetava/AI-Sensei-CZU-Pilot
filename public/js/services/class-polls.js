import { collection, doc, getDocs, increment, limit, onSnapshot, orderBy, query, runTransaction, serverTimestamp, where } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { auth, db } from '../firebase-init.js';

export function pollOptions(question, choices) {
    const prompt = question.trim();
    const options = choices.map(option => option.trim()).filter(Boolean);
    if (!prompt || prompt.length > 240 || options.length < 2 || options.length > 4 ||
        options.some(label => label.length > 100) || new Set(options.map(label => label.toLocaleLowerCase())).size !== options.length) {
        throw new Error('invalid-question');
    }
    return { question: prompt, choices: options };
}

export async function ownedClassrooms() {
    const rows = await getDocs(query(collection(db, 'groups'), where('ownerId', '==', auth.currentUser.uid)));
    return rows.docs.map(row => ({ id: row.id, name: row.data().name || row.data().title || row.id }))
        .sort((a, b) => a.name.localeCompare(b.name));
}

export function classroomHost(groupId, teacherId) {
    return doc(db, 'groups', groupId, 'pollHosts', teacherId);
}

export function watchCurrent(host, next, error) {
    return onSnapshot(host, snap => next(snap.data()?.roundId || null), error);
}

export function watchHistory(host, next, error) {
    const recent = query(collection(host, 'rounds'), orderBy('openedAt', 'desc'), limit(8));
    return onSnapshot(recent, rows => next(rows.docs.map(row => ({ ...row.data(), id: row.id }))), error);
}

export function watchRound(host, id, teacher, onRound, onAnswer, onError) {
    const round = doc(host, 'rounds', id);
    const stopRound = onSnapshot(round, snap => onRound(snap.data() || null), onError);
    const source = teacher ? doc(round, 'results', 'totals') : doc(round, 'answers', auth.currentUser.uid);
    const stopResult = onSnapshot(source, snap => onAnswer(snap.data() || null), onError);
    return () => { stopRound(); stopResult(); };
}

export async function openPoll(host, question, choices) {
    const definition = pollOptions(question, choices);
    const round = doc(collection(host, 'rounds'));
    await runTransaction(db, async tx => {
        const previous = (await tx.get(host)).data()?.roundId;
        if (previous && (await tx.get(doc(host, 'rounds', previous))).data()?.status !== 'closed') throw new Error('already-open');
        tx.set(round, { ...definition, status: 'open', openedAt: serverTimestamp() });
        tx.set(doc(round, 'results', 'totals'), { c0: 0, c1: 0, c2: 0, c3: 0 });
        tx.set(host, { roundId: round.id });
    });
}

export function closePoll(host, id) {
    const round = doc(host, 'rounds', id);
    return runTransaction(db, async tx => {
        const value = (await tx.get(round)).data();
        if (!value) throw new Error('missing');
        if (value.status === 'open') tx.update(round, { status: 'closed', closedAt: serverTimestamp() });
    });
}

export function answerPoll(host, id, choice) {
    const uid = auth.currentUser.uid;
    const round = doc(host, 'rounds', id), own = doc(round, 'answers', uid), results = doc(round, 'results', 'totals');
    return runTransaction(db, async tx => {
        const [pollSnap, ownSnap] = await Promise.all([tx.get(round), tx.get(own)]);
        const poll = pollSnap.data();
        if (poll?.status !== 'open' || !Number.isInteger(choice) || choice < 0 || choice >= poll.choices.length) throw new Error('closed');
        const previous = ownSnap.data()?.choice;
        if (previous === choice) return;
        const changes = { ['c' + choice]: increment(1) };
        if (previous !== undefined) changes['c' + previous] = increment(-1);
        tx.set(own, { choice });
        tx.update(results, changes);
    });
}
