# Soukromá zkouška původní ANTE Academy

Tento sestavovací postup používá stejné vstupní moduly, přihlášení, učitelský kabinet, studentský portál a styly jako původní ANTE Studio. Adaptér v `staging/original` v testovací sestavě nahrazuje Firebase místními ukázkovými účty a dokumenty. Výběr role v horním pruhu odešle původní přihlašovací formulář s ukázkovým účtem. Vlastní e-mail ani heslo nejsou potřeba.

Dokumenty a jejich změny jsou uložené v `localStorage` daného původu. Přihlášená role je uložená v `sessionStorage` záložky. Přihlášený učitel otevře druhou roli odkazem **Otevřít studenta ve druhé kartě**. Obě role pracují se stejnou ukázkovou třídou a mají vlastní přihlášení. Vymazáním dat webu se obnoví výchozí ukázka. Pro testy se používají fiktivní jména, škola, lekce i zprávy. Cloudová AI, úložiště souborů a propojení s Telegramem jsou v této sestavě vypnuté.

V nabídce třídy najdete také badatelskou hodinu **Co vypovídají údaje o cestě do školy?** a úlohu **Zakázka v dílně s omezenou kapacitou**. Podklady jsou fiktivní. Badatelská lekce obsahuje také čtyři kartičky s kontrolou výpočtu a hranicemi použitých dat. Odpovědi, rozhodnutí a reflexe vznikají až při práci v ukázce. Samostatnou správu fiktivní instituce otevře učitel v horním pruhu přes **Správa ukázkové školy**. Tyto lekce se přidají také do dříve otevřené ukázky, existující záznamy se zachovají.

## Prezentační průchod pro učitele

1. Otevřete **Studio agentů**, pojmenujte koncept a napište cíl hodiny. Vyberte zdroj **Jak ověřit zdroj** a připravte návrh ze šablony. Upravte jednu činnost a schvalte nový koncept.
2. Otevřete koncept v editoru a zvolte **Připravit scénář**. Vyberte metodu, upravte cíl nebo čas, sestavte návrh a schvalte jej. Po návratu do lekce vyberte **Ukázková třída** a přepněte stav **Koncept** na zveřejněnou lekci.
3. Přes horní pruh otevřete studenta ve druhé kartě. V **Moje třídy** otevřete ukázkovou třídu, novou lekci a **Výukový scénář**. Student zvolí postup a uloží výstupy ke třem krokům. V náhledu si přečte, co předává, a zvolí **Odevzdat učiteli**. V učitelském editoru otevřete scénář a zvolte **Zobrazit odevzdané práce této verze**. Uvidíte tři odevzdané odpovědi.
4. Pro hodnocení s rubrikou otevřete v učitelské kartě **Projektová výuka**. Zveřejněte projekt třídě. V druhé kartě student odevzdá rozhodnutí a vlastní obhajobu. V první kartě učitel uvidí podklady, zhodnotí kritéria a vrátí slovní zpětnou vazbu. Student ji uvidí u svého projektu.
5. U posouzené obhajoby napište, co má student doplnit, a klikněte na **Vrátit k dopracování**. Student může soukromě uložit koncept, znovu jej otevřít a zvolit **Odevzdat dopracování**. V učitelském filtru **K posouzení** se práce objeví znovu. Po uložení nové rubriky uvidí učitel i student předchozí a současné posouzení každého kritéria. Další kolo můžete otevřít u stejné práce.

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

Sestavení obsahuje místní kopie front-endových knihoven, písma a českých, anglických a portugalských překladů. Testovací zámek závislostí používá dostupný npm balíček Fabric 5.3.0. Produkční HTML odkazuje na variantu CDN 5.3.1. Pro testy proti Firebase emulátorům použijte export `bundleOriginal({outfile, mode: 'firebase'})` z téhož nástroje, který zahrnuje skutečné Firebase SDK 10.12.2.

## Praktická výuka s fotografií

1. Vstupte jako ukázkový učitel a otevřete **Odborný výcvik → Nové fotografické zadání**. Vyberte vlastní JPEG, PNG nebo WebP, případně použijte modelový obrázek dřevěného spoje. Doplňte název, popis obrázku a úkol, poté zvolte **Zadat třídě**.
2. V druhé kartě stejného prohlížeče otevřete studenta a **Odborný výcvik**. Vyberte místo na fotografii myší, dotykem nebo klávesnicí. Popište pozorování a navrhněte další krok. Koncept zůstane soukromý až do odevzdání.
3. V kartě učitele zkontrolujte označené místo a odpověď. Připojte slovní hodnocení a zvolte **Vrátit k dopracování** nebo **Potvrdit splnění**. Po novém odevzdání obě role vidí původní odpověď i komentář v předchozích pokusech.
4. Pro opačný postup zadejte v části **Nový výcvik** slovní úkol a spusťte výcvik. Student nahraje vlastní fotografii. Učitel ji ohodnotí v **Ruční posouzení**. Po skončení lze práci posoudit v **Archivu ukončených výcviků**. Student ji najde v **Moje odevzdané fotografie**.

Ukázkový snímek dřevěného spoje byl vytvořen pomocí AI. Soukromý kabinet ukládá cvičné fotografie a odpovědi v daném prohlížeči. Pro společnou výuku z různých zařízení je potřeba samostatný školní backend. Používejte zde modelové podklady.
