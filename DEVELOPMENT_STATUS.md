# Stav vývoje ANTE Academy

12. prosince 2026 · větev `ante-institution-v2`

## Kabinet podle činností a výsledků

Nástěnka nabízí 22 činností ve čtyřech skupinách. U každé lze před otevřením zobrazit výsledek, roli učitele i úlohu studenta. U fotografického rozboru přechází stejná obrazovka od zadání přes odevzdání a lidské posouzení až k reflexi. Po odevzdání používá údaje z příslušného pokusu. Změnu původního konceptu kazuistiky lze dohledat i po rychlém přepnutí mezi editory.

Pro běžnou lekci lze napsat vlastní materiál, připojit PDF, zkontrolovat studentské zobrazení a zveřejnit lekci ve vybrané třídě. V projektu může student doložit vlastní obhajobu. V Adaptiu se profesní cíl dá uzavřít po zapsání dokladu a reflexe. Označení průběhu používá osobní údaje pouze v oprávněném kontextu otevřeného záznamu. Starší pedagogická portfolia a konzultace vyžadují před rozšířením na skutečné samostatné školy zpřesnění serverových oprávnění. Přístup učitele ve starších kolekcích je širší než zobrazený výběr v rozhraní.

[Otevřít učitelský kabinet](https://ante-academy-kabinet-test.aneta-vadovicova.chatgpt.site/?previewRole=professor&institution=horizont#dashboard) · [Průchod všemi činnostmi](docs/pruchod-moduly.md) · [Skutečný opravený pokus](public/ukazky/fotografie-vysledek.png) · [Vyexportované pedagogické portfolio](public/ukazky/portfolio-z-praxe.pdf)

## Kazuistiky, praktický nácvik a kariérní pilot

Učitelský kabinet má nadále jméno **ANTE Studio**. V běžné navigaci jsou nyní položky **Kazuistiky a audit AI** a **Vysokoškolská výuka**. V žákovském portálu je **Kazuistiky a portfolio**. Editor lekce využívá dostupnou šířku vedle navigace a má také režim celé plochy. Při psaní případu se záhlaví zmenší. [Učitelský kabinet](https://ante-academy-kabinet-test.aneta-vadovicova.chatgpt.site/?previewRole=professor&institution=horizont#case-studio) · [Studentská zadání](https://ante-academy-kabinet-test.aneta-vadovicova.chatgpt.site/?previewRole=student&institution=horizont#student/cases)

| Oblast | Co lze provést |
|---|---|
| Autorská práce a vyhlášení zkoušky | Sestavit nebo upravit sadu, importovat výňatek vlastního materiálu, nahradit jednotlivý případ, nahlédnout do konkrétní verze, stáhnout PDF a editovatelný DOCX. Vydání zachytí přesnou verzi a třídu. V autentizované sestavě je klíč ve zvláštních dokumentech vyučujícího. |
| Samostatná práce a audit AI | Student si vylosuje stálou kartu, uloží rozpracovanou odpověď, podle zadání potvrdí vlastní prvotní návrh a teprve poté otevře změnu situace. Rozliší druh tvrzení, doloží zdroj, pasáž nebo výpočet a zdůvodní závěr. Skutečné výstupy AI vkládá s dotazem, datem a označením nástroje. Připravené cvičné výroky mají vlastní označení. |
| Odevzdání a výsledek | Učitel po odevzdání uvidí odpovědi a hodnotí čtyři kritéria. Může prodloužit čas, práci vrátit nebo ji přijmout. Při ústní zkoušce přijetí vyžaduje záznam z obhajoby. Student dobrovolně ukládá do portfolia doklad s otázkami, argumentací, hodnocením a vybranými kritérii. Po stažení úlohy ze třídy mu doklad zůstává. Vedení má souhrn od pěti různých studentů a malé skupiny jsou skryté. |
| Odborná výuka a XR | Restaurace, kuchyně a hotelová hala sdílejí jeden model prostorového nácviku. Žák označí stanoviště, změní rozložení, prověří změněné podmínky a vysvětlí další krok. Funkční je půdorys ovládaný klávesnicí, 3D i rozhraní WebXR v podporovaných podmínkách. |
| Univerzita a Adaptio | Vedení schvaluje verzované rámce zvlášť pro studující a pro rozvoj vyučujících. Učitel spojuje sylabus a výstupy kurzu s vybranými kritérii a schváleným projektem partnera. V ADAPTIO může projít metodickým nácvikem vysokoškolského semináře a uložit výsledek do profesního portfolia. |
| ANTE Career a ANTE Talent | Dospělý modelový zájemce si založí samostatný testovací účet nebo vyzkouší účet školy. Sám zapíná porovnávání, může vybrat doklady pro porovnání a vidí soulad, rozdíly i chybějící údaje. Firma nejprve uvidí jen pseudonym a výslovně vybrané dovednosti k nabídce. O zpřístupnění polí a výpisů rozhoduje po oboustranném zájmu zájemce. Rozsah má dobu platnosti, lze jej zúžit nebo odvolat. Přístupy se evidují. |
| Modelová licence | Vedení školy a oprávněná firma mohou zadat počet míst i obě cenové složky, potvrdit modelový doklad a zobrazit historii svého účtu. Částka se počítá v celých Kč. Kandidát tuto službu neplatí. Ukázka nepřijímá platby. |

### Původ obsahu a technická ověřitelnost

Autorské materiály Anety Vadovičové k legislativě mají 10 karet, 40 případů a 120 otázek. Pro převod byla zkontrolována studentská i učitelská verze. Osobní import obsahuje originální zadání a klíč. V repozitáři i online modelové škole je jiná, samostatně napsaná cvičná sada stejného rozsahu. K ní je dalších deset oborových situací a dvanáct kompetencí s pozorovatelnými kritérii. [Původ karet](docs/cases-origin.md) · [Metodika a literatura](docs/case-research.md)

Při předchozím vydání případových karet prošlo všech 198 automatických testů v příkazu `npm run verify:ante`, včetně 43 prohlížečových testů a samostatného průchodu původního kabinetu s Firebase Auth, Firestore a Storage.

Sady a rozpracované práce mají vlastní verze. Přístup k instituci, třídě, roli a předávaným polím autorizuje server. Prohlížečové testy zahrnují skutečné stahování dokladu, zpětné otevření práce, dobu platnosti souhlasu a omezení rozhraní na mobilu. Emulátory Firebase ověřují pravidla také přímo s různými uživatelskými identitami. Generování podle výňatku má individuální povolení, rozpočtový limit, kontrolu citované pasáže a ochranu proti opakování požadavku. Test funkce používá dodanou odpověď testovacího poskytovatele.

### Rozsah pilotu

Online kabinet je soukromá zkouška nad syntetickými daty jednoho prohlížeče. Testovací účty sdílejí modelové záznamy mezi kartami. Pravidelná kontrola kariérních podmínek se v této verzi provede při prvním otevření po termínu. Pro samostatný běh v lokálním emulátoru je k dispozici `node tools/run-career-pilot-schedule.cjs --watch`.

Živý placený model, sdílený vzdálený Firebase pilot na různých zařízeních, fyzické VR/AR brýle, kontakty skutečných zaměstnavatelů, platby a kvalifikované digitální doklady zatím nemají provozní ověření. Před skutečným náborem je třeba rozhodnout o oprávnění ke zprostředkování a konkrétním nasazení podle AI Act. Jedna simulace dokládá školní nácvik. Dlouhodobý pedagogický účinek, ochota firem platit a provozní náklady vyžadují pilot s institucí. [Výzkum a omezení XR](docs/xr-reference.md) · [Kariérní režim a zdroje](docs/career-research.md)

## Profesní rozvoj a odborné vyučování

[Otevřít učitelské Adaptio](https://ante-academy-kabinet-test.aneta-vadovicova.chatgpt.site/?previewRole=professor&institution=horizont#adaptio) · [Otevřít vedení Akademie Horizont](https://ante-academy-kabinet-test.aneta-vadovicova.chatgpt.site/?previewRole=director&institution=horizont&schoolDesk=leadership#leadership) · [Scénář v osmi ukázkových účtech](docs/ANTE_ORIGINAL_PREVIEW.md).

| Oblast | Realizované a testovatelné činnosti |
|---|---|
| Adaptio Start a Grow | Přihlášený učitel pracuje přímo v kabinetu. Má osm upravitelných adaptačních milníků, vlastní cíle, sebehodnocení u konkrétní kompetence, doporučené mikrolekce a osobní priority. Katalog rozlišuje společný KRAAU, oborový zdroj, návrhy pro školní použití, DigCompEdu a UNESCO. |
| Nácvik, pozorování a portfolio | Učitel může reagovat v osmi didaktických situacích, zkusit prostorové uspořádání pracoviště nebo časově komentovat vlastní audio a video. Porovná své pokusy a vybere konkrétní doklady do českého PDF. Při dokládání rozlišuje skutečnou výuku, pozorování a simulaci. Připojení původního souboru k uloženému pokusu je v autentizované sestavě samostatná volba s limitem 16 MiB. |
| Mentor a sborovna | Vedení určí účel a dvojici. Jen aktivně přidělený mentor a autor vidí výslovně sdílený zápis. Při odvolání nebo novém přiřazení se dřívější oprávnění neobnovuje. Učitel může příspěvek do sborovny sdílet, přijímat reakce a stáhnout jej. |
| Praktická výuka | Učitel přidá otázku k připravenosti a fotografický úkol. Student označí místo, odevzdá odpověď, obdrží reakci a může práci dopracovat. Po reakci učitele může odeslat vlastní reflexi. Centrum upozornění vede ke konkrétnímu zadání. |
| Adaptio Coach a AI spolupracovníci | Šest kontextových způsobů práce s povoleným poskytovatelem, kontrola práva ke zdroji, předání pouze vybraného úryvku, kvóta a audit bez obsahu rozhovoru. V soukromé ukázce jsou k dispozici redakčně připravené otázky a nástroje. Přijetí návrhu a uložení do portfolia řídí učitel. |
| Vedení a firma | Vlastní pohled vedení, dobrovolné žádosti o metodickou podporu, plánování a tisk opatření, souhrn výuky, přidělení mentoringu a schvalování stáží. Instruktor může zadat a sledovat vlastní nabídku. Agregace vychází z doložených aktivit. Počty žádostí či studentských prací mají pravidla pro malé skupiny. |

**Rozsah ověření.** Vývojová větev obsahuje dvě sestavy stejných obrazovek. Soukromá online ukázka sdílí fiktivní data mezi kartami téhož prohlížeče. Databázové kontroly používají Firebase Auth, Firestore a Storage v izolovaných emulátorech, samostatné účty a obě sady pravidel. Prověřují také souběžnou úpravu, dotazy mezi institucemi, odvolání mentoringu, výběr podkladů pro kouče a přístup ke zvuku a videu. Volání skutečného placeného modelu a společný vzdálený pilot na různých zařízeních vyžadují oprávněné oddělené prostředí. Podrobnosti popisují [převod původního Adaptia](docs/adaptio-integration.md) a [mezinárodní rešerše a metodika](docs/research-teacher-growth.md).

**Otevřené části zadání.** Plné pokrytí místního ŠVP, ověření výkonu ve skutečné výuce, školní retenční lhůty, sdílení mediálního souboru s mentorem, napojení na evidenci zaměstnavatelů a empirické ověření doporučení vyžadují další vývoj nebo spolupráci pilotní školy. Souhrny a školní plány pracují s konkrétní evidencí v aplikaci. Hotový inspekční nebo výroční výkaz z nich současná verze nesestavuje.

## Co si vyzkoušet

V [soukromém testovacím kabinetu](https://ante-academy-kabinet-test.aneta-vadovicova.chatgpt.site/) zvolte **Vstoupit jako ukázkový učitel**. V horním pruhu otevřete studenta ve druhé kartě. Obě role pracují se stejnou ukázkovou třídou v jednom prohlížeči. Přístup k webu má vlastník. Uložené změny zůstávají na daném zařízení. Podrobný postup pro tuto [ukázku](docs/ANTE_ORIGINAL_PREVIEW.md) a pro [tři přihlášené účty](docs/ANTE_AUTHENTICATED_STAGE.md) je v dokumentaci.

| Kde | Co funguje |
|---|---|
| Učitelský kabinet | Z původního přehledu otevřete přípravu hodiny, rozpracovanou lekci, projekty, živou otázku i studio agentů. Kabinet obsahuje Adaptio pro začínající a uvádějící učitele, vstup do studia REFLEXE a vlastní portfolio. |
| Odborný výcvik | Fotografické zadání pro třídu, označení místa, soukromý koncept, reakce učitele a historie dopracování. V živém výcviku může učitel otevřít a ohodnotit fotografii studenta i po skončení hodiny. |
| Editor lekce | Výběr z 21 metod v češtině a angličtině. Vložte cíl, změňte metodu, upravte fáze, čas a větvení. Učitel schvaluje verzi. Student si vede soukromé poznámky. Po výslovném odevzdání tří odpovědí učitel v editoru vidí jejich podobu k dané verzi. |
| Studio agentů | Učitel vybere podklad a až tři ze šesti operací, upraví výstup a schválí vytvoření konceptu. Studio ověřuje původ citovaného úseku. Zveřejnění vyžaduje samostatný krok. Ukázka označuje výstup ze šablony. Modelový poskytovatel ve funkcích vyžaduje výslovné povolení a dostupnou kvótu. |
| Projektová výuka | Tři dvojjazyčná zadání s rolemi, milníky a rozhodováním. Učitel přidělí projekt třídě, student odevzdá doklad a obhajobu, učitel vrátí hodnocení podle rubriky. Po posouzení může vyžádat dopracování. Student rozepsanou odpověď uloží soukromě a sám ji odevzdá. Obě role vidí původní verzi, předchozí kola i změnu hodnocení každého kritéria. Učitel filtruje práce podle toho, kdo je na řadě. Publikované zadání a pracovní list lze stáhnout v IMS Common Cartridge 1.1. |
| Živá hodina | Dvě až čtyři možnosti, soukromá volba studenta, změna hlasu do uzavření, učitelský přehled počtů a historie otázek. |
| Studentský portál | Rozhodovací případy z dílny a poradenství, vlastní zdůvodnění a uložená reflexe. V dílně lze měnit dva časové údaje a uložit výsledek propočtu do vlastní obhajoby. Kartičky opakují nezvládnutou položku po deseti minutách a postupně prodlužují interval úspěšného vybavení. Tútor umožňuje otevřít konkrétní pasáž učiva. Při otevření server znovu ověří oprávnění a obsah. |
| Výsledky | Kvízy a testy vyhodnocuje server podle zveřejněných otázek. Po odmítnutém uložení zůstanou vyplněné odpovědi k dalšímu odeslání. Přehledy používají doložené výsledky a ukazují, z kolika pozorování vycházejí. Skupinový export zahrnuje jen metriky s výsledky alespoň pěti různých studentů. Pozorování hodiny pracuje s pozorovatelnými událostmi a odhadem podílu řeči. |
| Správa instituce | Oddělené členství a oprávnění správce, učitele a studenta. Správce nastaví značku, barevnost a pedagogické předvolby. Uložení má souběžný auditní záznam. Správce může pozastavit model pro svou instituci. Povolení modelové služby zajišťuje provozovatel. |

Přehled jednotlivých modulů, skutečně ověřených průchodů a otevřených bodů pro školní provoz obsahuje [ověření výuky](docs/overeni-vyuky.md).

## Ověření a technická rozhodnutí

- Veřejně provozovaná aplikace má vlastní vydávací postup. Tato větev rozšiřuje stávající obrazovky. Testovací sestava používá původní vstupní moduly a oddělený datový adaptér s fiktivními záznamy. Soukromá ukázka nevolá cloudový model. Vlastní audio a video lze otevřít pro lokální pozorování. Adaptio je součástí společné sestavy kabinetu.
- `npm run verify:ante` spouští jednotkové testy, překlad backendu, testy pravidel, skutečná volání s databázovým emulátorem a průchody Chromiem. Závislosti pro kořen, obě sady funkcí a sestavu kabinetu nainstalujte podle [návodu](docs/ANTE_AUTHENTICATED_STAGE.md). Použijte aktuální Node 22, JDK 21 a odpovídající Chromium.
- Editor ukládá změny existujících lekcí po polích a váže rozepsané změny na konkrétní lekci a účet. Regresní test zahrnuje rychlé přiřazení třídy a publikaci, přepnutí lekce při psaní i odstranění poslední položky média.
- Původní publikované lekce se čtou podle oprávnění vlastníka a členství ve třídě. Větvení, hlasování a odevzdávky mají samostatná pravidla. Výsledky této kontroly se vztahují na ověřené cesty. Další starší moduly potřebují vlastní revizi.
- Výběr postupů a primární zdroje pro zahraniční platformy obsahuje [produktová rešerše](docs/research-product.md).

## Rozpracováno a další priority

1. Připravit školní pilot na samostatném vzdáleném Firebase projektu. Ověřit více zařízení a různá skutečná přihlášení, obnovu ze zálohy, odvolání členství a přístupnost s učiteli. Sdílený školní pilot dosud neběží.
2. Vyhodnotit odpovědi povoleného modelu na anonymních českých úlohách, kvalitu citací, cenu a pedagogický přínos. Současné testy pokrývají smlouvu poskytovatele, oprávnění a chování při chybě. Zbývají další specializovaní agenti a multimodální scénáře.
3. U původních kvízů a testů je klíč součástí výukové lekce dostupné studentovi. Pro zkoušky s utajeným klíčem je třeba oddělit jeho doručení od studentského obsahu.
4. Ověřit import Common Cartridge ve školním LMS. Propojení přes LTI, předávání známek, sdílené týmové dokumenty a vrstevnické hodnocení čekají na implementaci.
5. Dokončit provozní a právní revizi se školou, včetně účelů zpracování, retenčních lhůt, exportu a výmazu dat, oprávnění starších modulů a podmínek komerčního nasazení.
