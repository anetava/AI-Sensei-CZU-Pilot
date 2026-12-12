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

U účtů se školním členstvím může pedagogické portfolio studenta otevřít a posoudit vyučující přiřazený ke stejné třídě v jeho instituci. Po odebrání třídy ztratí tento přístup a vlastní práce zůstane studentovi. Pravidla pro původní neinstitucionální účty ponechávají jejich historickou spolupráci uvnitř této skupiny. U školních konzultací server ověří oprávnění vyučujícího a zapíše školu ke konkrétní zprávě. Po přestupu má student vlastní historii, nový vyučující má přístup jen ke zprávám pro novou školu. Soukromý AI chat a nácvik se do institucionální učitelské konverzace nedostanou. Označení přečtení odkazuje na konkrétní doručenou zprávu.

Starší zprávy bez informace o škole zůstávají studentovi. Žádné automatické zpětné přiřazení předchozí škole neprobíhá. Školní účty v původním kabinetu potřebují důvěryhodné přiřazení ve `users/{uid}.institutionId` nebo `institutionIds` a odpovídající dokumenty členství se třídami. Samotné členství uložené pouze v neznámé instituci pravidla neumějí dohledat. Historické účty, které takové přiřazení nikdy neměly, sdílejí původní oprávnění v rámci starého kabinetu. U nových školních konzultací server udržuje trvalý příznak školní historie, takže smazání aktuálního přiřazení nezpřístupní zprávy historickým učitelům. Školní souhrn se ukládá odděleně podle instituce. Před nasazením nad reálnými smíšenými záznamy je nutné zkontrolovat dříve uložené texty v původních profilech a správnost školního registru.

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

Aktuální dostupnost ověříte příkazem `node tools/check-institution-staging.mjs`. Čte veřejnou konfiguraci očekávaného testovacího hostingu a zkontroluje identifikátor projektu a přihlašovací doménu. Při odpovědi HTTP 404 skončí chybou. Ke dni 12. prosince 2026 endpoint tuto odpověď skutečně vracel.

Pro kontrolu přihlášených rolí předejte v prostředí procesu `ANTE_STAGE_INSTITUTION` a `ANTE_STAGE_CLASS` s ID testovací školy a třídy. Dále nastavte `ANTE_STAGE_TEACHER_EMAIL`, `ANTE_STAGE_TEACHER_PASSWORD`, `ANTE_STAGE_STUDENT_EMAIL` a `ANTE_STAGE_STUDENT_PASSWORD` vyhrazených testovacích účtů. Stejný příkaz přihlásí každou roli zvlášť, ověří vydavatele identity a přečte ze serveru vlastní členství a třídu obou účtů. Kontrola nemění zadané práce ani výsledky. Stejnou přihlašovací kontrolu spouští `npm run test:institution` proti emulátorům před průchodem výuky v prohlížeči.

```sh
npx firebase deploy --project ante-institution-stage --config firebase.institutions.json --only hosting,firestore:rules
```

Přednasazovací kontrola ověří cílový projekt. Hosting připraví pouze sestavené rozhraní instituce s lokálně přibaleným Firebase SDK. Konfigurace původní aplikace, její funkce a produkční hosting používají samostatný proces. Ve výchozím nastavení jsou návrhy AI pro učitele vypnuté. K jejich zapnutí je nutná samostatná funkce a výslovné povolení institucí. Oprávnění, režimy testování a limity popisuje [institucionální generátor](ANTE_INSTITUTION_AI.md).

## Zřízení instituce

Ve staging projektu vytvořte testovací účty pro správce, učitele a studenta. Do dočasného souboru JSON mimo repozitář vložte skutečná UID těchto účtů podle příkladu.

```json
{
  "institutionId": "horizont",
  "name": "Akademie Horizont",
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
node tools/provision-institution.mjs ante-institution-stage /path/to/horizont.json
```

Skript ověří existenci a aktivitu všech tří účtů a v jediné operaci založí instituci, členství, třídu a koncept lekce. Existující instituci nepřepíše. Ukázkovou třídu v tomto příkladu otevře odkaz s parametry `?institution=horizont&class=seminar&assignment=overovani-zdroju`. Další instituce používají vlastní hodnoty těchto parametrů.

Samostatný kabinet má také [ukázku se syntetickými rolemi v jednom prohlížeči](ANTE_INSTITUTION_PREVIEW.md). Přístupová pravidla popisuje [datový model institucí](institutions.md).
