# Podklady pro vývoj ANTE Academy

Stav k 11. prosinci 2026. Rešerše vychází z návodů, vydání a nabídek provozovatelů. Popis pracovního postupu je možné doložit z dokumentace. Účinek na výsledky studentů by vyžadoval vlastní měření.

| Oblast | Porovnané platformy | Rozhodnutí pro ANTE |
|---|---|---|
| Učitelský agent | Flint, SchoolAI, MagicSchool, Mizou, Khanmigo | Učitel vybere zdroj a povolené operace. Návrh upraví, zkontroluje vazbu na zdroj a uloží jako samostatný koncept. [Zdroje a obchodní modely](research-agents.md) |
| Metody a příprava | Curipod, Brisk Teaching, Eduaide.AI, Diffit, TeachMateAI | Převod lekce mezi metodami zachová cíl. Každá fáze určuje činnost studenta a doklad učení. [Srovnání pracovních postupů](research-methods.md) |
| Projekty a hodnocení | Canvas LMS, D2L Brightspace, Labster, Class Companion, Wayground | Student volí postup, odevzdá podklad a obhajuje rozhodnutí. Zpětnou vazbu podle zveřejněných kritérií zadává učitel. [Podklady a omezení](research-projects.md) |
| Student, opakování a zdroje | NotebookLM, Google for Education, Carnegie Learning MATHia, Coursera Coach, Squirrel Ai, Singapore SLS, atama＋ | Nejprve vlastní pokus, poté zpětná vazba a další krok. Zdroje dodané učitelem musí jít rozpoznat a otevřít. [Srovnání studentských funkcí](research-student.md) |
| Živá výuka | Microsoft Education, Kahoot!, Classting, Annoto | Učitel otevře a uzavře otázku, může reagovat na skutečné rozložení odpovědí. [Zdroje, nabídky a regionální kontext](research-live.md) |

V červenci 2026 singapurské ministerstvo popsalo generování činností nad podklady vybranými učitelem a cílenou zpětnou vazbu podle odpovědí nebo rubriky. Finská skupina Sanoma na podzim 2026 představila nástroj Sanna pro přípravu výuky a úpravu materiálů. V ANTE má původ zdroje a kontrola výsledku před zveřejněním přednost před přidáváním dalšího obecného chatu. [Singapore SLS](https://www.learning.moe.edu.sg/teachers/teaching-and-learning-on-sls/aied-features/) · [Oznámení Sanoma Learning](https://www.sanoma.com/en/news/2026/nasdaq/sanoma-learning-launches-sanna-an-ai-teacher-assistant-designed-to-reduce-teachers-workload/)

## Modelové služby a přenositelnost

Studio předává vybrané operace a podklad serverovému poskytovateli. Před schválením ověřuje tvar odpovědi a přítomnost citované pasáže v oprávněném zdroji. Shoda citace sama neověří správnost závěru. Stávající poskytovatel ANTE používá Vertex AI. Rozhraní pro generování lze při testu vyměnit. Další možností pro budoucí pilot je poskytovatel s vyhledáváním ve schválených souborech. Před jeho zapojením bude nutné oddělit úložiště institucí, vyhodnotit retenci a porovnat kvalitu na stejných českých úlohách. [Strukturované výstupy Gemini](https://ai.google.dev/gemini-api/docs/structured-output) · [File search](https://platform.openai.com/docs/guides/tools-file-search)

Pro obousměrné propojení se školním LMS přichází v úvahu LTI 1.3 s Deep Linking a samostatnými oprávněními pro seznam členů a předávání výsledků. Zprovoznění vyžaduje registraci konkrétního LMS a ověření proti partnerské instalaci. [1EdTech LTI](https://www.1edtech.org/standards/lti)

## Před zavedením do školy

Další revize s provozovatelem školy má určit účel a rozsah každého toku dat, správce a zpracovatele, informační povinnosti, retenci, postup uplatnění práv a potřebu posouzení vlivu. Samostatně vyhodnotí zamýšlený účel nástrojů pro hodnocení a jejich klasifikaci. Učitel rozhoduje o výsledném hodnocení. Pozorování nahrávek se zaměřuje na pozorovatelné projevy při výuce. Produkční soulad ani bezpečnost nelze potvrdit pouze výsledky automatických testů. [GDPR](https://eur-lex.europa.eu/eli/reg/2016/679/oj) · [Akt o umělé inteligenci, zejména čl. 5, čl. 6 a příloha III](https://eur-lex.europa.eu/eli/reg/2024/1689)

## Odborná výuka, český trh a interoperabilita

Doplněno 13. prosince 2026 z veřejných stránek provozovatelů a škol. Přehled zachycuje popsané funkce a veřejně prezentované obchodní modely. Podrobnosti o interní architektuře a zkušenosti po přihlášení vyžadují zdokumentované rozhraní nebo testovací přístup.

| Zdroj | Co lze ověřit | Důsledek pro ANTE |
|---|---|---|
| Rouxbe, Culinary Institute of America a Kyoto Culinary School | Online profesní kurzy, studijní programy v gastronomii a kvalifikační příprava v různých kuchařských specializacích. Rozdílné modely zahrnují placenou výuku a institucionální studium. | Použít stávající mikrolekci pro přípravu. Hodnotit samostatně doložený výkon v dílně podle učitelských kritérií. [Rouxbe](https://www.rouxbe.com/) · [CIA](https://www.ciachef.edu/) · [Kyoto Culinary School](https://www.kyoto-chorishi.ac.jp/) |
| Typsy a OneFile | Typsy nabízí hotelům a restauracím nástroje pro zaškolení a sledování standardů. OneFile nabízí poskytovatelům odborného vzdělávání správu učňů a elektronická portfolia. | Opakovaně použít jeden doklad pro učitelské posouzení a následný zápis. Přístup k portfoliu má vycházet z účelu a role. [Typsy](https://www.typsy.com/) · [OneFile](https://www.onefile.co.uk/) |
| WorldSkills, ITE a Republic Polytechnic | WorldSkills zviditelňuje dovednosti prostřednictvím profesních soutěží. ITE kombinuje kvalifikační programy, Work-Study Diploma a krátké kurzy. Republic Polytechnic je veřejná vzdělávací instituce. | Učitel připraví pozorovatelné výkony pro jednu profesní situaci a vybere vhodný důkaz. Oborová zadání zůstávají upravitelná. [WorldSkills](https://worldskills.org/) · [ITE](https://www.ite.edu.sg/) · [Republic Polytechnic](https://www.rp.edu.sg/) |
| ScioBot a Školobot | Český vstup tématem a třídou, upravitelná příprava a export. Školobot zveřejňuje katalog šablon i možnost zkoušky služby. | Krátký vstup v části Dnes má pokračovat přímo do přípravy. Před publikací lze ověřit studentské zobrazení a pracovat i bez generování. [ScioBot](https://www.sciobot.cz/) · [Školobot](https://skolobot.cz/) |
| EduConnect a MojePraxe | EduConnect uvádí oborové úlohy, testy, evidenci praxe a doklady dovedností. MojePraxe nabízí školám smlouvy, instruktorem potvrzenou docházku a deník. | Propojit referenci na pracoviště, skutečný výkon a potvrzení odpovědné osoby v odborném výcviku ANTE. Zdrojový záznam lze využít při exportu deníku. [EduConnect](https://educonnect.cz/) · [MojePraxe](https://mojepraxe.cz/) |
| EDOKO, Nerligo, Bezli a Umíme to | Partnerská síť pro kariérní orientaci, školní administrativa, digitální materiály a interaktivní procvičování. | Partnerské role ponechat v existujícím institucionálním toku. Knihovna má přiřaditelný materiál, student dostane konkrétní další krok. Případné propojení se školní administrativou vyžaduje určení systému evidence. [EDOKO](https://edoko.cz/) · [Nerligo](https://nerligo.cz/) · [Bezli](https://bezli.cz/) · [Umíme to](https://www.umimeto.org/) |
| Ablevio a Gloat | Ablevio prezentuje transparentní párování talentů. Doména Gloat přesměrovává na Synq, který popisuje agentické činnosti v HR. Veřejný popis neumožňuje ověřit rozhodovací pravidla ani přístup ke kandidátským údajům. | Zobrazit doložené shody, rozdíly a chybějící údaje. Spravovat dobu platnosti a rozsah přístupu uživatelem. [Ablevio](https://ablevio.com/) · [Synq](https://synq.ai/) |

U Axonify, Lobster Ink, Roleo a Tiny nebyl při této kontrole doložen primární zdroj s úplným popisem požadovaných funkcí. Pro podrobnější srovnání architektury, ceníků a konkrétních pracovních postupů je třeba navázat zdokumentovaným přístupem k produktům.

Pro výměnu zadání a hodnocení je kandidátem QTI. Import do spolupracujícího LMS musí mít oddělené oprávnění k autorskému klíči a ke studentskému zadání. OneRoster je kandidát na synchronizaci skupin a členství. MCP dává smysl pro externí schválené nástroje s jasně vymezeným přístupem a schvalováním operací. Pro oddělení klíčů a stávající místní demonstrační nástroje stačí současné transakce a oprávnění Firebase. [QTI](https://www.1edtech.org/standards/qti) · [OneRoster](https://www.1edtech.org/standards/oneroster) · [MCP 2026-07-28](https://modelcontextprotocol.io/specification/2026-07-28)
