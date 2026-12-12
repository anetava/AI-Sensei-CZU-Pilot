import { ref, uploadBytesResumable, getDownloadURL } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-storage.js";
import { collection, addDoc, doc, setDoc, updateDoc, query, where, getDocs, orderBy, limit } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { httpsCallable } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-functions.js";
import { storage, db, functions, auth } from '../firebase-init.js';
import { translationService } from "./translation-service.js";
import { showToast } from "./utils.js";

// --- STATE MANAGEMENT ---
let selectedFiles = [];

export function clearSelectedFiles() { selectedFiles = []; }
export function getSelectedFiles() { return [...selectedFiles]; }

export function loadSelectedFiles(initialFiles = []) {
     clearSelectedFiles();
     if (!Array.isArray(initialFiles)) initialFiles = [];

     selectedFiles = initialFiles.map(file => {
        if (typeof file === 'string') {
            return { name: file.split('/').pop(), fullPath: file };
        } else if (file && file.name && file.fullPath) {
            return file;
        }
        return null;
     }).filter(file => file !== null);
     console.log("Loaded RAG files (normalized):", selectedFiles);
}

export function addSelectedFile(fileData) {
    if (!fileData || !fileData.fullPath) return;
    if (!selectedFiles.some(f => f.fullPath === fileData.fullPath)) {
        selectedFiles.push(fileData);
    }
}

export function renderSelectedFiles(listElementId = "selected-files-list-rag") {
    const listEl = document.getElementById(listElementId);
    if (!listEl) return;

    listEl.replaceChildren();
    if (!selectedFiles.length) {
        const empty = document.createElement('li');
        empty.textContent = translationService.t('common.no_files_selected');
        listEl.append(empty);
        return;
    }
    selectedFiles.forEach((file,index) => {
        const row = document.createElement('li');
        row.className = 'flex items-center justify-between text-xs text-slate-700 group';
        const label = document.createElement('span');
        label.className = 'truncate pr-2'; label.title = file.fullPath; label.textContent = file.name;
        const remove = document.createElement('button');
        remove.className = 'remove-rag-file-btn p-0.5 text-slate-400 hover:text-red-600';
        remove.type = 'button'; remove.textContent = '×';
        remove.setAttribute('aria-label',translationService.t('lesson_workspace.remove') + ' · ' + file.name);
        remove.addEventListener('click', () => { selectedFiles.splice(index,1); renderSelectedFiles(listElementId); });
        row.append(label,remove); listEl.append(row);
    });
}

// SECURITY FIX: Explicit Owner ID Filter
export async function renderMediaLibraryFiles(courseId, listElementId) {
    const listEl = document.getElementById(listElementId);
    if (!listEl) return;
    listEl.innerHTML = `<p class="text-slate-500 text-sm">${translationService.t('common.library_loading')}</p>`;

    try {
        const user = auth.currentUser;
        if (!user) {
            listEl.innerHTML = `<p class="text-red-500 text-sm">${translationService.t('common.library_login_required')}</p>`;
            return;
        }

        // SECURE QUERY: Only own files, ordered by date. Ignores courseId argument securely.
        const q = query(
            collection(db, 'fileMetadata'),
            where('ownerId', '==', user.uid),
            orderBy('createdAt', 'desc')
        );

        const querySnapshot = await getDocs(q);

        if (querySnapshot.empty) {
            listEl.innerHTML = `<p class="text-slate-500 text-sm">${translationService.t('common.library_empty')}</p>`;
            return;
        }

        let allFiles = querySnapshot.docs.map(doc => {
            const data = doc.data();
            return { name: data.fileName, fullPath: data.storagePath, id: doc.id, ownerId: data.ownerId };
        });

        // --- SECURITY FILTER: Double-check ownerId ---
        allFiles = allFiles.filter(f => f.ownerId === user.uid);

        listEl.innerHTML = '';
        allFiles.forEach(file => {
            const isSelected = selectedFiles.some(sf => sf.fullPath === file.fullPath);
            const li = document.createElement('li');
            li.className = "flex items-center justify-between p-2 rounded hover:bg-slate-100 text-sm";

            const label = document.createElement('label');
            label.className = "flex items-center cursor-pointer flex-grow mr-2 min-w-0";

            const checkbox = document.createElement('input');
            checkbox.type = 'checkbox';
            checkbox.className = "mr-2 h-4 w-4 text-green-600 border-slate-300 rounded focus:ring-green-500";
            checkbox.dataset.fullpath = file.fullPath;
            checkbox.dataset.filename = file.name;
            checkbox.dataset.id = file.id;
            checkbox.checked = isSelected;
            checkbox.addEventListener('change', handleCheckboxChange);

            const span = document.createElement('span');
            span.className = "text-slate-700 truncate";
            span.title = file.name;
            span.textContent = file.name;

            label.appendChild(checkbox);
            label.appendChild(span);
            li.appendChild(label);
            listEl.appendChild(li);
        });

    } catch (error) {
        console.error("Error listing files from Firestore:", error);
        listEl.innerHTML = `<p class="text-red-500 text-sm">${translationService.t('common.library_error')}</p>`;
    }
}

function handleCheckboxChange(e) {
    const checkbox = e.target;
    let rawPath = checkbox.dataset.fullpath;
    // FIX: Sanitize undefined string to ensure fallback logic works
    if (!rawPath || rawPath === 'undefined') rawPath = null;

    const fileData = {
        name: checkbox.dataset.filename,
        fullPath: rawPath,
        id: checkbox.dataset.id
    };

    if (checkbox.checked) {
        if (!selectedFiles.some(f => f.fullPath === fileData.fullPath)) selectedFiles.push(fileData);
    } else {
        selectedFiles = selectedFiles.filter(f => f.fullPath !== fileData.fullPath);
    }
    console.log("Selected RAG files:", selectedFiles);
}

// --- UPLOAD FUNCTIONS ---

export async function uploadMultipleFiles(files, courseId, onProgress) {
    const successful = [];
    const failed = [];

    for (const file of files) {
        try {
            const result = await uploadSingleFile(file, courseId, onProgress);
            successful.push(result);
        } catch (error) {
            console.error(`Failed to upload ${file.name}:`, error);
            failed.push({ file, error });
        }
    }

    return { successful, failed };
}

export async function uploadSingleFile(file, courseId, onProgress) {
    const user = auth.currentUser;
    if (!user) throw new Error("User not authenticated");

    if (typeof __ANTE_LOCAL_PREVIEW__ !== 'undefined' && __ANTE_LOCAL_PREVIEW__) {
        const {data} = await httpsCallable(functions, 'saveLocalLibraryPdf')({file, courseId});
        if (onProgress) onProgress(100);
        return data;
    }

    // 0. Check for duplicates (Client-side pre-check)
    try {
        if (user) {
            // NOTE: We check duplicates based on ownerId + fileName to be safe, regardless of courseId
            // However, strict path logic might make re-uploading necessary if old path is wrong.
            // For now, we trust the duplicate check if it finds a match.
            const q = query(
                collection(db, "fileMetadata"),
                where("ownerId", "==", user.uid),
                // where("courseId", "==", courseId), // Remove courseId dependency for duplicates to find global matches?
                // Keeping courseId for now as it might be relevant for organizing, but user wants strict UID path.
                where("fileName", "==", file.name),
                limit(1)
            );
            const querySnapshot = await getDocs(q);
            if (!querySnapshot.empty) {
                const existingDoc = querySnapshot.docs[0];
                const existingData = existingDoc.data();

                // If existing path looks "safe" (contains UID), reuse it.
                // If it looks "legacy" (main-course), we might want to force re-upload, but that's complex.
                // Assuming duplicate check is desired to save bandwidth:
                console.log(`Skipping duplicate upload for ${file.name}`);

                // Simulate successful upload return
                if (onProgress) onProgress(100);

                return {
                    fileId: existingDoc.id,
                    fileName: existingData.fileName,
                    storagePath: existingData.storagePath,
                    url: null
                };
            }
        }
    } catch (err) {
        console.warn("Duplicate check failed, proceeding with upload.", err);
    }

    // 1. Get Secure Upload URL (and create metadata doc)
    const getSecureUploadUrl = httpsCallable(functions, 'getSecureUploadUrl');

    const { data } = await getSecureUploadUrl({
        fileName: file.name,
        contentType: file.type,
        courseId: courseId, // Metadata only
        size: file.size
    });

    // Handle variable name differences between backend and frontend expectation
    const uploadUrl = data.uploadUrl || data.signedUrl;
    const fileId = data.docId || data.fileId;

    // --- SECURITY FIX: Enforce strict path structure locally to match backend ---
    // The backend enforces `courses/${uid}/media/${docId}.${ext}`.
    // We reconstruct this path here to ensure the frontend uses the EXACT same path logic,
    // avoiding any risk of using a fallback/legacy path from an ambiguous response.
    const extension = file.name.includes('.') ? file.name.split('.').pop() : "";
    const safeFileName = extension ? `${fileId}.${extension}` : fileId;
    const safeStoragePath = `courses/${user.uid}/media/${safeFileName}`;

    // Use the safe path. We prioritize our local construction because we know it matches the backend's strict enforcement.
    const storagePath = safeStoragePath;

    // 2. Upload to Storage via PUT to signed URL
    await new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();

        // Check if using emulator (localhost or 127.0.0.1)
        const isEmulator = uploadUrl.includes("127.0.0.1") || uploadUrl.includes("localhost");
        const method = isEmulator ? 'POST' : 'PUT';

        xhr.open(method, uploadUrl);
        xhr.setRequestHeader('Content-Type', file.type);

        // Inject auth header for emulator to satisfy storage rules
        if (isEmulator && auth.currentUser) {
           auth.currentUser.getIdToken().then(token => {
               xhr.setRequestHeader('Authorization', `Firebase ${token}`);
               xhr.send(file);
           }).catch(err => {
               console.error("Failed to get token for emulator upload", err);
               reject(err);
           });
           // Return here because we send inside the async callback
           return;
        }

        xhr.upload.onprogress = (e) => {
            if (e.lengthComputable && onProgress) {
                const percent = (e.loaded / e.total) * 100;
                onProgress(percent);
            }
        };

        xhr.onload = () => {
            if (xhr.status >= 200 && xhr.status < 300) {
                resolve();
            } else {
                reject(new Error(`Upload failed with status ${xhr.status}`));
            }
        };

        xhr.onerror = () => reject(new Error('Network error during upload'));

        if (!isEmulator) {
            xhr.send(file);
        }
    });

    // 3. Finalize Upload (notify backend to update metadata)
    const finalizeUpload = httpsCallable(functions, 'finalizeUpload');
    // Backend expects docId and filePath. We send the strict path we constructed/verified.
    await finalizeUpload({ docId: fileId, filePath: storagePath });

    // Return info needed for UI
    return {
        fileId,
        fileName: file.name,
        storagePath,
        url: uploadUrl.split('?')[0] // Approximation, or we fetch a read-URL later
    };
}

export async function processFileForRAG(fileId) {
    const processFunc = httpsCallable(functions, 'processFileForRAG');
    const result = await processFunc({ fileId });
    return result.data;
}

// UI Helper for course media upload (Ported from legacy just in case)
export function initializeCourseMediaUpload(courseId, onUploadCompleteCallback = null, containerElement = document) {
    const uploadArea = containerElement.querySelector('#course-media-upload-area');
    const fileInput = containerElement.querySelector('#course-media-file-input');
    // const mediaList = containerElement.querySelector('#course-media-list-container'); // Not used in new logic
    const progressContainer = containerElement.querySelector('#upload-progress-container');

    if (!uploadArea || !fileInput) return;

    uploadArea.addEventListener('click', (e) => {
        if (e.target === uploadArea || e.target.classList.contains('pointer-events-none') || e.target.closest('.pointer-events-none')) {
            fileInput.click();
        }
    });

    fileInput.addEventListener('change', (e) => {
        handleFileUploadAdaptor(e.target.files, courseId, progressContainer, onUploadCompleteCallback);
        fileInput.value = '';
    });

    uploadArea.addEventListener('dragover', (e) => {
        e.preventDefault();
        uploadArea.classList.add('border-green-500', 'bg-green-50', 'shadow-inner');
    });
    uploadArea.addEventListener('dragleave', (e) => {
        e.preventDefault();
        if (!uploadArea.contains(e.relatedTarget)) {
            uploadArea.classList.remove('border-green-500', 'bg-green-50', 'shadow-inner');
        }
    });
    uploadArea.addEventListener('drop', (e) => {
        e.preventDefault();
        uploadArea.classList.remove('border-green-500', 'bg-green-50', 'shadow-inner');
        if (e.dataTransfer.files) {
            handleFileUploadAdaptor(e.dataTransfer.files, courseId, progressContainer, onUploadCompleteCallback);
        }
    });
}

// Adaptor to use new uploadMultipleFiles with legacy UI elements
async function handleFileUploadAdaptor(files, courseId, progressContainer, onCompleteCallback) {
     if (!files || files.length === 0) return;

     if (progressContainer) {
         progressContainer.classList.remove('hidden');
         progressContainer.textContent = translationService.t('media.uploading_files');
     }

     try {
         const {successful, failed} = await uploadMultipleFiles(files, courseId);
         if (successful.length && onCompleteCallback) await onCompleteCallback();
         const message = failed.length
             ? failed.map(({file,error}) => file.name + ' · ' + (error.message || translationService.t('common.upload_error'))).join(' / ')
             : translationService.t('common.upload_success_all');
         if (progressContainer) {
             progressContainer.setAttribute('role', failed.length ? 'alert' : 'status');
             progressContainer.textContent = message;
         }
         if (!failed.length) showToast(message);
     } catch {
         if (progressContainer) {
             progressContainer.setAttribute('role','alert');
             progressContainer.textContent = translationService.t('common.upload_error');
         }
     }
}
