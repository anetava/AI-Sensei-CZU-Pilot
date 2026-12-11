// The Linhart demonstration only uses synthetic records on this browser's origin.
import { LESSON } from './lesson.mjs';

export const LESSON_ID = LESSON.id;
export const LESSON_TITLE = LESSON.title;
export const DEMO_SCOPE = Object.freeze({ institutionId: 'linhart', classId: 'digitalni-gramotnost', assignmentId: 'overeni-zdroju' });
const classId = DEMO_SCOPE.classId;
const actors = {
  admin: { id: 'demo-admin', displayName: 'Správce ukázkové školy', role: 'admin', classIds: [] },
  teacher: { id: 'demo-teacher', displayName: 'Ukázkový učitel', role: 'teacher', classIds: [classId] },
  student: { id: 'demo-student', displayName: 'Ukázkový student', role: 'student', classIds: [classId] }
};

function initialState(name) {
  return {
    version: 1,
    name,
    instructions: 'Ověřte tvrzení vytvořené umělou inteligencí. U každého zdroje zvažte, kdo jej vydal a jaký důkaz nabízí.',
    published: false, enrolled: true, submission: null, progress: null
  };
}

export function institutionName(value) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > 160) throw new Error('Zadejte název instituce o délce 1 až 160 znaků.');
  return value.trim();
}

export const accents = Object.freeze({ forest: 'Lesní zelená', indigo: 'Indigová', sea: 'Mořská modrá' });

export function teachingPreferences({ accent = 'forest', monogram = '', paused = false } = {}) {
  if (!Object.hasOwn(accents, accent) || typeof monogram !== 'string' || monogram.trim().length > 6 || typeof paused !== 'boolean') {
    throw new Error('Zkontrolujte barvu, zkratku a nastavení AI.');
  }
  return { accent, monogram: monogram.trim(), paused };
}

export function assignmentInstructions(value) {
  if (typeof value !== 'string' || value.trim().length > 4000) throw new Error('Pokyny mohou mít nejvýše 4 000 znaků.');
  return value.trim();
}

export function validatedResult(value) {
  const valid = value?.lessonId === LESSON_ID && value.completed === true &&
    ['guided', 'challenge'].includes(value.path) && value.total === 3 &&
    Number.isInteger(value.correct) && value.correct >= 0 && value.correct <= 3 &&
    value.score === Math.round(100 * value.correct / 3);
  if (!valid) throw new Error('Výsledek této lekce nelze uložit.');
  return { lessonId: LESSON_ID, completed: true, path: value.path, correct: value.correct, total: 3, score: value.score };
}

export function validatedProgress(value) {
  const valid = value?.lessonId === LESSON_ID && value.version === 1 &&
    Number.isInteger(value.page) && value.page >= 0 && value.page <= 3 &&
    Array.isArray(value.answers) && value.answers.length === 3 &&
    value.answers.every(answers => Array.isArray(answers) && answers.length <= 3 &&
      answers.every(id => [0, 1, 2].includes(id)) && new Set(answers).size === answers.length);
  if (!valid) throw new Error('Rozpracovanou lekci nelze uložit.');
  return { version: 1, lessonId: LESSON_ID, page: value.page, answers: value.answers.map(v => [...v]) };
}

export function waitingAssignment(id) {
  return { id, title: '', instructions: '', lessonId: null, published: false };
}

const permissionError = () => new Error('Tato role nemá k požadované akci přístup.');

export function createDemoWorkspace({ storage = globalThis.localStorage, locks = globalThis.navigator?.locks, cabinetDemo = false } = {}) {
  const institutionId = cabinetDemo ? 'horizont' : DEMO_SCOPE.institutionId;
  const defaultName = cabinetDemo ? 'Akademie Horizont' : 'Linhartova akademie';
  const storageKey = 'ante:institution-demo:v1:' + institutionId;
  let role;
  function read() {
    const raw = storage.getItem(storageKey);
    if (raw === null) return initialState(defaultName);
    const data = JSON.parse(raw);
    if (data.version !== 1) throw new Error('Tato verze ukázkových dat není podporována.');
    return data;
  }

  function withStorageLock(action) {
    const apply = async () => action();
    return locks ? locks.request(storageKey, apply) : Promise.resolve().then(apply);
  }

  function write(requiredRole, change) {
    if (role !== requiredRole) return Promise.reject(permissionError());
    return withStorageLock(() => {
      const current = read();
      change(current);
      storage.setItem(storageKey, JSON.stringify(current));
    });
  }

  function requirePublished(state) {
    if (!state.enrolled || !state.published) throw permissionError();
  }

  return {
    mode: 'demo',
    resetDemo() {
      return withStorageLock(() => storage.removeItem(storageKey));
    },
    async load(requestedRole = role || 'teacher') {
      if (!Object.hasOwn(actors, requestedRole)) throw permissionError();
      role = requestedRole;
      const state = read();
      const canSeeClass = role !== 'student' || state.enrolled;
      const student = { ...actors.student, classIds: state.enrolled ? [classId] : [] };
      const roster = [{...actors.admin, classIds: []}, {...actors.teacher, classIds: [classId]}, student];
      const assignment = {
        id: DEMO_SCOPE.assignmentId, title: LESSON_TITLE, lessonId: LESSON_ID,
        instructions: state.instructions, published: state.published
      };
      return {
        institution: { id: institutionId, name: state.name, teaching: teachingPreferences(state.teaching) },
        me: roster.find(member => member.role === role),
        classRoom: canSeeClass ? { id: classId, title: 'Digitální gramotnost', teacherId: actors.teacher.id } : null,
        assignment: !canSeeClass ? null : role === 'student' && !state.published ? waitingAssignment(assignment.id) : assignment,
        members: role === 'admin' ? roster : [],
        submissions: canSeeClass && state.submission ? [state.submission] : [],
        progress: role === 'student' && canSeeClass && state.published ? state.progress : null
      };
    },
    publishAssignment() {
      return write('teacher', state => { state.published = true; });
    },
    updateInstructions(value) {
      return write('teacher', state => {
        if (state.published) throw new Error('Pokyny ke zveřejněnému zadání již nelze upravit.');
        state.instructions = assignmentInstructions(value);
      });
    },
    saveProgress(progress) {
      return write('student', state => {
        requirePublished(state);
        if (!state.submission) state.progress = validatedProgress(progress);
      });
    },
    submitResult(result) {
      return write('student', state => {
        requirePublished(state);
        if (!state.submission) state.submission = {
          studentId: actors.student.id, displayName: actors.student.displayName,
          result: validatedResult(result), submittedAt: new Date().toISOString()
        };
      });
    },
    setTeachingPreferences(input) {
      return write('admin', state => { state.teaching = teachingPreferences(input); });
    },
    renameInstitution(value) {
      return write('admin', state => { state.name = institutionName(value); });
    },
    setEnrollment(studentId, enrolled) {
      return write('admin', state => {
        if (studentId !== actors.student.id || typeof enrolled !== 'boolean') throw new Error('Neplatná změna zápisu.');
        state.enrolled = enrolled;
      });
    }
  };
}
