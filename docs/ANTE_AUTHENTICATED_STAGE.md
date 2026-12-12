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

## Akademie Horizont v plném kabinetu s databází

Akademie Horizont má osm vzájemně nezávislých účtů. Soukromá internetová ukázka pracuje s místními daty prohlížeče. Následující sestava používá skutečné přihlášení a lokální databázové služby. Vychází ze stejného seznamu rolí a tříd. Tato varianta slouží ke zkouškám s fiktivními daty na jednom počítači.

Po instalaci závislostí otevřete dva terminály. V prvním spusťte služby:

```sh
npm run build --prefix functions
npx firebase emulators:start --project demo-ante-cabinet --only auth,firestore,storage,functions
```

Ve druhém terminálu zvolte nové místní testovací heslo s alespoň 12 znaky. Skript ověřuje identifikátor projektu a adresy emulátorů. Opakované spuštění zachová již uložené účty, hesla, přiřazení a práci všech rolí.

```sh
read -rs -p 'Heslo modelových účtů: ' ANTE_EMULATOR_PASSWORD
export ANTE_EMULATOR_PASSWORD
GCLOUD_PROJECT=demo-ante-cabinet FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 node tools/seed-professional-school.mjs
unset ANTE_EMULATOR_PASSWORD
node tools/build-original-preview.mjs /tmp/ante-horizont-auth --emulator
python3 -m http.server 4173 --bind 127.0.0.1 --directory /tmp/ante-horizont-auth
```

V `http://127.0.0.1:4173/` se přihlaste například jako `ucitel@ante.test`, `mentor@ante.test`, `student@ante.test` nebo `reditelka@ante.test` heslem zvoleným při založení. Pro různé identity použijte samostatné profily prohlížeče. Roli vedení nebo firmy otevírá kabinet podle členství ve škole. Úplný [seznam testovacích identit](../staging/original/professional-school.mjs) odpovídá soukromé ukázce. Modelová služba vyžaduje samostatné povolení provozovatele. Po ukončení procesu se data ve výchozím nastavení zahodí. Pro navazující práci lze použít lokální export a import emulátorů.

## Samostatné cloudové prostředí

Název `ante-institution-stage` je v této konfiguraci vyhrazený cíl. Jeho dostupnost a přístup pro nasazení nebyly potvrzeny. Pro vzdálenou zkoušku institucionální správy je třeba přístup k tomuto samostatnému projektu, jeho registrované webové aplikaci, Firestore (default) a poskytovateli Auth Email/Password. Použijte tři testovací účty tohoto projektu. Přihlašovací údaje nepatří do repozitáře.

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
