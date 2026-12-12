import {doc,getDoc} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import {getBlob,ref} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-storage.js';
import {auth,db,storage} from '../firebase-init.js';

export async function readTeacherPdf(uid, source) {
    const current=()=>Boolean(uid) && auth.currentUser?.uid===uid;
    const unavailable=()=>Error('Tento podklad se nepodařilo otevřít ve vaší knihovně.');
    if(!current() || !source || typeof source.fileId!=='string' || !source.fileId || source.fileId.includes('/'))throw unavailable();
    const meta=(await getDoc(doc(db,'fileMetadata',source.fileId))).data();
    const location=meta?.storagePath;
    if(!current() || meta?.ownerId!==uid || typeof location!=='string' || location!==source.storagePath ||
        !location.startsWith('courses/'+uid+'/media/') || !/\.pdf$/i.test(meta.fileName || ''))throw unavailable();
    const bytes=await getBlob(ref(storage,location),8*1024*1024);
    if(!current())throw unavailable();
    return new File([bytes],meta.fileName,{type:'application/pdf'});
}
