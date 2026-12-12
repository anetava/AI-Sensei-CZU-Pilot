import {FieldValue, type Firestore, type Transaction} from 'firebase-admin/firestore';
import {HttpsError} from 'firebase-functions/v2/https';
import {documentId, hasAssignedGroup} from './legacy-access';

// Keep this decision in step with supervisesLearner in firestore.rules.
// The users affiliation and institution membership are maintained by trusted code.
export async function supervision(db: Firestore, tx: Transaction, teacher: string, student: string): Promise<string> {
    const [person, faculty] = await tx.getAll(db.doc('users/' + documentId(student)), db.doc('users/' + documentId(teacher)));
    const school = person.get('institutionId') || '';
    const teachingSchool = faculty.get('institutionId') || '';
    const registrations = person.get('institutionIds') || [];
    const facultyRegistrations = faculty.get('institutionIds') || [];
    if (!school && !teachingSchool && Array.isArray(registrations) && !registrations.length &&
        Array.isArray(facultyRegistrations) && !facultyRegistrations.length) {
        if (!(await tx.get(db.doc('conversations/'+student))).get('registeredHistory')) return '';
        throw new HttpsError('permission-denied','Pro tuto konzultaci je nutné aktivní školní členství.');
    }
    const org = school || (teachingSchool && Array.isArray(registrations) && registrations.includes(teachingSchool) ? teachingSchool : '');
    if (org) {
        const members = db.collection('institutions').doc(documentId(org)).collection('members');
        const [educator, learner] = await tx.getAll(members.doc(teacher), members.doc(student));
        if (educator.get('role') === 'teacher' && learner.get('role') === 'student' &&
            hasAssignedGroup(educator.get('classIds'), learner.get('classIds'))) return org;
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
        const institutionId = await supervision(db, tx, teacher, student);
        const recipient = await tx.get(db.collection('students').doc(student));
        if (!recipient.exists) throw new HttpsError('not-found', 'Profil studenta nebyl nalezen.');
        tx.create(message, {institutionId, sender:'professor', type:'professor', teacherId:teacher, lessonId:'general', text, timestamp:FieldValue.serverTimestamp()});
        tx.set(thread, {
            institutionId, ...(institutionId ? {registeredHistory:true} : {}), lastMessageId:message.id, studentId:student, studentName: recipient.get('name') || 'Student', lastMessage:text,
            lastMessageTimestamp:FieldValue.serverTimestamp(), professorHasUnread:false
        }, {merge:true});
        return recipient.get('telegramChatId');
    });
}

// A browser-generated message ID makes a retry after a lost response idempotent.
export async function writeStudentQuestion(db: Firestore, student: string, text:unknown, lesson:unknown, id?:unknown) {
    if (typeof text!=='string' || !text.trim() || text.length>12000) {
        throw new HttpsError('invalid-argument','Napište zprávu o délce nejvýše 12 000 znaků.');
    }
    const lessonId=documentId(lesson || 'general');
    const thread=db.collection('conversations').doc(student);
    const message=id===undefined ? null : thread.collection('messages').doc(documentId(id));
    return db.runTransaction(async tx=>{
        const [profile, account]=await tx.getAll(db.doc('users/'+student),db.doc('students/'+student));
        if(!account.exists)throw new HttpsError('not-found','Profil studenta nebyl nalezen.');
        const schools=profile.get('institutionIds') || [];
        if(!profile.get('institutionId') && (!Array.isArray(schools) || schools.length>1)) {
            throw new HttpsError('failed-precondition','Pro tuto konzultaci zvolte ve školním účtu výchozí instituci.');
        }
        const institutionId=profile.get('institutionId') || schools[0] || '';
        if(!institutionId && (await tx.get(thread)).get('registeredHistory'))throw new HttpsError('permission-denied','Chybí aktivní školní členství.');
        if(institutionId){
            const member=await tx.get(db.doc('institutions/'+documentId(institutionId)+'/members/'+student));
            if(member.get('role')!=='student')throw new HttpsError('permission-denied','Chybí členství studenta v této škole.');
        }
        // Older installed clients already stored the message before notifying the inbox.
        // Match their most recent unstamped submission rather than delivering it twice.
        let delivery=message;
        if(!delivery && institutionId){
            const recent=await tx.get(thread.collection('messages').where('sender','==','student').where('type','==','professor').where('text','==',text).limit(10));
            const candidate=recent.docs.filter(x=>x.get('institutionId')===undefined)
                .sort((a,b)=>(b.get('timestamp')?.toMillis?.() || 0)-(a.get('timestamp')?.toMillis?.() || 0))[0];
            if(!candidate)throw new HttpsError('failed-precondition','Otevřete aktuální verzi konzultace a odešlete zprávu znovu.');
            delivery=candidate.ref;
            tx.update(delivery,{institutionId});
        } else if(delivery){
            const prior=await tx.get(delivery);
            if(prior.exists){
                if(prior.get('sender')==='student' && prior.get('type')==='professor' && prior.get('institutionId')===institutionId &&
                    prior.get('text')===text && prior.get('lessonId')===lessonId)return;
                throw new HttpsError('already-exists','Tato zpráva již má jiné znění.');
            }
            tx.create(delivery,{institutionId,sender:'student',type:'professor',lessonId,text,timestamp:FieldValue.serverTimestamp()});
        }
        tx.set(thread,{institutionId,...(institutionId ? {registeredHistory:true} : {}),studentId:student,studentName:account.get('name') || 'Student',lastMessage:text,
            lastMessageId:delivery?.id || '',lastMessageTimestamp:FieldValue.serverTimestamp(),professorHasUnread:true},{merge:true});
    });
}
