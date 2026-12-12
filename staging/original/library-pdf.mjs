// File contents stay in this browser. The preview metadata uses the normal teacher library shape.
const databaseName = 'ante-original-preview-files-v1';
const maxBytes = 2 * 1024 * 1024;

export async function inspectPdf(file) {
  if (!(file instanceof Blob) || typeof file.name !== 'string' || !/\.pdf$/i.test(file.name)
      || !file.name.trim() || file.name.length > 200 || /[/\\\u0000-\u001f]/.test(file.name)) {
    throw Error('Vyberte soubor s příponou PDF.');
  }
  if (!file.size || file.size > maxBytes) throw Error('Testovací knihovna přijímá PDF do 2 MB.');
  if (!globalThis.pdfjsLib) throw Error('Čtečka PDF se nenačetla. Obnovte stránku a zkuste to znovu.');
  const bytes = await file.arrayBuffer();
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  const task = globalThis.pdfjsLib.getDocument({data: bytes, isEvalSupported: false, stopAtErrors: true});
  try {
    const pdf = await task.promise;
    if (!pdf.numPages) throw Error();
    await pdf.getPage(1);
    return {pages: pdf.numPages, digest: Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('')};
  } catch {
    throw Error('PDF se nepodařilo otevřít. Zvolte čitelný dokument bez hesla.');
  } finally { await task.destroy(); }
}

function openFiles() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => request.result.createObjectStore('pdfs');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function pdfBytes(mode, operation) {
  const database = await openFiles();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction('pdfs', mode);
      const request = operation(transaction.objectStore('pdfs'));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error || Error('Místní knihovnu se nepodařilo změnit.'));
    });
  } finally { database.close(); }
}
