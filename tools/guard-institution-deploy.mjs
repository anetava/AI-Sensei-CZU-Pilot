import { STAGING_PROJECT } from '../institution-stage/environment.mjs';
if (process.env.GCLOUD_PROJECT !== STAGING_PROJECT) {
  throw new Error('Institution hosting and rules may only deploy to ' + STAGING_PROJECT);
}
