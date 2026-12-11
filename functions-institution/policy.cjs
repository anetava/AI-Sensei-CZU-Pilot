const { createHash, randomUUID } = require('node:crypto');
const { HttpsError } = require('firebase-functions/v2/https');
const { FieldValue } = require('firebase-admin/firestore');

const STAGE = 'ante-institution-stage';
const LOCAL = 'demo-ante-institution';
const REGION = 'europe-west1';
const LESSON = 'overovani-zdroju';
const OBJECTIVE = 'Porovnáte tvrzení s původními údaji a vyberete závěr, který odpovídá číslům.';
const LIMITS = {
  user: { daily: 8, concurrent: 1 },
  institution: { daily: 40, concurrent: 2 }
};
const LEASE_MS = 90000;

function runtime(env) {
  const config = env.FIREBASE_CONFIG ? JSON.parse(env.FIREBASE_CONFIG) : {};
  const ids = [env.GCLOUD_PROJECT, env.GOOGLE_CLOUD_PROJECT, env.GCP_PROJECT, config.projectId].filter(Boolean);
  const projectId = ids[0];
  const loopback = /^127\.0\.0\.1:[0-9]+$/;
  if (ids.length && ids.every(id => id === projectId)) {
    if (projectId === LOCAL && env.FUNCTIONS_EMULATOR === 'true' && loopback.test(env.FIRESTORE_EMULATOR_HOST || '')) {
      return { projectId, simulated: true };
    }
    if (projectId === STAGE && env.K_SERVICE && !env.FUNCTIONS_EMULATOR &&
        !env.FIRESTORE_EMULATOR_HOST && !env.FIREBASE_AUTH_EMULATOR_HOST &&
        [env.FUNCTION_REGION, env.K_REGION].every(r => !r || r === REGION)) {
      return { projectId, simulated: false };
    }
  }
  throw new HttpsError('failed-precondition', 'Generování není v tomto prostředí povoleno.');
}

function validate(request) {
  const uid = request.auth?.uid;
  if (typeof uid !== 'string' || !uid || uid.length > 128 || uid.includes('/')) {
    throw new HttpsError('unauthenticated', 'Přihlaste se jako vyučující.');
  }
  const input = request.data;
  const keys = ['institutionId', 'classId', 'assignmentId', 'instructions'];
  const id = /^[a-z0-9][a-z0-9_-]{0,62}$/;
  if (!input || typeof input !== 'object' || Object.keys(input).length !== keys.length ||
      !keys.every(key => Object.hasOwn(input, key)) ||
      !keys.slice(0, 3).every(key => typeof input[key] === 'string' && id.test(input[key])) ||
      typeof input.instructions !== 'string' || input.instructions.length > 4000) {
    throw new HttpsError('invalid-argument', 'Neplatný koncept nebo rozsah zadání.');
  }
  return { uid, ...input };
}

function checkDraft([org, member, group, assignment], uid) {
  if (!org.exists || member.get('role') !== 'teacher' || group.get('teacherId') !== uid || !assignment.exists) {
    throw new HttpsError('permission-denied', 'Pro tuto třídu nemáte oprávnění vyučujícího.');
  }
  if (org.get('aiDraftsEnabled') !== true || org.get('teaching')?.paused === true || assignment.get('published') !== false ||
      assignment.get('lessonId') !== LESSON) {
    throw new HttpsError('failed-precondition', 'Návrh je dostupný pro povolenou instituci a rozpracovanou lekci.');
  }
}

function reserve(previous, limits, now, lease) {
  const day = new Date(now).toISOString().slice(0, 10);
  const count = previous?.day === day ? previous.count : 0;
  const leases = Object.fromEntries(Object.entries(previous?.leases || {}).filter(([, until]) => until > now));
  if (!Number.isSafeInteger(count) || count < 0 || count >= limits.daily || Object.keys(leases).length >= limits.concurrent) {
    throw new HttpsError('resource-exhausted', 'Limit požadavků byl vyčerpán. Zkuste to později.');
  }
  leases[lease] = now + LEASE_MS;
  return { day, count: count + 1, leases };
}

async function suggest(request, { db, generate, simulated }) {
  const { uid, institutionId, classId, assignmentId, instructions } = validate(request);
  const org = db.collection('institutions').doc(institutionId);
  const group = org.collection('classes').doc(classId);
  const scope = [org, org.collection('members').doc(uid), group, group.collection('assignments').doc(assignmentId)];
  const userKey = createHash('sha256').update(uid).digest('hex');
  const userQuota = db.collection('_aiUserQuota').doc(userKey);
  const orgQuota = db.collection('_aiInstitutionQuota').doc(institutionId);
  const lease = randomUUID();
  await db.runTransaction(async tx => {
    const snapshots = await tx.getAll(...scope, userQuota, orgQuota);
    checkDraft(snapshots, uid);
    const now = Date.now();
    const user = reserve(snapshots[4].data(), LIMITS.user, now, lease);
    const school = reserve(snapshots[5].data(), LIMITS.institution, now, lease);
    tx.set(userQuota, user);
    tx.set(orgQuota, school);
  });
  try {
    const proposed = await generate(instructions, OBJECTIVE);
    if (typeof proposed !== 'string' || !proposed.trim() || proposed.length > 3500) {
      throw new HttpsError('unavailable', 'Model nevrátil použitelný návrh.');
    }
    checkDraft(await db.getAll(...scope), uid);
    return { instructions: proposed.trim(), simulated };
  } finally {
    const release = db.batch();
    for (const ref of [userQuota, orgQuota]) release.update(ref, 'leases.' + lease, FieldValue.delete());
    // Each expiry is longer than the handler deadline. A lost cleanup self-heals.
    await release.commit();
  }
}

module.exports = { STAGE, LOCAL, REGION, OBJECTIVE, LIMITS, LEASE_MS, runtime, validate, reserve, suggest };
