import { onCall, type CallableRequest } from 'firebase-functions/v2/https';
import { getFirestore } from 'firebase-admin/firestore';
const { download } = require('../class-evidence.cjs');

export const exportAnonymizedData = onCall({region:'europe-west1',timeoutSeconds:300,memory:'1GiB'},
    (request: CallableRequest) => download(getFirestore(),request));
