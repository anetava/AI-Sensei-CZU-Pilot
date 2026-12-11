const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { getApps, initializeApp, applicationDefault } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { REGION, STAGE, runtime, suggest, validate } = require('./policy.cjs');
const provider = require('./provider.cjs');

exports.suggestInstitutionInstructions = onCall({
  region: REGION, timeoutSeconds: 60, maxInstances: 2, concurrency: 4, memory: '256MiB',
  serviceAccount: 'ante-institution-ai@' + STAGE + '.iam.gserviceaccount.com'
}, async request => {
  validate(request);
  const { projectId, simulated } = runtime(process.env);
  const app = getApps().find(app => app.name === 'institution-ai') ||
    initializeApp({ projectId, credential: applicationDefault() }, 'institution-ai');
  if (app.options.projectId !== projectId) throw new HttpsError('failed-precondition', 'Neshoda projektu.');
  try {
    return await suggest(request, {
      db: getFirestore(app), simulated,
      generate: simulated ? provider.simulate : (instructions, objective) => provider.generate(app.options.credential, instructions, objective)
    });
  } catch (error) {
    if (error instanceof HttpsError) throw error;
    throw new HttpsError('unavailable', 'Návrh se nepodařilo připravit. Zkuste to později.');
  }
});
