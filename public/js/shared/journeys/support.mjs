export const supportJourneys = {
    classes: {
        id: 'classes', title: 'Moje třídy',
        teacher: 'Připravíte společný prostor pro skupinu a předáte jí vstupní kód.',
        learner: 'Zadáte kód od učitele v části Moje třídy a otevřete si svou třídu.',
        steps: [
            {id: 'create', label: 'Vytvořte třídu', task: 'Zadejte název, který žáci poznají, a vyberte první lekci ze své knihovny.'},
            {id: 'invite', label: 'Předejte kód', task: 'Zkopírujte kód z karty třídy a sdělte jej své skupině.'},
            {id: 'check', label: 'Ověřte členství', task: 'Otevřete třídu a v seznamu studentů ověřte, kdo se připojil.'},
        ],
        example: {title: 'Seminář datové gramotnosti · 2. B', rows: [
            {label: 'První lekce', value: 'Jak rozlišit údaj a domněnku'},
            {label: 'Po připojení', value: 'Student vidí třídu 2. B v seznamu Moje třídy.'},
        ]},
    },
    'class-detail': {
        id: 'class-detail', title: 'Práce s jednou třídou',
        teacher: 'Spravujete členy a lekce této skupiny. U zveřejněných kvízů a testů můžete sledovat výsledky.',
        learner: 'Ve své třídě otevřete zveřejněnou lekci a odešlete odpovědi v kvízu nebo testu.',
        steps: [
            {id: 'students', label: 'Zkontrolujte účast', task: 'Porovnejte seznam připojených studentů se svou skupinou. Dalším členům předejte vstupní kód.'},
            {id: 'lessons', label: 'Zpřístupněte lekci', task: 'Přiřaďte lekci z knihovny a zkontrolujte přepínač Publikováno. Nastavení platí pro všechny třídy přiřazené k této lekci.'},
            {id: 'grades', label: 'Projděte výsledky', task: 'Najděte studenta a lekci v tabulce. Buňka uvádí jeho nejlepší zaznamenanou úspěšnost.'},
        ],
        example: {title: 'Jak rozlišit údaj a domněnku', rows: [
            {label: 'Pokusy jednoho studenta', value: 'První kvíz 3 z 5, druhý kvíz 4 z 5.'},
            {label: 'Tabulka třídy', value: 'V buňce této lekce uvidíte 80 %.'},
        ]},
    },
    students: {
        id: 'students', title: 'Moji studenti',
        teacher: 'Vyhledáte konkrétního člena svých tříd a otevřete jeho studijní přehled.',
        learner: 'Když se připojíte k učitelově třídě, učitel vás najde ve svém seznamu.',
        steps: [
            {id: 'find', label: 'Najděte studenta', task: 'Do hledání napište jméno nebo e-mail studenta ze své třídy.'},
            {id: 'open', label: 'Otevřete profil', task: 'Vyberte nalezeného studenta a ověřte jeho jméno a účet.'},
            {id: 'follow', label: 'Navazujte na práci', task: 'V profilu otevřete výsledky kvízů a testů nebo zahajte konzultaci.'},
        ],
        example: {title: 'Konzultace po prvním kvízu', rows: [
            {label: 'Nalezený profil', value: 'Modelová studentka Eva Nová'},
            {label: 'Co otevřít', value: 'Známky → kvíz „Jak rozlišit údaj a domněnku“.'},
        ]},
    },
    'student-profile': {
        id: 'student-profile', title: 'Studijní profil studenta',
        teacher: 'Spojíte konkrétní odevzdání s doporučením, které můžete studentovi napsat.',
        learner: 'V testovacím kabinetu otevřete modelovou konzultaci ve svém profilu. Vlákno je společné vyučujícím.',
        steps: [
            {id: 'overview', label: 'Ověřte profil', task: 'Zkontrolujte, čí profil máte otevřený. Pro další rozhodnutí použijte jeho zaznamenané pokusy.'},
            {id: 'activity', label: 'Projděte aktivitu', task: 'V chronologickém přehledu vyhledejte poslední odevzdaný kvíz nebo test.'},
            {id: 'grades', label: 'Přečtěte výsledek', task: 'Porovnejte úspěšnost jednotlivých pokusů a jejich data odevzdání.'},
            {id: 'chat', label: 'Napište další krok', task: 'V konzultaci pojmenujte jeden zvládnutý krok a jednu věc, kterou má student zkusit příště.'},
        ],
        example: {title: 'Z výsledku k další otázce', rows: [
            {label: 'Výsledek kvízu', value: '4 z 5 odpovědí správně · 80 %'},
            {label: 'Zpráva učitele', value: 'Čtyři závěry jste doložila údajem. Který údaj potřebujete pro poslední závěr?'},
        ]},
    },
    interactions: {
        id: 'interactions', title: 'Konzultace se studentem',
        teacher: 'Otevřete konkrétní konverzaci, přečtete si příspěvky a odešlete vlastní odpověď.',
        learner: 'V testovacím kabinetu můžete odpovědět v modelové konzultaci ve svém profilu. Vaši odpověď mohou číst i další vyučující.',
        steps: [
            {id: 'select', label: 'Vyberte rozhovor', task: 'Vyhledejte studenta se zahájenou konverzací. První zprávu můžete napsat i z jeho studijního profilu.'},
            {id: 'reply', label: 'Odpovězte', task: 'Přečtěte si poslední zprávu a napište konkrétní doporučení. Zprávu odešlete tlačítkem u textového pole.'},
            {id: 'sent', label: 'Zkontrolujte vlákno', task: 'Ověřte, že se odpověď přidala do tohoto rozhovoru. Po nové otázce můžete znovu odpovědět.'},
        ],
        example: {title: 'Rozhovor nad pracovním listem', rows: [
            {label: 'Student', value: 'Mám do tabulky zapsat původní hodnotu, nebo její odhad?'},
            {label: 'Učitel', value: 'Zapište původní hodnotu. Odhad zdůvodněte v poznámce pod tabulkou.'},
        ]},
    },
    analytics: {
        id: 'analytics', title: 'Výsledky a analýzy',
        teacher: 'Vyberete třídu, projdete souhrn skutečných pokusů a rozhodnete, co znovu procvičit.',
        learner: 'Odevzdáním kvízu nebo testu přispějete do přehledu své třídy.',
        steps: [
            {id: 'select', label: 'Vyberte třídu', task: 'V přehledu vyberte skupinu, jejíž výsledky chcete prozkoumat.'},
            {id: 'generate', label: 'Sestavte zprávu', task: 'Spusťte výpočet třídní zprávy. Porovnejte počet dostupných měření s počtem studentů.'},
            {id: 'review', label: 'Vyhodnoťte souhrn', task: 'Posuďte průměr a počet pokusů. Do CSV nebo JSON lze vyvézt ukazatel od alespoň pěti různých přispěvatelů.'},
        ],
        example: {title: 'Výsledek po jedné lekci', rows: [
            {label: 'Vstup', value: 'Pět studentů, každý odevzdal jeden kvíz. Výsledky 60, 80, 80, 100 a 80 %.'},
            {label: 'Souhrn kvízů', value: '5 měření · průměrná úspěšnost 80 %'},
        ]},
    },
    media: {
        id: 'media', title: 'Knihovna PDF',
        teacher: 'Uložíte si výukový podklad do knihovny, odkud jej můžete vybrat při tvorbě lekce.',
        learner: 'Ve zveřejněné lekci pracujete s obsahem, který z podkladu připravil učitel.',
        steps: [
            {id: 'upload', label: 'Nahrajte PDF', task: 'Zvolte PDF v počítači nebo jej přetáhněte do plochy pro nahrávání.'},
            {id: 'check', label: 'Ověřte soubor', task: 'Vyčkejte na dokončení. V seznamu uložených souborů zkontrolujte název a velikost.'},
            {id: 'use', label: 'Použijte v lekci', task: 'V editoru nové lekce otevřete knihovnu podkladů a vyberte odpovídající dokument.'},
        ],
        example: {title: 'Podklad pro čtení grafů', rows: [
            {label: 'Soubor v knihovně', value: 'Spotřeba-vody.pdf · dvě stránky s grafem a legendou'},
            {label: 'Úkol z podkladu', value: 'Ve kterém měsíci spotřeba nejvíce vzrostla? Odpověď doložte dvěma hodnotami z grafu.'},
        ]},
    },
    'student-classes': {
        id: 'student-classes', title: 'Moje školní třídy',
        teacher: 'Předáte studentům kód skupiny a vyberete lekce pro společnou výuku.',
        learner: 'Pomocí kódu od učitele se připojíte ke třídě a uvidíte ji mezi svými skupinami.',
        steps: [
            {id: 'join', label: 'Připojte se kódem', task: 'Otevřete připojení ke třídě, zadejte kód od učitele a potvrďte jej.'},
            {id: 'open', label: 'Otevřete svou třídu', task: 'Po potvrzení vyberte kartu se správným názvem skupiny.'},
        ],
        example: {title: 'Seminář datové gramotnosti · 2. B', rows: [
            {label: 'Po přijetí kódu', value: 'V seznamu přibude karta třídy 2. B.'},
            {label: 'Po otevření', value: 'Uvidíte lekce, které učitel této skupině zpřístupnil.'},
        ]},
    },
    'student-class-detail': {
        id: 'student-class-detail', title: 'Lekce v mé třídě',
        teacher: 'Přiřadíte třídě lekci a zveřejníte ji pro studenty.',
        learner: 'Vyberete zveřejněnou lekci své skupiny a otevřete její obsah.',
        steps: [
            {id: 'choose', label: 'Najděte zadání', task: 'V seznamu vyhledejte název lekce podle pokynů učitele.'},
            {id: 'open', label: 'Přejděte do lekce', task: 'Vyberte lekci a otevřete aktivitu, kterou máte vypracovat.'},
        ],
        example: {title: 'Jak rozlišit údaj a domněnku', rows: [
            {label: 'Ve třídě 2. B', value: 'Vyberte lekci se stejnojmenným názvem.'},
            {label: 'V modelové lekci', value: 'Přečtěte si ukázkový graf a otevřete kvíz s pěti otázkami.'},
        ]},
    },
    'student-alerts': {
        id: 'student-alerts', title: 'Upozornění k odbornému výcviku',
        teacher: 'V odborném výcviku zveřejníte fotografické zadání, vrátíte řešení k dopracování nebo předáte zpětnou vazbu.',
        learner: 'Z upozornění přejdete přímo na úkol, odpověď k doplnění nebo hodnocení své práce.',
        steps: [
            {id: 'read', label: 'Zjistěte, co čeká', task: 'Přečtěte si, zda jde o nové zadání, dopracování nebo zpětnou vazbu.'},
            {id: 'act', label: 'Otevřete úkol', task: 'Pomocí tlačítka v upozornění přejděte k zadání a proveďte požadovaný krok.'},
            {id: 'organize', label: 'Uspořádejte si přehled', task: 'Důležitou položku si zvýrazněte. Ostatní můžete odložit do zítřka nebo skrýt.'},
        ],
        example: {title: 'Dopracování fotografického zadání', rows: [
            {label: 'Upozornění', value: 'Učitel žádá dopracování · Uspořádání pracoviště'},
            {label: 'Po otevření', value: 'Přečtěte si komentář, doplňte chybějící pozorování a odešlete opravené řešení.'},
        ]},
    },
    'student-account-profile': {
        id: 'student-account-profile', title: 'Můj školní profil',
        teacher: 'V seznamu studentů najdete školní účet člena své třídy.',
        learner: 'Ověříte si přihlášený účet, nastavíte vzhled prostředí a uvidíte stav své studijní série.',
        steps: [
            {id: 'account', label: 'Ověřte účet', task: 'V horní části profilu zkontrolujte e-mail a svou školní roli.'},
            {id: 'statistics', label: 'Projděte statistiku', task: 'Podívejte se na údaj Dní v řadě. Ve sdíleném zařízení se po práci ze svého účtu odhlaste.'},
        ],
        example: {title: 'Kontrola účtu před hodinou', rows: [
            {label: 'Přihlášený účet', value: 'Role Student · váš školní e-mail'},
            {label: 'Statistika na profilu', value: 'Dní v řadě · 3'},
        ]},
    },
    career: {
        id: 'career', title: 'Kariérní příležitosti pro dospělé',
        teacherLabel: 'Firma', learnerLabel: 'Zájemce',
        teacher: 'Přečtete si výběr dovedností k jedné nabídce. Kontakt lze otevřít až po samostatném časově omezeném souhlasu.',
        learner: 'Porovnáte nabídku se svými podmínkami a sami určíte, co o sobě předáte.',
        steps: [
            {id: 'profile', label: 'Nastavte podmínky', task: 'Vyberte své preference a nezbytné podmínky. Podle svého rozhodnutí aktivujte soukromé porovnávání.'},
            {id: 'offers', label: 'Porovnejte nabídku', task: 'Přečtěte si shody i nejasné podmínky. Pokud chcete oslovit firmu, potvrďte výběr dovedností pro tuto nabídku.'},
            {id: 'identity', label: 'Doplňte kontakt', task: 'Chcete-li autorizovat kontakt, uložte modelový e-mail nebo jméno. Uložením se údaje firmě ještě nepředají.'},
            {id: 'shares', label: 'Řiďte přístup', task: 'U každé nabídky zkontrolujte stav. Po oboustranném zájmu určíte příjemce, rozsah a dobu předání.'},
            {id: 'history', label: 'Projděte historii', task: 'Zkontrolujte udělení souhlasu a zaznamenaná otevření. Souhlas můžete ukončit v části Sdílení.'},
        ],
        example: {title: 'Stáž na recepci · rozsah předání', rows: [
            {label: 'První kontakt', value: 'Firma uvidí označení zájemce a vybranou dovednost „Zpracování rezervací“.'},
            {label: 'Po potvrzení obou stran', value: 'Zájemce povolil jen modelový e-mail na jeden den. Ostatní údaje zůstávají soukromé.'},
        ]},
    },
    talent: {
        id: 'talent', title: 'Firemní nabídky a zájemci',
        teacherLabel: 'Firma', learnerLabel: 'Zájemce',
        teacher: 'Zveřejníte podmínky příležitosti, projdete projevený zájem a podle uděleného souhlasu otevřete údaje.',
        learner: 'Rozhodnete se, zda firmu oslovíte. Rozsah i dobu přístupu určíte u konkrétní nabídky.',
        steps: [
            {id: 'editor', label: 'Připravte nabídku', task: 'Uveďte druh příležitosti, místo, způsob práce a požadované dovednosti.'},
            {id: 'offers', label: 'Zkontrolujte nabídku', task: 'Otevřete detail a ověřte její stav. Zveřejnění potvrďte ve formuláři nabídky.'},
            {id: 'shares', label: 'Vyřiďte zájem', task: 'U vybrané nabídky posuďte dovednosti zájemce. Potvrďte zájem firmy nebo otevřete údaje v již povoleném rozsahu.'},
        ],
        example: {title: 'Stáž na recepci · Praha', rows: [
            {label: 'Požadavek firmy', value: 'Stáž na pracovišti, zpracování rezervací.'},
            {label: 'Po oboustranném zájmu', value: 'Zájemce povolil pouze modelový e-mail na jeden den. Ten se zobrazí po otevření povolených údajů.'},
        ]},
    },
    'talent-licence': {
        id: 'talent-licence', title: 'Modelová licence firmy',
        teacherLabel: 'Správce firmy', learnerLabel: 'Zájemce',
        teacher: 'Zadáte parametry testovací licence a zkontrolujete částku v modelovém dokladu.',
        learner: 'Do vyúčtování firmy nevstupujete a poplatek za modelovou licenci nehradíte.',
        steps: [
            {id: 'load', label: 'Načtěte licenci', task: 'Otevřete modelové vyúčtování a načtěte dostupné parametry.'},
            {id: 'issue', label: 'Vystavte doklad', task: 'Zadejte počet míst a obě ceny. Po kontrole potvrďte vystavení modelového dokladu.'},
        ],
        example: {title: 'Licence pro tři místa', rows: [
            {label: 'Parametry', value: 'Základ za období 50 Kč + 3 místa po 25 Kč'},
            {label: 'Testovací doklad', value: 'Celkem 125 Kč. Žádná platba neproběhne.'},
        ]},
    },
    'career-enrol': {
        id: 'career-enrol', title: 'Vstup dospělého zájemce',
        teacherLabel: 'Firma', learnerLabel: 'Zájemce',
        teacher: 'Účet založený zájemcem se firmě sám nezobrazí.',
        learner: 'S testovací pozvánkou si založíte samostatný kariérní účet pro práci s fiktivními údaji.',
        steps: [
            {id: 'join', label: 'Potvrďte vstup', task: 'Zkontrolujte testovací pozvánku a potvrďte podmínky modelové účasti. Odešlete formulář.'},
            {id: 'configure', label: 'Otevřete preference', task: 'Po založení účtu se otevře kariérní prostor. Podmínky hledání si nastavíte v Preferencích.'},
        ],
        example: {title: 'Nový samostatný kariérní účet', rows: [
            {label: 'Po vstupu', value: 'Otevře se ANTE Career s pozastaveným soukromým porovnáváním.'},
            {label: 'První volba', value: 'V Preferencích si zvolíte například stáž v oboru pohostinství.'},
        ]},
    },
};
