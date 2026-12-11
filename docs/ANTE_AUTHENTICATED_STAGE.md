# Přihlášená testovací instituce ANTE

Tento vstup používá Firebase Auth a samostatná pravidla Firestore. Správce, učitel a student pracují přes tři odlišné účty. Uložení konceptu, publikace, zápisu do třídy a výsledku probíhá ve Firestore. Rozepsané odpovědi před dokončením lekce zůstávají na zařízení přihlášeného studenta.

## Lokální ověření

Použijte Node 22, JDK 21 a Chromium pro Playwright. Z kořene repozitáře spusťte:

```sh
npm ci
npm ci --prefix functions
npm ci --prefix functions-institution
npm ci --prefix staging/original --ignore-scripts
npx playwright install chromium
npm run verify:ante
```

Emulátory poslouchají na 127.0.0.1, Auth na portu 9198 a Firestore na 8188. Cíl má ID `demo-ante-institution`. Test v prohlížeči vytvoří vlastní dočasné účty a projde zveřejnění, odevzdání a odebrání přístupu. Proměnná `CHROMIUM_EXECUTABLE` může ukazovat na existující binární soubor Chromium.

Původní učitelský kabinet a studentský portál mají také vlastní průchod v Chromiu, který používá dočasné účty emulátoru `demo-ante-cabinet`. Samostatně jej spustíte přes `npm run test:original-cabinet`. Projde přihlášení obou rolí, učitelské nástroje, uložení reflexe a otevření navigace na telefonu, fotografické zadání s dopracováním a odevzdání fotografie přes emulátor Storage. Učitel a student mají nezávislá přihlášení v různých kontextech Chromia.

## Samostatné cloudové prostředí

Pro plnohodnotnou vzdálenou zkoušku je třeba přístup ke konkrétnímu samostatnému projektu `ante-institution-stage`, jeho registrované webové aplikaci, Firestore (default) a poskytovateli Auth Email/Password. Použijte tři testovací účty tohoto projektu. Přihlašovací údaje nepatří do repozitáře.

```sh
npx firebase deploy --project ante-institution-stage --config firebase.institutions.json --only hosting,firestore:rules
```

Přednasazovací kontrola ověří cílový projekt. Hosting připraví pouze sestavené rozhraní instituce s lokálně přibaleným Firebase SDK. Konfigurace původní aplikace, její funkce a produkční hosting používají samostatný proces. Ve výchozím nastavení jsou návrhy AI pro učitele vypnuté. K jejich zapnutí je nutná samostatná funkce a výslovné povolení institucí. Oprávnění, režimy testování a limity popisuje [institucionální generátor](ANTE_INSTITUTION_AI.md).

## Zřízení instituce

Ve staging projektu vytvořte testovací účty pro správce, učitele a studenta. Do dočasného souboru JSON mimo repozitář vložte skutečná UID těchto účtů podle příkladu.

```json
{
  "institutionId": "linhart",
  "name": "Linhartova akademie",
  "classId": "seminar",
  "classTitle": "Digitální gramotnost",
  "assignmentId": "overovani-zdroju",
  "admin": { "uid": "<admin-uid>", "displayName": "Ukázkový správce" },
  "teacher": { "uid": "<teacher-uid>", "displayName": "Ukázkový učitel" },
  "student": { "uid": "<student-uid>", "displayName": "Ukázkový student" }
}
```

S přihlašovacími údaji operátora pro daný staging projekt spusťte:

```sh
node tools/provision-institution.mjs ante-institution-stage /path/to/linhart.json
```

Skript ověří existenci a aktivitu všech tří účtů a v jediné operaci založí instituci, členství, třídu a koncept lekce. Existující instituci nepřepíše. Výchozí odkaz otevře instituci Linhart a třídu seminář. Další instituce používají stejný postup a vlastní hodnoty parametrů `?institution=…&class=…&assignment=…`.

Pro veřejnou prezentaci se syntetickými rolemi a daty v jednom prohlížeči použijte samostatnou [ukázku pro Linharta](ANTE_INSTITUTION_PREVIEW.md). Přístupová pravidla popisuje [datový model institucí](institutions.md).
