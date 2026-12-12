import test from 'node:test';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium, expect} from '@playwright/test';
import {academicCasePath} from '../public/js/shared/academic-case-path.mjs';
import {buildOriginalPreview} from '../tools/build-original-preview.mjs';

const origin = 'http://127.0.0.1:39557';
async function cabinet(t) {
  const temp = await mkdtemp(join(tmpdir(), 'ante-academic-seminar-'));
  t.after(() => rm(temp,{recursive:true,force:true}));
  const site = process.env.ANTE_ORIGINAL_PREVIEW_DIST || await buildOriginalPreview(join(temp,'site'));
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE || undefined});
  t.after(() => browser.close());
  const context = await browser.newContext();
  context.setDefaultTimeout(7500);
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    return route.fulfill({path:join(site,url.pathname === '/' ? 'index.html' : url.pathname)});
  });
  return context;
}

test('a university educator saves the academic route, rehearses the seminar and accepts evidence into the portfolio', {timeout: 100000}, async t => {
  const context = await cabinet(t);
  const page = await context.newPage();
  await page.goto(origin+'/?institution=horizont&previewRole=professor#adaptio/today');
  await page.getByText('Moje profesní zaměření',{exact:true}).click();
  await page.getByLabel('Profesní role').selectOption('academic');
  await page.getByRole('button',{name:'Uložit mou cestu'}).click();
  await expect(page.getByText('Záznam byl uložen.',{exact:true})).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Profesní role')).toHaveValue('academic');
  await page.getByRole('link',{name:'Přejít k mikrolekci'}).click();
  await expect(page.getByLabel('Vybraná mikrolekce')).toHaveValue(academicCasePath.id);
  await expect(page.getByText('Odborný článek má DOI.',{exact:false})).toBeVisible();
  await page.getByLabel('Co přesně řeknete?').fill('Ukažte místo, kde autoři popisují druh měření.');
  await page.getByRole('button',{name:'Zobrazit odpověď v nácviku'}).click();
  await expect(page.getByText('Umím ukázat konkrétní část metodiky.',{exact:false})).toBeVisible();
  await page.getByLabel('Vaše navazující věta').fill('Které tvrzení se skutečně opírá o zvolený ukazatel?');
  await page.getByLabel('Vlastní reflexe nad konkrétním dokladem').fill('Popsal jsem výchozí podklad přímo podle vybraného úryvku.');
  await page.getByLabel('Co vyzkoušíte při příští příležitosti?').fill('V dalším semináři požádám o odlišné vysvětlení.');
  await page.getByRole('button',{name:'Uložit pokus do mého rozvoje'}).click();
  await expect(page.getByText('Tento pokus je uložený ve vašem profesním rozvoji.',{exact:true})).toBeVisible();
  const portfolio = new URL(page.url());
  portfolio.hash = 'adaptio/portfolio';
  await page.goto(portfolio.href);
  await page.getByRole('button',{name:'Připravit doklad · Nácvik · '+academicCasePath.title}).click();
  await expect(page.getByLabel('Původ výkonu')).toHaveValue('simulated');
  await page.getByRole('button',{name:'Přijmout do mého portfolia'}).click();
  await expect(page.getByText('Doklad byl přijat do soukromého portfolia.',{exact:true})).toBeVisible();
  await page.reload();
  await expect(page.getByRole('checkbox',{name:'Nácvik · '+academicCasePath.title})).toBeVisible();
});

test('leadership approves an institutional framework and a teacher chooses its criterion for a private portfolio entry', {timeout:100000}, async t => {
  const context=await cabinet(t);
  const director=await context.newPage();
  await director.goto(origin+'/?institution=horizont&previewRole=director');
  await director.getByRole('button',{name:'Kompetenční rámce',exact:true}).click();
  const editor=director.locator('university-frameworks');
  await editor.getByRole('button',{name:'Nový rámec',exact:true}).click();
  const title='Fakultní rámec odborné diskuse';
  await editor.getByLabel('Název rámce',{exact:true}).fill(title);
  await editor.getByLabel('Program nebo oblast působnosti').fill('Příprava lektorů');
  await editor.getByLabel('Zdroj a rozhodnutí o přijetí').fill('Cvičné rozhodnutí programové rady č. 3/2026');
  await editor.getByLabel('Název kompetence',{exact:true}).fill('Obhájit volbu ukazatele');
  await editor.getByLabel('Pozorovatelné kritérium').fill('Vysvětlí vztah mezi zdrojem a tvrzením.');
  await editor.getByLabel('Vhodný doklad výkonu').fill('Vlastní argument z modelového semináře.');
  await editor.getByRole('button',{name:'Uložit koncept'}).click();
  await expect(editor.getByRole('status')).toHaveText('Koncept rámce je uložený.');

  const teacher=await context.newPage();
  await teacher.goto(origin+'/?institution=horizont&previewRole=professor#adaptio/skills');
  const reader=teacher.locator('university-frameworks');
  await expect(reader.getByLabel('Rámec instituce')).toBeVisible();
  await expect(reader.getByRole('option',{name:title})).toHaveCount(0);
  await editor.getByRole('button',{name:'Schválit uloženou verzi pro pedagogy'}).click();
  await expect(editor.getByRole('status')).toHaveText('Schválená verze je dostupná pedagogům této instituce.');
  await reader.getByRole('button',{name:'Obnovit seznam rámců'}).click();
  await reader.getByLabel('Rámec instituce').selectOption({label:title});
  await expect(reader.getByText('Příprava lektorů · schválená verze 2',{exact:true})).toBeVisible();
  await reader.getByRole('button',{name:'Připravit vlastní doklad k této kompetenci'}).click();
  await expect(teacher.getByText(title+' · verze 2',{exact:true})).toBeVisible();
  await teacher.getByLabel('Konkrétní důkaz nebo popis podkladu').fill('Anonymizovaný výňatek a vlastní zdůvodnění volby.');
  await teacher.getByRole('button',{name:'Přijmout do mého portfolia'}).click();
  await expect(teacher.getByText('Doklad byl přijat do soukromého portfolia.',{exact:true})).toBeVisible();
  await teacher.reload();
  await teacher.getByRole('checkbox',{name:'Obhájit volbu ukazatele'}).locator('..').locator('..').getByRole('button',{name:'Upravit doklad'}).click();
  await expect(teacher.getByText(title+' · verze 2',{exact:true})).toBeVisible();
});
