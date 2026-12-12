/** Public learning design attached to a legacy lesson/project. No solution keys live here. */
export const activityKinds = {
  lesson: ['Výuková hodina', 'Lesson'],
  project: ['Projekt', 'Project'],
  practice: ['Odborný výcvik', 'Practical training'],
  case: ['Kazuistiky', 'Case studies'],
  exam: ['Zkouškové karty', 'Exam cards'],
  audit: ['AI audit', 'AI audit'],
  simulation: ['Simulace rozhodnutí', 'Decision simulation'],
  scene: ['Interaktivní 3D výuka', 'Interactive 3D lesson'],
  micro: ['Mikrolekce', 'Micro-lesson'],
  test: ['Test', 'Test']
};
export const blockKinds = {
  reading: ['Výklad', 'Reading'], presentation:['Prezentace','Presentation'], image: ['Obrázek', 'Image'], video: ['Video', 'Video'], audio: ['Audio', 'Audio'],
  scene: ['3D objekt', '3D object'], choice: ['Volba a důsledky', 'Choice and consequences'],
  calculation: ['Interaktivní výpočet', 'Calculation'], question: ['Otázka', 'Question'], team: ['Týmová úloha', 'Team task'],
  safety: ['Kontrola připravenosti', 'Readiness check'], case: ['Případová studie', 'Case study'],
  audit: ['Ověření tvrzení AI', 'Check an AI claim'], reflection: ['Reflexe', 'Reflection'],
  check: ['Sebehodnocení', 'Self-assessment']
};
export const designFields = {
  goal:['Vzdělávací cíl','Learning goal'],subject:['Předmět','Subject'],assignment:['Zadání','Assignment'],
  competencies:['Kompetence','Competencies'],sources:['Odborné zdroje','Sources'],criteria:['Kritéria hodnocení','Assessment criteria'],
  aiPolicy:['Pravidla práce s AI','AI use'],reflection:['Závěrečná reflexe','Closing reflection'],evidence:['Doklad pro portfolio','Portfolio evidence']
};
export function label(pair,locale) { return pair?.[String(locale).startsWith('en') ? 1 : 0] || ''; }
export const MAX_BLOCKS = 32;
const validKey = key => typeof key === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(key);
const field = (value, limit=4000) => typeof value === 'string' ? value.slice(0,limit) : '';
export function designFor(lesson={}) {
  const d=lesson?.learningDesign;
  if (d && typeof d==='object' && !Array.isArray(d)) return d;
  return {version:1,kind:lesson?.contentType==='project'?'project':'lesson',subject:field(lesson?.subject,200),blocks:[]};
}
export function newBlock(type) {
  if (!Object.hasOwn(blockKinds,type)) throw new TypeError('Unknown teaching block');
  const block={id:crypto.randomUUID(),type,title:'',body:''};
  if (type==='scene') block.shape='cuboid';
  if (type==='presentation') block.slides=[{title:'',body:''}];
  if (type==='choice') block.choices=[{name:'',feedback:''},{name:'',feedback:''}];
  if (type==='calculation') Object.assign(block,{factor:1,unit:''});
  return block;
}
export function newDesign(kind='lesson',topic='',locale='cs') {
  const en=locale==='en';
  const d={version:1,kind:Object.hasOwn(activityKinds,kind)?kind:'lesson',blocks:[]};
  const add=(type,title,body)=>{const b={...newBlock(type),title,body};d.blocks.push(b);return b;};
  if(kind==='scene'){
    add('scene',topic||label(blockKinds.scene,locale),en?'Rotate the model. Compare its front, side and top faces.':'Otočte model. Porovnejte jeho přední, boční a horní stěnu.');
    add('question',en?'Explain your observation':'Zdůvodněte pozorování',en?'Which feature can you verify only by changing your viewpoint?':'Kterou vlastnost jste ověřili až změnou úhlu pohledu?');
  } else if(kind==='micro'){
    add('reading',topic||label(activityKinds.micro,locale),'');
    add('question',en?'Check your understanding':'Ověřte porozumění',en?'Give one example and explain why it fits.':'Uveďte jeden příklad a vysvětlete, proč odpovídá tématu.');
    add('reflection',en?'Apply it':'Přenos do praxe',en?'When could you use this in practice?':'Kdy můžete poznatek použít v praxi?');
  } else if(kind==='simulation'){
    const b=add('choice',topic||label(blockKinds.choice,locale),en?'Choose your next step when the available evidence is incomplete.':'Rozhodněte, jak budete postupovat, pokud jsou podklady neúplné.');
    b.choices=en?[{name:'Request the missing evidence',feedback:'You gain information and delay the decision. Explain whether the delay matters.'},{name:'Proceed with an explicit assumption',feedback:'You can act now. State when the assumption must be checked.'}]:
      [{name:'Vyžádat chybějící podklad',feedback:'Získáte další informaci, ale rozhodnutí se odloží. Zdůvodněte, zda na prodlevě záleží.'},{name:'Postupovat s uvedeným předpokladem',feedback:'Můžete rozhodnout ihned. Určete, kdy předpoklad ověříte.'}];
    add('reflection',en?'Defend your choice':'Obhajte volbu','');
  }
  return d;
}
export function publicBlocks(design) {
  if(!Array.isArray(design?.blocks)) return [];
  return design.blocks.filter(b=>validKey(b?.id) && Object.hasOwn(blockKinds,b?.type)).slice(0,MAX_BLOCKS);
}
export function mediaUrl(value,base) {
  if(typeof value!=='string' || !value.trim() || value.length>1800) return '';
  try {
    const u=new URL(value,base);
    if(u.username || u.password) return '';
    if(u.protocol==='https:' || (u.origin===new URL(base).origin && u.protocol==='http:')) return u.href;
  } catch { /* Invalid author input is never rendered as an active URL. */ }
  return '';
}
export function scaledValue(factor,input) {
  if(String(input).trim()==='' || String(factor).trim()==='') return null;
  const n=Number(String(input).replace(',','.')), f=Number(String(factor).replace(',','.'));
  const result=n*f;
  return Number.isFinite(n) && Number.isFinite(f) && Number.isFinite(result) ? result : null;
}

// A one-use handoff between screens in the same authenticated tab. Files stay in memory.
let handoff=null;
export function stageAuthoringIntent(uid, intent={}, target='wizard') {
  if(!uid) return;
  handoff={uid,target,topic:field(intent.topic,300),kind:Object.hasOwn(activityKinds,intent.kind)?intent.kind:null,
    file:typeof File!=='undefined' && intent.file instanceof File?intent.file:null,source:intent.source||null};
}
export function takeAuthoringIntent(uid,target='wizard') {
  if(handoff && handoff.uid!==uid) handoff=null;
  if(!handoff || handoff.target!==target) return null;
  const current=handoff;handoff=null;return current;
}
