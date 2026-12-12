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
