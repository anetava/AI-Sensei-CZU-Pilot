import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium,expect } from '@playwright/test';
import { build } from 'esbuild';
import { createCaseSet,blankTeacherKey } from '../public/js/case-studio/author-model.mjs';
import { caseExportModel,caseDocx } from '../public/js/case-studio/export.mjs';

const repo=fileURLToPath(new URL('../',import.meta.url));
const stage=createRequire(new URL('../staging/original/package.json',import.meta.url));
const zip=stage('jszip');
test('the card author edits in Czech, explicitly publishes, isolates teacher guides and downloads actual documents', {timeout:75000}, async t=>{
  const result=await build({entryPoints:[path.join(repo,'public/js/case-studio/author.js')],bundle:true,format:'esm',platform:'browser',write:false,logLevel:'silent',plugins:[{
    name:'pinned-cabinet-dependencies',
    setup(esbuild){esbuild.onResolve({filter:/^https:/},args=>{
      const name=args.path.includes('lit-core')?'lit':args.path.includes('jspdf@')?'jspdf':null;
      if(!name)throw Error('Missing local dependency for '+args.path);
      return esbuild.resolve(name,{resolveDir:path.join(repo,'staging/original'),kind:args.kind});
    });},
  }]});
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE || undefined});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:1280,height:840},acceptDownloads:true});
  page.setDefaultTimeout(7500);
  const errors=[], external=[];
  page.on('pageerror',e=>errors.push(e.message));
  const origin='http://127.0.0.1:39552';
  const assets=new Map([
    ['/',['text/html','<!doctype html><html lang="cs"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link href="/growth.css" rel="stylesheet"><script src="/zip.js"></script><script type="module" src="/author.js"></script></head><body><main><case-set-author></case-set-author></main></body></html>']],
    ['/growth.css',['text/css',await readFile(path.join(repo,'public/growth.css'))]],
    ['/workshop-joint.jpg',['image/jpeg',await readFile(path.join(repo,'public/workshop-joint.jpg'))]],
    ['/author.js',['text/javascript',result.outputFiles[0].contents]],
    ['/zip.js',['text/javascript',await readFile(stage.resolve('jszip/dist/jszip.min.js'))]],
  ]);
  await page.route('**/*',r=>{
    const url=new URL(r.request().url());
    if(url.origin!==origin){external.push(url.href);return r.abort();}
    const asset=assets.get(url.pathname);
    if(!asset)return r.fulfill({status:404,body:''});
    return r.fulfill({contentType:asset[0],body:typeof asset[1]==='string'?asset[1]:Buffer.from(asset[1])});
  });
  await page.goto(origin);
  const set=createCaseSet({cardCount:1,caseCount:1,questionCount:1,title:'Učební karta',subject:'Matematika',topic:'Jednotky'});
  Object.assign(set.cards[0].cases[0],{title:'Kontrola jednotek',story:'Zvažte jednotky původního měření.',questions:['Které jednotky porovnáváte?'],media:'/workshop-joint.jpg',mediaAlt:'Fotografie zkušebního spoje s měřítkem.',mediaCaption:'Modelový podklad.'});
  const key=blankTeacherKey(set);
  Object.assign(key.cards[0].cases[0],{solution:'NÁVRH POUZE PRO HODNOTITELE',rubric:'Dva body za odůvodnění.'});
  await page.evaluate(async({set,key})=>{
    await customElements.whenDefined('case-set-author');
    const el=document.querySelector('case-set-author');el.set=set;el.key=key;
    window.caseEvents=[];for(const type of ['case-save','case-publish','case-author-change','case-generate'])el.addEventListener(type,e=>window.caseEvents.push({type,detail:e.detail}));
    await el.updateComplete;
  },{set,key});
  assert.equal(await page.locator('case-set-author').evaluate(el=>el.key),null);
  await expect(page.getByRole('button',{name:'Náhled s klíčem'})).toHaveCount(0);
  const story=page.getByLabel('Případová situace a rozhodovací problém');
  await story.evaluate(el=>{el.focus();el.setSelectionRange(6,6);});
  await story.pressSequentially(' X');
  assert.equal(await story.evaluate(el=>el.selectionStart),8);
  await page.getByText('Počet karet, případů a otázek',{exact:true}).click();
  await page.getByLabel('Případů na každé kartě').fill('2');
  await page.getByRole('button',{name:'Použít počty na celou sadu'}).click();
  await expect(page.getByLabel('Případ na kartě',{exact:true}).locator('option')).toHaveCount(2);
  await page.getByLabel('Případů na každé kartě').fill('1');
  await page.getByRole('button',{name:'Použít počty na celou sadu'}).click();
  await expect(page.getByLabel('Případ na kartě',{exact:true}).locator('option')).toHaveCount(2);
  await page.getByRole('button',{name:'Potvrdit zkrácení'}).click();
  await expect(page.getByLabel('Případ na kartě',{exact:true}).locator('option')).toHaveCount(1);

  const imported=await caseDocx(caseExportModel(set,null),zip);
  await page.getByText('Podklady a návrh varianty',{exact:true}).click();
  await page.locator('input[type=file]').setInputFiles({name:'Merici podklad.docx',mimeType:imported.type,buffer:Buffer.from(await imported.arrayBuffer())});
  await expect(page.getByLabel('Vybraný úryvek odborného podkladu')).toHaveValue(/Které jednotky/);
  await expect(page.getByRole('button',{name:'Odeslat úryvek a vyžádat návrh'})).toHaveCount(0);
  await page.getByRole('button',{name:'Schválit a zveřejnit sadu'}).click();
  assert.ok(!(await page.evaluate(()=>window.caseEvents.some(item=>item.type==='case-publish'))));
  await page.getByLabel('Zkontroloval/a jsem všechny karty a schvaluji jejich znění pro žáky.').check();
  await page.getByRole('button',{name:'Schválit a zveřejnit sadu'}).click();
  let published=await page.evaluate(()=>window.caseEvents.find(item=>item.type==='case-publish').detail);
  assert.equal(published.key,null);assert.equal(published.set.cards[0].cases[0].reviewed,true);

  await page.locator('case-set-author').evaluate(async(el,key)=>{el.privateKeys=true;el.key=key;el.cloud=true;await el.updateComplete;},key);
  await page.getByRole('button',{name:'Náhled s klíčem'}).click();
  await expect(page.getByText('NÁVRH POUZE PRO HODNOTITELE',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Náhled pro žáka'}).click();
  await expect(page.getByText('NÁVRH POUZE PRO HODNOTITELE',{exact:true})).toHaveCount(0);
  await page.getByRole('button',{name:'Projít kartu jako student'}).click();
  const trial=page.getByRole('region',{name:'Průchod kartou před zveřejněním'});
  await trial.getByLabel('Můj prvotní návrh').fill('Nejprve porovnám původní jednotky.');
  await expect(trial).not.toContainText('NÁVRH POUZE');
  await trial.getByRole('button',{name:'Zpět na zadání'}).click();
  await page.getByRole('button',{name:'Pohled učitele · Editor',exact:true}).click();
  await page.getByText('Podklady a návrh varianty',{exact:true}).click();
  await page.getByLabel('Název a původ podkladu').fill('Výukový protokol');
  await page.getByLabel('Vybraný úryvek odborného podkladu').fill('Specifický školou schválený modelový protokol.');
  await expect(page.getByRole('button',{name:'Odeslat úryvek a vyžádat návrh'})).toBeDisabled();
  await page.getByLabel(/Souhlasím s odesláním vybraného úryvku/).check();
  await page.getByRole('button',{name:'Odeslat úryvek a vyžádat návrh'}).click();
  assert.deepEqual(await page.evaluate(()=>window.caseEvents.find(x=>x.type==='case-generate').detail),{
    cardIndex:0,caseIndex:0,sourceTitle:'Výukový protokol',excerpt:'Specifický školou schválený modelový protokol.',
  });

  await page.getByText('Stáhnout karty',{exact:true}).click();
  const student=page.getByRole('group',{name:'Zadání pro žáky',exact:true});
  const [word]=await Promise.all([page.waitForEvent('download'),student.getByRole('button',{name:'Celá sada · DOCX'}).click()]);
  assert.match(word.suggestedFilename(),/-zadani\.docx$/);
  const doc=await zip.loadAsync(await readFile(await word.path()));
  const studentXml=await doc.file('word/document.xml').async('text');
  assert.doesNotMatch(studentXml,/NÁVRH POUZE/);
  assert.match(studentXml,/descr="Fotografie zkušebního spoje s měřítkem\."/);
  assert.ok((await doc.file('word/media/image1.png').async('uint8array')).length>1000);
  const faculty=page.getByRole('group',{name:'Zadání a soukromý klíč pro učitele',exact:true});
  const [pdf]=await Promise.all([page.waitForEvent('download'),faculty.getByRole('button',{name:'Celá sada · PDF'}).click()]);
  assert.equal((await readFile(await pdf.path())).subarray(0,4).toString(),'%PDF');
  await page.locator('case-set-author').evaluate(el=>{el.recordId='next-account-and-set';el.privateKeys=false;});
  await expect(page.getByRole('button',{name:'Náhled s klíčem'})).toHaveCount(0);
  assert.equal(await page.locator('case-set-author').evaluate(el=>el.key),null);
  assert.equal(await page.locator('case-set-author').evaluate(el=>el._excerpt),'');
  await page.setViewportSize({width:375,height:812});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
});
