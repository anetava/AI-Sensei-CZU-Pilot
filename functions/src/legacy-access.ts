import { HttpsError, type CallableRequest } from "firebase-functions/v2/https";

type Caller = NonNullable<CallableRequest["auth"]>;

export function requireCaller(auth: CallableRequest["auth"]): Caller {
    if (!auth) throw new HttpsError("unauthenticated", "Přihlaste se prosím.");
    return auth;
}

export function requireProfessor(auth: CallableRequest["auth"]): Caller {
    const caller = requireCaller(auth);
    if (caller.token.role !== "professor") {
        throw new HttpsError("permission-denied", "Tato akce vyžaduje oprávnění vyučujícího.");
    }
    return caller;
}

export function isLegacyAdmin(caller: Caller): boolean {
    return caller.token.platformAdmin === true;
}

export function canReadLegacyLibrary(caller: Caller): boolean {
    return isLegacyAdmin(caller) || (caller.token.role === "professor" &&
        caller.token.email_verified === true && caller.token.email === "profesor@profesor.cz");
}

export function requireLegacyAdmin(auth: CallableRequest["auth"]): Caller {
    const caller = requireCaller(auth);
    if (!isLegacyAdmin(caller)) {
        throw new HttpsError("permission-denied", "Tato akce vyžaduje oprávnění administrátora.");
    }
    return caller;
}

export function documentId(value: unknown): string {
    if (typeof value !== "string" || !value || value.includes("/") || value === "." || value === ".." ||
        Buffer.byteLength(value, "utf8") > 1500) {
        throw new HttpsError("invalid-argument", "Neplatný identifikátor.");
    }
    return value;
}

export function hasAssignedGroup(assignedToGroups: unknown, memberOfGroups: unknown): boolean {
    return Array.isArray(assignedToGroups) && Array.isArray(memberOfGroups) &&
        assignedToGroups.some(id => typeof id === "string" && memberOfGroups.includes(id));
}

// File paths supplied by the editor can be plain paths or same-bucket gs:// URIs.
// Authorize the decoded path that the storage helper actually opens.
export function requireCourseFile(raw: unknown, bucket: string, caller: Caller): string {
    if (typeof raw !== "string" || !raw) {
        throw new HttpsError("invalid-argument", "Chybí cesta k souboru.");
    }
    let path: string;
    try {
        path = decodeURIComponent(raw).normalize("NFC");
    } catch {
        throw new HttpsError("invalid-argument", "Neplatná cesta k souboru.");
    }
    if (path.startsWith(`gs://${bucket}/`)) path = path.slice(bucket.length + 6);
    const parts = path.split("/");
    if (parts.length !== 4 || parts[0] !== "courses" || parts[2] !== "media" ||
        !parts[3] || parts[3] === "." || parts[3] === ".." ||
        (parts[1] !== caller.uid && !(parts[1] === "main-course" && canReadLegacyLibrary(caller)))) {
        throw new HttpsError("permission-denied", "K tomuto souboru nemáte přístup.");
    }
    return path;
}

export function isPracticalPhoto(path: unknown, sessionId: unknown, studentId: unknown): boolean {
    if (typeof path !== "string" || typeof sessionId !== "string" || typeof studentId !== "string" ||
        !sessionId || !studentId || sessionId.includes("/") || studentId.includes("/")) return false;
    const prefix = `practical_uploads/${sessionId}/${studentId}_`;
    return path.startsWith(prefix) && /^[0-9]+\.jpg$/.test(path.slice(prefix.length));
}
