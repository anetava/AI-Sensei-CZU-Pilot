# Stav vývoje ANTE Academy

11. prosince 2026 · větev `ante-institution-v2`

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

- Veřejně provozovaná aplikace má vlastní vydávací postup. Tato větev rozšiřuje stávající obrazovky. Testovací sestava používá původní vstupní moduly a oddělený datový adaptér s fiktivními záznamy. Modelová volání a mikrofon jsou v soukromé ukázce vypnuté. Soukromá distribuce Adaptia má vlastní sestavovací postup.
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
