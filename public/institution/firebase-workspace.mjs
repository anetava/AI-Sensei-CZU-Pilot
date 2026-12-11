// The isolated Firebase entry injects the modular SDK and an authenticated app.
// This module is never imported by the browser-local demonstration.
import { LESSON_ID, assignmentInstructions, institutionName, teachingPreferences, validatedProgress, validatedResult, waitingAssignment } from './data.mjs';

export function assertInstitutionEnvironment(db, auth, hostname) {
  const project = db?.app?.options?.projectId;
  const host = String(hostname).toLowerCase();
  const staging = project === 'ante-institution-stage' &&
    ['ante-institution-stage.web.app', 'ante-institution-stage.firebaseapp.com'].includes(host);
  const local = project === 'demo-ante-institution' && ['localhost', '127.0.0.1', '[::1]'].includes(host);
  if (!(staging || local) || db.app !== auth?.app) {
    throw new Error('Pro institucionální prostředí je nutný samostatný testovací projekt.');
  }
}

function docId(value) {
  if (typeof value !== 'string' || !value || value.length > 150 || value.includes('/') || ['.', '..'].includes(value)) {
    throw new Error('Neplatný identifikátor ve výběru instituce nebo třídy.');
  }
  return value;
}

function readSubmission(snapshot, displayName) {
  if (!snapshot.exists()) return null;
  try {
    const { response, submittedAt, studentDisplayName } = snapshot.data();
    return {
      studentId: snapshot.id,
      displayName: displayName || studentDisplayName || `Studující · ${snapshot.id.slice(0, 8)}`,
      result: validatedResult(JSON.parse(response)),
      submittedAt: submittedAt.toDate().toISOString()
    };
  } catch {
    return null;
  }
}

export function createFirebaseWorkspace({
  db, auth, sdk, institutionId, classId, assignmentId,
  hostname = globalThis.location?.hostname, storage = globalThis.localStorage
}) {
  assertInstitutionEnvironment(db, auth, hostname);
  const institution = sdk.doc(db, 'institutions', docId(institutionId));
  const members = sdk.collection(institution, 'members');
  const classroom = sdk.doc(institution, 'classes', docId(classId));
  const assignments = sdk.collection(classroom, 'assignments');
  const assignment = sdk.doc(assignments, docId(assignmentId));
  const submissions = sdk.collection(assignment, 'submissions');
  let active;
  function actor(requiredRole) {
    if (!active || active.uid !== auth.currentUser?.uid || active.role !== requiredRole) {
      throw new Error('K této akci potřebujete odpovídající oprávnění.');
    }
    return active;
  }
  function learner() {
    const user = actor('student');
    if (!user.canSubmit) throw new Error('Lekce není dostupná.');
    return user;
  }
  function progressKey(uid) {
    return JSON.stringify(['ante-progress-v1', db.app.options.projectId, institutionId, classId, assignmentId, uid]);
  }
  function readProgress(uid) {
    try { return validatedProgress(JSON.parse(storage.getItem(progressKey(uid)))); }
    catch { return null; }
  }

  return {
    mode: 'firebase',
    async load(requestedRole) {
      active = null;
      const uid = auth.currentUser?.uid;
      if (!uid) throw new Error('Přihlaste se do testovací instituce.');
      const [person, org] = await Promise.all([
        sdk.getDocFromServer(sdk.doc(members, uid)), sdk.getDocFromServer(institution)
      ]);
      if (!person.exists() || !org.exists()) throw new Error('Členství v instituci nebylo nalezeno.');
      const me = { ...person.data(), id: uid };
      if (!['admin', 'teacher', 'student'].includes(me.role) || (requestedRole !== undefined && requestedRole !== me.role)) {
        throw new Error('Role neodpovídá přihlášenému účtu.');
      }
      const view = {
        institution: { name: org.data().name, id: org.id, teaching: teachingPreferences(org.data().teaching), aiDraftsEnabled: org.data().aiDraftsEnabled === true && org.data().teaching?.paused !== true }, me,
        classRoom: null, assignment: null, submissions: [], members: [], progress: null, unreadableSubmissionCount: 0
      };
      if (me.role === 'admin') {
        const roster = await sdk.getDocsFromServer(members);
        view.members = roster.docs.map(member => ({ ...member.data(), id: member.id }));
      }
      if (me.role !== 'student' || me.classIds?.includes(classId)) {
        const room = await sdk.getDocFromServer(classroom);
        if (room.exists()) view.classRoom = { ...room.data(), id: room.id };
        else if (me.role !== 'admin') throw new Error('Třída nebyla nalezena.');
      }
      if (view.classRoom) {
        // Query published assignments as authorization applies to the query itself.
        const task = me.role === 'student'
          ? (await sdk.getDocsFromServer(sdk.query(assignments, sdk.where('published', '==', true)))).docs.find(doc => doc.id === assignmentId)
          : await sdk.getDocFromServer(assignment);
        if (task?.exists()) view.assignment = { ...task.data(), id: task.id };
        else if (me.role === 'student') view.assignment = waitingAssignment(assignmentId);
        if (task?.exists()) {
          const records = me.role === 'student' ? [await sdk.getDocFromServer(sdk.doc(submissions, uid))] :
            (await sdk.getDocsFromServer(submissions)).docs;
          for (const record of records) {
            if (!record.exists()) continue;
            const name = record.id === uid ? me.displayName : view.members.find(m => m.id === record.id)?.displayName;
            const row = readSubmission(record, name);
            if (row) view.submissions.push(row);
            else view.unreadableSubmissionCount++;
          }
          if (me.role === 'student' && view.assignment.lessonId === LESSON_ID) view.progress = readProgress(uid);
        }
      }
      if (auth.currentUser?.uid !== uid) throw new Error('Přihlášený účet se změnil.');
      active = { uid, role: me.role, canSubmit: view.assignment?.published && view.assignment.lessonId === LESSON_ID };
      return view;
    },
    async updateInstructions(text) {
      actor('teacher');
      const instructions = assignmentInstructions(text);
      await sdk.runTransaction(db, async tx => {
        const task = await tx.get(assignment);
        if (!task.exists() || task.data().published) throw new Error('Pokyny lze měnit pouze u konceptu zadání.');
        tx.update(assignment, { instructions });
      });
    },
    async publishAssignment() {
      actor('teacher');
      await sdk.runTransaction(db, async tx => {
        const task = await tx.get(assignment);
        if (!task.exists()) throw new Error('Zadání nebylo nalezeno.');
        if (!task.data().published) tx.update(assignment, { published: true });
      });
    },
    async saveProgress(value) {
      const { uid } = learner();
      storage.setItem(progressKey(uid), JSON.stringify(validatedProgress(value)));
    },
    async submitResult(value) {
      const { uid } = learner();
      const response = JSON.stringify(validatedResult(value));
      const target = sdk.doc(submissions, uid);
      // A retry or a second tab must preserve the first submitted result.
      await sdk.runTransaction(db, async tx => {
        const existing = await tx.get(target);
        if (existing.exists()) return;
        const student = await tx.get(sdk.doc(members, uid));
        if (!student.exists()) throw new Error('Členství v instituci nebylo nalezeno.');
        tx.set(target, { response, studentDisplayName: student.data().displayName, submittedAt: sdk.serverTimestamp() });
      });
    },
    async setTeachingPreferences(input) {
      const { uid } = actor('admin');
      const prefs = teachingPreferences(input);
      const event = sdk.doc(sdk.collection(institution, 'teachingEvents'));
      const stamp = sdk.serverTimestamp();
      const batch = sdk.writeBatch(db);
      batch.update(institution, { teaching: { ...prefs, eventId: event.id } });
      batch.set(event, { ...prefs, actor: uid, changedAt: stamp });
      await batch.commit();
    },
    async renameInstitution(value) {
      actor('admin');
      await sdk.updateDoc(institution, { name: institutionName(value) });
    },
    async setEnrollment(studentId, enrolled) {
      actor('admin');
      if (typeof enrolled !== 'boolean') throw new Error('Neplatný stav zápisu.');
      const ref = sdk.doc(members, docId(studentId));
      await sdk.runTransaction(db, async tx => {
        const [student, room] = await Promise.all([tx.get(ref), tx.get(classroom)]);
        if (!room.exists()) throw new Error('Třída nebyla nalezena.');
        if (!student.exists() || student.data().role !== 'student') throw new Error('Zápis lze změnit pouze studentovi této instituce.');
        tx.update(ref, { classIds: enrolled ? sdk.arrayUnion(classId) : sdk.arrayRemove(classId) });
      });
    }
  };
}
