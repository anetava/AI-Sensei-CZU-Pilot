// Prefer the explicitly configured Firebase bucket. A function running in a new
// project must never silently open the pilot or production bucket.
export function storageBucketName(env = process.env): string {
    const config = env.FIREBASE_CONFIG?.trimStart().startsWith("{") ? JSON.parse(env.FIREBASE_CONFIG) : {};
    const project = env.GCLOUD_PROJECT || env.GCP_PROJECT || env.GOOGLE_CLOUD_PROJECT || config.projectId;
    if (!project || (config.projectId && config.projectId !== project)) {
        throw new Error("Missing or inconsistent Firebase project for Storage.");
    }
    const bucket = env.STORAGE_BUCKET || config.storageBucket || `${project}.firebasestorage.app`;
    if (bucket !== `${project}.appspot.com` && bucket !== `${project}.firebasestorage.app`) {
        throw new Error("Storage bucket does not match the active Firebase project.");
    }
    return bucket;
}
