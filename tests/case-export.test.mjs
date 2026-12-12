import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { createCaseSet,blankTeacherKey,resizeSet,reducesSet,caseVariant,publicationProblems,sourceURL } from '../public/js/case-studio/author-model.mjs';
import { caseExportModel,caseDocx,casePdf } from '../public/js/case-studio/export.mjs';

const stage=createRequire(new URL('../staging/original/package.json',import.meta.url));
function fixture() {
  const set=createCaseSet({cardCount:2,caseCount:1,questionCount:2,title:'Zkouška <a> řemeslo',subject:'Ukázkový předmět'});
  set.cards[0].cases[0]={title:'Případ & údaj',story:'Před rozhodnutím údaje ověřte.',questions:['Jaký důkaz potřebujete?','Jak závěr obhájíte?'],hint:'Ověřte jednotku.',sources:['Ukázkový zdroj, s. 8'],change:'Druhá směna obdržela menší vzorek.',samples:[{kind:'training',text:'Cvičný výrok ke kontrole.'}]};
  set.cards[1].cases[0]={...set.cards[0].cases[0],title:'Zcela jiný případ',story:'Pozorujte druhý podklad.'};
  const key=blankTeacherKey(set);
  for(const card of key.cards)Object.assign(card.cases[0],{solution:'CHRÁNĚNÝ KLÍČ',rubric:'Za zdůvodnění lze získat 2 body.',sourceNote:'Interní poznámka k řešení'});
  return {set,key};
}
test('authoring keeps original cases, identities of edits and private keys aligned with overridable dimensions',()=>{
  const {set,key}=fixture();
  const defaults=createCaseSet();
  assert.equal(defaults.cards.length,10);
  assert.equal(defaults.cards[0].cases.length,4);
  assert.equal(defaults.cards[0].cases[0].questions.length,3);
  assert.notEqual(defaults.cards[0].cases[0],defaults.cards[1].cases[0]);
  assert.ok(reducesSet(set,1,1,1));
  assert.equal(reducesSet(set,3,2,3),false);
  const expanded=resizeSet(set,key,3,2,3);
  assert.equal(expanded.set.cards[0].cases[0].story,set.cards[0].cases[0].story);
  assert.equal(expanded.set.cards[0].cases[0].questions[0],set.cards[0].cases[0].questions[0]);
  assert.equal(expanded.key.cards[2].cases[1].solution,'');
  assert.equal(expanded.key.cards[0].cases[0].solution,key.cards[0].cases[0].solution);
  assert.equal(resizeSet(set,null,1,1,1).key,null);
  assert.throws(()=>resizeSet(set,key,21,1,1));
  assert.deepEqual(publicationProblems(set,key,true),[]);
  assert.ok(publicationProblems(set,null,true).length);
  assert.deepEqual(publicationProblems(set,null,false),[]);
  assert.ok(publicationProblems({...set,cards:[{title:'XR',cases:[{...set.cards[0].cases[0],xr:{environment:'hotel'}}]}]},null,false).some(x=>x.includes('odborníkem')));
  const replacement=caseVariant({...set,kind:'audit'},set.cards[0].cases[0],'Povolený výňatek',1);
  assert.equal(replacement.reviewed,false);assert.equal(replacement.questions.length,2);
  assert.match(replacement.story,/Povolený výňatek/);
  assert.match(replacement.questions[0],/ověřit/);
  assert.equal(sourceURL('javascript:alert(1)'),'');
  assert.equal(sourceURL('//cizi.example/obrazek.png'),'');
  assert.equal(sourceURL('https://jmeno:heslo@example.invalid/priloha'),'');
});
test('student and teacher Word documents contain only selected fields and preserve Czech, editing styles, and card boundaries',async()=>{
  const {set,key}=fixture(),JSZip=stage('jszip');
  // Throw if a student export even attempts to read teacher-only values.
  const untrustedKey=new Proxy({}, {get(){throw Error('student export read private key');}});
  Object.assign(set.cards[0].cases[0],{solution:'Privátní pole nesmí uniknout',staffMemo:'interní zápis'});
  const model=caseExportModel(set,untrustedKey,{audience:'student',privateKeys:true,cardIndex:0});
  assert.equal(model.cards.length,1);
  assert.throws(()=>caseExportModel(set,key,{audience:'teacher',privateKeys:false}));
  assert.throws(()=>caseExportModel(set,key,{cardIndex:3}));
  const blob=await caseDocx(model,JSZip);
  const doc=await JSZip.loadAsync(await blob.arrayBuffer());
  const xml=await doc.file('word/document.xml').async('text');
  assert.match(xml,/Zkouška &lt;a&gt; řemeslo/);
  assert.match(xml,/Případ &amp; údaj/);
  assert.match(xml,/Ověřte jednotku/);
  assert.doesNotMatch(xml,/Cvičný výrok ke kontrole/);
  const phase=caseExportModel(set,untrustedKey,{audience:'student',phase:'follow-up',cardIndex:0});
  assert.match(JSON.stringify(phase),/Cvičný výrok ke kontrole/);
  assert.match(JSON.stringify(phase),/Druhá směna/);
  assert.doesNotMatch(JSON.stringify(phase),/CHRÁNĚNÝ|Interní poznámka/);
  assert.match(xml,/w:val="Writing"/);
  assert.doesNotMatch(xml,/CHRÁNĚNÝ|Interní poznámka|Druhá směna|Zcela jiný|Privátní pole|interní zápis/);
  assert.match(await doc.file('word/styles.xml').async('text'),/w:lang w:val="cs-CZ"/);
  const hidden=caseExportModel({...set,hints:false},null,{cardIndex:0});
  assert.doesNotMatch(JSON.stringify(hidden),/Ověřte jednotku/);
  const teacher=caseExportModel(set,key,{audience:'teacher',privateKeys:true});
  const tdoc=await JSZip.loadAsync(await (await caseDocx(teacher,JSZip)).arrayBuffer());
  const tx=await tdoc.file('word/document.xml').async('text');
  assert.match(tx,/CHRÁNĚNÝ KLÍČ/);assert.match(tx,/Druhá směna/);assert.match(tx,/w:pageBreakBefore/);
  assert.match(tx,/Učitelská verze/);assert.doesNotMatch(tx,/w:val="Writing"/);
});
test('actual multi-page PDFs retain the last line of a long Czech case, the second card, and only the authorized key',async()=>{
  const {set,key}=fixture();
  const {jsPDF}=stage('jspdf');
  const source=await readFile(new URL('../public/js/utils/pdf-font-utils.js',import.meta.url),'utf8');
  const {addCzechFont}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
  const renderer=stage('pdfjs-dist/legacy/build/pdf.js');
  set.cards[0].cases[0].story=Array.from({length:110},(_,i)=>'Postup měření, ověření výsledků a rozhodnutí '+(i+1)+'.').join('\n')+'\nPoslední důkaz číslo sto deset.';
  for(const audience of ['student','teacher']){
    const model=caseExportModel(set,audience==='teacher'?key:null,{audience,privateKeys:audience==='teacher'});
    const bytes=await casePdf(model,jsPDF,addCzechFont).arrayBuffer();
    const pdf=await renderer.getDocument({data:new Uint8Array(bytes),useSystemFonts:true}).promise;
    try {
      assert.ok(pdf.numPages>=3);
      let result='';
      for(let i=1;i<=pdf.numPages;i++){const page=await pdf.getPage(i);result+=(await page.getTextContent()).items.map(v=>v.str).join(' ')+'\n';}
      assert.match(result,/Poslední důkaz číslo sto deset/);assert.match(result,/Zcela jiný případ/);
      assert.equal(result.includes('CHRÁNĚNÝ KLÍČ'),audience==='teacher');
      assert.equal(result.includes('Druhá směna'),audience==='teacher');
    } finally {await pdf.destroy();}
  }
});
