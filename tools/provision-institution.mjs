import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { LOCAL_PROJECT, STAGING_PROJECT, workspaceRoute } from '../institution-stage/environment.mjs';
import { institutionName } from '../public/institution/data.mjs';

import { LESSON } from '../public/institution/lesson.mjs';

export function validateProvisionTarget(projectId, env = process.env) {
  const localAuth = env.FIREBASE_AUTH_EMULATOR_HOST;
  const localDb = env.FIRESTORE_EMULATOR_HOST;
  if (projectId === LOCAL_PROJECT && localAuth === '127.0.0.1:9198' && localDb === '127.0.0.1:8188') return;
  if (projectId === STAGING_PROJECT && !localAuth && !localDb) return;
  throw new Error('Provisioning requires the dedicated ANTE staging project or both dedicated local emulators.');
}

export async function provisionInstitution(app, spec) {
  validateProvisionTarget(app.options.projectId);
  if (!spec || ['institutionId', 'classId', 'assignmentId'].some(key => typeof spec[key] !== 'string')) {
    throw new Error('Provide an institutionId, classId and assignmentId.');
  }
  const scope = workspaceRoute(new URLSearchParams({
    institution: spec.institutionId, class: spec.classId, assignment: spec.assignmentId
  }));
  const db = getFirestore(app);
  const auth = getAuth(app);
  const ref = db.collection('institutions').doc(scope.institutionId);
  const classroom = ref.collection('classes').doc(scope.classId);
  const orgName = institutionName(spec.name);
  const title = institutionName(spec.classTitle);
  const roles = ['admin', 'teacher', 'student'];
  if (roles.some(role => typeof spec[role]?.uid !== 'string' || !/^[^/]{1,128}$/.test(spec[role].uid))
      || new Set(roles.map(role => spec[role].uid)).size !== roles.length) {
    throw new Error('Provide three distinct existing Firebase Auth UIDs.');
  }
  const members = await Promise.all(roles.map(async role => {
    const { uid, displayName } = spec[role];
    if ((await auth.getUser(uid)).disabled) throw new Error('A selected account is disabled.');
    return { uid, data: { displayName: institutionName(displayName), role, classIds: role === 'admin' ? [] : [scope.classId] } };
  }));
  // Create-only batch ensures a retry can never replace an existing cohort, membership or assignment.
  const batch = db.batch();
  const orgData = { name: orgName };
  if (spec.aiDraftsEnabled === true) orgData.aiDraftsEnabled = true;
  batch.create(ref, orgData);
  for (const { uid, data } of members) batch.create(ref.collection('members').doc(uid), data);
  batch.create(classroom, { title, teacherId: spec.teacher.uid });
  batch.create(classroom.collection('assignments').doc(scope.assignmentId), {
    title: LESSON.title, lessonId: LESSON.id,
    instructions: 'Porovnejte zdroje, posuďte důkazy a zdůvodněte svůj výběr.',
    published: false
  });
  await batch.commit();
  return scope;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [projectId, specFile] = process.argv.slice(2);
  validateProvisionTarget(projectId);
  const spec = JSON.parse(await readFile(specFile, 'utf8'));
  const app = initializeApp({ projectId }, 'ante-provision');
  try {
    const { institutionId } = await provisionInstitution(app, spec);
    console.log('Created test institution', institutionId);
  } finally { await deleteApp(app); }
}
