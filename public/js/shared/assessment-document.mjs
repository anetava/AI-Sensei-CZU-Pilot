const types=['quiz','test'];
const isMap=v=>v && typeof v==='object' && !Array.isArray(v);
const string=v=>typeof v==='string'?v:'';

function parse(raw){
  if(typeof raw==='string'){try{return JSON.parse(raw);}catch{return null;}}
  return raw;
}
function questions(raw){
  const value=parse(raw);
  if(Array.isArray(value))return value;
  return Array.isArray(value?.questions)?value.questions:null;
}
export function assessmentPayload(lesson,kind){
  const value=parse(lesson[kind]??lesson[kind+'Data']);
  if(kind==='test'){
    if(Array.isArray(value?.test))return value.test;
    if(!questions(value)?.length && Array.isArray(lesson.content?.questions))return lesson.content.questions;
  }
  return value;
}

export function unprotectedAssessments(lesson){
  return types.filter(kind=>!lesson[kind+'KeyRevision']&&questions(assessmentPayload(lesson,kind))?.length);
}

export function splitAssessment(raw,revision){
  const value=parse(raw),items=questions(value);
  if(!items || items.length>160)throw Error('Zadání nelze bezpečně uložit. Zkontrolujte formát otázek.');
  const indices=[], visible=items.map(q=>{
    const i=q?.correct_option_index??q?.correct;
    if(!Array.isArray(q?.options)||!q.options.every(x=>typeof x==='string')||!Number.isInteger(i)||i<0||i>=q.options.length)
      throw Error('U každé otázky vyberte platnou správnou odpověď.');
    indices.push(i);
    const item={question_text:string(q.question_text),options:[...q.options]};
    if(typeof q.type==='string')item.type=q.type;
    return item;
  });
  const assessment=Array.isArray(value)?visible:{...(typeof value.title==='string'?{title:value.title}:{}),questions:visible};
  return {assessment,key:{revision,indices}};
}
export function restoreAssessment(raw,key,revision){
  const value=parse(raw),items=questions(value);
  if(!items||!key||key.revision!==revision||!Array.isArray(key.indices)||key.indices.length!==items.length)
    throw Error('Podoba otázek se změnila. Otevřete jejich aktuální verzi.');
  const withIndices=items.map((q,i)=>{
    const correct=key.indices[i];
    if(!Number.isInteger(correct)||correct<0||correct>=q.options?.length)throw Error('Uložený klíč neodpovídá otázkám.');
    return {...q,correct_option_index:correct};
  });
  return Array.isArray(value)?withIndices:{...value,questions:withIndices};
}
export function assessmentChangeNeeded(changes){
  return changes.isPublished===true||types.some(k=>Object.hasOwn(changes,k)||Object.hasOwn(changes,k+'Data'))||
    (isMap(changes.content)&&Array.isArray(changes.content.questions));
}
/** Prepare one atomic public document and owner-only answer keys. Historical documents
 * are upgraded on an assessment edit, publication, or an author-requested migration. */
export function prepareAssessmentWrite(changes,current={},id=()=>crypto.randomUUID(),{protectExisting=false}={}){
  const patch={...changes},keys={};
  for(const kind of types){
    const alias=kind+'Data',rev=kind+'KeyRevision';
    const currentRaw=assessmentPayload(current,kind);
    const changing=Object.hasOwn(changes,kind)||Object.hasOwn(changes,alias);
    const legacyNested=kind==='test'&&isMap(changes.content)&&Object.hasOwn(changes.content,'questions');
    const incoming=changes[kind]??changes[alias];
    const raw=changing?(assessmentPayload({[kind]:incoming},kind)??incoming):legacyNested?changes.content.questions:currentRaw;
    const protect=(changes.isPublished===true||protectExisting)&&!current[rev];
    if(raw==null||(!changing&&!legacyNested&&!protect))continue;
    if(!changing&&!legacyNested && !questions(raw)?.length)continue;
    const revision=id();
    const converted=splitAssessment(raw,revision);
    patch[kind]=converted.assessment;patch[rev]=revision;keys[kind]=converted.key;
    // Unused aliases sometimes contain a differently shaped copy of the same key.
    // Replace those copies with the newly approved public assessment.
    if(Object.hasOwn(current,alias)||Object.hasOwn(changes,alias))patch[alias]=converted.assessment;
    const content=Object.hasOwn(changes,'content')?changes.content:current.content;
    if(kind==='test'&&isMap(content)&&Array.isArray(content.questions)){
      patch.content={...content,questions:questions(converted.assessment)};
    }
  }
  return {patch,keys};
}
