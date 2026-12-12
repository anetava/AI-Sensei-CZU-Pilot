# Prostorový nácvik v ANTE Studio

Učitel může do kazuistiky vložit model restaurace, hotelové haly nebo cvičné kuchyně. Vybere jedno ze tří stanovišť k rozpoznání, určí výchozí polohu dvou kusů vybavení a podle potřeby přidá vlastní zadání a vysvětlení. Žák otevře stejnou úlohu v prohlížeči. Model znázorňuje půdorys na abstraktní síti 8 × 6. Výsledek vypovídá o průchodu simulací. Průchodnost skutečného pracoviště, správnost pracovního postupu a praktickou způsobilost ověřuje učitel samostatně.

## Co musí žák vyřešit

1. Podle popisu vybere odpovídající objekt. Při záměně dostane vodítko k rozpoznání a může volbu zopakovat. Správná volba otevře vysvětlení včetně případné poznámky učitele.
2. Přesouvá dva předměty mezi vyznačenými místy a kontroluje průchodnost dvou různých tras. Kontrola ověří vzájemný překryv vybavení a počítá nejmenší vzdálenost mezi každým úsekem trasy a půdorysem každého předmětu. Zpětná vazba jmenuje konkrétní místo problému. Opakované chyby zpřístupní podrobnější nápovědu.
3. Po prvním úspěchu se změní zadání i vstup do místnosti. Žák musí původní řešení upravit, protože první uspořádání blokuje novou trasu. Pevný bod a druhá trasa zůstávají společným orientačním bodem.
4. Žák zapíše zdůvodnění změny a navrhne, co ověří na skutečném pracovišti. K rozpracované kazuistice připojí konečný výsledek výslovným uložením. Učitel uvidí obě konfigurace, popis kontrol a žákovu reflexi. Automatická kontrola geometrie neposuzuje kvalitu vlastní reflexe.

Model počítá pouze uvedenou geometrii. Prostorové odstupy se uvádějí v políčkách. Převod na stavební, hygienické nebo bezpečnostní normy by vyžadoval skutečné rozměry, zaměření a odborné posouzení. Současné učitelské úpravy jsou omezené na katalog připravených scén a jejich parametry. Každý nový druh předmětu nebo provozu vyžaduje doplnění geometrie, didaktického zadání a testů.

## Původ pedagogických podnětů

Masarykova univerzita eviduje projekt Filozofické fakulty a společnosti Lifeliqe Czech s.r.o. pod číslem CZ.01.01.01/01/24_062/0007576 na období červenec 2025 až červen 2027. Mezi zveřejněné cíle patří adaptivní 3D modul pro teoretickou i praktickou výuku STEM a dostupnost na běžných zařízeních i ve virtuální realitě. Veřejná karta popisuje záměr a očekávaný výstup. Neuvádí měření dosaženého vzdělávacího účinku. Samostatný komerční katalog Lifeliqe představuje profesní simulace výrobce. Scény ANTE vznikly pro tento repozitář. [Karta projektu MU](https://www.muni.cz/vyzkum/projekty/75247) · [Katalog Lifeliqe](https://www.lifeliqe.com/)

Český Corinth popisuje využití interaktivních modelů i rozšířené reality při školním výkladu. Labster v úloze Experimental Design pracuje s opakováním pokusu. Arizona State University popisuje konkrétní využití krátké VR aktivity v biologické výuce. Pro ANTE z toho vychází jednoduchý sled činností. Žák nejprve něco najde, poté změní uspořádání, dostane vysvětlení a ověří řešení při změně podmínek. Každá z těchto činností je dostupná i v půdorysu. Uvedené zdroje dokládají přístup jiných autorů. Účinek na žáky ANTE vyžaduje vlastní vyhodnocení. [Corinth](https://www.corinth3d.com/cs/aplikace-corinth) · [Labster](https://www.labster.com/simulations/experimental-design) · [ASU](https://news.asu.edu/20250728-science-and-technology-vr-biology-labs-bring-science-life-asus-polytechnic-campus)

| Profesní nebo technologický příklad | Co je veřejně doloženo a co z toho vychází pro ANTE |
| --- | --- |
| Attensi a Interplay Learning | Attensi popisuje modelové situace v hotelovém provozu. Interplay ukazuje, jak žák sleduje cíl, vybírá předměty, dostává odezvu a opakuje úkon. V hotelové hale ANTE žák samostatně rozhoduje o umístění a obdrží popis vlivu své volby na konkrétní trasu. [Attensi](https://attensi.com/solutions/hotel-training/) · [Interplay Learning](https://get.help.interplaylearning.com/wiki/spaces/IPLHC/pages/138674247/How%2B3D%2Bsimulation%2Btraining%2Bworks%2Bin%2BInterplay%2BLearning) |
| Transfr a Body Interact | Transfr propojuje profesní průzkum s VR nácvikem. Body Interact používá virtuální pacienty a strukturovanou zpětnou vazbu. V ANTE má uložená reflexe navázat simulaci na práci s učitelem. Zobrazené modely pokrývají restauraci, hotel a cvičnou kuchyni. [Transfr](https://transfrinc.com/products) · [Body Interact](https://bodyinteract.com/virtual-patient-simulator/) |
| zSpace a ASU Dreamscape Learn | zSpace Inspire kombinuje prostorový displej se stylusem. Dreamscape Learn na ASU staví výuku na rozhodování v příběhové situaci. ANTE pro stejnou prostorovou úlohu nabízí volbu ovládání a změnu situace po prvním úspěchu. [zSpace](https://cdn.zspace.com/collateral/brochures/zSpace-Inspire-Brochure.pdf) · [ASU EdPlus](https://edplus.asu.edu/dreamscape-learn) |
| EON Reality a Meshy | EON představil konverzační tvorbu XR scén. Meshy dokumentuje generování 3D aktiv z textu nebo obrazu přes API. V současném ANTE upravuje parametry úlohy učitel a aplikace sestavuje scénu z vlastní geometrie. Pro případný generátor by bylo potřeba rozhodnout o licenci aktiv, kontrole výsledné geometrie, ceně a potvrzení učitele před zveřejněním. [EON Reality](https://eonreality.com/eon-reality-launches-conversational-scene-authoring-for-rapid-xr-training/) · [Meshy](https://www.meshy.ai/api) |

## Technologie a hranice podpory

| Přístup | Stav v ANTE a důvod volby |
| --- | --- |
| Canvas 2D a vlastní prostorová projekce | Webový komponent v Lit vykreslí vlastní model a úsporný půdorys. Půdorys kreslí jen obrysy potřebné pro úlohu. Standardní HTML ovládací prvky, textový popis předmětů a výsledky tras umožňují projít celou úlohou klávesnicí. Náhled učitele a studentská kazuistika sdílejí geometrii. |
| WebXR a WebGL | Tlačítka se objeví po ověření podpory konkrétního režimu v zabezpečeném kontextu. Spuštění vyžaduje akci uživatele. Relace vykresluje model podle polohy pohledu, zpracovává výběr paprskem a umožňuje ověřit úlohu i ukončit relaci přímo v modelu. AR zobrazí stolní model na pozici odvozené od výchozího pohledu. Rozpoznávání skutečného stolu ani perzistentní prostorové kotvy zde nejsou implementované. [WebXR](https://immersiveweb.dev/) · [Ukázky rozhraní](https://immersive-web.github.io/webxr-samples/) |
| Three.js, React Three Fiber, Babylon.js | Three.js poskytuje správu WebXR a ovladačů, Babylon.js nabízí výchozí sestavení XR a React Three Fiber spojuje Three.js s Reactem. Pro tři malé procedurální místnosti stačí stávající Lit, Canvas a WebXR. Pro rozsáhlejší knihovnu modelů by dávalo smysl znovu posoudit Three.js nebo Babylon.js podle nároků na údržbu, velikost a zařízení. [Three.js](https://threejs.org/docs/pages/WebXRManager.html) · [React Three Fiber](https://r3f.docs.pmnd.rs/getting-started/introduction) · [Babylon.js](https://doc.babylonjs.com/typedoc/classes/_babylonjs_core.WebXRDefaultExperience) |
| glTF a WebGPU | glTF je standard pro výměnu 3D aktiv. WebGPU je další vykreslovací rozhraní. Obojí je možné posoudit pro budoucí licencované modely. Nynější scény sestavují vlastní geometrii lokálně a načtení úlohy žádný externí model nevyžaduje. [Khronos glTF](https://registry.khronos.org/glTF/) · [WebGPU](https://developer.mozilla.org/en-US/docs/Web/API/WebGPU_API) |

Komponenta při práci průběžně předává rodičovskému formuláři stav rozepsané odpovědi. Výsledek po uložení má pole `scene`, `configuration`, `checks`, `reflection` a `nextStep`. Pohyb hlavy, ovladače ani obraz okolí nejsou součástí tohoto záznamu. O dostupnosti uloženého výsledku rozhoduje oprávnění k dané kazuistice.

## Ověření

Čisté testy geometrie pokrývají všech 54 kombinací pracoviště, výchozí nebo změněné situace a rozmístění obou předmětů. Kontrolují rovněž dotyk hranice, překryvy a povolené parametry. Browserové testy v Chromiu projdou celou kazuistiku, opravu chyby, obnovení rozepsané práce, uložení, čtení výsledku a autorské úpravy. Pro VR i AR se používá softwarová relace s vykreslením přes WebGL a simulovaným ovladačem. Samostatný test potvrzuje, že žák po odmítnutí oprávnění k XR pokračuje v půdorysu se zachovaným uspořádáním.

```sh
node --test tests/xr-scenes.test.mjs tests/xr-workplace.browser.mjs
```

Browserový test využívá závislosti projektu pro náhled (`staging/original/node_modules`) a Chromium. Výsledek syntetické relace nepotvrzuje kompatibilitu konkrétních brýlí, fyzických ovladačů ani telefonu. Před nasazením takového zařízení do výuky je potřeba na jeho konkrétní kombinaci prohlížeče a operačního systému ověřit zahájení a ukončení relace, čitelnost panelu, výběr objektů a návrat do rozpracované kazuistiky.
