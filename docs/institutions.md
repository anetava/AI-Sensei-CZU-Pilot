# Datový model institucí ANTE

Institucionální prostředí používá vlastní projekt Firebase Auth a Firestore s pravidly `firestore.institutions.rules`. Původní ANTE Studio používá svoji stávající konfiguraci a pravidla. Pravidla institucí se smějí nasadit pouze do samostatného projektu určeného pro ANTE. Nasazení samostatných pravidel do stávajícího projektu by odepřelo přístup k původním kolekcím.

Po ověření identity v Auth určuje oprávnění záznam člena v konkrétní instituci. Uživatel může mít v různých institucích odlišné role. Založení instituce a prvního správce vyžaduje důvěryhodný proces s Admin SDK. Klient otevírá instituci podle jejího ID. Firestore nezveřejňuje adresář institucí.

Všechny cesty v tabulce začínají `institutions/{orgId}`.

| Relativní cesta | Pole | Oprávnění |
| --- | --- | --- |
| kořen instituce | `name` (1–160 znaků) | Člen čte údaje vlastní instituce. Správce může změnit název. |
| `members/{uid}` | `displayName`, `role`, `classIds[]` | Každý člen čte svůj profil. Správce spravuje seznam, role a zařazení do tříd. Zachovává si vlastní správcovský přístup. |
| `classes/{classId}` | `title`, `teacherId` | Správce zřizuje třídu a určuje vyučujícího z členů s rolí učitele nebo správce. Třídu vidí také vyučující a zařazení studenti. |
| `classes/{classId}/assignments/{assignmentId}` | `title`, `instructions`, `lessonId`, `published` | Správce nebo vyučující připravuje a publikuje zadání. Student čte zveřejněné úlohy ve své třídě. |
| `classes/{classId}/assignments/{assignmentId}/submissions/{uid}` | `response`, `submittedAt` | Zařazený student může ve zveřejněné úloze číst svou odpověď a jednou ji odevzdat. Správce a vyučující třídy čtou odevzdané práce. |

`uid` musí být skutečné UID z příslušného projektu Auth. Správce může přiřadit roli `admin`, `teacher` nebo `student`. Studentské `classIds` obsahuje nejvýše 100 ID tříd v dané instituci. Pro připojení existujícího účtu se uživatel nejdřív přihlásí do testovacího prostředí. První přihlášení vytvoří potvrzení vlastnictví UID v `institution_accounts/{uid}`. Uživatel předá své UID správci, který zadá jeho zobrazované jméno a vybere roli učitele nebo studenta. Samotné potvrzení nedává přístup k žádné instituci. Při zrušení členství rozhodují o přístupu už následující požadavky na server. Dříve stažený obsah může zůstat na zařízení.

Učitel načítá své třídy s podmínkou `where('teacherId', '==', uid)`. Student čte třídy po jednotlivých ID z členství. Pro seznam zadání musí studentský dotaz obsahovat `where('published', '==', true)`. Odstranění třídy nebo zadání není dostupné prostřednictvím klientských pravidel. Zadání lze upravovat do chvíle zveřejnění. Pro změnu již zveřejněných pokynů musí vyučující vytvořit nové zadání.

Správce při založení třídy vybere jejího vyučujícího. Jediná transakce vytvoří třídu a koncept lekce. U existujícího kódu třídy aplikace zachová stávající data. V přehledu odkazů může správce otevřít konkrétní zadání a předat jeho adresu vyučujícímu či studentům.

Odpověď je řetězec o délce 1–16 000 znaků. Volitelný údaj `studentDisplayName` musí přesně odpovídat jménu v členském profilu v okamžiku odevzdání. Čas odevzdání nastavuje server přes `serverTimestamp()`. Výsledek vypočítaný v prohlížeči slouží pro formativní zpětnou vazbu. Pro závazné hodnocení by vyhodnocení muselo proběhnout na důvěryhodném serveru. Do dokumentu zveřejněného zadání patří jen obsah určený všem zařazeným studentům.

## Ověření pravidel

Skript `tests/institution-rules.emulator.mjs` potřebuje lokální Firestore emulator s těmito pravidly a s ID projektu `demo-ante-institution`. Testuje správu rolí, oddělení institucí, vyučující a studijní skupiny, koncepty, publikování, čtení odpovědí a změny oprávnění během práce. Testovací záznamy používají pro každý běh nové ID instituce. Emulátor může po ukončení procesu záznamy zahodit.

```sh
npx firebase emulators:exec --config firebase.institutions.json --project demo-ante-institution --only firestore 'node --test tests/institution-rules.emulator.mjs'
```
