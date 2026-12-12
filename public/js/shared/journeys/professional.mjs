// Examples are editorial, anonymous teaching materials. None of their figures are live school data.
const guide = (id, title, teacher, learner, stages, exampleTitle, result, {media, ...roles} = {}) => ({
    id, title, teacher, learner, ...roles,
    steps: stages.map(([id, label, task]) => ({id, label, task})),
    example: {title: exampleTitle, rows: result.map(([label, value]) => ({label, value})), media},
});

export const professionalJourneys = {
    today: guide('adaptio', 'Co změním v příští hodině',
        'Vyberete jednu situaci, vyzkoušíte jiný postup a zaznamenáte jeho výsledek.',
        'Žák zažije změnu přímo v hodině. Váš profesní zápis zůstává ve vašem kabinetu.',
        [
            ['goal', 'Stanovit cíl', 'Popište jednu situaci, na které poznáte zlepšení.'],
            ['rehearse', 'Nacvičit postup', 'Vyzkoušejte mikrolekci přiřazenou k cíli a uložte pokus.'],
            ['apply', 'Ověřit v hodině', 'Použijte postup ve své třídě. V portfoliu popište, co žáci skutečně udělali.'],
            ['review', 'Zhodnotit změnu', 'Otevřete doklad z hodiny, porovnejte výsledek s cílem a určete pokračování.'],
            ['finish', 'Uzavřený cíl', 'Výsledek si můžete znovu přečíst nebo na něj navázat dalším vlastním cílem.'],
        ], 'Po otázce nechám čas na rozmyšlenou', [
            ['Situace', 'Na první otázku reagovali jen dva dobrovolníci.'],
            ['Změna ve výuce', 'Každý si nejdřív napsal odpověď a ve dvojici vysvětlil svůj postup.'],
            ['Doklad', 'V závěrečném lístku šest z osmi dvojic zdůvodnilo volbu vlastními slovy.'],
        ]),
    start: guide('adaptio-start', 'Adaptační období po jednotlivých krocích',
        'Do vlastního plánu zapíšete cíl a domluvenou podporu. U milníku doplníte doklad a reflexi.',
        'Plán a sebehodnocení jsou soukromé. Společný zápis pro uvádějícího učitele vytvoříte v Mentoringu.',
        [
            ['plan', 'Nastavit plán', 'Uveďte období, výchozí situaci a podporu dohodnutou ve škole.'],
            ['milestone', 'Rozpracovat milník', 'V nabídce částí vyberte konkrétní krok, termín a očekávaný doklad.'],
            ['reflect', 'Zapsat výsledek', 'U kroku zachyťte uskutečněnou činnost, vlastní reflexi a další domluvu.'],
        ], 'Milník první společné hospitace', [
            ['Cíl', 'Sledovat, kolik žáků po zadání samostatně začne pracovat.'],
            ['Doklad z hodiny', 'Sedm dvojic začalo ihned. Dvě si vyžádaly další příklad.'],
            ['Další krok', 'Příště ukážu vzorový první řádek a znovu spočítám začínající dvojice.'],
        ], {learnerLabel:'Kdo vidí plán'}),
    skills: guide('adaptio-skills', 'Čím doložím svou kompetenci',
        'Vyberete kritérium a doložíte ho pozorovatelným příkladem ze své práce.',
        'Vlastní sebehodnocení se žákovi nezobrazuje. Vybraný doklad můžete sami přijmout do svého portfolia.',
        [
            ['choose', 'Vybrat kritérium', 'Zvolte rámec, oblast a konkrétní kompetenci.'],
            ['record', 'Doložit úroveň', 'Spojte vlastní hodnocení s příkladem z hodiny. Uložte, co vyzkoušíte příště.'],
        ], 'Doklad k ověřování porozumění', [
            ['Pozorování', 'Čtyři závěrečné lístky zaměnily plochu a obvod.'],
            ['Změna postupu', 'V další hodině nechám žáky obě veličiny vyznačit na stejném náčrtu.'],
        ]),
    academicSkills: guide('adaptio-academic-skills', 'Doklad k institucionálnímu kritériu',
        'Využijete rámec schválený vlastní institucí. Vyberete kompetenci a připravíte odpovídající doklad do svého portfolia.',
        'Do vlastního zápisu vyučujícího student nevidí. Schválený rámec je společným popisem kritérií.',
        [
            ['choose', 'Ověřit rámec', 'Zkontrolujte název, verzi a zdroj rámce schváleného vaší institucí.'],
            ['capture', 'Vybrat doklad', 'U konkrétní kompetence si přečtěte pozorovatelné kritérium a připravte vlastní doklad.'],
        ], 'Diskuse nad odborným článkem', [
            ['Kompetence', 'Vyučující vede studenty k rozlišení výsledku studie a jeho interpretace.'],
            ['Doklad', 'Anonymní ukázka odpovědi a poznámka, jak otázka vyučujícího změnila studentské zdůvodnění.'],
        ]),
    goals: guide('adaptio-goals', 'Jeden cíl, podle kterého poznám změnu',
        'Pojmenujete problém z vlastní hodiny a měřítko úspěchu. K cíli přiřadíte metodickou cestu.',
        'Žák nedostává úkol ze zápisu cíle. Vybraná změna se projeví až ve vaší výuce.',
        [
            ['define', 'Vymezit cíl', 'Napište, co jste pozorovali a jak příště poznáte rozdíl.'],
            ['revisit', 'Vrátit se k cíli', 'Uložený cíl můžete upravit a v Nácviku vyzkoušet přiřazenou mikrolekci.'],
        ], 'Více zdůvodněných odpovědí', [
            ['Výchozí stav', 'Ve třídní diskusi se opakují tvrzení bez důkazu.'],
            ['Kritérium', 'V osmi pracovních listech vyhledám závěr podpořený konkrétním údajem.'],
        ]),
    training: guide('adaptio-training', 'Od nácviku ke skutečné hodině',
        'Uložíte pokus a odlišíte simulaci od pozorování skutečné výuky.',
        'Žák váš nácvik ani nahrávku nedostává. Postup s ním vyzkoušíte při vlastní výuce.',
        [
            ['try', 'Vyzkoušet postup', 'Zvolte, jak povedete první krok, a napište přesnou větu pro cvičnou situaci.'],
            ['respond', 'Navázat na odpověď', 'Přečtěte si připravenou reakci a napište, co řeknete dál.'],
            ['save', 'Zachytit reflexi', 'Popište, co ve vašem rozhovoru zafungovalo a co změníte. Uložte svůj pokus.'],
            ['apply', 'Přenést do hodiny', 'Po skutečné hodině otevřete zápis dokladu a zachyťte pozorovanou změnu.'],
        ], 'Přeformulování otázky při nácviku', [
            ['Původní otázka', 'Je tento výsledek správně?'],
            ['Nová otázka', 'Který údaj z tabulky tvoje řešení potvrzuje?'],
            ['Ověření', 'V hodině sleduji, zda odpověď odkáže na konkrétní řádek tabulky.'],
        ]),
    recording: guide('adaptio-recording', 'Vlastní rozbor zvuku nebo videa',
        'V přehrávači označíte okamžik, zapíšete pozorování a soukromě uložíte vlastní reflexi.',
        'Žák záznam ani poznámky nedostává. Samotné uložení rozboru přenese text a časové značky.',
        [
            ['open', 'Vybrat záznam', 'Zvolte původ nahrávky, potvrďte oprávnění k použití a otevřete soubor ze zařízení.'],
            ['mark', 'Označit okamžik', 'Zastavte přehrávání u sledované situace, vyznačte čas a přidejte konkrétní pozorování.'],
            ['reflect', 'Zapsat reflexi', 'Odlište to, co bylo slyšet nebo vidět, od své interpretace. Uveďte další krok a uložte pokus.'],
            ['done', 'Vrátit se k dokladu', 'Uložené pozorování najdete ve vlastní historii a mezi návrhy do portfolia.'],
        ], 'Krátký výřez z hospitace', [
            ['0:38 · Pozorování', 'Po otázce zazněla dvě různá řešení. Učitel obě zopakoval a požádal o zdůvodnění.'],
            ['Reflexe učitele', 'Zachovám společné srovnání. Příště nechám nejprve každého zapsat vlastní argument.'],
        ]),
    portfolio: guide('adaptio-portfolio', 'Doklady, které chcete předložit',
        'Přijmete vlastní doklad, zapíšete jeho původ a zkontrolujete výběr k exportu.',
        'Portfolio čtete vy. Příjemce uvidí vybrané doklady teprve poté, co mu sami předáte PDF.',
        [
            ['capture', 'Popsat doklad', 'Vyberte návrh nebo založte vlastní doklad. Doplňte důkaz a původ výkonu.'],
            ['select', 'Vybrat doklady', 'Zaškrtněte přijaté doklady, které chcete někomu ukázat.'],
            ['export', 'Stáhnout výběr', 'Stáhněte PDF a před předáním zkontrolujte jeho obsah.'],
        ], 'Jedna položka profesního portfolia', [
            ['Původ', 'Reálná výuka · pracovní list ke čtení grafu.'],
            ['Důkaz', 'Pět ze šesti dvojic v opravené odpovědi uvedlo správnou jednotku.'],
            ['Reflexe', 'Pomohlo spojení hodnoty s osou grafu. Příště zařadím i příklad se dvěma jednotkami.'],
        ], {learnerLabel:'Příjemce PDF'}),
    priorities: guide('adaptio-priorities', 'Co potřebuji dokončit',
        'Naplánujete vlastní pracovní úkol, uložíte termín a po splnění změníte stav.',
        'Termíny z této části patří učiteli. Žákovi nevznikne zadání ani připomínka.',
        [
            ['plan', 'Naplánovat úkol', 'Uveďte, co potřebujete k dokončení a dokdy.'],
            ['close', 'Aktualizovat stav', 'Otevřete uloženou prioritu, upravte ji nebo její stav změňte na Uzavřeno.'],
        ], 'Příprava úterního semináře', [
            ['Priorita', 'Vybrat dvě anonymní řešení stejné úlohy.'],
            ['Hotovo, až', 'U obou budou čitelné postupy a otázka pro porovnání.'],
        ]),
    alerts: guide('adaptio-alerts', 'Který podnět vyžaduje můj zásah',
        'Podle zdroje a rozsahu poznáte, proč se podnět objevil. Rozhodnutí provedete u původní práce.',
        'Odložením ani uzavřením podnětu se práce žáka nezmění. Komentář dostane až u posouzeného zadání.',
        [
            ['check', 'Zkontrolovat podklad', 'Přečtěte zdroj, počet a omezení výběru. Otevřete původní práci.'],
            ['follow', 'Spravovat podnět', 'Odložené a uzavřené položky můžete znovu otevřít.'],
        ], 'Odevzdaná fotografie čeká na reakci', [
            ['Podklad', 'Na fotografické zadání byla odevzdána odpověď.'],
            ['Zásah', 'Učitel otevře odpověď v Odborném výcviku a připojí komentář k označenému místu.'],
        ]),
    coach: guide('adaptio-coach', 'Jakou změnu si chci promyslet',
        'Vyberete hledisko, položíte otázku a zapíšete vlastní další krok.',
        'Reflexe je soukromá. Je-li dostupný školní model, před odesláním schvalujete přesné znění otázky a vybraného úryvku.',
        [
            ['ask', 'Položit otázku', 'Zvolte hledisko a napište jednu rozhodnutelnou otázku ze své výuky.'],
            ['reflect', 'Promyslet odpověď', 'Projděte metodické otázky a uveďte vlastní závěr a další krok.'],
            ['save', 'Uložit reflexi', 'Uložený zápis patří do vašich soukromých záznamů. Můžete začít novou reflexi.'],
        ], 'Koučování před skupinovou prací', [
            ['Otázka', 'Jak zapojím i ty, kdo ve skupině mlčí?'],
            ['Můj další krok', 'Každý nejdřív napíše vlastní návrh. Teprve potom se skupina dohodne na společné odpovědi.'],
        ], {learnerLabel:'Kdo vidí reflexi'}),
    mentor: guide('adaptio-mentor', 'Co si předáme po hospitaci',
        'Do společného zápisu vyberete pozorování a otázku, o kterých chcete mluvit.',
        'Přidělený mentor čte společný zápis a přidá doporučení. Zbytek osobního kabinetu se mu neotevře.',
        [
            ['pair', 'Ověřit dvojici', 'Vyberte přiřazení ve škole. Pokud chybí, zřizuje ho vedení.'],
            ['share', 'Sdílet zápis', 'Popište společné kritérium a pozorování. Sdílení potvrďte tlačítkem.'],
            ['follow', 'Ověřit domluvu', 'U společného zápisu si přečtěte doporučení a dohodněte si další ověření.'],
        ], 'Pozorování úvodního zadání', [
            ['Učitel', 'Po druhém přečtení zadání se tři dvojice stále ptaly na první krok.'],
            ['Mentor', 'Příště ukažme první řádek na jednom příkladu a zaznamenejme počet doplňujících otázek.'],
        ], {learnerLabel:'Přidělený mentor'}),
    mentorReview: guide('adaptio-mentor-review', 'Zpětná vazba k pozorované výuce',
        'Jako mentor otevřete zápis konkrétní dvojice a porovnáte pozorování s dohodnutým kritériem.',
        'Učitel nebo student učitelství, který zápis sdílel, uvidí vaši zpětnou vazbu a návrh ověření.',
        [
            ['read', 'Otevřít zápis', 'Vyberte přiřazenou dvojici. Zápis ke společnému rozboru nejprve sdílí provázená osoba.'],
            ['respond', 'Doplnit doporučení', 'U konkrétního zápisu rozbalte Připojit zpětnou vazbu a uložte pozorování a návrh.'],
        ], 'Reakce na pozorování v laboratoři', [
            ['Podklad', 'Vyučující ukázal postup měření a žáci jej ve dvojici zopakovali.'],
            ['Doporučení', 'Před ukázkou dejte každé dvojici jeden odhad. Po měření nechte oba žáky pojmenovat příčinu rozdílu.'],
        ], {teacherLabel:'Mentor',learnerLabel:'Provázená osoba'}),
    trainee: guide('placement-mentoring', 'Co předám provázejícímu učiteli',
        'Provázející učitel přečte společný zápis a může doplnit doporučení a ověření pokroku.',
        'Jako student učitelství vyberete pozorování ze své praxe. Sdílení potvrzujete pro přidělenou dvojici.',
        [
            ['pair', 'Ověřit přiřazení', 'V nabídce musí být dvojice, kterou nastavila škola.'],
            ['share', 'Předat pozorování', 'Popište kritérium a skutečný okamžik z hodiny, ke kterému chcete komentář.'],
            ['follow', 'Probrat doporučení', 'Přečtěte si reakci ve společném zápisu a upřesněte další krok.'],
        ], 'Zápis z první samostatné hodiny', [
            ['Pozorování', 'Pět dvojic zkontrolovalo spolužákův výsledek, jen dvě vysvětlily postup.'],
            ['Domluva', 'V další hodině přidám před výměnou listů otázku „Podle čeho jste to poznali?“'],
        ], {teacherLabel:'Provázející učitel',learnerLabel:'Student učitelství'}),
    community: guide('adaptio-community', 'Sdílet jeden použitelný materiál',
        'Připravíte materiál s návodem k použití a můžete jej zveřejnit ve školní sborovně.',
        'Příspěvek čtou pedagogové školy a mohou připojit reakci v diskusi. Žákům nevznikne zadání.',
        [
            ['write', 'Připravit materiál', 'Uveďte, v jaké situaci a s jakým cílem materiál používáte.'],
            ['discuss', 'Otevřít diskusi', 'U vybraného příspěvku přidejte konkrétní zkušenost z vlastní hodiny.'],
        ], 'Tři otázky na závěr hodiny', [
            ['Materiál', 'Co už dokážu vysvětlit? Který příklad to dokazuje? Kde potřebuji další pokus?'],
            ['Reakce kolegyně', 'Otázku na příklad jsem použila až po samostatném řešení. Žáci pak odkazovali na vlastní postup.'],
        ], {learnerLabel:'Kolegové ve škole'}),
    placements: guide('adaptio-placements', 'Vybrat stáž pro vlastní rozvoj',
        'Projdete nabídky pracovišť, které schválila škola, a jejich podmínky účasti.',
        'Vyučující postupuje podle domluvy v nabídce. Student z této stránky nedostává přihlášku ani zadání.',
        [
            ['find', 'Projít nabídky', 'Vyhledejte pracoviště a termín vhodný pro vaši výuku.'],
            ['arrange', 'Domluvit účast', 'Řiďte se pokyny pracoviště v textu konkrétní nabídky.'],
        ], 'Stínování při kontrole kvality', [
            ['Náplň', 'Pedagog sleduje převzetí zakázky a zapisuje otázky, které provoz klade při vstupní kontrole.'],
            ['Přenos do výuky', 'Po návštěvě připraví anonymní cvičnou zakázku pro nácvik téhož rozhodnutí.'],
        ]),
    partner: guide('adaptio-partner', 'Nabídka odborné stáže',
        'Popíšete pracoviště, program, termín a způsob domluvy. Nabídku předáte škole ke schválení.',
        'Vedení školy rozhoduje o zveřejnění. Pedagogové uvidí schválenou nabídku.',
        [
            ['propose', 'Předat nabídku', 'Uveďte konkrétní náplň stáže a postup pro domluvení účasti.'],
            ['check', 'Zkontrolovat stav', 'V přehledu vlastních nabídek sledujte rozhodnutí školy.'],
        ], 'Nabídka pro pedagogy odborného výcviku', [
            ['Pracoviště', 'Měřicí laboratoř · půldenní stínování kontrolora.'],
            ['Domluva', 'V nabídce je termín a postup, jak si ho pedagog s pracovištěm potvrdí.'],
        ], {teacherLabel:'Partnerské pracoviště',learnerLabel:'Škola a pedagogové'}),
    feedback: guide('feedback', 'Jak předat žákovi další krok',
        'Otevřete práci z vlastní třídy, porovnáte ji se zadáním a rozhodnete o vrácení nebo přijetí.',
        'Žák čte komentář u svého pokusu. Vrácenou práci může při otevřeném zadání opravit a znovu odevzdat.',
        [
            ['class', 'Vybrat třídu', 'Vyberte vlastní třídu s fotografickým zadáním.'],
            ['assignment', 'Otevřít zadání', 'Zvolte fotografické zadání, ke kterému chcete poskytnout zpětnou vazbu.'],
            ['review', 'Posoudit odpověď', 'Přečtěte si konkrétní pokus a pojmenujte, co má jeho autor zachovat nebo doplnit.'],
        ], 'Komentář k odpovědi žáka', [
            ['Odevzdaná práce', 'Žák na fotografii označil mezeru mezi díly a navrhl spoj přeměřit.'],
            ['Komentář učitele', 'Označil jsi správné místo. Doplň, kde přesně změříš šířku mezery a s jakým údajem ji porovnáš.'],
            ['Opravený pokus', 'Změřím mezeru uprostřed spoje a hodnotu porovnám s tolerancí ve výkresu.'],
        ], {learnerLabel:'Žák',media:{src:'/workshop-joint.jpg',alt:'Dvě desky na pracovním stole, mezi jejich hranami se rozevírá mezera.'}}),
    observer: guide('observer', 'Co je slyšet v ukázce výuky',
        'Nahrajete krátkou ukázku a projdete její rozbor. Nahrávka se po zastavení odešle k analýze školní cloudové službě.',
        'Rozbor vidíte v učitelském kabinetu. Uložení či odeslání hodnocení žákovi tato obrazovka nenabízí.',
        [
            ['prepare', 'Připravit ukázku', 'Vyberte krátký úsek s jedním jevem k pozorování. Pro nahrávání je potřeba dostupný cloud a mikrofon.'],
            ['record', 'Nahrát úsek', 'Po zachycení vybrané situace nahrávání zastavte. Limit je tři minuty.'],
            ['interpret', 'Projít rozbor', 'Zkontrolujte, zda interpretace odpovídá tomu, co se skutečně ve výuce stalo.'],
        ], 'Otázka, která otevře vysvětlení', [
            ['Pozorování', 'Po odpovědi učitel položí další otázku a vyčká na zdůvodnění.'],
            ['Podnět', 'Porovnejte, jak se odpověď změní po otázce „Podle čeho to poznáš?“'],
        ]),
};

// Only evidence from this goal and from real teaching can complete its classroom step.
export function nextGrowthStep(goal, records) {
    if (!goal) return 'goal';
    if (goal.fields?.status === 'done') return 'finish';
    const linked = records.filter(record => record.fields?.goalId === goal.id);
    if (linked.some(record => record.type === 'evidence' && record.fields.performance === 'real')) return 'review';
    if (linked.some(record => record.type === 'rehearsal')) return 'apply';
    return 'rehearse';
}

const schoolRoles = {teacherLabel:'Vedení školy',learnerLabel:'Pedagogický tým'};
export const leadershipJourneys = {
    support: guide('school-support', 'K jakému tématu připravit podporu',
        'Vycházíte z dobrovolně označených témat a můžete podle nich připravit rozvojový plán.',
        'Učitel zůstává u své soukromé žádosti. Vedení pracuje se souhrnem až po dosažení zveřejnitelného počtu.',
        [
            ['read', 'Prověřit souhrn', 'Zkontrolujte rozsah školní evidence a hranici pro zobrazení tématu.'],
            ['plan', 'Připravit podporu', 'U dostupného tématu otevřete nový plán a stanovte, jak jeho přínos ověříte.'],
        ], 'Od společného tématu k metodickému setkání', [
            ['Téma', 'Formativní hodnocení při práci v dílně.'],
            ['Činnost', 'Tým porovná dva anonymní příklady komentářů a společně připraví novou zpětnou vazbu.'],
        ], schoolRoles),
    plans: guide('school-plans', 'Jak škola ověří přínos změny',
        'Zvolíte ukazatel, naplánujete akci a po jejím uskutečnění doplníte doklady a zjištění.',
        'Vedení ukládá plán do školní evidence. Žáci z něj nedostávají úkol.',
        [
            ['choose', 'Otevřít plán', 'Vyberte existující prioritu nebo začněte nový plán.'],
            ['write', 'Stanovit kritérium', 'Uveďte akci, měřítko výsledku a termín společné kontroly.'],
            ['evaluate', 'Vyhodnotit změnu', 'K uloženému plánu doplňte zjištění, změňte jeho stav a uložte výsledek.'],
        ], 'Zpřesnění zadání odborného výcviku', [
            ['Kritérium', 'Žák dokáže před zahájením pojmenovat dvě kritéria hotové zakázky.'],
            ['Podklad', 'Tým projde tři anonymní žákovské plány práce před změnou zadání i po ní.'],
        ], schoolRoles),
    pairs: guide('school-mentor-pairs', 'Komu škola zpřístupní mentoring',
        'Vyberete účel spolupráce a ověříte obě osoby. Škola ukládá jejich přiřazení.',
        'Osobám ve dvojici se otevře prostor pro společné zápisy. Vedení z této evidence nečte jejich obsah.',
        [
            ['choose', 'Určit dvojici', 'Vyberte adaptaci učitele nebo praxi studenta učitelství a obě osoby podle jejich rolí.'],
            ['confirm', 'Potvrdit přiřazení', 'Uložte vybranou dvojici. Účastníci mohou z kabinetu sdílet první zápis.'],
        ], 'Provázení na pedagogické praxi', [
            ['Přiřazení', 'Student učitelství pracuje s provázejícím učitelem dané školy.'],
            ['První výstup', 'Student připraví záznam jedné výukové situace a předá jej přidělenému učiteli.'],
        ], {teacherLabel:'Vedení školy',learnerLabel:'Přiřazená dvojice'}),
    offers: guide('school-offers', 'Posouzení nabídky z pracoviště',
        'Přečtete si program stáže a rozhodnete, zda odpovídá potřebám školy.',
        'Pedagogové si mohou otevřít schválenou nabídku. Partnerské pracoviště u vlastní nabídky vidí stav rozhodnutí.',
        [
            ['read', 'Projít nabídky', 'Projděte náplň, termín a postup domluvy s pracovištěm.'],
            ['decide', 'Rozhodnout o zveřejnění', 'Schvalte vhodnou nabídku nebo ji neschvalte. Rozhodnutí lze v přehledu změnit.'],
        ], 'Stínování v měřicí laboratoři', [
            ['Přínos', 'Pedagog získá ukázku postupu přejímky, na které může postavit výukovou úlohu.'],
            ['Výsledek', 'Po schválení se nabídka objeví v Adaptiu mezi odbornými stážemi.'],
        ], schoolRoles),
    learning: guide('school-learning', 'Co školní evidence dokáže doložit',
        'Čtete rozsah dostupných aktivit a souhrn prací s ohledem na počty přispěvatelů.',
        'Vedení vidí souhrnné počty z evidence. Jednotlivé komentáře, fotografie a osobní profesní zápisy se zde nezobrazují.',
        [
            ['scope', 'Ověřit rozsah', 'Rozlište počet tříd a zveřejněných zadání od počtu žáků, kteří odevzdali práci.'],
            ['read', 'Vyložit počty', 'U každé hodnoty ověřte, co se počítá. Skrytá hodnota neznamená nulovou aktivitu.'],
        ], 'Podklad pro otázku na poradě', [
            ['Evidence', 'Přehled rozlišuje odevzdané, posouzené a vrácené práce.'],
            ['Otázka k výuce', 'Mají žáci po vrácení práce prostor opravit ji během další hodiny?'],
        ], schoolRoles),
    frameworks: guide('school-frameworks', 'Která kritéria škola schvaluje',
        'V konceptu určíte cílovou skupinu, kritérium a vhodný doklad. Změny uložíte a schválíte samostatným krokem.',
        'Podle určení může schválený rámec sloužit vyučujícím v Adaptiu nebo jako kritérium ve vysokoškolské výuce.',
        [
            ['draft', 'Připravit rámec', 'Vytvořte nebo vyberte koncept kompetence, uveďte zdroj a popište pozorovatelný výkon.'],
            ['approve', 'Schválit verzi', 'Zkontrolujte uložené znění a zvolenou cílovou skupinu před zveřejněním.'],
            ['published', 'Použít schválená kritéria', 'Verze je schválená. Při další změně uložte samostatný koncept k posouzení.'],
        ], 'Práce s odborným zdrojem', [
            ['Kritérium', 'Autor tvrzení rozliší výsledek studie od své interpretace.'],
            ['Vhodný doklad', 'Komentovaný odstavec s odkazem na konkrétní údaj z původní studie.'],
        ], schoolRoles),
};
