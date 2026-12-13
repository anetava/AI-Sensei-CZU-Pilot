/** Public, fictitious teaching briefs. Worked examples are rendered only in the teacher's studio. */
export const studioExamples = [
    {
        id: 'hotel-snidane', audience: 'SOŠ · Hotelnictví', title: 'Snídaně pro 48 hostů',
        image: '/case-kitchen-portions.webp', imageAlt: 'Porcované suroviny a kuchyňská váha',
        goal: 'Sestavit proveditelnou nabídku hotelové snídaně a obhájit volbu služby pomocí nákladů a kapacity.',
        subject: 'Hotelový provoz a ekonomika', outcome: 'Provozní plán a kalkulace pro vedoucího směny',
        brief: 'Převzali jste ranní směnu hotelu. Z 48 hostů jich 36 preferuje teplou snídani od 7.30 a 12 potřebuje balíček před odjezdem v 7.00. Rozpočet činí 5 900 Kč. Vedoucí směny očekává kalkulaci, rozpis výdeje a zdůvodnění zvolené nabídky.',
        source: 'Modelové podklady pro dvě varianty: A – teplá snídaně 122 Kč/osoba a cestovní balíček 90 Kč/osoba. B – studený balíček pro všechny, 95 Kč/osoba. U každé varianty připočtěte jednou fixní náklady 300 Kč. Výdej teplé snídaně zvládne 12 hostů za 10 minut. K dispozici je 30 minut.',
        question: 'Kterou službu nabídnete a jak ověříte, že se vejdete do rozpočtu i do času?',
        options: ['Kombinovat teplou snídani a cestovní balíčky', 'Připravit studený balíček pro všechny'],
        consequences: ['Kombinovaný výdej plní preference obou skupin a vyžaduje koordinaci ve dvou časech.', 'Jediná varianta zjednoduší výdej, ale 36 hostů nedostane preferovanou teplou snídani.'],
        roles: [
            ['Vedoucí směny', 'Navrhnete časy, pořadí přípravy a ověření kapacity.', 'Řízení provozu'],
            ['Kalkulant', 'Spočítáte celkovou cenu, rezervu a podmínky obou nabídek.', 'Kalkulace ceny'],
            ['Koordinátor hostů', 'Vymezíte potřeby obou skupin a způsob předání služby.', 'Komunikace s hostem']
        ],
        stages: [
            ['Převzetí zakázky', 'Vyjasněte požadavky provozu a hostů.', 'Zapište obě doby výdeje a omezení.', 'Rozdělte fixní a jednotkové náklady.', 'Popište potřeby obou skupin.'],
            ['Varianty služby', 'Porovnejte rozpočet, čas a důsledky každé varianty.', 'Sestavte vydávací okna po 10 minutách.', 'Vypočítejte celkovou cenu obou variant včetně rezervy.', 'Popište kompromis každé nabídky z pohledu hosta.'],
            ['Předání směny', 'Obhajte společné doporučení a postup při změně obsazenosti.', 'Určete podmínku pro posílení obsluhy.', 'Doložte výpočty a dopad tří dalších hostů.', 'Připravte stručné sdělení hostům a vedoucímu.']
        ],
        deliverables: ['Přehled závazných údajů', 'Kalkulační list a plán výdeje', 'Doporučení pro provozní poradu'],
        checkpoints: ['1. hodina', '2. hodina', '3. hodina'],
        reflection: 'Který údaj byste zkontrolovali jako první při změně počtu hostů?',
        model: {
            title: 'Nabídka ranní směny',
            evidence: 'Varianta A stojí 36 × 122 + 12 × 90 + 300 = 5 772 Kč. Zbývá 128 Kč. Varianta B stojí 48 × 95 + 300 = 4 860 Kč, rezerva je 1 040 Kč.',
            decision: 'Doporučujeme A. Od 7.30 do 8.00 obsloužíme ve třech desetiminutových oknech 36 hostů. Pro 12 odjíždějících vyčleníme balíčky před 7.00.',
            review: 'Výpočet zahrnuje fixní náklady a rozlišuje rezervu od zisku. Při plném výdeji nezbývá časová rezerva. Doplňte, co se stane při třech dalších požadavcích na teplou snídani.',
            revision: 'Tři další teplé snídaně zvýší náklady o 366 Kč na 6 138 Kč. Původní rozpočet překročíme o 238 Kč a potřebujeme další výdejní okno. Změnu objednávky musí potvrdit vedoucí.'
        }
    },
    {
        id: 'cestovni-ruch-itinerar', audience: 'SOŠ · Cestovní ruch', title: 'Itinerář pro 24 hostů',
        image: '/ante-classroom.webp', imageAlt: 'Skupina při společné práci v učebně',
        goal: 'Sestavit časově a cenově proveditelný itinerář a upravit nabídku po změně dopravy.',
        subject: 'Cestovní ruch a průvodcovské služby', outcome: 'Kalkulace, itinerář a zpráva pro klienta',
        brief: 'Připravujete nabídku jednodenního výletu pro 24 dospělých. Skupina má být na programu v 10.00 a zpět nejpozději v 17.00. Jeden host potřebuje bezbariérový nástup. Celkový rozpočet je 12 500 Kč. Časy, ceny a místo návštěvy jsou modelové.',
        source: 'Vstupné stojí 180 Kč na osobu a služby průvodce 480 Kč za skupinu. Autobus stojí 7 200 Kč za skupinu, při odjezdu v 8.00 přijíždí přímo na místo v 9.40. Vlak stojí 230 Kč za osobu za obě cesty, přijíždí v 9.25 a přestup trvá 15 minut. Obě varianty mají plánovaný návrat v 16.30. U dopravce je třeba ověřit bezbariérový nástup na konkrétním spoji či vozidle.',
        question: 'Kterou dopravu navrhnete a co před potvrzením nabídky ověříte?',
        options: ['Autobus s přímým příjezdem', 'Vlak s návazným přestupem'],
        consequences: ['Přímá cesta omezuje počet přesunů. Z rozpočtu zůstane menší rezerva.', 'Levnější cesta nabízí vyšší rezervu. Přestup ovlivňuje včasný příjezd a vyžaduje ověření bezbariérové návaznosti.'],
        roles: [
            ['Plánovač trasy', 'Připravíte časový plán a prověříte rezervu před začátkem programu.', 'Tvorba itineráře'],
            ['Kalkulant zájezdu', 'Porovnáte úplné náklady obou variant a spočítáte rezervu.', 'Kalkulace služeb'],
            ['Komunikace s klientem', 'Zjistíte, co musí potvrdit dopravce, a připravíte sdělení hostům.', 'Péče o klienta']
        ],
        stages: [
            ['Požadavky skupiny', 'Zaznamenejte čas, rozpočet a potřeby při cestě.', 'Vyznačte závazné časy a přestup.', 'Oddělte skupinové a jednotkové ceny.', 'Sepište dotazy na konkrétní spoj nebo vozidlo.'],
            ['Nabídka dvou tras', 'Porovnejte obě možnosti a předejte si výpočty a podmínky.', 'Sestavte časový plán obou variant.', 'Vypočítejte celkové náklady a dostupnou rezervu.', 'Připravte podmíněnou nabídku v češtině nebo angličtině.'],
            ['Změna před potvrzením', 'Přestup z vlaku trvá kvůli výluce o 25 minut déle. Upravte doporučení a vysvětlete proč.', 'Přepočítejte příjezd po výluce.', 'Přepočítejte rezervu podle zvolené alternativy.', 'Napište klientovi, co se mění a které potvrzení stále čeká.']
        ],
        deliverables: ['Časový plán se zásadními omezeními', 'Porovnání nákladů a rezervy', 'Upravená nabídka pro klienta'],
        checkpoints: ['1. hodina', '2. hodina', '3. hodina'],
        reflection: 'Kterou dostupnost nebo návaznost byste ověřili dříve při příští zakázce?',
        model: {
            title: 'Podmíněná nabídka výletu',
            evidence: 'Autobus stojí 7 200 + 24 × 180 + 480 = 12 000 Kč, rezerva je 500 Kč. Vlak stojí 24 × (230 + 180) + 480 = 10 320 Kč, rezerva je 2 180 Kč. Bez výluky dorazí obě varianty v 9.40.',
            decision: 'Před výlukou doporučujeme vlak kvůli vyšší rezervě za podmínky, že dopravce potvrdí bezbariérový přestup a nástup.',
            review: 'Doložte nový čas příjezdu a znovu ověřte rozpočet i podmínky nástupu u náhradní varianty.',
            revision: 'Vlak s delším přestupem dorazí v 10.05 a zmešká začátek. Navrhneme autobus s rezervou 500 Kč. Nabídku potvrdíme po ověření přístupného vozidla a konkrétního místa nástupu.'
        }
    },
    {
        id: 'lyceum-navstevnost', audience: 'SOŠ · Lyceum', title: 'Kam nasměrovat návštěvníky?',
        image: '/ante-classroom.webp', imageAlt: 'Skupina při společné práci v učebně',
        goal: 'Porovnat údaje z pozorování a obhájit doporučení pro udržitelné návštěvnické služby.',
        subject: 'Datová gramotnost a udržitelné služby', outcome: 'Datová poznámka a návrh informační trasy',
        brief: 'Město zvažuje víkendovou informační trasu. Porovnejte dvě modelové lokality. Navrhněte, kam směrovat zájemce a jak zjistit, zda se doporučení osvědčilo.',
        source: 'Dvě soboty mezi 10.00 a 12.00 se počítaly průchody u náměstí (96, 104) a v zahradě (34, 46). Stejný člověk mohl projít opakovaně. Počasí a doprovodné akce se nezaznamenávaly. Zahradou lze provést nejvýše 20 účastníků na běh. Město má personál pro dva běhy.',
        question: 'Jakou trasu navrhnete a co před jejím zavedením změříte?',
        options: ['Zkusit dva vedené běhy v zahradě', 'Začít informačním bodem u náměstí'],
        consequences: ['Zahrada nabídne klidnější trasu. Dva běhy mají strop 40 účastí.', 'Bod na náměstí osloví více kolemjdoucích. Nezjistí sám o sobě zájem o trasu.'],
        roles: [
            ['Analytik návštěvnosti', 'Vypočítáte průchody za hodinu a popíšete meze evidence.', 'Práce s daty'],
            ['Návrhář trasy', 'Ověříte kapacitu, přístup a proveditelnost řešení.', 'Udržitelné služby'],
            ['Zástupce návštěvníků', 'Zformulujete srozumitelné doporučení a krátkou otázku pro návštěvníky.', 'Komunikace']
        ],
        stages: [
            ['Pozorování', 'Převeďte dva modelové dny na srovnatelnou jednotku.', 'Vypočítejte průchody za hodinu pro obě lokality.', 'Zapište kapacitu a podmínky dvou běhů.', 'Pojmenujte potřeby hostů, které podklady nezachycují.'],
            ['Návrh služby', 'Popište způsob zavedení a ukazatel, který ukáže zájem.', 'Oddělte průchody, účasti a jednotlivé osoby.', 'Vymezte rezervace, kapacitu a odpovědnost za trasu.', 'Navrhněte jednu otázku a místo pro sběr odpovědí.'],
            ['Změna přístupu', 'Pro jeden běh se uzavírá hlavní vchod do zahrady. Údaje o náhradním vstupu chybí.', 'Zapište, které závěry ze součtů stále platí.', 'Navrhněte proveditelnou variantu s jedním během.', 'Připravte sdělení a ověřovací otázku pro provozovatele.']
        ],
        deliverables: ['Srovnávací tabulka průchodů', 'Návrh s kapacitním omezením', 'Stanovisko po změně podmínek'],
        checkpoints: ['1. hodina', '2. hodina', '3. hodina'],
        reflection: 'Který údaj může změnit vaše doporučení a jak byste jej získali?',
        model: {
            title: 'Návštěvnická trasa v zahradě',
            evidence: 'Za čtyři hodiny bylo u náměstí 200 průchodů a v zahradě 80. Jde o 50 a 20 průchodů za hodinu. Počty neudávají jedinečné návštěvníky ani jejich zájem o trasu.',
            decision: 'Vyzkoušíme dva vedené běhy, dohromady nejvýše 40 účastí. Předem ověříme přístup a po každém běhu zapíšeme počet účastí i odmítnutých zájemců.',
            review: 'Doplňte, jak budete postupovat po uzavření vchodu a zda se tím změní interpretace původních údajů.',
            revision: 'Potvrdíme nanejvýš jeden dostupný běh s kapacitou 20 účastí. Dokud provozovatel nepotvrdí náhradní vstup, druhý běh nevyhlašujeme. Původní počty průchodů dál popisují pouze sledované hodiny.'
        }
    },
    {
        id: 'podnikani-bod-zvratu', audience: 'SOŠ · Podnikání', title: 'Kolik rezervací uživí workshop?',
        image: '/case-kitchen-portions.webp', imageAlt: 'Kuchyňská váha a suroviny připravené na práci',
        goal: 'Spočítat bod zvratu, oddělit výsledek od hotovosti a rozhodnout po zdražení vstupů.',
        subject: 'Ekonomika a cenotvorba', outcome: 'Kalkulace ceny a rozhodnutí o spuštění služby',
        brief: 'Připravujete placený kulinářský workshop ve dvou bězích po 24 místech. Navrhněte cenu a minimální počet potvrzených rezervací. Vysvětlete, na základě čeho pořadateli doporučíte akci otevřít.',
        source: 'Pronájem a lektor stojí dohromady 3 600 Kč za oba běhy. Materiál vychází na 140 Kč na účastníka. Navržená cena vstupenky je 240 Kč. Pronajímatel požaduje zálohu 1 800 Kč před spuštěním prodeje. Model pracuje s celými účastníky a s částkami bez daňového rozpisu.',
        question: 'Za jakých podmínek workshop otevřete a jak pokryjete počáteční zálohu?',
        options: ['Zachovat cenu a stanovit minimum rezervací', 'Přepočítat cenu a předem ověřit zájem'],
        consequences: ['Poptávku ověří počet rezervací. Záloha je splatná před prodejem.', 'Vyšší cena může obnovit finanční rezervu. O poptávce za novou cenu je nutné získat podklady.'],
        roles: [
            ['Finanční plánovač', 'Spočítáte příspěvek na úhradu nákladů a bod zvratu.', 'Cenotvorba'],
            ['Provozní koordinátor', 'Prověříte kapacitu a termíny platby zálohy i zbytku ceny.', 'Plánování provozu'],
            ['Odpovědný za nabídku', 'Navrhnete ověření poptávky a sdělení pro zákazníky.', 'Marketing']
        ],
        stages: [
            ['Kalkulace', 'Rozlište fixní a jednotkové náklady a vypočítejte bod zvratu.', 'Doložte výpočet v celých účastnících.', 'Zapište kapacitu obou termínů a splatnost zálohy.', 'Určete, které rezervace budete považovat za potvrzené.'],
            ['Rozhodnutí o prodeji', 'Připravte podmínky spuštění a časovou řadu plateb.', 'Porovnejte výsledek při bodu zvratu a plné kapacitě.', 'Navrhněte zdroj zálohy před příjmy ze vstupenek.', 'Připravte způsob, jak zjistit zájem za navrženou cenu.'],
            ['Zdražení materiálu', 'Dodavatel zvýšil jednotkové náklady na 165 Kč. Přepočítejte hranici a upravte návrh.', 'Vypočítejte bod zvratu při 240 Kč a při možné ceně 260 Kč.', 'Prověřte, zda potřebný počet míst nepřevyšuje kapacitu.', 'Popište, jak ověříte ochotu zaplatit cenu 260 Kč.']
        ],
        deliverables: ['Nákladový přehled a výpočet bodu zvratu', 'Harmonogram příjmů a plateb', 'Rozhodnutí po zdražení vstupů'],
        checkpoints: ['1. hodina', '2. hodina', '3. hodina'],
        reflection: 'Která změna nákladů nebo počtu rezervací by vás přiměla workshop odložit?',
        model: {
            title: 'Rozhodnutí o otevření workshopu',
            evidence: 'Příspěvek na úhradu je 240 − 140 = 100 Kč na účastníka. Bod zvratu je 36 účastníků. Při kapacitě 48 míst vychází výsledek 1 200 Kč. Zálohu 1 800 Kč je nutné zajistit před příjmem ze vstupenek.',
            decision: 'Zahájíme ověření poptávky s cílem 40 potvrzených rezervací. Před objednáním prostoru zajistíme hotovost na zálohu.',
            review: 'Po zdražení znovu spočítejte bod zvratu a popište, co může změnit počet potvrzených rezervací.',
            revision: 'Při ceně 240 Kč je příspěvek 75 Kč a bod zvratu 48 účastníků. Cena 260 Kč zvyšuje příspěvek na 95 Kč a snižuje bod zvratu na 38 účastníků. Poptávku za novou cenu ověříme před závazným objednáním.'
        }
    },
    {
        id: 'seminar-dukazy', audience: 'VŠ · Výzkumný seminář', title: 'Co doloží změna výsledků?',
        image: '/ante-classroom.webp', imageAlt: 'Společná práce v učebně',
        goal: 'Rozlišit popisný výsledek od kauzálního závěru a zdůvodnit návrh dalšího sběru dat.',
        subject: 'Metodologie pedagogického výzkumu', outcome: 'Výzkumná poznámka s limity a návrhem dalšího měření',
        brief: 'Katedra zvažuje rozšíření semináře s průběžnou zpětnou vazbou. Připravte jednostránkovou výzkumnou poznámku. Oddělte to, co data ukazují, od toho, co by vyžadovalo další šetření.',
        source: 'Syntetický souhrn: skupina A (24 dokončivších, průběžná zpětná vazba) dosáhla v průměru 60 bodů před seminářem a 66 po něm. Skupina B (20 dokončivších, běžná výuka) dosáhla 58 a 61 bodů na stejné škále 0–100. Zápis do skupin byl dobrovolný. Individuální údaje, rozptyl a počet nedokončivších nejsou k dispozici.',
        question: 'Který další krok doporučíte katedře a jakou sílu závěru současná data dovolují?',
        options: ['Pokračovat malým předem vymezeným ověřením', 'Nejprve doplnit údaje o výběru a nedokončení'],
        consequences: ['Další běh poskytne nové údaje, způsob srovnání je třeba popsat předem.', 'Doplnění údajů může objasnit výběrové zkreslení, samo však neprokáže příčinný účinek.'],
        roles: [
            ['Analytik dat', 'Vyčíslíte změny na stejné škále a označíte chybějící údaje.', 'Interpretace dat'],
            ['Metodolog', 'Prověříte sílu závěru a navrhnete obhajitelný postup.', 'Výzkumný design'],
            ['Oponent', 'Ověříte alternativní vysvětlení a srozumitelnost doporučení.', 'Odborná oponentura']
        ],
        stages: [
            ['Popis výsledku', 'Sepište pozorovaný rozdíl se správnou jednotkou.', 'Vypočítejte změny obou průměrů a jejich rozdíl.', 'Vyznačte, kdo vstoupil do souhrnu.', 'Rozlište procenta, procentní body a body škály.'],
            ['Meze interpretace', 'Posuďte věrohodnost možných vysvětlení.', 'Vyjmenujte údaje nutné pro vyjádření nejistoty.', 'Vysvětlete vliv dobrovolného zápisu a dokončení.', 'Navrhněte alespoň jednu konkurenční hypotézu.'],
            ['Poznámka pro katedru', 'Připravte doporučení a plán ověření.', 'Určete hlavní ukazatel příštího měření.', 'Předem určete výběr skupin a pravidlo pro chybějící data.', 'Přepracujte závěr po námitce týmu.']
        ],
        deliverables: ['Tabulka změn v bodech', 'Rozbor možného zkreslení', 'Jednostránkové stanovisko pro katedru'],
        checkpoints: ['1. seminář', '2. seminář', '3. seminář'],
        reflection: 'Jaký další výsledek by Vás přiměl změnit doporučení?',
        model: {
            title: 'Stanovisko výzkumného týmu',
            evidence: 'Průměr u dokončivších ve skupině A vzrostl o 66 − 60 = 6 bodů, ve skupině B o 61 − 58 = 3 body. Rozdíl změn je 3 body ve prospěch A.',
            decision: 'Doporučujeme předem vymezené ověření. Z dostupných průměrů neumíme oddělit vliv zpětné vazby od způsobu zápisu ani vyčíslit nejistotu rozdílu.',
            review: 'Kontrast má správnou jednotku a závěr respektuje samovýběr. Upřesněte, co se v dalším běhu zaznamená o studentech, kteří seminář nedokončí.',
            revision: 'Před začátkem stanovíme stejný nástroj a termín měření, evidujeme počty zapsaných i dokončivších v obou skupinách a uvedeme rozsah chybějících výsledků.'
        }
    }
];
