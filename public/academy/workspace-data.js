import {auth, db} from '../js/firebase-init.js';
import {
    arrayUnion, collection, doc, getDoc, getDocs, query, runTransaction,
    setDoc, where
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import {prepareAssessmentWrite} from '../js/shared/assessment-document.mjs';
import {studyText} from '../js/utils/lesson-materials.mjs';
import {professionalWorkspace} from '../js/services/professional-growth.js';
import {isUpcomingLesson, lessonStart} from '../js/shared/journeys/lessons.mjs';
import {designFor} from '../js/shared/teaching-composition.mjs';

const rows = snapshot => snapshot.docs.map(record => ({...record.data(), id: record.id}));
const record = snapshot => snapshot.exists() ? {...snapshot.data(), id:snapshot.id} : null;
const classIds = lesson => Array.isArray(lesson.assignedToGroups) ? lesson.assignedToGroups : [];
const stamp = value => value?.toMillis?.() ?? new Date(value ?? 0).getTime();

export function scheduledDate(lesson) {
    return lessonStart(lesson);
}

export function isProject(lesson) {
    return lesson?.contentType === 'project' || lesson?.type === 'project';
}

export function isAssigned(lesson) {
    return lesson.isPublished === true && classIds(lesson).length > 0;
}

export function sortLessons(entries) {
    return [...entries].sort((a,b) => (stamp(b.updatedAt ?? b.createdAt) || 0) - (stamp(a.updatedAt ?? a.createdAt) || 0));
}

function checkSession(uid) {
    if (!uid || auth.currentUser?.uid !== uid) throw Error('Účet se změnil. Otevřete pracovní prostor znovu.');
}

export async function loadWorkspace(uid, teacher) {
    const profile = record(await getDoc(doc(db,'users',uid)));
    if (teacher) {
        const [groups, lessons] = await Promise.all([
            getDocs(query(collection(db,'groups'),where('ownerId','==',uid))),
            getDocs(query(collection(db,'lessons'),where('ownerId','==',uid)))
        ]);
        checkSession(uid);
        return {profile, groups:rows(groups), lessons:sortLessons(rows(lessons))};
    }
    const ids = [...new Set((profile?.memberOfGroups ?? []).filter(id => typeof id === 'string' && id))];
    const classReads = ids.map(id => getDoc(doc(db,'groups',id)));
    const lessonReads = [];
    for (let i=0; i<ids.length; i+=10) {
        lessonReads.push(getDocs(query(collection(db,'lessons'),
            where('assignedToGroups','array-contains-any',ids.slice(i,i+10)),
            where('isPublished','==',true))));
    }
    const [groups, lessons, progress] = await Promise.all([
        Promise.all(classReads), Promise.all(lessonReads), getDocs(collection(db,'students',uid,'progress'))
    ]);
    checkSession(uid);
    return {
        profile, groups:groups.map(record).filter(Boolean),
        lessons:sortLessons(new Map(lessons.flatMap(rows).map(lesson => [lesson.id,lesson])).values()),
        progress: new Map(rows(progress).map(item => [item.id,item]))
    };
}

export async function loadReviewCounts(uid, lessons) {
    const publications = lessons.filter(lesson => isAssigned(lesson) && isProject(lesson) && lesson.projectData?.lab);
    const results = new Map();
    for (let i=0; i<publications.length; i+=8) {
        const chunk = publications.slice(i,i+8);
        await Promise.all(chunk.map(async lesson => {
            const work = rows(await getDocs(query(collection(db,'lessons',lesson.id,'projectEvidence'),where('teacherId','==',uid))));
            results.set(lesson.id,work.filter(item => !item.review || item.roundState === 'submitted').length);
        }));
        checkSession(uid);
    }
    return results;
}

export async function loadStudentEvidence(uid, lessons) {
    const projects=lessons.filter(lesson => isProject(lesson) && lesson.projectData?.lab);
    const evidence = new Map();
    for (let i=0; i<projects.length; i+=8) {
        await Promise.all(projects.slice(i,i+8).map(async lesson => {
            const result=record(await getDoc(doc(db,'lessons',lesson.id,'projectEvidence',uid)));
            if (result) evidence.set(lesson.id,result);
        }));
        checkSession(uid);
    }
    return evidence;
}

export async function savePreparation(uid, draft, classId) {
    checkSession(uid);
    const title = draft.title.trim();
    if (!title) throw Error('Doplňte název výuky.');
    const original=draft.original;
    const project=isProject(draft);
    const design={...draft.learningDesign,subject:draft.subject.trim()};
    const fields = {
        title, topic:original?.topic || title, subject:draft.subject.trim(), ownerId:uid, language:original?.language || 'cs',
        type:project ? 'project' : (original?.type || 'lesson'), contentType:project ? 'project' : (original?.contentType || 'text'),
        learningDesign:design, updatedAt:new Date().toISOString(),
        ...(project ? {projectData:draft.projectData} : (!original || draft.textChanged ? {text_content:draft.text_content} : {})),
    };
    const next = original?.id ? doc(db,'lessons',original.id) : doc(collection(db,'lessons'));
    await runTransaction(db,async tx => {
        const stored=original?.id ? (await tx.get(next)).data() : null;
        if (classId && (await tx.get(doc(db,'groups',classId))).data()?.ownerId !== uid) {
            throw Error('Tuto třídu nemůžete vybrat.');
        }
        const assigned=classId ? [...new Set([...classIds(stored ?? {}),classId])] : classIds(stored ?? {});
        checkSession(uid);
        if (original?.id && (stored?.ownerId !== uid || stamp(stored.updatedAt) !== stamp(original.updatedAt) ||
            (stored.projectRevision || 0) !== (original.projectRevision || 0))) {
            throw Error('Příprava se změnila v jiném okně. Vaše rozepsané změny jsou stále otevřené.');
        }
        const data = {
            ...fields, assignedToGroups:assigned,
            isPublished:classId ? true : (stored?.isPublished === true),
            status:classId ? 'published' : (stored?.status || 'draft'),
            ...(project ? {projectRevision:(stored?.projectRevision || 0)+1} : {})
        };
        const {patch,keys} = classId ? prepareAssessmentWrite(data,stored ?? {}) : {patch:data,keys:{}};
        if (stored) tx.update(next,patch);
        else tx.set(next,{...patch,createdAt:fields.updatedAt});
        for (const [kind,key] of Object.entries(keys)) {
            tx.set(doc(next,'assessmentKeys',kind),{...key,ownerId:uid});
        }
    });
    checkSession(uid);
    return next.id;
}

export function completeStudy(uid, lesson, section='study') {
    checkSession(uid);
    if (!isAssigned(lesson) || isUpcomingLesson(lesson)) throw Error('Výuka ještě není dostupná.');
    return setDoc(doc(db,'students',uid,'progress',lesson.id),{
        completedSections:arrayUnion(section),lastUpdated:new Date()
    },{merge:true});
}

export async function saveProjectProgress(uid,lesson,change) {
    checkSession(uid);
    if (!isAssigned(lesson) || !isProject(lesson) || isUpcomingLesson(lesson)) {
        throw Error('Úkoly tohoto projektu ještě nejsou dostupné.');
    }
    const progress=doc(db,'students',uid,'progress',lesson.id);
    return runTransaction(db,async tx => {
        const previous=(await tx.get(progress)).data() ?? {};
        checkSession(uid);
        const patch=change(previous);
        tx.set(progress,patch,{merge:true});
        return {...previous,...patch};
    });
}

export function draftFrom(lesson) {
    const design=structuredClone(designFor(lesson));
    if (!Array.isArray(design.blocks)) design.blocks=[];
    return {
        original:lesson, title:lesson.title || '', subject:lesson.subject || '',
        type:isProject(lesson) ? 'project' : 'lesson', text_content:studyText(lesson.text_content ?? lesson.content),
        learningDesign:design,
        ...(isProject(lesson) ? {projectData:structuredClone(lesson.projectData)} : {})
    };
}

export async function loadGoals(uid) {
    return (await professionalWorkspace(uid).privateRecords()).filter(item => item.type === 'goal');
}

export function saveGoal(uid, title, action) {
    return professionalWorkspace(uid).savePrivate('goal',crypto.randomUUID(),0,title,{
        summary:'', nextStep:action.trim(), status:'open'
    });
}
