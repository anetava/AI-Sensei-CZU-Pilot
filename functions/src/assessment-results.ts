import { createHash } from 'node:crypto';
import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import { HttpsError, type CallableRequest } from 'firebase-functions/v2/https';
import { documentId, requireCaller } from './legacy-access';
import { publishedFor } from './lesson-access';
import { sameAnswers, scoreAssessment, validAttemptId, type AssessmentKind } from './assessment-score';

export async function saveAssessment(db: Firestore, request: CallableRequest, kind: AssessmentKind) {
    const actor = requireCaller(request.auth);
    if (actor.token.role !== 'student') throw new HttpsError('permission-denied','Výsledky může odevzdat pouze student.');
    const {lessonId, attemptId, answers} = request.data || {};
    const lessonRef = db.collection('lessons').doc(documentId(lessonId));
    const profileRef = db.collection('users').doc(actor.uid);
    const collection = db.collection(kind + '_submissions');
    if (attemptId !== undefined && !validAttemptId(attemptId)) throw new HttpsError('invalid-argument','Neplatný identifikátor pokusu.');
    const resultRef = attemptId ? collection.doc(createHash('sha256').update(JSON.stringify([actor.uid,lessonId,attemptId])).digest('hex')) : collection.doc();
    return db.runTransaction(async tx => {
        const [lesson,profile,previous] = await tx.getAll(lessonRef,profileRef,resultRef);
        const memberships = profile.get('memberOfGroups');
        if (!publishedFor(lesson.data(),memberships)) throw new HttpsError('permission-denied','K této lekci nemáte přístup.');
        if (previous.exists) {
            if (!Array.isArray(answers) || !sameAnswers(answers,previous.get('answers'))) throw new HttpsError('already-exists','Tento pokus již byl odevzdán.');
            return {success:true,correct:previous.get('correct'),totalQuestions:previous.get('totalQuestions'),score:previous.get('score')};
        }
        const revision=lesson.get(kind+'KeyRevision');
        if(revision && request.data?.assessmentRevision!==revision)throw new HttpsError('failed-precondition','Otázky se změnily. Znovu otevřete aktivitu.');
        const key=revision?(await tx.get(lessonRef.collection('assessmentKeys').doc(kind))).data():undefined;
        if(revision && key?.ownerId!==lesson.get('ownerId'))throw new HttpsError('failed-precondition','Klíč k hodnocení není k dispozici.');
        let result;
        try { result = scoreAssessment(lesson.data()!,kind,answers,key); }
        catch { throw new HttpsError('invalid-argument','Zadání nebo odpovědi se změnily. Znovu otevřete lekci.'); }
        const groups = lesson.get('assignedToGroups').filter((id: string) => memberships.includes(id));
        tx.create(resultRef,{...result, lessonId, studentId:actor.uid, ...(groups.length === 1 ? {classId:groups[0]} : {}), submittedAt:FieldValue.serverTimestamp()});
        return {success:true,correct:result.correct,totalQuestions:result.totalQuestions,score:result.score};
    });
}
