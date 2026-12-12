import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium, expect} from '@playwright/test';
import {buildOriginalPreview} from '../tools/build-original-preview.mjs';

test('a seminar shows the selected material, keeps the follow-up sealed and checks every case before handoff', {timeout:110_000}, async t=>{
  const temporary=await mkdtemp(join(tmpdir(),'ante-case-journey-'));
  t.after(()=>rm(temporary,{recursive:true,force:true}));
  const site=process.env.ANTE_ORIGINAL_PREVIEW_DIST || await buildOriginalPreview(join(temporary,'site'));
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE || undefined});
  t.after(()=>browser.close());
  const context=await browser.newContext({viewport:{width:1366,height:850}});
  const origin='http://127.0.0.1:39671';
  const unexpected=[];
  await context.route('**/*', route=>{
    const url=new URL(route.request().url());
    if(url.origin!==origin){unexpected.push(url.hostname);return route.abort();}
    return route.fulfill({path:join(site,url.pathname.endsWith('/')?url.pathname+'index.html':url.pathname)});
  });
  async function enter(role,hash){
    const page=await context.newPage();
    page.on('pageerror',error=>unexpected.push(error.message));
    await page.goto(origin+'/?institution=horizont&previewRole='+role+'#'+hash);
    return page;
  }
  const teacherPage=await enter('professor','university');
  const studio=teacherPage.locator('case-studio-view');
  const source=studio.getByLabel('Výchozí materiál');
  await expect(source).toHaveValue('studie');
  const sample=studio.getByRole('complementary',{name:'Modelová ukázka výsledku'});
  await expect(sample.getByText('Může fakulta změnit semináře podle jednoho článku?')).toBeVisible();
  await source.selectOption('legislativa');
  await expect(sample.getByText('Zkušební obsluha v bistru')).toBeVisible();
  await source.selectOption('blank');
  await studio.getByRole('button',{name:'Připravit pracovní kopii'}).click();

  const editor=studio.locator('case-set-author');
  const name='Seminář o plánování konzultací';
  await editor.getByLabel('Název sady',{exact:true}).fill(name);
  await teacherPage.evaluate(()=>{location.hash='case-studio';});
  await expect(studio.getByRole('heading',{name:'Studio případových karet'})).toBeVisible();
  await expect(studio.getByRole('button',{name,exact:true})).toBeVisible();
  await teacherPage.evaluate(()=>{location.hash='university';});
  await expect(source).toHaveValue('studie');
  await studio.getByRole('button',{name,exact:true}).click();
  await editor.getByText('Akademický kurz a sylabus',{exact:true}).click();
  await editor.getByLabel('Kód předmětu').fill('VVS-17');
  await editor.getByText('Počet karet, případů a otázek',{exact:true}).click();
  for(const [label,value] of [['Karet v celé sadě','1'],['Případů na každé kartě','2'],['Otázek u každého případu','1']]){
    await editor.getByLabel(label).fill(value);
  }
  await editor.getByRole('button',{name:'Použít počty na celou sadu'}).click();
  await editor.getByRole('button',{name:'Potvrdit zkrácení'}).click();
  await editor.getByText('Nastavení výuky a zkoušení',{exact:true}).click();
  await editor.getByLabel('Předmět',{exact:true}).fill('Organizace výuky');
  await editor.getByLabel('Pravidla práce s AI').selectOption('stages');
  const stages=editor.getByRole('group',{name:'Etapy řešení'});
  for(const id of ['A','C','D','F'])await stages.getByRole('checkbox',{name:new RegExp('^'+id+' · ')}).uncheck();
  const permitted=editor.getByRole('group',{name:'Etapy s povolenou AI'});
  await permitted.getByRole('checkbox',{name:'Rozhodnutí a obhajoba'}).check();
  await permitted.getByRole('checkbox',{name:'Práce s AI'}).uncheck();

  const followup='Konzultace druhé skupiny se přesunula na stejnou hodinu.';
  const scenarios=[
    {title:'Úterní konzultace',story:'Dvě skupiny po pěti lidech mají ve střídavých časech využít šest míst.',question:'Co ověříte před potvrzením rozpisu?'},
    {title:'Páteční konzultace',story:'V pátek pracují dvě skupiny současně a každá má vlastní místnost.',question:'Který údaj potřebujete pro rozhodnutí o kapacitě?'},
  ];
  for(const [i,item] of scenarios.entries()){
    await editor.getByLabel('Případ na kartě',{exact:true}).selectOption(String(i));
    await editor.getByLabel('Název případu',{exact:true}).fill(item.title);
    await editor.getByLabel('Případová situace a rozhodovací problém').fill(item.story);
    await editor.getByLabel('Otázka 1',{exact:true}).fill(item.question);
    if(i===0){
      await editor.getByLabel('Nová podmínka po prvotním rozhodnutí').fill(followup);
      await editor.getByText('Výroky a odpovědi k posouzení',{exact:true}).click();
      for(const [j,phrase] of ['Každá skupina přichází zvlášť.','Obě skupiny mohou přijít současně.'].entries()){
        await editor.getByRole('button',{name:'Přidat výrok k posouzení'}).click();
        await editor.getByLabel('Text podkladu '+(j+1)).fill(phrase);
      }
    }
    await expect(editor.getByRole('complementary',{name:'Náhled z vaší práce'}).getByText(item.story,{exact:true})).toBeVisible();
  }
  await editor.getByRole('button',{name:'Náhled pro žáka'}).click();
  await expect(editor.locator('ante-module-guide')).toHaveJSProperty('step','release');
  await expect(editor.getByRole('region',{name:'Žákovský náhled'}).getByText(followup,{exact:true})).toHaveCount(0);
  await expect(editor.getByLabel('Třída nebo seminární skupina')).toBeVisible();
  await editor.getByRole('checkbox',{name:/Zkontroloval\/a jsem všechny karty/}).check();
  await editor.getByRole('button',{name:'Schválit a zveřejnit sadu'}).click();
  await expect(studio.getByRole('status')).toContainText('Schválená verze byla zadána třídě.');

  const studentPage=await enter('student','student/cases');
  await studentPage.setViewportSize({width:390,height:815});
  const student=studentPage.locator('case-studio-view');
  await student.getByRole('listitem').filter({hasText:name}).getByRole('button',{name:'Otevřít přidělenou kartu'}).click();
  await expect(student.getByText(/VVS-17/)).toBeVisible();
  const work=student.locator('case-audit-workspace');
  const guidance=work.locator('ante-module-guide');
  const defenseStage=work.getByRole('navigation',{name:'Etapy auditu'}).getByRole('button',{name:/^E · /});
  await expect(defenseStage).toBeDisabled();
  await expect(work.getByText(followup,{exact:true})).toHaveCount(0);
  await expect(guidance).toHaveJSProperty('step','A');
  await work.getByLabel('Podstatné informace a moje pochopení problému').fill('Pro jednu skupinu místa postačí.');
  await work.getByLabel('Můj prvotní návrh').fill('Ověřím, že se časy skupin nepřekrývají.');
  await work.getByRole('button',{name:'Potvrdit můj prvotní návrh'}).click();
  await expect(defenseStage).toBeEnabled();
  await expect(work.getByText(followup,{exact:true})).toBeVisible();
  await work.getByRole('button',{name:'B · Práce s AI'}).click();
  await expect(work.getByRole('button',{name:'Vložit skutečnou odpověď AI'})).toHaveCount(0);
  await work.getByLabel('Srovnání odpovědí').fill('Výroky se liší v předpokladu o časech příchodu.');
  await defenseStage.click();
  const firstDecision='Po změně rozvrhu domluvím jinou místnost nebo termín.';
  async function defend(item,decision,defense){
    await work.getByLabel('Moje konečné rozhodnutí').fill(decision);
    await work.getByLabel('Moje obhajoba a zvážené alternativy').fill(defense);
    await work.getByLabel(item.question).fill(defense);
  }
  await defend(scenarios[0],firstDecision,'Deset účastníků nemůže ve stejnou chvíli využít šest míst.');
  await expect(guidance.getByRole('complementary',{name:'Náhled z vaší práce'}).getByText(firstDecision,{exact:true})).toBeVisible();
  await work.getByRole('button',{name:'Pokračovat na další případ'}).click();
  await expect(work.getByLabel('Vyberte případ na kartě')).toHaveValue('1');
  await expect(guidance).toHaveJSProperty('step','B');
  await expect(guidance.getByText('K porovnání zatím není přiřazen žádný text. Pokračujte další etapou.')).toBeVisible();
  await defenseStage.click();
  await work.getByRole('button',{name:'Zkontrolovat úplnost karty'}).click();
  const check=work.getByRole('region',{name:'Kontrola před odevzdáním'});
  await expect(check.getByRole('button',{name:'Přejít na případ 2'})).toBeVisible();
  await expect(check.getByRole('button',{name:'Přejít na případ 1'})).toHaveCount(0);
  await check.getByRole('button',{name:'Přejít na případ 2'}).click();
  await defenseStage.click();
  await defend(scenarios[1],'Ověřím vybavení obou místností.','Počet míst musí stačit každé skupině zvlášť.');
  await expect(check).toContainText('Všechny povinné části jsou vyplněny.');
  assert.ok(await studentPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));

  await student.getByRole('button',{name:'Odevzdat učiteli'}).click();
  await expect(student.getByRole('status')).toContainText('Odevzdáno vyučujícímu.');
  await expect(work.locator('ante-module-guide')).toHaveCount(0);
  await expect(student.locator('ante-module-guide')).toHaveJSProperty('step','submit');
  await studio.getByRole('listitem').filter({hasText:name}).getByRole('button',{name:'Odevzdané práce'}).click();
  await studio.getByRole('button',{name:'Otevřít práci'}).click();
  await expect(studio.locator('ante-module-guide')).toHaveJSProperty('step','assess');
  await expect(studio.getByRole('complementary',{name:'Náhled z vaší práce'}).getByText(firstDecision,{exact:true})).toBeVisible();
  assert.deepEqual(unexpected,[]);
});
