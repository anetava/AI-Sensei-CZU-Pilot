# Soukromá zkouška původní ANTE Academy

Tento sestavovací postup používá stejné vstupní moduly, přihlášení, učitelský kabinet, studentský portál a styly jako původní ANTE Studio. Adaptér v `staging/original` v testovací sestavě nahrazuje Firebase místními ukázkovými účty a dokumenty. Výběr role v horním pruhu odešle původní přihlašovací formulář s ukázkovým účtem. Vlastní e-mail ani heslo nejsou potřeba.

Dokumenty a jejich změny jsou uložené v `localStorage` daného původu. Přihlášená role je uložená v `sessionStorage` záložky. Přihlášený učitel otevře druhou roli odkazem **Otevřít studenta ve druhé kartě**. Obě role pracují se stejnou ukázkovou třídou a mají vlastní přihlášení. Vymazáním dat webu se obnoví výchozí ukázka. Pro testy se používají fiktivní jména, škola, lekce i zprávy. Cloudová AI, úložiště souborů a propojení s Telegramem jsou v této sestavě vypnuté.

V nabídce třídy najdete také badatelskou hodinu **Co vypovídají údaje o cestě do školy?** a úlohu **Zakázka v dílně s omezenou kapacitou**. Podklady jsou fiktivní. Badatelská lekce obsahuje také čtyři kartičky s kontrolou výpočtu a hranicemi použitých dat. Odpovědi, rozhodnutí a reflexe vznikají až při práci v ukázce. Samostatnou správu fiktivní instituce otevře učitel v horním pruhu přes **Správa ukázkové školy**. Tyto lekce se přidají také do dříve otevřené ukázky, existující záznamy se zachovají.

## Akademie Horizont a profesní rozvoj

Začněte v [učitelském Adaptiu](https://ante-academy-kabinet-test.aneta-vadovicova.chatgpt.site/?previewRole=professor&institution=horizont#adaptio). Nabídka rolí v horním pruhu otevře další účet do samostatné karty téhož prohlížeče. Škola má začínajícího a zkušeného učitele, uvádějící učitelku, ředitelku, firemního instruktora a tři studenty.

1. V učitelském kabinetu otevřete **Odborný výcvik**. Vytvořte fotografické zadání s otázkou k přípravě. Student otevře zadání, odpoví na otázku, označí místo na fotografii a popíše svůj postup. Vraťte práci s konkrétním doporučením. Student může z upozornění přejít zpět do zadání, práci dopracovat a samostatně odeslat reflexi. Předchozí pokus zůstane čitelný.
2. V **Můj profesní rozvoj – ADAPTIO** otevřete **Kompetence**. Vyberte konkrétní kompetenci a uložte pozorování. V **Rozvojové cíle** si určete, co chcete v příští hodině zkusit. V **Nácvik a pozorování** si otevřete příslušnou mikrolekci, nacvičte situaci a uložte pokus. Prostorový nácvik umožňuje měnit uspořádání pracoviště a ověřit dvě průchozí trasy.
3. V **Moje portfolio** přijměte vybraný pokus jako doklad. Zůstane označen jako simulace. Při dalším skutečném vyučování můžete uložit samostatný doklad, připojit svou lekci, zapsat pozorovanou změnu a ručně vybrat položky do PDF.
4. V **Mentoring** uložte téma, kritérium a část reflexe, kterou chcete sdílet. V horním pruhu otevřete uvádějící učitelku. U stejného zápisu připojte zpětnou vazbu. Po obnovení ji uvidí i jeho autor. Vlastní profesní poznámky zůstávají v účtu autora.
5. Otevřete firemního instruktora. Zadejte konkrétní pracoviště a nabídku stáže. V [rozhraní ředitelky](https://ante-academy-kabinet-test.aneta-vadovicova.chatgpt.site/?previewRole=director&institution=horizont&schoolDesk=leadership#leadership) vyberte **Partnerské stáže** a rozhodněte o nabídce. Schválenou stáž pak najdete v učitelském Adaptiu. V **Plány kvality** může vedení uložit metodické opatření a způsob ověření. V **Výuka a odborný výcvik** uvidí doložené činnosti a u malých skupin informaci, proč je jejich souhrn skrytý.

Ve veřejném cloudu tato ukázka AI nevolá. Učitel může sám otevřít vlastní mediální soubor a zapsat časové poznámky. Mediální soubor při této práci zůstává na zařízení. Sestava s přihlášením přes Firebase navíc umožňuje výslovně uchovat nebo odstranit soukromou přílohu uloženého nácviku.

## Prezentační průchod pro učitele

1. Otevřete **AI spolupracovníci**, pojmenujte koncept a napište cíl hodiny. Vyberte zdroj **Jak ověřit zdroj** a připravte návrh ze šablony. Upravte jednu činnost a schvalte nový koncept.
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

Pro vlastní instalaci Chromia nastavte `CHROMIUM_EXECUTABLE`. K prohlídce lze sestavení obsloužit statickým HTTP serverem. Adaptio používá stejné přihlášení a stejné ukládání jako ostatní části kabinetu. Externí metodické studio REFLEXE se otevírá ze samostatného odkazu. Česká metodika a rozdíly oproti původnímu Adaptiu jsou popsány v [integračním přehledu](adaptio-integration.md).

Pro kontrolu stejné sestavy v několika rolích spusťte:

```sh
ANTE_ORIGINAL_PREVIEW_DIST=/tmp/ante-original-preview node --test tests/professional-school.browser.mjs tests/student-alerts.browser.mjs
```

Sestavení obsahuje místní kopie front-endových knihoven, písma a českých, anglických a portugalských překladů. Testovací zámek závislostí používá dostupný npm balíček Fabric 5.3.0. Produkční HTML odkazuje na variantu CDN 5.3.1. Pro testy proti Firebase emulátorům použijte export `bundleOriginal({outfile, mode: 'firebase'})` z téhož nástroje, který zahrnuje skutečné Firebase SDK 10.12.2.

## Praktická výuka s fotografií

1. Vstupte jako ukázkový učitel a otevřete **Odborný výcvik → Nové fotografické zadání**. Vyberte vlastní JPEG, PNG nebo WebP, případně použijte modelový obrázek dřevěného spoje. Doplňte název, popis obrázku a úkol, poté zvolte **Zadat třídě**.
2. V druhé kartě stejného prohlížeče otevřete studenta a **Odborný výcvik**. Vyberte místo na fotografii myší, dotykem nebo klávesnicí. Popište pozorování a navrhněte další krok. Koncept zůstane soukromý až do odevzdání.
3. V kartě učitele zkontrolujte označené místo a odpověď. Připojte slovní hodnocení a zvolte **Vrátit k dopracování** nebo **Potvrdit splnění**. Po novém odevzdání obě role vidí původní odpověď i komentář v předchozích pokusech.
4. Pro opačný postup zadejte v části **Nový výcvik** slovní úkol a spusťte výcvik. Student nahraje vlastní fotografii. Učitel ji ohodnotí v **Ruční posouzení**. Po skončení lze práci posoudit v **Archivu ukončených výcviků**. Student ji najde v **Moje odevzdané fotografie**.

Ukázkový snímek dřevěného spoje byl vytvořen pomocí AI. Soukromý kabinet ukládá cvičné fotografie a odpovědi v daném prohlížeči. Pro společnou výuku z různých zařízení je potřeba samostatný školní backend. Používejte zde modelové podklady.

## Karty, univerzita a kariéra

| Role | Průchod v testovacím kabinetu |
|---|---|
| Vyučující | V **Kazuistiky a audit AI** otevřete pracovní kopii, upravte případ, potvrďte kontrolu a zadejte sadu skupině. Historie umožňuje otevřít dřívější verzi jako novou pracovní kopii. [Otevřít studio](https://ante-academy-kabinet-test.aneta-vadovicova.chatgpt.site/?previewRole=professor&institution=horizont#case-studio) |
| Student | V **Kazuistiky a portfolio** zkuste například výdej dezertu nebo hotelovou halu. Vyřešte otázky, doplňte podklady a odešlete. Po vrácení práci opravte. Po přijetí vyberte výsledek do svého portfolia. [Otevřít studentskou část](https://ante-academy-kabinet-test.aneta-vadovicova.chatgpt.site/?previewRole=student&institution=horizont#student/cases) |
| Univerzita | V semináři lze vybrat schválený partnerský projekt a kritéria konkrétní verze rámce. K dispozici je modelové zadání dvojice vědeckých článků. U dospělého modelového studenta Víta odkaz v jeho portfoliu otevírá osobní kariérní preference. [Seminář](https://ante-academy-kabinet-test.aneta-vadovicova.chatgpt.site/?previewRole=professor&institution=horizont#university) · [Dospělý student](https://ante-academy-kabinet-test.aneta-vadovicova.chatgpt.site/?previewRole=learner3&institution=horizont#student/cases) |
| Zájemce mimo školu a firma | Otevřete v samostatných kartách nového modelového zájemce a zaměstnavatele. Zájemce může založit vlastní dočasný účet bez školní role. Firma ve své části spravuje nabídky a odpovídá na výslovný zájem. [Založit modelový účet](https://ante-academy-kabinet-test.aneta-vadovicova.chatgpt.site/?careerJoin=1) · [Vyzkoušet připravený účet](https://ante-academy-kabinet-test.aneta-vadovicova.chatgpt.site/?previewRole=candidate&careerDesk=1#career) · [Otevřít firmu](https://ante-academy-kabinet-test.aneta-vadovicova.chatgpt.site/?previewRole=employer&careerDesk=1#talent) |

Původní soukromé zkouškové materiály se importují v učitelské knihovně autentizované databázové sestavy. Soubor s více obory zobrazí před uložením výběr sady. Originální materiály a odpovědi se nevkládají do distribučního balíku. Živé odborné zkoušení vyžaduje kontrolu aktuálního obsahu vyučujícím.
