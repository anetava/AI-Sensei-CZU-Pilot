import { collection, doc, getDoc, getDocs, limit, orderBy, query, where } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { auth, db } from '../firebase-init.js';
import { evidenceState } from '../project-lab/board.mjs';

const windowSize = { classes: 4, assignments: 2, ended: 2, works: 24 };
const practiceScope = 'Výběr zahrnuje nejvýše čtyři vlastní třídy. V každé třídě se kontrolují dvě nejnovější fotografická zadání, poslední aktivní a dva poslední ukončené výcviky. Na jedno zadání či výcvik připadá nejvýše 24 záznamů.';
const requireActor = uid => {
    if (!uid || auth?.currentUser?.uid !== uid) throw new Error('Účet učitele se změnil. Načtěte podněty znovu.');
};
function online(snapshot) {
    if (snapshot.metadata?.fromCache || snapshot.metadata?.hasPendingWrites) {
        throw new Error('Pro aktuální podněty je potřeba dokončit synchronizaci se školní databází.');
    }
    return snapshot;
}
function milliseconds(stamp) {
    const value = stamp?.toMillis?.() ?? (typeof stamp === 'string' ? Date.parse(stamp) : Number(stamp) || 0);
    return Number.isFinite(value) ? value : 0;
}
function label(value, fallback) {
    return typeof value === 'string' && value.trim() ? value.trim().slice(0, 150) : fallback;
}
export async function teachingSignalId(parts) {
    const bytes = new TextEncoder().encode(JSON.stringify(parts));
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    return 'support-' + Array.from(hash.slice(0, 16), n => n.toString(16).padStart(2, '0')).join('');
}

// Only a signed-in class owner sees these prompts. Return counts and teacher-facing
// labels; no answer text, messages, photographs, grades, student names or identifiers.
export async function teachingSignals(uid) {
    requireActor(uid);
    if ((await auth.currentUser.getIdTokenResult()).claims.role !== 'professor') {
        throw new Error('Podněty k výuce může číst pouze přihlášený učitel.');
    }
    let clipped = 0;
    async function readRows(ref, cap, ...clauses) {
        requireActor(uid);
        const snapshot = online(await getDocs(query(ref, ...clauses, limit(cap + 1))));
        requireActor(uid);
        const more = snapshot.docs.length > cap;
        if (more) clipped++;
        return { docs: snapshot.docs.slice(0, cap), more };
    }
    const classes = await readRows(collection(db, 'groups'), windowSize.classes, where('ownerId', '==', uid));
    const grouped = await Promise.all(classes.docs.map(async room => {
        if (room.get('ownerId') !== uid) throw new Error('Přístup ke třídě se změnil.');
        const groupId = room.id;
        const groupName = label(room.get('title'), label(room.get('name'), 'Vlastní třída'));
        const taskRef = collection(room.ref, 'workshopHosts', uid, 'photos');
        const sessionRef = collection(db, 'practical_sessions');
        const sessions = (status, size) => readRows(sessionRef, size, where('groupId', '==', groupId),
            where('status', '==', status), orderBy('startTime', 'desc'));

        async function assignmentSignals(task) {
            const source = groupName + ' · fotografické zadání „' + label(task.get('title'), 'Zadání') + '“';
            const answers = await readRows(collection(task.ref, 'answers'), windowSize.works);
            const results = [];
            for (const state of ['submitted', 'revise']) {
                // There is one current answer per student. Drafts and previous rounds live elsewhere.
                const rows = answers.docs.filter(a => a.get('state') === state && Number.isInteger(a.get('attempt')) && a.get('attempt') >= 1);
                const returned = state === 'revise';
                if (rows.length < (returned ? 2 : 1)) continue;
                results.push({
                    id: await teachingSignalId([uid, groupId, task.id, state, rows.map(row => [row.id, row.get('attempt')]).sort()]),
                    title: returned ? 'Více odpovědí u stejného zadání čeká na dopracování' : 'Odevzdané odpovědi čekají na zpětnou vazbu',
                    source, count: rows.length, priority: returned ? 'normal' : 'high', href: '#practice/photo/'+encodeURIComponent(groupId),
                    limit: practiceScope + (returned ? ' Počet vyjadřuje vrácené odpovědi. Každá může mít jiný důvod k dopracování.' : ' Počítá se poslední odevzdaná odpověď každého žáka v tomto zadání.'),
                    next: returned ? (task.get('closed') ? 'Projděte důvody vrácení. Pokud mají žáci odpovědi doplnit, otevřete znovu zadání.' : 'Projděte důvody vrácení. U opakující se obtíže předveďte jeden postup a zadejte krátké ověření.')
                        : 'V Odborném výcviku vyberte třídu a fotografické zadání. Otevřete odpověď a připojte slovní zpětnou vazbu.'
                });
            }
            return results;
        }

        async function sessionSignals(session) {
            const active = session.get('status') === 'active';
            const submissions = await readRows(collection(db, 'practical_submissions'), windowSize.works, where('sessionId', '==', session.id));
            let rows = submissions.docs.filter(row => row.get('sessionId') === session.id && typeof row.get('studentId') === 'string');
            if (active) {
                // Live training displays only the latest submission per student. A
                // partial read cannot establish which one is actually available to review.
                if (submissions.more) return [];
                const latest = new Map();
                for (const row of rows) {
                    const id = row.get('studentId'), previous = latest.get(id);
                    if (!previous || milliseconds(row.get('submittedAt')) >= milliseconds(previous.get('submittedAt'))) latest.set(id, row);
                }
                const roster = room.get('studentIds') ?? room.get('students');
                const enrolled = Array.isArray(roster) ? new Set(roster) : new Set(
                    (await readRows(collection(db, 'users'), windowSize.works, where('memberOfGroups', 'array-contains', groupId))).docs.map(row => row.id)
                );
                rows = Array.from(latest.values()).filter(row => enrolled.has(row.get('studentId')));
            }
            rows = rows.filter(row => (row.get('storagePath') || row.get('imageUrl')) && !row.get('humanReview')?.feedback?.trim());
            if (!rows.length) return [];
            return [{
                id: await teachingSignalId([uid, groupId, session.id, 'photo', rows.map(row => row.id).sort()]),
                title: active ? 'Fotografie v probíhajícím výcviku čekají na posouzení učitelem' : 'Fotografie z ukončeného výcviku čekají na posouzení učitelem',
                source: groupName + ' · ' + label(session.get('task') || session.get('activeTask'), 'Odborný výcvik'),
                count: rows.length, priority: 'high', href: '#practice/'+(active?'live':'archive')+'/'+encodeURIComponent(groupId),
                limit: practiceScope + ' Počítají se fotografie s evidovaným souborem, ke kterým chybí slovní hodnocení učitele.',
                next: active ? 'Otevřete třídu v Odborném výcviku. U fotografie zvolte Ruční posouzení.' : 'Otevřete Archiv ukončených výcviků, vyberte výcvik a poskytněte zpětnou vazbu k fotografii.'
            }];
        }

        async function reportSignals() {
            let report;
            try {
                report = online(await getDoc(doc(room.ref, 'analytics', 'latest_report')));
                if (!report.exists()) return [];
            } catch (error) {
                // Older reports are deliberately unreadable even for their class owner.
                // A lost class grant is rechecked below before any results are returned.
                if (error.code !== 'permission-denied') throw error;
            }
            if (report?.get('version') !== 2) return [{
                id: await teachingSignalId([uid, groupId, 'report-unavailable']), title: 'Třídní přehled výsledků vyžaduje ověření',
                source: groupName + ' · přehled kvízů a testů', count: 1, priority: 'normal', href: '#analytics',
                limit: 'Jeden uložený přehled nelze přečíst v podporovaném formátu. Počet pokusů ani výsledky nejsou k dispozici.',
                next: 'Vyberte třídu v analytice a obnovte výpočet výsledků.'
            }];
            const topics = report.get('metrics.cognitive.knowledgeHeatmap');
            if (!Array.isArray(topics)) return [];
            const date = milliseconds(report.get('generatedAt'));
            const when = date ? new Date(date).toLocaleDateString('cs-CZ', { timeZone: 'Europe/Prague' }) : '';
            const measured = topics.slice(0, 5).filter(topic => typeof topic?.topic === 'string' && topic.topic.trim() &&
                Number.isSafeInteger(topic.attempts) && topic.attempts >= 2 && Number.isFinite(topic.failureRate) &&
                topic.failureRate >= 50 && topic.failureRate <= 100);
            return Promise.all(measured.map(async (topic, index) => ({
                id: await teachingSignalId([uid, groupId, 'results', index, topic.topic, topic.attempts, topic.failureRate, date]),
                title: 'Pokusy se skóre pod 50 % tvoří ' + topic.failureRate.toLocaleString('cs-CZ') + ' % přehledu tématu',
                source: groupName + ' · kvízy a testy · ' + label(topic.topic, 'Výukové téma') + (when ? ' · výpočet ' + when : ''),
                count: topic.attempts, priority: 'normal', href: '#analytics',
                limit: 'Počet označuje hodnocené pokusy, jeden žák může mít více pokusů. Zdroj zahrnuje nejvýše pět témat poslední vypočtené analýzy třídy. Podíl ve zdroji je zaokrouhlen na desetiny procenta.',
                next: 'V analytice vyberte třídu, obnovte její přehled a ověřte porozumění tématu krátkou úlohou před další výukou.'
            })));
        }

        const [tasks, active, ended, topics] = await Promise.all([
            readRows(taskRef, windowSize.assignments, orderBy('createdAt', 'desc')), sessions('active', 1), sessions('ended', windowSize.ended),
            reportSignals()
        ]);
        const found = await Promise.all([...tasks.docs.map(assignmentSignals), ...active.docs.map(sessionSignals), ...ended.docs.map(sessionSignals)]);
        requireActor(uid);
        const current = online(await getDoc(room.ref));
        if (current.get('ownerId') !== uid) throw new Error('Přístup ke třídě se změnil.');
        return [...found.flat(), ...topics];
    }));
    requireActor(uid);
    const signals = grouped.flat();
    // Keep source records inside the native project. The inbox carries only the assignment and count.
    const projects=online(await getDocs(query(collection(db,'lessons'),where('ownerId','==',uid),where('type','==','project'),limit(13))));
    const ownGroups=new Set(classes.docs.map(group=>group.id));
    const projectRows=await Promise.all(projects.docs.slice(0,12).map(async project=>{
        const info=project.data();
        if(info.ownerId!==uid || !(info.isPublished||info.status==='published') ||
           !(info.assignedToGroups||[]).some(id=>ownGroups.has(id)))return null;
        const results=online(await getDocs(query(collection(project.ref,'projectEvidence'),where('teacherId','==',uid),limit(windowSize.works+1))));
        const waiting=results.docs.slice(0,windowSize.works).filter(row=>evidenceState(row.data())==='waitingTeacher');
        if(!waiting.length)return null;
        requireActor(uid);
        const current=online(await getDoc(project.ref)).data();
        if(current?.ownerId!==uid || !(current.isPublished||current.status==='published') ||
           !(current.assignedToGroups||[]).some(id=>ownGroups.has(id)))return null;
        return {id:await teachingSignalId([uid,project.id,'defense',waiting.map(r=>[r.id,r.get('roundState')||'',r.get('round')||0,milliseconds(r.get('submittedAt'))])]),
          title:'Projektové obhajoby čekají na posouzení',source:label(current.title,'Výukový projekt'),
          count:waiting.length,priority:'high',href:'#project-editor/'+encodeURIComponent(project.id),
          limit:'Přehled vychází z až 12 vlastních projektů ve sledovaných třídách. Z každého zahrnuje nejvýše 24 odevzdání.',
          next:'Otevřete v projektu fázi Hodnocení a reflexe. Projděte obhajobu a zapište zpětnou vazbu.'};
    }));
    signals.push(...projectRows.filter(Boolean));
    if (clipped) signals.push({
        id: await teachingSignalId([uid, 'coverage']), title: 'Část výcviku přesahuje rozsah tohoto přehledu',
        source: 'Výběr z vlastních tříd a praktických zadání', count: clipped, priority: 'normal', href: '#practice',
        limit: practiceScope + ' Počet označuje výběry, u nichž databáze obsahuje další záznamy.',
        next: 'Projděte v Odborném výcviku také další třídy, zadání a práce mimo tento výběr.'
    });
    requireActor(uid);
    return signals.sort((a, b) => Number(b.priority === 'high') - Number(a.priority === 'high') ||
        a.source.localeCompare(b.source, 'cs') || a.title.localeCompare(b.title, 'cs'));
}
