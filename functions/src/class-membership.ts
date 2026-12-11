import type { Firestore } from "firebase-admin/firestore";
import { HttpsError, type CallableRequest } from "firebase-functions/v2/https";
import { documentId, requireCaller } from "./legacy-access";

export async function leaveClass(db: Firestore, request: Pick<CallableRequest, "auth" | "data">) {
    const caller = requireCaller(request.auth);
    const groupId = documentId(request.data?.groupId);
    const studentId = documentId(request.data?.studentId);
    if (studentId !== caller.uid && caller.token.role !== "professor") {
        throw new HttpsError("permission-denied", "Můžete opustit pouze vlastní třídu.");
    }
    const group = db.collection("groups").doc(groupId);
    const profile = db.collection("users").doc(studentId);
    const legacy = db.collection("students").doc(studentId);
    await db.runTransaction(async tx => {
        const [room, user, student] = await tx.getAll(group, profile, legacy);
        if (!room.exists) throw new HttpsError("not-found", "Třída již neexistuje.");
        if (studentId !== caller.uid && room.get("ownerId") !== caller.uid) {
            throw new HttpsError("permission-denied", "Tuto třídu nespravujete.");
        }
        const changes: Record<string, unknown[]> = {};
        for (const field of ["studentIds", "students"]) {
            const ids = room.get(field);
            if (Array.isArray(ids) && ids.includes(studentId)) changes[field] = ids.filter(id => id !== studentId);
        }
        if (Object.keys(changes).length) tx.update(group, changes);
        for (const snap of [user, student]) {
            const groups = snap.get("memberOfGroups");
            if (Array.isArray(groups) && groups.includes(groupId)) tx.update(snap.ref, { memberOfGroups: groups.filter(id => id !== groupId) });
        }
    });
    return { success: true };
}
