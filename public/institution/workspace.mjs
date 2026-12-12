import { accents, teachingPreferences } from './data.mjs';
import { LESSON, lessonResult, mountLesson, restoreProgress } from './lesson.mjs';

const roles = { teacher: 'Učitel', student: 'Student', admin: 'Správce' };
const roleHeadings = {
  teacher: ['Učitelský kabinet', 'Připravte zadání pro třídu a sledujte, jak studenti pracují se zdroji.'],
  student: ['Moje výuka', 'Tady najdete své zadání, rozpracovanou lekci a výsledek po dokončení.'],
  admin: ['Správa instituce', 'Upravte název instituce a spravujte zařazení studentů do třídy.'],
};

function html(value) {
  return String(value ?? '').replace(/[&<>"']/g, char =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

function initials(name) {
  return String(name || '').trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toLocaleUpperCase('cs');
}

function action(name, label, secondary = false, arrow = false) {
  return `<button type="button" class="aw-btn aw-btn-${secondary ? 'secondary' : 'primary'}" data-act="${name}">${label}${arrow ? ' <span class="aw-arrow" aria-hidden="true">→</span>' : ''}</button>`;
}

function panelHeading(title, count) {
  return `<div class="aw-panel-heading"><h2>${title}</h2>${count === undefined ? '' : `<span class="aw-count">${html(count)}</span>`}</div>`;
}

function detailList(rows) {
  return `<dl class="aw-definition">${rows.map(([label, value]) => `<dt>${label}</dt><dd>${html(value)}</dd>`).join('')}</dl>`;
}

function chartArt() {
  return `<div class="aw-visual" aria-hidden="true">
    <div class="aw-chart"><div class="aw-chart-cap"><span>Školní výkaz</span><i></i></div>
      <div class="aw-plot"><i>50 %</i><i>75 %</i></div><div class="aw-chart-lines"></div>
    </div><div class="aw-lens"></div>
  </div>`;
}

function feature({ label, topic, title, summary, actions, art = true }) {
  return `<section class="aw-feature${art ? '' : ' aw-feature-plain'}"><div class="aw-feature-copy">
    <div class="aw-topic"><b>${html(label)}</b>${html(topic)}</div>
    <h2>${html(title)}</h2><p class="aw-summary">${html(summary)}</p>
    ${actions ? `<div class="aw-actions">${actions}</div>` : ''}
    </div>${art ? chartArt() : ''}</section>`;
}

function lessonCard(snapshot, kind) {
  const { assignment, classRoom, progress, submissions } = snapshot;
  const student = kind === 'student';
  if (!classRoom || !assignment || (student && !assignment.published)) {
    const title = !classRoom ? 'Čekáte na zařazení do třídy' : 'Třída zatím nemá zadání';
    const summary = !classRoom ? 'Po zařazení správcem tu uvidíte materiály své třídy.'
      : student ? 'Lekce se zde objeví, jakmile ji učitel zadá.' : 'Pro tuto třídu zatím není připravena žádná lekce.';
    return feature({ label: student ? 'Moje zadání' : 'Zadání třídy', topic: classRoom?.title, title, summary, art: false, actions: action('refresh', 'Obnovit přehled', true) });
  }
  const supported = assignment.lessonId === LESSON.id;
  const completed = student && Boolean(submissions?.length);
  const readyToSubmit = student && !completed && Boolean(lessonResult(restoreProgress(progress)));
  const cta = student
    ? (completed ? action('show-result', 'Zobrazit výsledek', false, true) : supported ? action('start', readyToSubmit ? 'Odevzdat dokončenou lekci' : progress ? 'Pokračovat v lekci' : 'Otevřít lekci', false, true) : '')
    : (assignment.published ? action('refresh', 'Obnovit výsledky', true) : supported ? action('publish', 'Zadat lekci třídě', false, true) : '');
  const summary = !supported ? 'Tento formát lekce zde zatím nelze otevřít.'
    : student ? 'Porovnáte tvrzení AI se školním výkazem a rozhodnete, co z údajů skutečně vyplývá.'
    : 'Studenti porovnají tvrzení AI se školním výkazem a rozhodnou, co z údajů skutečně vyplývá.';
  return feature({
    label: student ? completed ? 'Dokončeno' : progress ? 'Rozpracováno' : 'Zadáno' : assignment.published ? 'Zadáno třídě' : 'Koncept lekce',
    topic: supported ? 'AI a práce se zdroji' : '',
    title: assignment.title || (supported ? LESSON.title : 'Lekce'),
    summary, actions: cta, art: supported,
  });
}

function pathLabel(path) {
  return ({ guided: 'S vedením', challenge: 'Samostatná výzva' })[path] || 'Neuvedena';
}

function resultsPanel(snapshot) {
  const { submissions = [], unreadableSubmissionCount = 0 } = snapshot;
  const results = submissions.map(({ displayName, result }) => `<li>
    <span class="aw-avatar" aria-hidden="true">${html(initials(displayName))}</span>
    <div class="aw-row-main"><b>${html(displayName || 'Student')}</b><small>${html(pathLabel(result.path))} · Správně napoprvé ${html(result.correct)} z ${html(result.total)}</small></div>
    <div class="aw-result">${html(result.score)} %</div></li>`).join('');
  return `<section class="aw-panel">${panelHeading('Výsledky studentů', submissions.length)}
    ${results ? `<ul class="aw-list">${results}</ul>` : `<div class="aw-empty"><strong>Zatím žádné odevzdání</strong>
    <p class="aw-detail">Po dokončení lekce tu uvidíte výsledek studenta a cestu, kterou prošel.</p></div>`}
    ${unreadableSubmissionCount ? `<p class="aw-detail">Výsledky v nerozpoznaném formátu: ${html(unreadableSubmissionCount)}.</p>` : ''}</section>`;
}

function instructionsPanel(snapshot, editable) {
  const { assignment } = snapshot;
  return `<section class="aw-panel">${panelHeading('Pokyny k zadání')}
    <p class="aw-detail aw-note">${html(assignment?.instructions || 'Učitel nepřidal doplňující pokyny.')}</p>
    ${editable ? `<div class="aw-actions">${action('edit', 'Upravit pokyny', true)}</div>` : ''}</section>`;
}

function teacherDashboard(snapshot) {
  const draft = snapshot.assignment && !snapshot.assignment.published;
  return lessonCard(snapshot, 'teacher') + `<div class="aw-grid">${resultsPanel(snapshot)}${snapshot.assignment ? instructionsPanel(snapshot, draft) : ''}</div>`;
}

function studentDashboard(snapshot) {
  const { classRoom, assignment, submissions } = snapshot;
  const result = submissions?.[0]?.result;
  const resultPanel = result ? `<section id="aw-result" tabindex="-1" class="aw-panel">
    ${panelHeading('Výsledek lekce')}<div class="aw-progress-result">${html(result.score)} %</div>
    <p class="aw-detail">Počet správných odpovědí na první pokus: ${html(result.correct)} z ${html(result.total)}. Studijní cesta: ${html(pathLabel(result.path))}.</p></section>` : '';
  const mine = `<section class="aw-panel">${panelHeading('Moje třída')}
    ${detailList([['Třída', classRoom?.title || 'Čekáte na zařazení'], ['Student', snapshot.me.displayName]])}</section>`;
  return lessonCard(snapshot, 'student') + `<div class="aw-grid">${resultPanel || (assignment?.published ? instructionsPanel(snapshot, false) : mine)}${resultPanel ? instructionsPanel(snapshot, false) : assignment?.published ? mine : ''}</div>`;
}

function adminDashboard(snapshot, cabinetDemo) {
  const { institution, members = [], classRoom } = snapshot;
  const prefs = teachingPreferences(institution.teaching);
  const rows = members.map(person => `<li><span class="aw-avatar" aria-hidden="true">${html(initials(person.displayName))}</span>
    <div class="aw-row-main"><b>${html(person.displayName)}</b><small>${html(roles[person.role] || person.role)}</small></div>
    ${person.role === 'student' && classRoom ? `<label class="aw-check"><input type="checkbox" data-enrollment="${html(person.id)}"
      aria-label="Zařazení do třídy pro osobu ${html(person.displayName)}" ${person.classIds?.includes(classRoom.id) ? 'checked' : ''}>Ve třídě</label>` : ''}
    </li>`).join('');
  const leadership = cabinetDemo ? '<div class="aw-actions"><a class="aw-btn aw-btn-primary" href="../?previewRole=director&amp;institution=horizont&amp;schoolDesk=leadership#leadership">Vedení školy</a></div>' : '';
  return `${leadership}<div class="aw-grid aw-grid-admin"><section class="aw-panel">${panelHeading('Členové instituce', members.length)}
    ${classRoom ? `<p class="aw-detail aw-list-intro">Zařazení do třídy <strong>${html(classRoom.title)}</strong></p>` : ''}
    ${rows ? `<ul class="aw-list">${rows}</ul>` : '<p class="aw-detail">Žádní členové k zobrazení.</p>'}
    </section><section class="aw-panel">${panelHeading('Nastavení instituce')}
    <form data-form="rename"><label class="aw-field" for="aw-name">Název instituce</label>
    <input class="aw-input" id="aw-name" name="name" required maxlength="160" value="${html(institution.name)}">
    <div class="aw-actions"><button type="submit" class="aw-btn aw-btn-primary">Uložit název</button></div></form>
    <form data-form="teaching" class="aw-preferences"><h3>Vzhled a nástroje výuky</h3>
      <label class="aw-field">Zkratka instituce<input class="aw-input" name="monogram" maxlength="6" value="${html(prefs.monogram)}"></label>
      <label class="aw-field">Barva instituce<select class="aw-input" name="accent">${Object.entries(accents).map(([id,label]) => `<option value="${id}" ${id === prefs.accent ? 'selected' : ''}>${label}</option>`).join('')}</select></label>
      <label class="aw-check"><input type="checkbox" name="paused" ${prefs.paused ? 'checked' : ''}>Pozastavit AI návrhy zadání pro tuto instituci</label>
      <p class="aw-detail">Návrhy s modelem vyžadují také povolení provozovatele.</p>
      <div class="aw-actions"><button class="aw-btn aw-btn-primary">Uložit nastavení výuky</button></div>
    </form></section></div>`;
}

function roleHeader(snapshot, demo, signOut) {
  const role = snapshot.me.role;
  const tools = demo ? `<span class="aw-mode">Ukázkové role</span><div class="aw-roles" role="group" aria-label="Vyzkoušet ukázkovou roli">
    ${Object.entries(roles).map(([id, label]) => `<button type="button" class="aw-role" data-role="${id}" aria-pressed="${id === role}">${label}</button>`).join('')}</div>` : `<span class="aw-mode aw-signed">${html(snapshot.me.displayName)} · ${html(roles[role])}</span>${signOut ? '<button type="button" data-act="signout" class="aw-quiet">Odhlásit se</button>' : ''}`;
  return `<header class="aw-header"><div class="aw-header-inner"><div class="aw-unit">
    <div class="aw-brand" aria-label="ANTE Studio"><span class="aw-mark" aria-hidden="true"></span><span class="aw-word"><strong>ANTE Studio</strong></span></div>
    <span class="aw-org">${snapshot.institution.teaching?.monogram ? `<b class="aw-monogram">${html(snapshot.institution.teaching.monogram)}</b> ` : ''}${html(snapshot.institution.name)}</span></div><div class="aw-header-tools"><ante-theme-switch></ante-theme-switch>${tools}</div></div></header>`;
}

function roleIntro(snapshot) {
  const [title, subtitle] = roleHeadings[snapshot.me.role];
  return `<header class="aw-intro"><div><h1>${title}</h1><p class="aw-lede">${subtitle}</p></div>
    ${snapshot.classRoom?.title ? `<span class="aw-tag">Třída · ${html(snapshot.classRoom.title)}</span>` : ''}</header>`;
}

function attachInstructionSuggestions(dialog, scope, suggestInstructions) {
  const editor = dialog.querySelector('textarea[name="instructions"]');
  const section = document.createElement('section');
  section.className = 'aw-suggestion';
  section.setAttribute('aria-label', 'Návrh diferencovaných pokynů');
  section.innerHTML = `<button class="aw-btn aw-btn-secondary" type="button" data-request>Navrhnout diferencované pokyny</button>
    <p class="aw-suggestion-hint">Odešle se aktuální text pokynů k tomuto zadání. Neuvádějte osobní údaje studentů.</p>
    <p role="status" aria-live="polite" data-suggestion-status></p>
    <div class="aw-proposal" hidden>
      <h3 tabindex="-1" data-proposal-title></h3><div class="aw-proposal-text" data-proposal-text></div>
      <div class="aw-actions"><button type="button" class="aw-btn aw-btn-secondary" data-dismiss>Zahodit návrh</button>
      <button type="button" class="aw-btn aw-btn-primary" data-apply>Nahradit pokyny návrhem</button></div>
    </div>`;
  editor.after(section);
  const request = section.querySelector('[data-request]');
  const notice = section.querySelector('[data-suggestion-status]');
  const proposal = section.querySelector('.aw-proposal');
  const title = section.querySelector('[data-proposal-title]');
  const output = section.querySelector('[data-proposal-text]');

  request.addEventListener('click', async () => {
    if (request.disabled) return;
    const instructions = editor.value.trim();
    if (!instructions) {
      notice.textContent = 'Nejprve napište výchozí pokyny do textového pole.';
      editor.focus();
      return;
    }
    request.disabled = true;
    notice.textContent = 'Připravuji návrh ke kontrole…';
    try {
      const result = await suggestInstructions({ ...scope, instructions });
      if (!dialog.isConnected || !dialog.open) return;
      if (typeof result?.instructions !== 'string' || !result.instructions.trim() ||
          result.instructions.length > editor.maxLength || typeof result.simulated !== 'boolean') {
        throw new Error('Neplatný formát návrhu.');
      }
      title.textContent = result.simulated ? 'Simulovaný návrh pro testování' : 'Návrh vytvořený AI';
      output.textContent = result.instructions.trim();
      proposal.hidden = false;
      notice.textContent = 'Přečtěte si návrh a rozhodněte, zda jím nahradíte text v poli.';
      title.focus();
    } catch (error) {
      if (!dialog.isConnected || !dialog.open) return;
      const code = String(error?.code || '').split('/').pop();
      notice.textContent = code === 'resource-exhausted' ? 'Limit pro vytváření návrhů byl vyčerpán. Ve svém textu můžete pokračovat ručně.'
        : code === 'unavailable' || code === 'deadline-exceeded' ? 'Služba neodpověděla. Zkontrolujte připojení a zkuste návrh vytvořit později.'
        : code === 'permission-denied' || code === 'unauthenticated' ? 'Pro tento účet není tvorba návrhů dostupná.'
        : 'Návrh se nepodařilo získat. Pokyny můžete dále upravovat nebo akci zopakovat.';
    } finally { request.disabled = !proposal.hidden; }
  });

  function clearProposal(message) {
    output.textContent = '';
    proposal.hidden = true;
    request.disabled = false;
    notice.textContent = message;
  }
  section.querySelector('[data-dismiss]').addEventListener('click', () => {
    clearProposal('Návrh byl zahozen.');
    request.focus();
  });
  section.querySelector('[data-apply]').addEventListener('click', () => {
    editor.value = output.textContent;
    clearProposal('Návrh je v textovém poli. Můžete jej upravit a poté zvolit Uložit pokyny.');
    editor.focus();
  });
}

/** Mount into an empty container. Live callers pass an authenticated store and omit demo. */
export async function mountWorkspace(store, container, { demo = false, initialDemoRole, onSignOut, mountAdminPanel, suggestInstructions } = {}) {
  let snapshot;
  let disposed = false;
  let activeLesson;
  let pendingResult;
  let disposeAdminPanel;
  let writeQueue = Promise.resolve();
  let busy = false;

  function status(message, error = false) {
    const notice = container.querySelector('.aw-status');
    if (!notice) return;
    notice.dataset.error = String(error);
    notice.textContent = message;
  }

  function retireLesson() {
    activeLesson?.();
    activeLesson = null;
  }

  function paint() {
    if (disposed) return;
    retireLesson();
    disposeAdminPanel?.();
    disposeAdminPanel = null;
    pendingResult = null;
    const role = snapshot.me.role;
    if (!Object.hasOwn(roles, role)) throw new Error('Účet nemá přidělenou podporovanou roli.');
    const dashboard = role === 'teacher' ? teacherDashboard(snapshot) : role === 'admin' ? adminDashboard(snapshot, demo && container.dataset.demoRoot === 'cabinet') : studentDashboard(snapshot);
    const addAdminPanel = !demo && role === 'admin' && typeof mountAdminPanel === 'function';
    container.innerHTML = `<div class="aw-shell" data-accent="${html(teachingPreferences(snapshot.institution.teaching).accent)}"><a class="aw-skip" href="#aw-main">Přejít na obsah</a>
      ${roleHeader(snapshot, demo, onSignOut)}<main id="aw-main" tabindex="-1" class="aw-body"><div class="aw-status" role="status" aria-live="polite"></div>
      <div data-content>${roleIntro(snapshot)}${dashboard}${addAdminPanel ? '<section class="aw-panel aw-admin-extension" data-admin-extension></section>' : ''}</div></main>
      <footer class="aw-foot"><div class="aw-foot-inner"><span>ANTE Studio</span><div class="aw-foot-tools">${demo ? '<span>Fiktivní data v tomto prohlížeči</span><button type="button" class="aw-quiet" data-act="reset">Obnovit ukázku</button>' : '<span>Pracovní prostředí instituce</span>'}</div></div></footer></div>`;
    if (addAdminPanel) disposeAdminPanel = mountAdminPanel(container.querySelector('[data-admin-extension]'), store, snapshot, async message => {
      await load();
      if (message) status(message);
    });
  }

  async function load(role) {
    const next = demo ? await store.load(role || snapshot?.me.role || 'teacher') : await store.load();
    if (disposed) return;
    snapshot = next;
    paint();
  }

  function enqueue(operation) {
    const task = writeQueue.then(operation);
    // Keep a failed write from blocking the next save or a retry.
    writeQueue = task.catch(() => {});
    return task;
  }

  async function run(operation, { dialog } = {}) {
    if (busy || disposed) return;
    busy = true;
    try {
      await writeQueue;
      if (!disposed) await operation();
    } catch (error) {
      if (disposed) return;
      const message = error?.message || 'Změnu se nepodařilo uložit. Zkuste to znovu.';
      if (dialog?.open) {
        const notice = dialog.querySelector('[data-dialog-error]');
        if (notice) notice.textContent = message;
      } else {
        status(message, true);
      }
    } finally { busy = false; }
  }

  function reportSaveError(error) {
    if (!disposed && activeLesson) status(error?.message || 'Průběh se nepodařilo uložit.', true);
  }

  async function submitResult(result) {
    pendingResult = result;
    await enqueue(() => store.submitResult(result));
    pendingResult = null;
    if (!disposed && activeLesson) {
      status('Výsledek byl odevzdán a je dostupný učiteli.');
      const retry = container.querySelector('[data-act="retry-submit"]');
      if (retry) retry.hidden = true;
    }
  }

  function startLesson() {
    if (snapshot.me.role !== 'student' || !snapshot.assignment?.published || snapshot.assignment.lessonId !== LESSON.id) return;
    status('');
    const content = container.querySelector('[data-content]');
    content.innerHTML = `<div class="aw-bar">${action('back', 'Zpět na přehled', true)}
      <button type="button" class="aw-btn aw-btn-secondary" data-act="retry-submit" hidden>Znovu odevzdat</button></div><div data-lesson></div>`;
    function complete(result) {
      return submitResult(result).catch(error => {
        reportSaveError(error);
        const retry = container.querySelector('[data-act="retry-submit"]');
        if (retry) retry.hidden = false;
      });
    }
    activeLesson = mountLesson(content.querySelector('[data-lesson]'), {
      progress: snapshot.progress,
      onProgress: progress => {
        snapshot.progress = progress;
        return enqueue(() => store.saveProgress(progress)).catch(reportSaveError);
      },
      onComplete: complete,
    });
    const recovered = lessonResult(restoreProgress(snapshot.progress));
    if (recovered && !snapshot.submissions.length) void complete(recovered);
    content.querySelector('[data-act="back"]').focus();
  }

  function openDialog(mode) {
    const { assignment, classRoom } = snapshot;
    const resetting = mode === 'reset';
    const editing = mode === 'edit';
    if (resetting) {
      if (!demo) return;
    } else if (snapshot.me.role !== 'teacher' || !assignment || assignment.published) {
      return;
    }
    const dialog = document.createElement('dialog');
    dialog.className = 'aw-dialog';
    dialog.setAttribute('aria-labelledby', 'aw-dialog-title');
    const config = resetting
      ? { title: 'Vrátit ukázku na začátek?', description: 'Smažou se výsledky, rozpracovaná lekce, úpravy pokynů i změny instituce v tomto prohlížeči. Ukázka se znovu otevře v roli učitele.', form: 'reset', confirm: 'Obnovit ukázku' }
      : editing
        ? { title: 'Pokyny pro studenty', description: 'Doplňte, na co se mají studenti při práci soustředit.', form: 'instructions', confirm: 'Uložit pokyny' }
        : { title: 'Zadat lekci třídě?', description: `Studenti třídy <strong>${html(classRoom.title)}</strong> získají přístup k lekci <strong>${html(assignment.title)}</strong>.`, form: 'publish', confirm: 'Zadat lekci' };
    dialog.innerHTML = `<h2 id="aw-dialog-title">${config.title}</h2><p>${config.description}</p>
      <form data-form="${config.form}">
      ${editing ? `<label class="aw-field" for="aw-instructions">Pokyny k zadání</label><textarea class="aw-input" name="instructions" id="aw-instructions" maxlength="4000">${html(assignment.instructions)}</textarea>` : ''}
      <p data-dialog-error role="alert"></p>
      <div class="aw-actions">${action('cancel', 'Zrušit', true)}<button class="aw-btn aw-btn-primary" type="submit">${config.confirm}</button></div></form>`;
    if (editing && !demo && store.mode === 'firebase' && snapshot.institution.aiDraftsEnabled === true &&
        typeof suggestInstructions === 'function') {
      attachInstructionSuggestions(dialog, { institutionId: snapshot.institution.id, classId: classRoom.id, assignmentId: assignment.id }, suggestInstructions);
    }
    container.querySelector('.aw-shell').append(dialog);
    dialog.addEventListener('close', () => dialog.remove(), { once: true });
    dialog.showModal();
  }

  function click(event) {
    const button = event.target.closest('button');
    if (!button || !container.contains(button)) return;
    const name = button.dataset.act;
    if (button.dataset.role && demo) {
      if (snapshot.me.role === button.dataset.role) return;
      void run(async () => { await load(button.dataset.role); container.querySelector(`[data-role="${button.dataset.role}"]`)?.focus(); });
    } else if (['refresh', 'back'].includes(name)) {
      void run(async () => { await load(); if (name === 'refresh') status('Přehled je aktuální.'); container.querySelector('main')?.focus(); });
    } else if (name === 'edit' || name === 'publish' || name === 'reset') {
      openDialog(name);
    } else if (name === 'cancel') {
      button.closest('dialog')?.close();
    } else if (name === 'start') {
      startLesson();
    } else if (name === 'show-result') {
      container.querySelector('#aw-result')?.focus();
    } else if (name === 'retry-submit' && pendingResult) {
      void run(() => submitResult(pendingResult));
    } else if (name === 'signout' && onSignOut) {
      void run(() => onSignOut());
    }
  }

  function submit(event) {
    const form = event.target;
    if (!form.matches('form[data-form]')) return;
    event.preventDefault();
    const dialog = form.closest('dialog');
    const data = new FormData(form);
    void run(async () => {
      let message;
      switch (form.dataset.form) {
        case 'reset':
          if (!demo) return;
          await store.resetDemo();
          message = 'Ukázka je připravena od začátku.';
          break;
        case 'publish': await store.publishAssignment(); message = 'Lekce byla zadána třídě.'; break;
        case 'instructions': await store.updateInstructions(String(data.get('instructions')).trim()); message = 'Pokyny k zadání byly uloženy.'; break;
        case 'teaching':
          await store.setTeachingPreferences({monogram: String(data.get('monogram') ?? ''), accent: String(data.get('accent')), paused: data.has('paused')});
          message = 'Nastavení výuky bylo uloženo.';
          break;
        case 'rename': await store.renameInstitution(String(data.get('name')).trim()); message = 'Název instituce byl uložen.'; break;
        default: return;
      }
      dialog?.close();
      await load(form.dataset.form === 'reset' ? 'teacher' : undefined);
      status(message);
      container.querySelector('main')?.focus();
    }, { dialog });
  }

  function change(event) {
    const input = event.target.closest('[data-enrollment]');
    if (!input) return;
    const enrolled = input.checked;
    if (busy) {
      input.checked = !enrolled;
      return;
    }
    input.disabled = true;
    void run(async () => {
      try {
        await store.setEnrollment(input.dataset.enrollment, enrolled);
      } catch (error) {
        input.checked = !enrolled;
        throw error;
      } finally {
        input.disabled = false;
      }
      await load();
      status(enrolled ? 'Student byl zařazen do třídy.' : 'Zařazení studenta do třídy bylo odebráno.');
      container.querySelector('main')?.focus();
    });
  }

  await load(demo && initialDemoRole === 'admin' ? 'admin' : undefined);
  container.addEventListener('click', click);
  container.addEventListener('submit', submit);
  container.addEventListener('change', change);
  return () => {
    disposed = true;
    retireLesson();
    disposeAdminPanel?.();
    container.removeEventListener('click', click);
    container.removeEventListener('submit', submit);
    container.removeEventListener('change', change);
    container.replaceChildren();
  };
}

const demoRoot = typeof document === 'undefined' ? null : document.querySelector('[data-demo-root]');
if (demoRoot) {
  import('./data.mjs')
    .then(({ createDemoWorkspace }) => mountWorkspace(createDemoWorkspace({cabinetDemo: demoRoot.dataset.demoRoot === 'cabinet'}), demoRoot, { demo: true, initialDemoRole: new URLSearchParams(location.search).get('role') || (location.hash==='#admin'?'admin':null) }))
    .catch(error => { demoRoot.textContent = error?.message || 'Ukázku se nepodařilo načíst. Obnovte stránku.'; });
}
