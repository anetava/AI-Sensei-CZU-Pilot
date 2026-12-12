import {inspectPdf,pdfBytes} from './library-pdf.mjs';
import {careerAccounts,schoolLabDocuments} from './school-labs.mjs';
import { learningRollup } from '../../functions/src/school-rollup.ts';
import { demoPeople, schoolAccounts, schoolFixtures, schoolId, professionalSchoolDocuments } from './professional-school.mjs';
import {lessonPassages,lessonTutor} from '../../functions/src/lesson-tutor.ts';
import { sampleCourses } from './sample-courses.mjs';

// Local test accounts and documents for the private original-UI preview only.
// This module is substituted at build time. It does not initialize Firebase.
const databaseKey = 'ante-original-preview-documents-v1';
const accountKey = 'ante-original-preview-account-v1';
const courseEditionKey = 'ante-original-preview-courses-edition';
const rooms = 'ukazkova-trida';
export const previewPassword = 'Ukazka-ANTE';
export const accounts = Object.freeze({...schoolAccounts,...careerAccounts});
export class Timestamp {
  constructor(seconds, nanoseconds = 0) {
    this.seconds = seconds;
    this.nanoseconds = nanoseconds;
  }
  static fromDate(value) {
    return new Timestamp(
      Math.floor(value.getTime() / 1000),
      value.getMilliseconds() * 1e6,
    );
  }
  static now() {
    return Timestamp.fromDate(new Date());
  }
  toDate() {
    return new Date(this.toMillis());
  }
  toMillis() {
    return this.seconds * 1000 + this.nanoseconds / 1e6;
  }
  valueOf() {
    return this.toMillis();
  }
}
function fixtures() {
  const { professor, student } = accounts;
  const now = Timestamp.now();
  const records = {...professionalSchoolDocuments(now),...schoolLabDocuments()};
  records['lessons/overeni-zdroje'] = {
    id: 'overeni-zdroje',
    title: 'Jak ověřit zdroj',
    topic: 'Práce s informacemi',
    ownerId: professor.uid,
    assignedToGroups: [rooms],
    isPublished: true,
    createdAt: now,
    materials: [],
    text_content:
      '## Ověřte tvrzení\n\nVyberte jedno tvrzení z poslední výuky. Najděte **původní zdroj**, zjistěte jeho autora a připravte jednu otázku k použitým údajům.',
  };
  const msg =
    'Porovnal jsem dva zdroje. Podle čeho mám rozhodnout, který je pro toto tvrzení vhodnější?';
  records['conversations/' + student.uid] = {
    institutionId:schoolId, lastMessageId:'prvni', studentId:student.uid,
    studentName: student.displayName,
    lastMessage: msg,
    lastMessageTimestamp: now,
    professorHasUnread: true,
  };
  records['conversations/' + student.uid + '/messages/prvni'] = {
    institutionId:schoolId, text:msg,
    sender: 'student', type: 'professor', lessonId: 'general',
    timestamp: now,
  };
  return records;
}
function storageFor(key) {
  return key === accountKey
    ? globalThis.sessionStorage
    : globalThis.localStorage;
}
function serialize(data) {
  return JSON.stringify(data, (_key, value) =>
    value instanceof Timestamp
      ? { $previewTime: [value.seconds, value.nanoseconds] }
      : value,
  );
}
function decode(raw) {
  return JSON.parse(raw, (_key, value) =>
    value?.$previewTime ? new Timestamp(...value.$previewTime) : value,
  );
}
function loadDocuments() {
  const raw = storageFor(databaseKey).getItem(databaseKey);
  if (raw !== null) return decode(raw);
  const initial = fixtures();
  storageFor(databaseKey).setItem(databaseKey, serialize(initial));
  return initial;
}
const listeners = new Set();
const authListeners = new Set();
function announceData() {
  for (const listener of listeners) queueMicrotask(listener);
}
globalThis.addEventListener?.('storage', (event) => {
  if (event.key === databaseKey) announceData();
});
function userFor(role) {
  if(typeof role==='string' && /^guest-[a-f0-9-]{36}$/.test(role)){
    return {uid:role,role:'guest',email:null,isAnonymous:true,careerDesk:true,displayName:'Samostatný modelový zájemce',getIdTokenResult:async()=>({claims:{}})};
  }
  const user = accounts[role];
  return (
    user && {
      ...user,
      emailVerified: true,
      getIdTokenResult: async () => ({
        claims: { role: user.role, email: user.email, email_verified: true },
      }),
    }
  );
}
export const auth = {
  get currentUser() {
    return userFor(storageFor(accountKey).getItem(accountKey)) || null;
  },
  onAuthStateChanged(callback) {
    return onAuthStateChanged(this, callback);
  },
};
export const db = { path: '' },
  functions = {},
  storage = {},
  analytics = null;
// Seed two editable sample preparations once. Existing coursework, including deletions, is never replayed.
function addCabinetSamples(records) {
  if (!records['groups/'+rooms] || records['groups/'+rooms].ownerId!==accounts.professor.uid) return;
  const now=Timestamp.now(), date=now.toDate();
  date.setHours(0,0,0,0);
  const own={ownerId:accounts.professor.uid,createdAt:now,updatedAt:now,language:'cs',type:'lesson',materials:[]};
  const samples={
    'lessons/horizont-porce':{...own,title:'Kolik váží porce pro hosta?',topic:'Ověření hmotnosti porce',subject:'Technologie přípravy pokrmů',
      status:'published',isPublished:true,assignedToGroups:[rooms],availableAt:Timestamp.fromDate(date),
      text_content:'## Kontrola před výdejem\nPředepsaná hmotnost přílohy je 120 g. Prázdná miska váží 83 g. Miska s porcí váží 195 g.\n\nVypočítejte hmotnost přílohy a zapište, o kolik se liší od předpisu. Jak byste vážení zopakovali s využitím táry?',
      quiz:{title:'Hmotnost přílohy',questions:[{question_text:'Jaká je čistá hmotnost přílohy?',options:['112 g','120 g','195 g'],correct_option_index:0}]}},
    'lessons/horizont-servis-koncept':{...own,title:'Jak doporučit hostovi vhodné menu',topic:'Doporučení menu',subject:'Komunikace v hotelnictví',
      status:'draft',isPublished:false,assignedToGroups:[],text_content:'## Rozhovor s hostem\nHost má rozpočet 350 Kč. Ve dvojici připravte dvě otázky, které vám pomohou doporučit vhodné menu. Po rozhovoru vysvětlete, na které odpovědi jste své doporučení založili.'}
  };
  for (const [path,lesson] of Object.entries(samples)) if (!Object.hasOwn(records,path)) records[path]=lesson;
}
export async function initializeFirebase() {
  await withDatabaseLock(() => {
    const records = loadDocuments();
    const edition=localStorage.getItem(courseEditionKey);
    if(edition === '6') return;
    addCabinetSamples(records);
    if(edition === '5'){
      localStorage.setItem(databaseKey,serialize(records));localStorage.setItem(courseEditionKey,'6');return;
    }
    for(const [path,row] of Object.entries(schoolLabDocuments())) if (!Object.hasOwn(records,path)) records[path]=row;
    for(const person of Object.values(careerAccounts)){
      const profile=records['users/'+person.uid];
      if(profile?.institutionId===schoolId && !records['institutions/'+schoolId+'/members/'+person.uid])delete profile.institutionId;
    }
    if(['3','4'].includes(edition)){
      localStorage.setItem(databaseKey,serialize(records));localStorage.setItem(courseEditionKey,'6');return;
    }
    if(!['1','2'].includes(edition) && Object.hasOwn(records,'groups/'+rooms)){
      for(const [path,lesson] of Object.entries(sampleCourses(accounts.professor.uid,rooms,Timestamp.now())))
        if(!Object.hasOwn(records,path)) records[path]=lesson;
    }
    const fixture=fixtures(), school=schoolFixtures();
    for(const [path,record] of Object.entries(fixture)){
      if(!(path in school || path.startsWith('users/') || path.startsWith('students/')))continue;
      if(!Object.hasOwn(records,path))records[path]=record;
      else if(/^users\/[^/]+$/.test(path) && school['institutions/'+schoolId+'/members/'+path.slice(6)] && !records[path].institutionId)records[path].institutionId=schoolId;
    }
    const group=records['groups/'+rooms];
    if(group)for(const key of ['studentIds','students']){
      if(Array.isArray(group[key])) group[key]=[...new Set([...group[key],demoPeople.learner2.uid,demoPeople.learner3.uid])];
    }
    localStorage.setItem(databaseKey,serialize(records));
    localStorage.setItem(courseEditionKey,'6');
  });
}
export function onAuthStateChanged(_auth, callback) {
  authListeners.add(callback);
  queueMicrotask(() => {
    if (authListeners.has(callback)) callback(auth.currentUser);
  });
  return () => authListeners.delete(callback);
}
export async function signInWithEmailAndPassword(_auth, email, password) {
  const identity = Object.values(accounts).find(
    (item) =>
      item.email === email.toLowerCase().trim() && password === previewPassword,
  );
  if (!identity)
    throw Object.assign(new Error('Použijte ukázkový účet.'), {
      code: 'auth/invalid-credential',
    });
  storageFor(accountKey).setItem(accountKey,Object.keys(accounts).find(k=>accounts[k]===identity));
  authListeners.forEach((callback) => callback(auth.currentUser));
  return { user: auth.currentUser };
}
export async function signInAnonymously() {
  if(auth.currentUser?.isAnonymous)return {user:auth.currentUser};
  if(auth.currentUser)throw Error('Otevřete registraci v samostatné kartě.');
  storageFor(accountKey).setItem(accountKey,'guest-'+crypto.randomUUID());
  authListeners.forEach(callback=>callback(auth.currentUser));return {user:auth.currentUser};
}
export async function signOut() {
  storageFor(accountKey).removeItem(accountKey);
  authListeners.forEach((callback) => callback(null));
}
function requireUser() {
  if (!auth.currentUser) throw new Error('Zvolte ukázkový účet.');
}
function unavailable() {
  throw new Error('Tato funkce vyžaduje připojení ke školnímu serveru.');
}
export const updateProfile = unavailable;
function reference(kind, parent, parts) {
  const path = [parent.path, ...parts].filter(Boolean).join('/');
  return { kind, path, id: path.split('/').at(-1) };
}
export const collection = (parent, ...parts) =>
  reference('collection', parent, parts);
export const doc = (parent, ...parts) =>
  reference('doc', parent, parts.length ? parts : [crypto.randomUUID()]);
export const where = (field, op, value) => ({
  kind: 'where',
  field,
  op,
  value,
});
export const orderBy = (field, direction = 'asc') => ({
  kind: 'order',
  field,
  direction,
});
export const limit = (count) => ({ kind: 'limit', count });
export const documentId = () => '__name__';
export const query = (base, ...constraints) => ({
  ...base,
  constraints: [...(base.constraints || []), ...constraints],
});
export const serverTimestamp = () => Timestamp.now();
export const arrayUnion = (...values) => ({
  $previewTransform: 'union',
  values,
});
export const arrayRemove = (...values) => ({
  $previewTransform: 'remove',
  values,
});
export const deleteField = () => ({ $previewTransform: 'delete' });
export const increment = amount => ({ $previewTransform: 'increment', amount });
function lookup(value, field) {
  return field.split('.').reduce((result, part) => result?.[part], value);
}
function same(a, b) {
  return serialize(a) === serialize(b);
}
function documentSnapshot(ref, records) {
  return {
    id: ref.id,
    ref,
    exists: () => Object.hasOwn(records, ref.path),
    data: () => records[ref.path],
    get: (field) => lookup(records[ref.path], field),
  };
}
function frameworkAccess(path,records,write=false) {
  const [base,school,collection,kind,sub,...rest]=path.split('/');
  if(base==='lessons' && collection==='assessmentKeys'){
    const owner=records['lessons/'+school]?.ownerId;
    const key=records[path];
    if(owner!==auth.currentUser?.uid||auth.currentUser?.role!=='professor'||!['quiz','test'].includes(kind)||sub
      || (!write && key && (key.ownerId!==owner || key.revision!==records['lessons/'+school]?.[kind+'KeyRevision'])))
      throw Object.assign(Error('Toto řešení je přístupné pouze autorovi.'),{code:'permission-denied'});
    return;
  }
  if (base!=='institutions' || !['academicFrameworks','academicFrameworkDrafts'].includes(collection)) return;
  const role=records['institutions/'+school+'/members/'+auth.currentUser?.uid]?.role;
  const allowedRead=collection==='academicFrameworkDrafts' ? role==='admin' && !sub :
    ['teacher','admin'].includes(role) && (!sub || (sub==='revisions' && rest.length<=1));
  if (write || !allowedRead) throw Object.assign(Error('K rámcům této instituce nemáte požadované oprávnění.'),{code:'permission-denied'});
}
function applies(value, condition) {
  switch (condition.op) {
    case '==':
      return same(value, condition.value);
    case 'in':
      return condition.value.some((v) => same(v, value));
    case 'array-contains':
      return (
        Array.isArray(value) && value.some((v) => same(v, condition.value))
      );
    case 'array-contains-any':
      return (
        Array.isArray(value) &&
        value.some((v) => condition.value.some((w) => same(v, w)))
      );
    default:
      throw new Error('Tento dotaz nelze provést v místní ukázce.');
  }
}
function snapshot(ref) {
  requireUser();
  const records = loadDocuments();
  frameworkAccess(ref.path,records);
  if (ref.path.split('/')[0] === 'fileMetadata') {
    const row=records[ref.path];
    if (auth.currentUser.role !== 'professor' || (row && row.ownerId !== auth.currentUser.uid)) {
      throw Error('Tento dokument není ve vaší testovací knihovně.');
    }
  }
  if (ref.kind === 'doc') return documentSnapshot(ref, records);
  const prefix = ref.path + '/';
  let docs = Object.keys(records)
    .filter(
      (path) =>
        path.startsWith(prefix) && !path.slice(prefix.length).includes('/'),
    )
    .filter(path => ref.path !== 'fileMetadata' || records[path].ownerId === auth.currentUser.uid)
    .map((path) =>
      documentSnapshot(doc(ref, path.slice(prefix.length)), records),
    );
  const field = (item, name) =>
    name === '__name__' ? item.id : item.get(name);
  for (const c of ref.constraints || []) {
    if (c.kind === 'where')
      docs = docs.filter((item) => applies(field(item, c.field), c));
    if (c.kind === 'order')
      docs.sort((a, b) => {
        const first = field(a, c.field),
          second = field(b, c.field);
        const cmp = first < second ? -1 : first > second ? 1 : 0;
        return c.direction === 'desc' ? -cmp : cmp;
      });
  }
  const cap = ref.constraints?.find((c) => c.kind === 'limit');
  if (cap) docs = docs.slice(0, cap.count);
  return {
    docs,
    size: docs.length,
    empty: docs.length === 0,
    forEach: (fn) => docs.forEach(fn),
  };
}
export async function getDoc(ref) {
  return snapshot(ref);
}
export async function getDocs(ref) {
  return snapshot(ref);
}
export function onSnapshot(ref, optionsOrNext, nextOrError, onError) {
  const withOptions=typeof optionsOrNext!=='function';
  const next=withOptions ? nextOrError : optionsOrNext;
  const error=withOptions ? onError : nextOrError;
  let previous = new Map(),
    active = true;
  const emit = () => {
    if (!active) return;
    try {
      const value = snapshot(ref);
      if (value.docs) {
        const current = new Map(value.docs.map((item) => [item.id, item]));
        const changes = [];
        for (const [id, item] of current) {
          if (!previous.has(id)) changes.push({ type: 'added', doc: item });
          else if (!same(previous.get(id).data(), item.data()))
            changes.push({ type: 'modified', doc: item });
        }
        for (const [id, item] of previous)
          if (!current.has(id)) changes.push({ type: 'removed', doc: item });
        value.docChanges = () => changes;
        previous = current;
      }
      next(value);
    } catch (reason) {
      if (error) error(reason);
      else console.error(reason);
    }
  };
  listeners.add(emit);
  queueMicrotask(emit);
  return () => {
    active = false;
    listeners.delete(emit);
  };
}
function writeField(object, key, value) {
  const path = key.split('.');
  let target = object;
  if (
    path.some((part) =>
      ['__proto__', 'prototype', 'constructor'].includes(part),
    )
  )
    throw new Error('Neplatné pole.');
  for (const part of path.slice(0, -1)) {
    target[part] ??= {};
    target = target[part];
  }
  const field = path.at(-1),
    existing = target[field] || [];
  if (value?.$previewTransform === 'increment')
    target[field] = (typeof target[field] === 'number' ? target[field] : 0) + value.amount;
  else if (value?.$previewTransform === 'delete') delete target[field];
  else if (value?.$previewTransform === 'union')
    target[field] = [
      ...existing,
      ...value.values.filter((v) => !existing.some((w) => same(w, v))),
    ];
  else if (value?.$previewTransform === 'remove')
    target[field] = existing.filter(
      (v) => !value.values.some((w) => same(w, v)),
    );
  else target[field] = value;
}
function applyOperations(records, operations, approvedFrameworkCommand=false) {
  for (const { kind, ref, data, merge } of operations) {
    if (!approvedFrameworkCommand) frameworkAccess(ref.path,records,true);
    if (kind === 'delete') {
      delete records[ref.path];
      continue;
    }
    if (kind === 'update' && !Object.hasOwn(records, ref.path))
      throw new Error('Záznam již neexistuje.');
    if (!merge || !Object.hasOwn(records, ref.path)) records[ref.path] = {};
    for (const [field, value] of Object.entries(data))
      writeField(records[ref.path], field, value);
  }
  if (operations.length) {
    storageFor(databaseKey).setItem(databaseKey, serialize(records));
    announceData();
  }
}
let localQueue = Promise.resolve();
function withDatabaseLock(operation) {
  if (globalThis.navigator?.locks)
    return navigator.locks.request(databaseKey, async () => operation());
  const result = localQueue.then(operation);
  localQueue = result.catch(() => {});
  return result;
}
async function commit(operations) {
  requireUser();
  return withDatabaseLock(() => applyOperations(loadDocuments(), operations));
}
export function runTransaction(_db, operation) {
  requireUser();
  return withDatabaseLock(async () => {
    const records = loadDocuments(),
      changes = [];
    const transaction = {
      get: async (ref) => {
        frameworkAccess(ref.path,records);
        return documentSnapshot(ref,records);
      },
      set(ref, data, options) {
        changes.push({ kind: 'set', ref, data, merge: options?.merge });
        return this;
      },
      update(ref, data) {
        changes.push({ kind: 'update', ref, data, merge: true });
        return this;
      },
      delete(ref) {
        changes.push({ kind: 'delete', ref });
        return this;
      },
    };
    const result = await operation(transaction);
    applyOperations(records, changes);
    return result;
  });
}
export const setDoc = (ref, data, options) =>
  commit([{ kind: 'set', ref, data, merge: options?.merge }]);
export const updateDoc = (ref, data) =>
  commit([{ kind: 'update', ref, data, merge: true }]);
export const deleteDoc = (ref) => commit([{ kind: 'delete', ref }]);
export async function addDoc(base, data) {
  const result = doc(base);
  await setDoc(result, data);
  return result;
}
export function writeBatch() {
  const operations = [];
  return {
    set(ref, data, options) {
      operations.push({ kind: 'set', ref, data, merge: options?.merge });
      return this;
    },
    update(ref, data) {
      operations.push({ kind: 'update', ref, data, merge: true });
      return this;
    },
    delete(ref) {
      operations.push({ kind: 'delete', ref });
      return this;
    },
    commit: () => commit(operations),
  };
}
async function savePreviewAssessment(kind, data) {
  const {scoreAssessment, sameAnswers, validAttemptId} = await import('../../functions/src/assessment-score.ts');
  const actor = auth.currentUser;
  if (actor?.role !== 'student' || !data || typeof data.lessonId !== 'string' || !data.lessonId || data.lessonId.includes('/')) throw new Error('Lekce není dostupná.');
  if (data.attemptId !== undefined && !validAttemptId(data.attemptId)) throw new Error('Neplatný identifikátor pokusu.');
  const resultRef = doc(db,kind + '_submissions',data.attemptId ? actor.uid + '_' + encodeURIComponent(data.lessonId) + '_' + data.attemptId : crypto.randomUUID());
  return runTransaction(db, async tx => {
    if (actor.uid !== auth.currentUser?.uid) throw new Error('Účet se změnil.');
    const lesson = (await tx.get(doc(db,'lessons',data.lessonId))).data();
    const memberships = (await tx.get(doc(db,'users',actor.uid))).get('memberOfGroups') || [];
    const groups = lesson?.assignedToGroups?.filter(id => memberships.includes(id));
    if (lesson?.isPublished !== true || !groups?.length) throw new Error('K této lekci nemáte přístup.');
    const previous = (await tx.get(resultRef)).data();
    let graded = previous;
    if (previous) {
      if (!sameAnswers(data.answers,previous.answers)) throw new Error('Tento pokus již byl odevzdán.');
    } else {
      const revision=lesson[kind+'KeyRevision'];
      if(revision && data.assessmentRevision!==revision)throw Error('Otázky se změnily. Znovu otevřete aktivitu.');
      // The local callable stands in for trusted server grading in the isolated demonstration.
      const key=revision?loadDocuments()['lessons/'+data.lessonId+'/assessmentKeys/'+kind]:undefined;
      if(revision && key?.ownerId!==lesson.ownerId)throw Error('Klíč k hodnocení není k dispozici.');
      graded = scoreAssessment(lesson,kind,data.answers,key);
      tx.set(resultRef,{...graded,studentId:actor.uid,lessonId:data.lessonId,...(groups.length === 1 ? {classId:groups[0]} : {}),submittedAt:serverTimestamp()});
    }
    return {data:{success:true,correct:graded.correct,totalQuestions:graded.totalQuestions,score:graded.score}};
  });
}
async function updateClassMembership(name, data) {
  const actor = auth.currentUser;
  const joining = name === 'joinClass';
  const studentId = joining ? actor.uid : data.studentId;
  if (studentId !== accounts.student.uid) throw new Error('Účet není ve vzorové třídě.');
  let groupRef;
  if (joining) {
    const matches = await getDocs(query(collection(db,'groups'), where('joinCode','==',String(data.joinCode || '').trim()), limit(1)));
    groupRef = matches.docs[0]?.ref;
  } else if (typeof data.groupId === 'string') {
    groupRef = doc(db, 'groups', data.groupId);
  }
  if (!groupRef) throw new Error('Ukázková třída nebyla nalezena.');
  return runTransaction(db, async tx => {
    const group = await tx.get(groupRef);
    if (!group.exists() || (joining && group.get('joinCode') !== String(data.joinCode || '').trim())) throw new Error('Ukázková třída nebyla nalezena.');
    if (actor.uid !== studentId && actor.uid !== group.get('ownerId')) throw new Error('Tuto třídu nemůžete spravovat.');
    const transform = joining ? arrayUnion : arrayRemove;
    const updatedRoster = {studentIds: transform(studentId)};
    if (Array.isArray(group.get('students'))) updatedRoster.students = transform(studentId);
    for (const path of ['users','students']) {
      const account = doc(db,path,studentId);
      if ((await tx.get(account)).exists()) tx.update(account,{memberOfGroups:transform(groupRef.id)});
    }
    tx.update(groupRef,updatedRoster);
    return {data:{success:true, groupId:groupRef.id, groupName:group.get('name')}};
  });
}
async function previewClassReport(action, data) {
  const uid=auth.currentUser?.uid, id=data?.classId, records=loadDocuments();
  if (auth.currentUser?.role !== 'professor' || records['groups/'+id]?.ownerId !== uid) throw new Error('Zpráva není dostupná.');
  const {classAccumulator,formatSummary}=await import('../../public/js/services/class-evidence.mjs');
  const docs = path => Object.entries(records).filter(([key])=>key.startsWith(path+'/') && key.split('/').length===2)
    .map(([key,value])=>[key.slice(path.length+1),value]);
  const roster=new Set(docs('users').filter(([,v])=>v.role==='student' && v.memberOfGroups?.includes(id)).map(([key])=>key));
  const lessons=new Map(docs('lessons').filter(([,v])=>v.ownerId===uid && v.assignedToGroups?.includes(id)));
  const acc=classAccumulator(id,roster,lessons);
  for(const [name,kind] of [['quiz_submissions','quiz'],['test_submissions','test'],['crisis_logs','duration']]){
    for(const [,row] of docs(name)) acc.observe(kind,row);
  }
  const {report,summary}=acc.result();
  if(uid!==auth.currentUser?.uid) throw new Error('Účet se změnil.');
  if(action==='generateClassReport'){
    const value={...report,generatedAt:serverTimestamp()};
    await setDoc(doc(db,'groups',id,'analytics','latest_report'),value);
    return {data:{success:true,report:value}};
  }
  if(!['json','csv'].includes(data.format)) throw new Error('Neplatný formát.');
  if(!summary.length) throw Object.assign(new Error('Nedostatek měření.'),{code:'functions/failed-precondition'});
  return {data:formatSummary(summary,data.format)};
}
const libraryPdfPath = /^courses\/([^/]+)\/media\/([a-f0-9-]{36})\.pdf$/;
function requirePdfOwner(path) {
  const match=libraryPdfPath.exec(path);
  if (!match || auth.currentUser?.role !== 'professor' || auth.currentUser.uid !== match[1]) {
    throw Error('Tento dokument není ve vaší testovací knihovně.');
  }
  return match[2];
}
async function saveLibraryPdf({file,courseId}) {
  const actor=auth.currentUser?.uid;
  if (!actor || auth.currentUser.role !== 'professor') throw Error('Do knihovny může ukládat pouze vyučující.');
  const checked=await inspectPdf(file);
  return withDatabaseLock(async () => {
    if (actor !== auth.currentUser?.uid) throw Error('Přihlášený účet se změnil.');
    const records=loadDocuments();
    const files=Object.entries(records).filter(([path,row])=>path.startsWith('fileMetadata/') && row.ownerId===actor);
    const previous=files.find(([,row])=>row.fileName===file.name);
    if (previous && previous[1].digest!==checked.digest) {
      throw Error('Pod tímto názvem je uložen jiný soubor. Nový dokument před nahráním přejmenujte.');
    }
    const fileId=previous ? previous[0].slice('fileMetadata/'.length) : crypto.randomUUID();
    const storagePath=`courses/${actor}/media/${fileId}.pdf`;
    requirePdfOwner(storagePath);
    // Re-saving the same document also restores its bytes if browser storage was cleared.
    await pdfBytes('readwrite',files=>files.put(file,storagePath));
    try {
      if (actor !== auth.currentUser?.uid) throw Error('Přihlášený účet se změnil.');
      if (!previous) applyOperations(records,[{
        kind:'set', ref:doc(db,'fileMetadata',fileId),
        data:{fileName:file.name,ownerId:actor,storagePath,courseId,size:file.size,contentType:'application/pdf',
          pages:checked.pages,digest:checked.digest,createdAt:Timestamp.now()}
      }]);
    } catch (error) {
      if (!previous) await pdfBytes('readwrite',files=>files.delete(storagePath));
      throw error;
    }
    return {data:{fileId,fileName:file.name,storagePath,url:null}};
  });
}
export function httpsCallable(_functions, name) {
  return async (data) => {
    requireUser();
    if(name==='saveLocalLibraryPdf')return saveLibraryPdf(data);
    if(name==='caseDesigner' && data?.action==='availability')return {data:{available:false}};
    if(name==='caseStudio'||name==='careerPilot'||name==='universityFramework'){
      const uid=auth.currentUser.uid,role=auth.currentUser.role;
      return withDatabaseLock(async()=>{
        if(auth.currentUser?.uid!==uid)throw Error('Účet se změnil.');
        const records=loadDocuments(),writes=[];
        const ctx={uid,role,preview:true,now:Date.now(),id:()=>crypto.randomUUID(),
          draw(n){const range=0x100000000,limit=range-range%n;let v;do{v=crypto.getRandomValues(new Uint32Array(1))[0];}while(v>=limit);return v%n;},
          get:async p=>Object.hasOwn(records,p)?{...records[p],id:p.split('/').pop()}:null,
          list:async(base,key,value)=>Object.entries(records).filter(([p,v])=>p.startsWith(base+'/')&&!p.slice(base.length+1).includes('/')&&(!key||v[key]===value)).map(([p,v])=>({...v,id:p.split('/').pop()})),
          put:(path,row)=>writes.push({kind:'set',ref:{path},data:row}),remove:path=>writes.push({kind:'delete',ref:{path}})};
        let output;
        if(name==='caseStudio'){
          const {caseCommand}=await import('../../functions/src/case-session.ts');
          output=await caseCommand(ctx,data,await import('../../public/js/case-studio/audit-model.mjs'),Object.keys((await import('../../public/js/career/domain.mjs')).careerCatalog.skills));
        }else if(name==='universityFramework'){
          const {universityFrameworkCommand}=await import('../../functions/src/university-framework.ts');
          output=await universityFrameworkCommand(ctx,data);
        }else{
          const {talentCommand}=await import('../../functions/src/talent-session.ts');
          output=await talentCommand(ctx,data,await import('../../public/js/career/domain.mjs'));
        }
        if(auth.currentUser?.uid!==uid)throw Error('Účet se změnil.');
        applyOperations(records,writes,name==='universityFramework');return {data:output};
      });
    }
    if(name==='professionalCoach' && data?.action==='availability')return {data:{available:false}};
    if(name==='schoolLearningSummary'){
      const records=loadDocuments(),prefix='institutions/'+schoolId+'/';
      if(data?.institutionId!==schoolId || records[prefix+'members/'+auth.currentUser.uid]?.role!=='admin')throw Error('Chybí oprávnění vedení této školy.');
      const children=base=>Object.entries(records).filter(([key])=>key.startsWith(base+'/') && !key.slice(base.length+1).includes('/'));
      const rollup=learningRollup();
      for(const [path,room] of children(prefix+'classes')){
        const groupId=path.split('/').pop(),owner=room.teacherId;
        rollup.classroom(children(path+'/assignments').filter(([,a])=>a.published===true).length);
        if(records[prefix+'members/'+owner]?.role!=='teacher'||records['groups/'+groupId]?.ownerId!==owner)continue;
        for(const [photo] of children('groups/'+groupId+'/workshopHosts/'+owner+'/photos')){
          rollup.photo();
          for(const [answer,row] of children(photo+'/answers')){
            const uid=answer.split('/').pop(),member=records[prefix+'members/'+uid];
            if(member?.role==='student' && member.classIds?.includes(groupId))rollup.answer(uid,row.state,Boolean(row.reflectedAt));
          }
        }
      }
      return {data:rollup.result()};
    }
    if(name==='schoolSupportSummary'){
      const records=loadDocuments(),prefix='institutions/'+schoolId+'/';
      if(data?.institutionId!==schoolId || records[prefix+'members/'+auth.currentUser.uid]?.role!=='admin')throw Error('Chybí oprávnění vedení této školy.');
      const counts=new Map();
      for(const [key,value] of Object.entries(records)){
        if(!key.startsWith(prefix+'supportRequests/'))continue;
        const id=key.slice((prefix+'supportRequests/').length);
        if(records[prefix+'members/'+id]?.role==='teacher')counts.set(value.topic,(counts.get(value.topic)||0)+1);
      }
      return {data:{threshold:5,topics:[...counts].filter(([,n])=>n>=5).map(([topic,count])=>({topic,count})),source:'Dobrovolné volby aktuálních učitelů ukázkové školy.'}};
    }
    if (name==='generateClassReport' || name==='exportAnonymizedData') return previewClassReport(name,data);
    const { role } = auth.currentUser;
    if (name === 'getAiAssistantResponse' && data?.mode !== 'simulation' && typeof data?.lessonId === 'string' &&
        data.lessonId && !['general','guide-bot'].includes(data.lessonId)) {
      const records = loadDocuments(), lesson = records['lessons/'+data.lessonId];
      const user = auth.currentUser;
      const groups = records['users/'+user.uid]?.memberOfGroups || [];
      if (lesson?.isPublished !== true || !(lesson.ownerId === user.uid ||
          (role === 'student' && lesson.assignedToGroups?.some(id=>groups.includes(id))))) throw Error('K této lekci nemáte přístup.');
      if (data.mode === 'lesson-reference') {
        const passage = lessonPassages(lesson).find(item=>item.id === data.referenceId);
        if (!passage) throw Error('Tato verze úryvku již není dostupná.');
        return {data:{passage}};
      }
      if (typeof data.userQuestion !== 'string' || !data.userQuestion.trim() || data.userQuestion.length>5000) throw Error('Zadejte kratší otázku.');
      return {data:await lessonTutor(lesson,data.userQuestion,data.language || 'cs')};
    }

    if (name === 'submitQuizResults' || name === 'submitTestResults') return savePreviewAssessment(name === 'submitQuizResults' ? 'quiz' : 'test', data);
    if (name === 'joinClass' || name === 'leaveClass') return updateClassMembership(name, data);
    if (
      (name === 'sendMessageToStudent' && role === 'professor') ||
      (name === 'sendMessageFromStudent' && role === 'student')
    ) {
      const actor=auth.currentUser.uid, student=role==='student' ? actor : data.studentId;
      const records=loadDocuments(), members='institutions/'+schoolId+'/members/';
      const learner=records[members+student],teacher=records[members+actor];
      if(learner?.role!=='student' || (role==='professor' && !(teacher?.role==='teacher' && teacher.classIds.some(id=>learner.classIds.includes(id)))))throw Error('Do této konzultace nemáte přístup.');
      const conversation=doc(db,'conversations',student);
      const text = String(data.text || '').trim();
      if (!text || text.length > 10000)
        throw new Error('Zadejte kratší zprávu.');
      const time=Timestamp.now(), message=doc(collection(conversation,'messages'),data.messageId || crypto.randomUUID());
      await runTransaction(db,async tx=>{
        const prior=await tx.get(message);
        if(prior.exists()) {
          if(prior.get('text')===text && prior.get('sender')===role)return;
          throw Error('Tato zpráva již má jiné znění.');
        }
        const writesMessage=role==='professor' || Boolean(data.messageId);
        if(writesMessage)tx.set(message,{
          institutionId:schoolId,sender:role,type:'professor',lessonId:data.lessonId || 'general',text,timestamp:time
        });
        tx.set(conversation,{
          institutionId:schoolId,studentId:student,studentName:learner.displayName,
          lastMessage:text,lastMessageId:writesMessage ? message.id : '',lastMessageTimestamp:time,professorHasUnread:role==='student'
        },{merge:true});
      });
      return { data: { success: true } };
    }
    return unavailable();
  };
}
export const ref = (_base, path) => ({ path });
// The synthetic cabinet supports the original student-camera exercise without a cloud bucket.
function practicalFile(path,write) {
  const match=/^practical_uploads\/([^/]+)\/([^/]+)_([0-9]+)\.jpg$/.exec(path);
  const user=auth.currentUser, records=loadDocuments();
  const session=match && records['practical_sessions/'+match[1]];
  const room=session && records['groups/'+session.groupId];
  const owner=room?.ownerId===user?.uid && user?.role==='professor';
  const student=user?.role==='student' && user.uid===match?.[2];
  if (!room || !(write ? student && session.status==='active' && (room.studentIds || room.students || []).includes(user.uid) && (records['users/'+user.uid]?.memberOfGroups||[]).includes(session.groupId) : owner || student)) return unavailable();
  return 'ante-preview-photo/'+path;
}
export async function uploadBytes(reference,blob) {
  const key=practicalFile(reference.path,true);
  if (blob.type!=='image/jpeg' || blob.size>2*1024*1024) return unavailable();
  const url=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(blob);});
  localStorage.setItem(key,url);
  return {ref:reference};
}
export async function getBlob(reference) {
  if (libraryPdfPath.test(reference.path)) {
    requirePdfOwner(reference.path);
    const file=await pdfBytes('readonly',files=>files.get(reference.path));
    requirePdfOwner(reference.path);
    if (!file) throw Object.assign(Error('Soubor již není v prohlížeči uložen.'),{code:'storage/object-not-found'});
    return file;
  }
  const value=localStorage.getItem(practicalFile(reference.path,false));
  if(!value) return unavailable();
  return new Blob([Uint8Array.from(atob(value.split(',')[1]),c=>c.charCodeAt(0))],{type:'image/jpeg'});
}
export const getDownloadURL = unavailable,
  uploadString = unavailable;
export async function deleteObject(reference) {
  if (!libraryPdfPath.test(reference.path)) return unavailable();
  return withDatabaseLock(async()=>{
    const fileId=requirePdfOwner(reference.path);
    const records=loadDocuments(),metadata=records['fileMetadata/'+fileId];
    if (metadata && metadata.ownerId !== auth.currentUser.uid) throw Error('Dokument se změnil.');
    // Removing the index first prevents a visible entry from ever pointing at missing bytes.
    if (metadata) applyOperations(records,[{kind:'delete',ref:doc(db,'fileMetadata',fileId)}]);
    await pdfBytes('readwrite',files=>files.delete(reference.path));
  });
}
export const uploadBytesResumable = unavailable;
export const getAuth = () => auth;
export const getStorage = () => storage;
