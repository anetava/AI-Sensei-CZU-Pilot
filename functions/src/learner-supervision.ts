import {FieldValue, type Firestore, type Transaction} from 'firebase-admin/firestore';
import {HttpsError} from 'firebase-functions/v2/https';
import {documentId, hasAssignedGroup} from './legacy-access';

// Keep this decision in step with supervisesLearner in firestore.rules.
// The users affiliation and institution membership are maintained by trusted code.
export async function supervision(db: Firestore, tx: Transaction, teacher: string, student: string): Promise<'school'|'legacy'> {
    const [person, faculty] = await tx.getAll(db.doc('users/' + documentId(student)), db.doc('users/' + documentId(teacher)));
    const school = person.get('institutionId') || '';
    const teachingSchool = faculty.get('institutionId') || '';
    const registrations = person.get('institutionIds') || [];
    const facultyRegistrations = faculty.get('institutionIds') || [];
    if (!school && !teachingSchool && Array.isArray(registrations) && !registrations.length &&
        Array.isArray(facultyRegistrations) && !facultyRegistrations.length) return 'legacy';
    const org = school || (teachingSchool && Array.isArray(registrations) && registrations.includes(teachingSchool) ? teachingSchool : '');
    if (org) {
        const members = db.collection('institutions').doc(documentId(org)).collection('members');
        const [educator, learner] = await tx.getAll(members.doc(teacher), members.doc(student));
        if (educator.get('role') === 'teacher' && learner.get('role') === 'student' &&
            hasAssignedGroup(educator.get('classIds'), learner.get('classIds'))) return 'school';
    }
    throw new HttpsError('permission-denied', 'Do této konzultace nemáte přístup.');
}

export async function writeTeacherReply(db: Firestore, teacher: string, student: string, text: unknown) {
    documentId(student);
    if (typeof text !== 'string' || !text.trim() || text.length > 12000) {
        throw new HttpsError('invalid-argument', 'Napište zprávu o délce nejvýše 12 000 znaků.');
    }
    const thread = db.collection('conversations').doc(student);
    const message = thread.collection('messages').doc();
    return db.runTransaction(async tx => {
        await supervision(db, tx, teacher, student);
        const recipient = await tx.get(db.collection('students').doc(student));
        if (!recipient.exists) throw new HttpsError('not-found', 'Profil studenta nebyl nalezen.');
        tx.create(message, {sender:'professor', type:'professor', teacherId:teacher, lessonId:'general', text, timestamp:FieldValue.serverTimestamp()});
        tx.set(thread, {
            studentId: student, studentName: recipient.get('name') || 'Student', lastMessage:text,
            lastMessageTimestamp:FieldValue.serverTimestamp(), professorHasUnread:false
        }, {merge:true});
        return recipient.get('telegramChatId');
    });
}
