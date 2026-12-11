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
