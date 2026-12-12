import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { chromium, expect } from '@playwright/test';

const staging = createRequire(new URL('../staging/original/package.json',import.meta.url));

test('a learner freezes an independent response, checks originals against evidence and can review a different case on mobile', {timeout:60000}, async t => {
  const asset = await build({
    entryPoints:[fileURLToPath(new URL('../public/js/case-studio/audit-workspace.js',import.meta.url))],
    format:'esm',bundle:true,write:false,logLevel:'silent',
    plugins:[{name:'fixture-libraries',setup(builder) {
      builder.onResolve({filter:/^https:\/\/cdn\.jsdelivr\.net\/gh\/lit\/dist@3\/core\/lit-core\.min\.js$/},()=>{
        return {path:staging.resolve('lit')};
      });
    }}],
  });
  const origin='http://127.0.0.1:39552';
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE || undefined});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:375,height:815}});
  const errors=[];
  page.on('pageerror', e=>errors.push(e.message));
  await page.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.origin!==origin) {errors.push(url.origin); return route.abort();}
    if(url.pathname==='/app.js') return route.fulfill({contentType:'text/javascript',body:asset.outputFiles[0].text});
    return route.fulfill({contentType:'text/html',body:'<!doctype html><html lang="cs"><meta name="viewport" content="width=device-width, initial-scale=1"><script type="module" src="/app.js"></script><case-audit-workspace></case-audit-workspace></html>'});
  });
  await page.goto(origin);
  const subject=page.locator('case-audit-workspace');
  await subject.evaluate(async el=>{
    await customElements.whenDefined('case-audit-workspace');
    el.configuration={policy:'after-own',blind:true};
    el.cases=[{title:'Pomůcky',story:'Dvě skupiny sdílejí vybavení.',questions:['Komu připadne společná sada?'],
      change:'Skupiny se nyní sejdou současně.',samples:[{kind:'training',text:'Porovnejte souběžné používání.'}]},
    {title:'Termíny skupin',story:'Každý tým navštíví dílnu v jiný den.',questions:[]}];
    el.addEventListener('case-freeze',e=>{
      // The parent applies these only after the actual store confirms the checkpoint.
      if(e.detail.kind==='initial') el.lockedInitial={...el.lockedInitial,[e.detail.caseKey]:e.detail.value};
      if(e.detail.kind==='models') el.frozenModels={...el.frozenModels,[e.detail.caseKey]:e.detail.value};
    });
  });
  await expect(subject.getByRole('button',{name:'B · Práce s AI'})).toBeDisabled();
  await expect(subject.getByText('Skupiny se nyní sejdou současně.')).toHaveCount(0);
  await expect(subject.getByText('Porovnejte souběžné používání.')).toHaveCount(0);
  await subject.getByLabel('Podstatné informace a moje pochopení problému').fill('Společné dobré vybavení mají dva týmy.');
  await subject.getByLabel('Můj prvotní návrh').fill('Sady lze podle původního zadání střídat.');
  await subject.getByRole('button',{name:'Potvrdit můj prvotní návrh'}).click();
  await expect(subject.getByText('Skupiny se nyní sejdou současně.')).toBeVisible();
  await subject.getByRole('button',{name:'B · Práce s AI'}).click();
  const sheet = subject.getByRole('region',{name:'Srovnávací pracovní list'});
  const originals = subject.getByRole('region',{name:'Původní odpovědi a jejich původ'});
  await expect(sheet.getByText('Porovnejte souběžné používání.')).toBeVisible();
  await expect(originals.getByText('Porovnejte souběžné používání.')).toBeVisible();
  await subject.getByRole('button',{name:'Vložit skutečnou odpověď AI'}).click();
  await subject.getByLabel('Nástroj AI').fill('Nástroj vložený studentem');
  await subject.getByLabel('Datum získání odpovědi').fill('2026-03-05');
  await subject.getByLabel('Skutečně zadaný dotaz').fill('Co se nyní mění?');
  await subject.getByLabel('Původní odpověď AI').fill('Uvažujte počet současně pracujících týmů.');
  await subject.getByRole('button',{name:'Potvrdit původní odpovědi'}).click();
  await expect(originals.getByText('Uvažujte počet současně pracujících týmů.',{exact:true})).toBeVisible();
  await expect(sheet.getByText('Uvažujte počet současně pracujících týmů.',{exact:true})).toBeVisible();
  await expect(subject.getByLabel('Původní odpověď AI')).toHaveCount(0);
  await expect(subject.getByText('Nástroj vložený studentem',{exact:true})).toHaveCount(0);
  await subject.getByRole('button',{name:'C · Rozbor tvrzení'}).click();
  await subject.getByRole('button',{name:'Přidat tvrzení'}).click();
  await subject.getByLabel('Přesné znění tvrzení').fill('Záleží na souběhu práce.');
  await subject.getByLabel('Druh tvrzení').selectOption('fact');
  await subject.getByLabel('Můj závěr o tvrzení').selectOption('partial');
  await subject.getByLabel('Proč jsem zvolil/a tento závěr').fill('Počet společných sad závisí i na velikosti týmu.');
  await subject.getByRole('button',{name:'D · Odborné důkazy'}).click();
  await subject.getByRole('button',{name:'Připojit podklad k tvrzení 1'}).click();
  await subject.getByLabel('Druh důkazu').selectOption('law');
  await expect(subject.getByLabel('Rozhodné datum případu')).toBeVisible();
  await subject.getByLabel('Druh důkazu').selectOption('calculation');
  await subject.getByLabel('Postup výpočtu nebo důkazu').fill('Porovnal/a jsem množství pro dvě skupiny.');
  const work=await subject.evaluate(el=>el.draft);
  assert.equal(work.answers.c0.claims[0].evidence[0].type,'calculation');
  assert.equal(work.answers.c0.claims[0].verdict,'partial');
  assert.equal(work.answers.c0.models[0].text,'Uvažujte počet současně pracujících týmů.');
  await subject.getByLabel('Vyberte případ na kartě').selectOption('1');
  await expect(subject.getByLabel('Můj prvotní návrh')).toHaveValue('');
  await subject.getByLabel('Vyberte případ na kartě').selectOption('0');
  await expect(subject.getByLabel('Můj prvotní návrh')).toHaveValue('Sady lze podle původního zadání střídat.');
  await expect(subject.getByLabel('Můj prvotní návrh')).toHaveJSProperty('readOnly',true);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));
  assert.deepEqual(errors,[]);
});
