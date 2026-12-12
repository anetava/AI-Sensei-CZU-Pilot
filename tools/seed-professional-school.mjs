import {careerAccounts,schoolLabDocuments} from '../staging/original/school-labs.mjs';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { pathToFileURL } from 'node:url';
import { CABINET_EMULATOR_PROJECT } from '../public/js/firebase-project.mjs';
import { schoolId, schoolAccounts, professionalSchoolDocuments } from '../staging/original/professional-school.mjs';

export async function provisionEmulatorSchool(password) {
  if (process.env.GCLOUD_PROJECT !== CABINET_EMULATOR_PROJECT ||
      process.env.FIREBASE_AUTH_EMULATOR_HOST !== '127.0.0.1:9099' ||
      process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8080') {
    throw Error('Tuto ukázkovou školu lze založit pouze v místním emulátoru demo-ante-cabinet.');
  }
  if (typeof password !== 'string' || password.length < 12) throw Error('Zadejte místní testovací heslo s alespoň 12 znaky.');
  const app = initializeApp({projectId:CABINET_EMULATOR_PROJECT},'horizont-seed-'+crypto.randomUUID());
  try {
    const auth = getAuth(app);
    for (const {uid, email, displayName, role} of Object.values({...schoolAccounts,...careerAccounts})) {
      let principal;
      try { principal = await auth.getUser(uid); }
      catch (error) {
        if (error.code !== 'auth/user-not-found') throw error;
        try { principal = await auth.createUser({uid,email,displayName,password,emailVerified:true}); }
        catch (conflict) {
          if (!['auth/uid-already-exists','auth/email-already-exists'].includes(conflict.code)) throw conflict;
          principal = await auth.getUser(uid);
        }
      }
      if (principal.email !== email || principal.disabled || (principal.customClaims?.role && principal.customClaims.role !== role)) {
        throw Error('Existující účet se neshoduje s modelovou identitou.');
      }
      if (!principal.customClaims?.role) await auth.setCustomUserClaims(uid,{...principal.customClaims,role});
    }
    const db = getFirestore(app);
    const documents = {...professionalSchoolDocuments(Timestamp.now()),...schoolLabDocuments()};
    const refs = Object.keys(documents).map(path => db.doc(path));
    await db.runTransaction(async tx => {
      const current = await tx.getAll(...refs);
      for (const row of current) if (!row.exists) tx.create(row.ref,documents[row.ref.path]);
    });
    return {schoolId, accounts:schoolAccounts};
  } finally { await deleteApp(app); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = await provisionEmulatorSchool(process.env.ANTE_EMULATOR_PASSWORD);
  console.log(result.schoolId+' · '+Object.keys(result.accounts).length+' modelových účtů');
}
