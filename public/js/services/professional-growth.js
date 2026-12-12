import { auth, db, functions } from '../firebase-init.js';
import { collection, doc, getDoc, getDocs, query, where, runTransaction, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { httpsCallable } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-functions.js';

const idPattern = /^[\w.-]{1,140}$/;
function segment(value) {
    if (!idPattern.test(value || '') || value === '.' || value === '..') throw Error('Neplatný identifikátor záznamu.');
    return value;
}
const confirmed = snapshot => {
    if(snapshot.metadata?.fromCache || snapshot.metadata?.hasPendingWrites)throw Error('Pro ověření oprávnění je nutné spojení se školní databází.');
    return snapshot;
};
const entries = snapshot => snapshot.docs.map(row => ({ ...row.data(), id: row.id }));
export const privateTypes = ['profile','goal','milestone','competency','rehearsal','evidence','priority','notice','coach'];
export const supportTopics = {
    formative:'Formativní hodnocení', demonstration:'Praktická demonstrace', inclusion:'Diferenciace výuky',
    project:'Projektové vyučování', digital:'Digitální výuka', mentoring:'Mentoring', 'lesson-study':'Kolegiální učení', placement:'Odborné stáže'
};

export function professionalWorkspace(uid) {
    const session = () => {
        if (!uid || auth.currentUser?.uid !== uid) throw Error('Přihlášený účet se změnil. Otevřete kabinet znovu.');
    };
    session();
    const own = collection(db, 'users', uid, 'professionalRecords');
    const orgRef = id => doc(db, 'institutions', segment(id));
    async function read(ref) {
        session();
        const result = confirmed(await getDoc(ref));
        session();
        return result.exists() ? { ...result.data(), id:result.id } : null;
    }
    async function list(ref, ...filters) {
        session();
        const result = entries(confirmed(await getDocs(filters.length ? query(ref, ...filters) : ref)));
        session();
        return result;
    }
    // A stale tab must never overwrite a newer version, even after a transaction retry.
    async function change(ref, version, values, remove = false) {
        session();
        return runTransaction(db, async tx => {
            const row = await tx.get(ref);
            session();
            if ((row.data()?.version || 0) !== version) throw Error('Záznam byl mezitím změněn. Obnovte přehled a porovnejte obě verze.');
            if (remove) tx.delete(ref);
            else tx.set(ref, { ...values, version:version + 1, updatedAt:serverTimestamp() }, {merge:row.exists()});
            return ref.id;
        });
    }
    return {
        async school() {
            const explicit = new URLSearchParams(location.search).get('institution');
            const user = explicit ? null : await read(doc(db, 'users', uid));
            const chosen = explicit || user?.institutionId || user?.institutionIds?.[0];
            if (!chosen) return null;
            const org = orgRef(chosen);
            const me = await read(doc(org,'members',uid));
            if (!me) return null;
            const info = await read(org);
            return { id:chosen, name:info?.name || chosen, role:me.role, displayName:me.displayName || '' };
        },
        privateRecords: () => list(own),
        savePrivate(type, id, version, title, fields) {
            if (!privateTypes.includes(type) || !title.trim() || title.length > 200 ||
                Object.keys(fields).length > 24 || Object.values(fields).some(v => typeof v !== 'string' || v.length > 4000)) {
                throw Error('Zkontrolujte název a délku zápisu (nejvýše 4 000 znaků na pole).');
            }
            return change(doc(own,segment(id)),version,{type,title:title.trim(),fields});
        },
        removePrivate: (record) => change(doc(own,segment(record.id)),record.version,{},true),
        async pairs(school) {
            const base = collection(orgRef(school.id),'mentorAssignments');
            if (school.role === 'admin') return list(base);
            const owned = await read(doc(base,uid));
            const mentees = school.role === 'teacher' ? await list(base,where('mentorId','==',uid)) : [];
            return [ ...(owned ? [owned] : []), ...mentees ];
        },
        async assign(school,teacher,mentor,kind) {
            session();
            const ref = doc(orgRef(school.id),'mentorAssignments',segment(teacher));
            await runTransaction(db,async tx => {
                const previous = await tx.get(ref);
                session();
                if (previous.exists()) throw Error('Tato osoba už má přiděleného mentora. Nejdříve ukončete původní přiřazení.');
                const [mentee,guide]=await Promise.all([tx.get(doc(orgRef(school.id),'members',segment(teacher))),tx.get(doc(orgRef(school.id),'members',segment(mentor)))]);
                session();
                tx.set(ref,{teacherId:teacher,mentorId:mentor,kind,assignedAt:serverTimestamp(),
                    teacherName:mentee.data()?.displayName||'',mentorName:guide.data()?.displayName||''});
            });
        },
        async finishPair(school,pair) {
            session();
            await runTransaction(db,async tx => {
                const ref = doc(orgRef(school.id),'mentorAssignments',segment(pair.teacherId));
                const item = (await tx.get(ref)).data();
                session();
                if (!item || item.mentorId !== pair.mentorId || item.kind !== pair.kind || (item.assignedAt?.toMillis() || 0) !== (pair.assignedAt?.toMillis() || 0)) throw Error('Přiřazení bylo změněno.');
                tx.delete(ref);
            });
        },
        people: school => list(collection(orgRef(school.id),'members')),
        meetings(school,pair) {
            const base = collection(orgRef(school.id),'mentorAssignments',segment(pair.teacherId),'sessions');
            return list(base,where('mentorId','==',pair.mentorId),where('pairedAt','==',pair.assignedAt || null));
        },
        ownMeetings: school => list(collection(orgRef(school.id),'mentorAssignments',uid,'sessions')),
        newMeeting(school,pair,id,fields) {
            return change(doc(orgRef(school.id),'mentorAssignments',uid,'sessions',segment(id)),0,
                {teacherId:uid,mentorId:pair.mentorId,pairedAt:pair.assignedAt || null,...fields,feedback:'',recommendation:'',verification:''});
        },
        editMeeting(school,pair,record,fields) {
            return change(doc(orgRef(school.id),'mentorAssignments',segment(pair.teacherId),'sessions',segment(record.id)),record.version,fields);
        },
        withdraw(school,pair,record) {
            return change(doc(orgRef(school.id),'mentorAssignments',segment(pair.teacherId),'sessions',segment(record.id)),record.version,{},true);
        },
        community: school => list(collection(orgRef(school.id),'sharedMaterials')),
        saveMaterial(school,id,version,fields) {
            return change(doc(orgRef(school.id),'sharedMaterials',segment(id)),version,{ ...fields,authorId:uid });
        },
        removeMaterial: (school,record) => change(doc(orgRef(school.id),'sharedMaterials',segment(record.id)),record.version,{},true),
        comments(school,id) {
            return list(collection(orgRef(school.id),'sharedMaterials',segment(id),'responses'));
        },
        comment(school,id,message) {
            return change(doc(collection(orgRef(school.id),'sharedMaterials',segment(id),'responses')),0,{authorId:uid,message});
        },
        request(school) { return read(doc(orgRef(school.id),'supportRequests',uid)); },
        setRequest(school,topic,previous) {
            const ref = doc(orgRef(school.id),'supportRequests',uid);
            return change(ref,previous?.version || 0,{topic},!topic);
        },
        async learningSummary(school) {
            session();
            const response=await httpsCallable(functions,'schoolLearningSummary')({institutionId:school.id});
            session();
            return response.data;
        },
        async supportSummary(school) {
            session();
            const response = await httpsCallable(functions,'schoolSupportSummary')({institutionId:school.id});
            session();
            return response.data;
        },
        plans: school => list(collection(orgRef(school.id),'qualityPlans')),
        savePlan: (school,id,version,fields) => change(doc(orgRef(school.id),'qualityPlans',segment(id)),version,fields),
        offers(school) {
            const base = collection(orgRef(school.id),'partnerOffers');
            if (school.role === 'admin') return list(base);
            return school.role === 'instructor' ? list(base,where('ownerId','==',uid)) : list(base,where('status','==','approved'));
        },
        createOffer(school,id,fields) {
            return change(doc(orgRef(school.id),'partnerOffers',segment(id)),0,{ownerId:uid,status:'proposed',...fields});
        },
        reviewOffer(school,offer,status) {
            return change(doc(orgRef(school.id),'partnerOffers',segment(offer.id)),offer.version,{status});
        }
    };
}
