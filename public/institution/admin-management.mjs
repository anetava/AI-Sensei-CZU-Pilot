import { LESSON } from './lesson.mjs';
import { assertInstitutionEnvironment } from './firebase-workspace.mjs';

const routeId = /^[a-z0-9][a-z0-9_-]{0,62}$/;
const titleOf = (value, label) => {
  const clean = typeof value === 'string' ? value.trim() : '';
  if (!clean || clean.length > 160) throw new Error(label + ' musí mít 1 až 160 znaků.');
  return clean;
};

function currentUid(auth) {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Znovu se přihlaste.');
  return uid;
}

function checkUid(value) {
  const uid = typeof value === 'string' ? value.trim() : '';
  if (!uid || uid.length > 128 || /[/\u0000-\u001f]/u.test(uid) || /^\.{1,2}$|^__.*__$/u.test(uid)) {
    throw new Error('Zadejte platné UID přihlášeného uživatele.');
  }
  return uid;
}

export async function registerInstitutionIdentity({ db, auth, sdk, hostname }) {
  assertInstitutionEnvironment(db, auth, hostname);
  const uid = currentUid(auth);
  const ref = sdk.doc(db, 'institution_accounts', uid);
  await sdk.runTransaction(db, async tx => {
    const record = await tx.get(ref);
    if (uid !== currentUid(auth)) throw new Error('Přihlášený účet se změnil.');
    if (!record.exists()) tx.set(ref, { registered: true });
  });
}

export function createInstitutionManagement({ db, auth, sdk, hostname, institutionId }) {
  assertInstitutionEnvironment(db, auth, hostname);
  const ownerSession = currentUid(auth);
  if (!routeId.test(institutionId)) throw new Error('Neplatné ID instituce.');
  const org = sdk.doc(db, 'institutions', institutionId);
  const classes = sdk.collection(org, 'classes');
  function session() {
    if (ownerSession !== currentUid(auth)) throw new Error('Přihlášený účet se změnil.');
  }

  return {
    async listClasses() {
      session();
      const rooms = await sdk.getDocsFromServer(classes);
      return rooms.docs.filter(snapshot => routeId.test(snapshot.id))
        .map(snapshot => ({ id: snapshot.id, title: snapshot.data().title }))
        .sort((a, b) => a.title.localeCompare(b.title, 'cs'));
    },
    async classLinks(classId) {
      session();
      if (!routeId.test(classId)) throw new Error('Neplatné ID třídy.');
      const tasks = await sdk.getDocsFromServer(sdk.collection(classes, classId, 'assignments'));
      return tasks.docs.filter(task => routeId.test(task.id)).map(task => ({
        title: task.data().title,
        href: '?' + new URLSearchParams({ institution: institutionId, class: classId, assignment: task.id })
      }));
    },
    async addMember({ uid: suppliedUid, displayName, role }) {
      session();
      const uid = checkUid(suppliedUid);
      const name = titleOf(displayName, 'Jméno');
      if (!['student', 'teacher'].includes(role)) throw new Error('Vyberte roli učitele nebo studenta.');
      const ref = sdk.doc(org, 'members', uid);
      await sdk.runTransaction(db, async tx => {
        session();
        if ((await tx.get(ref)).exists()) throw new Error('Tento účet již je členem instituce.');
        tx.set(ref, { displayName: name, role, classIds: [] });
      });
    },
    async addClass({ classId, title, teacherId }) {
      session();
      if (!routeId.test(classId)) throw new Error('Kód třídy musí mít 1 až 63 znaků a začínat písmenem nebo číslicí.');
      const classTitle = titleOf(title, 'Název třídy');
      const room = sdk.doc(classes, classId);
      const teacher = sdk.doc(org, 'members', checkUid(teacherId));
      const assignment = sdk.doc(room, 'assignments', LESSON.id);
      await sdk.runTransaction(db, async tx => {
        session();
        const [existing, task, member] = await Promise.all([tx.get(room), tx.get(assignment), tx.get(teacher)]);
        if (existing.exists() || task.exists()) throw new Error('Tento kód třídy se již používá.');
        if (member.data()?.role !== 'teacher') throw new Error('Vyberte učitele této instituce.');
        tx.set(room, { title: classTitle, teacherId: teacher.id });
        tx.set(assignment, { lessonId: LESSON.id, title: LESSON.title, instructions: LESSON.objective, published: false });
      });
      return { id: classId, title: classTitle };
    }
  };
}

function slug(title) {
  return title.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-')
    .slice(0, 63).replace(/^-|-$/g, '');
}

export function mountAdminManagement(element, management, view, refresh) {
  if (view.me?.role !== 'admin') return () => {};
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  element.innerHTML = `
    <h2>Třídy a přístup</h2>
    <div class="aw-grid">
      <form class="aw-panel" data-room><h3>Nová třída</h3>
        <label class="aw-field">Název třídy<input class="aw-input" name="title" required maxlength="160"></label>
        <label class="aw-field">Kód v odkazu<input class="aw-input" name="classId" required maxlength="63" pattern="[a-z0-9][a-z0-9_\\-]{0,62}"></label>
        <label class="aw-field">Vyučující<select class="aw-input" name="teacherId" required></select></label>
        <p class="aw-detail">Třída získá koncept lekce Jak ověřit tvrzení AI. Vyučující upraví pokyny a zadá ji studentům.</p>
        <div class="aw-actions"><button class="aw-btn aw-btn-primary">Vytvořit třídu</button></div>
      </form>
      <form class="aw-panel" data-member><h3>Přidat člena</h3>
        <label class="aw-field">Jméno člena<input class="aw-input" name="displayName" required maxlength="160"></label>
        <label class="aw-field">UID uživatele<input class="aw-input" name="uid" required maxlength="128" autocapitalize="off" spellcheck="false"></label>
        <p class="aw-detail">Uživatel se nejprve přihlásí svým testovacím účtem a předá vám své UID.</p>
        <label class="aw-field">Role<select class="aw-input" name="role"><option value="student">Student</option><option value="teacher">Učitel</option></select></label>
        <div class="aw-actions"><button class="aw-btn aw-btn-primary">Přidat člena</button></div>
      </form>
    </div>
    <div class="aw-panel aw-admin-extension"><h3>Odkazy na zadání</h3>
      <label class="aw-field">Třída<select class="aw-input" data-rooms></select></label>
      <div class="aw-actions" data-links></div>
    </div>
    <p class="aw-status" role="status" aria-live="polite" data-status></p>`;
  const roomForm = element.querySelector('[data-room]');
  const memberForm = element.querySelector('[data-member]');
  const roomSelect = element.querySelector('[data-rooms]');
  const links = element.querySelector('[data-links]');
  const status = element.querySelector('[data-status]');
  const teachers = view.members.filter(member => member.role === 'teacher');
  if (!teachers.length) {
    roomForm.elements.teacherId.add(new Option('Nejprve přidejte učitele', ''));
    roomForm.querySelector('button').disabled = true;
  }
  for (const teacher of teachers) roomForm.elements.teacherId.add(new Option(teacher.displayName, teacher.id));
  let manualCode = false;
  roomForm.elements.classId.addEventListener('input', () => { manualCode = Boolean(roomForm.elements.classId.value); }, options);
  roomForm.elements.title.addEventListener('input', () => {
    if (!manualCode) roomForm.elements.classId.value = slug(roomForm.elements.title.value);
  }, options);

  function report(message, error = false) {
    if (listeners.signal.aborted) return;
    status.textContent = message;
    status.dataset.error = String(error);
  }
  let linkRevision = 0;
  async function loadLinks() {
    const revision = ++linkRevision;
    links.replaceChildren();
    if (!roomSelect.value) return;
    const records = await management.classLinks(roomSelect.value);
    if (listeners.signal.aborted || revision !== linkRevision) return;
    if (!records.length) links.textContent = 'Třída zatím nemá žádné zadání.';
    for (const record of records) {
      const anchor = document.createElement('a');
      anchor.textContent = record.title;
      anchor.href = record.href;
      anchor.className = 'aw-btn aw-btn-secondary';
      links.append(anchor);
      if (navigator.clipboard?.writeText) {
        const copy = document.createElement('button');
        copy.type = 'button';
        copy.className = 'aw-btn aw-btn-secondary';
        copy.textContent = 'Kopírovat odkaz';
        copy.setAttribute('aria-label', 'Kopírovat odkaz na zadání ' + record.title);
        copy.addEventListener('click', async () => {
          try {
            await navigator.clipboard.writeText(anchor.href);
            report('Odkaz na zadání byl zkopírován.');
          } catch { report('Odkaz lze zkopírovat z nabídky prohlížeče na názvu zadání.', true); }
        }, options);
        links.append(copy);
      }
    }
  }
  async function loadClasses(selected = view.classRoom?.id) {
    const rooms = await management.listClasses();
    if (listeners.signal.aborted) return;
    roomSelect.replaceChildren();
    if (!rooms.length) roomSelect.add(new Option('Zatím žádné třídy', ''));
    for (const room of rooms) roomSelect.add(new Option(room.title, room.id, false, room.id === selected));
    await loadLinks();
  }
  const problem = error => {
    const message = error?.code === 'permission-denied'
      ? 'Přístup byl odmítnut. Ověřte své oprávnění a při přidání člena také UID a jeho první přihlášení.'
      : error?.code ? 'Operaci se nepodařilo dokončit. Zkontrolujte připojení a obnovte přehled.' : error?.message;
    report(message || 'Operaci se nepodařilo dokončit.', true);
  };
  roomSelect.addEventListener('change', () => { loadLinks().catch(problem); }, options);
  loadClasses().catch(problem);

  for (const form of [roomForm, memberForm]) {
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const button = form.querySelector('button');
      if (button.disabled) return;
      button.disabled = true;
      report('Ukládání…');
      const values = Object.fromEntries(new FormData(form));
      try {
        if (form === roomForm) {
          const room = await management.addClass(values);
          form.reset();
          manualCode = false;
          await loadClasses(room.id);
          report('Třída byla vytvořena. Odkaz na zadání najdete u vybrané třídy.');
        } else {
          await management.addMember(values);
          if (!listeners.signal.aborted) await refresh('Člen byl přidán do instituce.');
        }
      } catch (error) { problem(error); }
      finally { if (!listeners.signal.aborted) button.disabled = false; }
    }, options);
  }
  return () => listeners.abort();
}
