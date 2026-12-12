# Návrhy diferencovaného zadání pro vyučující

Institucionální funkce `suggestInstitutionInstructions` v codebase `institution-ai` navrhuje úpravu pokynů pro lekci *Jak ověřit tvrzení AI*. Funkce načítá oprávnění učitele, příslušnost třídy a stav konceptu. Do požadavku pro model vkládá právě rozepsané pokyny vyučujícího a pevný pedagogický cíl lekce. Osobní informace studentů do textu pokynů nevkládejte. Funkce nečte odevzdané práce ani výsledky. Učitel může návrh upravit a samostatně uložit.

## Podmínky pro vzdálenou zkoušku

1. Cílem je výhradně Firebase projekt `ante-institution-stage` s povoleným účtováním, Firestore, Firebase Auth, Cloud Functions druhé generace a Vertex AI API (`aiplatform.googleapis.com`). Hostovaná funkce běží v `europe-west1`.
2. Připravte pro běh funkce servisní účet `ante-institution-ai@ante-institution-stage.iam.gserviceaccount.com`. Potřebuje oprávnění pro čtení ověřovaných dokumentů ve Firestore, transakční zápis čítačů a volání `aiplatform.endpoints.predict` ve stejném projektu. Nasazující identita musí umět použít tento účet. Funkce získává krátkodobý přístupový token přes Application Default Credentials.
3. Pro danou instituci musí důvěryhodný operátor nastavit `aiDraftsEnabled: true` na dokumentu její instituce. Uživatelský účet potřebuje roli `teacher` v téže instituci a musí být pověřeným vyučujícím dané třídy. Zadání musí být v konceptu a mít `lessonId: overovani-zdroju`.
4. Vzdálená zkouška vyžaduje dostupnost modelu `gemini-3.5-flash-lite` v evropském multiregionu `eu` pro daný účet. Funkce používá pevný endpoint `aiplatform.eu.rep.googleapis.com`, jeden výstup, nejvýše 700 výstupních tokenů a minimální úroveň uvažování. Náklady závisí na skutečném využití a cenách zvoleného projektu.

Po splnění podmínek lze nasadit pouze institucionální funkci. Původní funkce ANTE Studio používají jiný konfigurační soubor a jiný codebase.

```sh
npx firebase deploy --project ante-institution-stage --config firebase.institutions.json --only functions:institution-ai
```

## Limity a místní ověření

Server přijímá nejvýše 4 000 znaků vstupu a vrací nejvýše 3 500 znaků. Transakce ve Firestore povolí osm zahájených požadavků na uživatele napříč institucemi a čtyřicet na instituci za jeden den UTC. Současně může běžet jeden požadavek daného uživatele a dva požadavky dané instituce. Neúspěšný pokus spotřebuje jednu položku denního limitu. Rezervace při přerušení procesu vyprší po 90 sekundách. Po návratu modelu funkce opět kontroluje oprávnění a stav konceptu.

Lokální projekt `demo-ante-institution` používá přes emulátor Firestore na smyčce počítače deterministickou simulaci označenou v odpovědi hodnotou `simulated: true`. Test poskytovatele ověřuje URL, obsah požadavku a zpracování odpovědi s místní náhradou HTTP služby. Tyto testy neověřují fakturaci, dostupnost účtu ani pedagogickou kvalitu živého modelu.

```sh
npm ci --prefix functions-institution
npm test --prefix functions-institution
npx firebase emulators:exec --config firebase.institutions.json --project demo-ante-institution --only firestore "node --test functions-institution/test/callable.emulator.cjs"
```

[Gemini 3.5 Flash-Lite](https://docs.cloud.google.com/gemini/platform/models/gemini/3-5-flash-lite) · [Regionální endpointy Google Cloud](https://docs.cloud.google.com/gemini/platform/resources/locations)
