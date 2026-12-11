# Soukromá zkouška původní ANTE Academy

Tento sestavovací postup používá stejné vstupní moduly, přihlášení, učitelský kabinet, studentský portál a styly jako původní AI Sensei. Adaptér v `staging/original` v testovací sestavě nahrazuje Firebase místními ukázkovými účty a dokumenty. Výběr role v horním pruhu odešle původní přihlašovací formulář s ukázkovým účtem. Vlastní e-mail ani heslo nejsou potřeba.

Dokumenty a jejich změny jsou uložené v `localStorage` daného původu. Přihlášená role je uložená v `sessionStorage` záložky. Přihlášený učitel otevře druhou roli odkazem **Otevřít studenta ve druhé kartě**. Obě role pracují se stejnou ukázkovou třídou a mají vlastní přihlášení. Vymazáním dat webu se obnoví výchozí ukázka. Pro testy se používají fiktivní jména, škola, lekce i zprávy. Cloudová AI, úložiště souborů a propojení s Telegramem jsou v této sestavě vypnuté.

V nabídce třídy najdete také badatelskou hodinu **Co vypovídají údaje o cestě do školy?** a úlohu **Zakázka v dílně s omezenou kapacitou**. Podklady jsou fiktivní. Badatelská lekce obsahuje také čtyři kartičky s kontrolou výpočtu a hranicemi použitých dat. Odpovědi, rozhodnutí a reflexe vznikají až při práci v ukázce. Samostatnou správu fiktivní instituce otevře učitel v horním pruhu přes **Správa ukázkové školy**. Tyto lekce se přidají také do dříve otevřené ukázky, existující záznamy se zachovají.

## Sestavení a kontrola

Spusťte z kořenového adresáře projektu. Sestavení přebírá styly původní aplikace z verzovaných souborů `public/styles.css` a `public/studio.css`. Cílový adresář musí být nový. Příkazy nevytvářejí nasazení.

```sh
npm ci
npm ci --prefix staging/original --ignore-scripts
node tools/build-original-preview.mjs /tmp/ante-original-preview
node --test tests/original-preview-data.test.mjs tests/original-preview.browser.mjs
```

Pro vlastní instalaci Chromia nastavte `CHROMIUM_EXECUTABLE`. K prohlídce lze sestavení obsloužit statickým HTTP serverem. Výchozí sestavení otevře původní ukázku Adaptia na jeho poskytovatelském webu po stisknutí tlačítka. Přihlášení školy do Adaptia a studio REFLEXE jsou samostatné odkazy. Produkční prostředí ANTE Academy ani Firebase pro tento postup nejsou potřeba.

Pro soukromé nasazení lze předat druhý argument s přezkoušenou statickou sestavou ukázkového Adaptia z jeho samostatného soukromého projektu. Sestavovací nástroj pak přidá ukázku do `/adaptio/` a kabinet ji otevírá ve vlastním iframe na stejném hostiteli. Zdrojový kód ani distribuční soubory Adaptia nepatří do tohoto repozitáře. Pro kontrolu výsledného adresáře včetně těchto dvou rolí lze použít následující příkazy.

```sh
node tools/build-original-preview.mjs /tmp/ante-private-release "$ANTE_ADAPTIO_DEMO_DIST"
ANTE_ORIGINAL_PREVIEW_DIST=/tmp/ante-private-release node --test tests/original-preview.browser.mjs
```

`ANTE_ADAPTIO_DEMO_DIST` musí být exportována také pro tento rozšířený prohlížečový test. Test otevře skutečný kabinet, vyzkouší obě role v Adaptio, uloží sebereflexi, znovu načte portfolio a otevře lekci ve studentské třídě. Každý požadavek mimo testovací původ v průběhu této kontroly způsobí selhání testu.

Sestavení obsahuje místní kopie front-endových knihoven, písma a českých i portugalských překladů. Testovací zámek závislostí používá dostupný npm balíček Fabric 5.3.0. Produkční HTML odkazuje na variantu CDN 5.3.1. Pro testy proti Firebase emulátorům použijte export `bundleOriginal({outfile, mode: 'firebase'})` z téhož nástroje, který zahrnuje skutečné Firebase SDK 10.12.2.
