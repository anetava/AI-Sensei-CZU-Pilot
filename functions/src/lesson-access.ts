import { FieldValue, type DocumentData, type Firestore, type UpdateData } from "firebase-admin/firestore";
import { HttpsError, type CallableRequest } from "firebase-functions/v2/https";
import { canReadLegacyLibrary, documentId, hasAssignedGroup } from "./legacy-access";

type Caller = NonNullable<CallableRequest["auth"]>;

export function publishedFor(lesson: DocumentData | undefined, memberships: unknown) {
    return lesson?.isPublished === true && hasAssignedGroup(lesson.assignedToGroups, memberships);
}

export async function readVisibleLesson(db: Firestore, caller: Caller, id: unknown) {
    const data = (await db.collection("lessons").doc(documentId(id)).get()).data();
    if (data && (data.ownerId === caller.uid || canReadLegacyLibrary(caller))) return data;
    if (caller.token.role === "student" && data?.isPublished === true) {
        const profile = await db.collection("users").doc(caller.uid).get();
        if (publishedFor(data, profile.get("memberOfGroups"))) return data;
    }
    throw new HttpsError("permission-denied", "K této lekci nemáte přístup.");
}

export async function teacherLesson(db: Firestore, caller: Caller, id: unknown) {
    const ref = db.collection("lessons").doc(documentId(id));
    const first = await ref.get();
    if (caller.token.role !== "professor" || first.get("ownerId") !== caller.uid) {
        throw new HttpsError("permission-denied", "Upravovat můžete pouze vlastní lekci.");
    }
    return {
        data: first.data()!,
        async update(patch: UpdateData<DocumentData>) {
            await db.runTransaction(async tx => {
                const current = await tx.get(ref);
                if (current.get("ownerId") !== caller.uid || !current.createTime?.isEqual(first.createTime!)) {
                    throw new HttpsError("permission-denied", "Původní lekce se změnila nebo byla odebrána.");
                }
                if('quiz' in patch || 'test' in patch){
                    const {prepareAssessmentWrite}=await require('./assessment-domain.cjs')();
                    const secured=prepareAssessmentWrite(patch,current.data());
                    tx.update(ref,secured.patch);
                    for(const [kind,key] of Object.entries(secured.keys))tx.set(ref.collection('assessmentKeys').doc(kind),{...key as DocumentData,ownerId:caller.uid});
                }else tx.update(ref, patch);
            });
        }
    };
}

export async function resolveClassCrisis(db: Firestore, caller: Caller, id: unknown) {
    const lesson = db.collection("lessons").doc(documentId(id));
    const log = db.collection("crisis_logs").doc();
    await db.runTransaction(async tx => {
        const data = (await tx.get(lesson)).data();
        if (!data || caller.uid !== data.ownerId) {
            const profile = caller.token.role === "student" && data?.isPublished === true
                ? (await tx.get(db.collection("users").doc(caller.uid))).data() : undefined;
            if (!publishedFor(data, profile?.memberOfGroups)) throw new HttpsError("permission-denied", "K této lekci nemáte přístup.");
        }
        const crisis = data?.activeCrisis;
        if (!crisis) return;
        const startedAt = crisis.timestamp?.toDate?.() ?? (crisis.timestamp ? new Date(crisis.timestamp) : undefined);
        if (startedAt && Number.isFinite(startedAt.getTime())) {
            tx.set(log, { studentId:caller.uid, lessonId:lesson.id, crisisTitle:crisis.title || "Unknown Crisis",
                durationMs:Math.max(0,Date.now()-startedAt.getTime()), resolvedAt:FieldValue.serverTimestamp() });
        }
        tx.update(lesson, {activeCrisis:FieldValue.delete()});
    });
}
