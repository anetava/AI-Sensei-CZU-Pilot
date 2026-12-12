// KRAAU titles follow the MŠMT October 2023 edition, p. 17 of the full text.
// The three KRAAU levels apply only to KRAAU. Other frameworks keep their own identifiers.
const ministry = 'https://profesnirozvoj.msmt.gov.cz';
const ministryFiles = ministry + '/media/wp-content/uploads/2026/08/';
const kraauOverview = ministryFiles + 'Kompetencni-ramec-absolventa-a-absolventky-ucitelstvi-%E2%80%93-strucny-prehled.pdf';
const digcomp = 'https://joint-research-centre.ec.europa.eu/scientific-activities/key-competences-lifelong-learning/digcompedu/digcompedu-framework_en';
const unesco = 'https://www.unesco.org/en/articles/ai-competency-framework-teachers';

export const frameworkSources = [
    { title: 'MŠMT · KRAAU a schválené oborové přílohy', url: ministry + '/vzdelavani/pedagogicti-pracovnici/priprava-pedagogickych-pracovniku/kompetencni-ramec-absolventa-a-absolventky-ucitelstvi' },
    { title: 'MŠMT · Přehled 18 kompetencí KRAAU a popisy jednotlivých úrovní', url: kraauOverview + '#page=5' },
    { title: 'MŠMT · Oborový rámec pro odborné předměty, praktické vyučování a odborný výcvik', url: ministryFiles + 'OSKR_Ucitelstvi_odbornych_predmetu_praktickeho_vyucovani_a_odborneho_vycviku.pdf' },
    { title: 'Evropská komise · DigCompEdu', url: digcomp },
    { title: 'Evropská komise · Sebereflexe se SELFIEforTEACHERS', url: 'https://joint-research-centre.ec.europa.eu/scientific-activities/key-competences-lifelong-learning/digcompedu/digcompedu-self-reflection-tools_en' },
    { title: 'UNESCO · AI Competency Framework for Teachers', url: unesco }
];

export const competencyLevels = [
    'Úroveň 1 (absolvent/ka)',
    'Úroveň 2 (začínající učitel/ka)',
    'Úroveň 3 (zkušený/á učitel/ka)'
];

function kraau(number, title, page) {
    return { id: 'kraau-' + number, title, sourceUrl: kraauOverview + '#page=' + page };
}

export const competencyGroups = [
    {
        id: 'kraau-1', framework: 'KRAAU', title: 'Vyučované obory a jejich zprostředkování žákům a žákyním',
        items: [
            kraau('1.1', 'Rozumím vyučovaným oborům a dále se v nich rozvíjím.', 8),
            kraau('1.2', 'Didakticky zprostředkuji obsah vyučovaných oborů žákům a žákyním v souladu s jejich vzdělávacími potřebami.', 9)
        ]
    },
    {
        id: 'kraau-2', framework: 'KRAAU', title: 'Plánování, vedení a reflexe výuky',
        items: [
            kraau('2.1', 'Nastavuji cíle výuky a vedu k nastavování vlastních cílů také žáky a žákyně.', 10),
            kraau('2.2', 'Poznávám vzdělávací potřeby žáků a žákyň a plánuji výuku tak, aby každému žákovi a žákyni umožňovala aktivně se zapojit a dosahovat stanovených cílů.', 11),
            kraau('2.3', 'Podporuji u žáků a žákyň zvídavost a motivaci k učení.', 12),
            kraau('2.4', 'Efektivně vedu výuku a v jejím průběhu zjišťuji míru porozumění žáků a žákyň a reaguji na jejich potřeby.', 13),
            kraau('2.5', 'Reflektuji výuku a vyhodnocuji dosahování stanovených cílů.', 14)
        ]
    },
    {
        id: 'kraau-3', framework: 'KRAAU', title: 'Prostředí pro učení',
        items: [
            kraau('3.1', 'Vytvářím bezpečné prostředí pro učení.', 15),
            kraau('3.2', 'Vedu žáky a žákyně k chování podporujícímu učení a ke spolupráci.', 16),
            kraau('3.3', 'Zajišťuji vhodné uspořádání fyzického prostoru i digitálního prostředí, kde se učení odehrává.', 17)
        ]
    },
    {
        id: 'kraau-4', framework: 'KRAAU', title: 'Zpětná vazba a hodnocení',
        items: [
            kraau('4.1', 'Hodnotím na základě kritérií a vedu k tomu také žáky a žákyně.', 18),
            kraau('4.2', 'Poskytuji a přijímám zpětnou vazbu a vedu k tomu také žáky a žákyně.', 19),
            kraau('4.3', 'Vedu žáky a žákyně k reflexi jejich učení.', 20)
        ]
    },
    {
        id: 'kraau-5', framework: 'KRAAU', title: 'Profesní spolupráce',
        items: [
            kraau('5.1', 'Spolupracuji s kolegy a kolegyněmi ve prospěch žáků a žákyň a společného profesního růstu.', 21),
            kraau('5.2', 'Spolupracuji s rodiči a širší komunitou školy v zájmu žáků a žákyň.', 22)
        ]
    },
    {
        id: 'kraau-6', framework: 'KRAAU', title: 'Profesní sebepojetí, rozvoj, etika a duševní zdraví',
        items: [
            kraau('6.1', 'Systematicky pracuji na utváření svého sebepojetí v roli učitele či učitelky a na svém profesním rozvoji.', 23),
            kraau('6.2', 'Odpovědně pracuji s informacemi a s digitálními nástroji, vedu žáky a žákyně k demokratickým hodnotám a jednám v souladu s profesní etikou.', 24),
            kraau('6.3', 'Systematicky pečuji o své duševní zdraví a psychohygienu.', 25)
        ]
    },
    {
        id: 'school-vocational', framework: 'Školní návrh', title: 'Navrhované školní kompetence pro odborný výcvik',
        items: [
            { id: 'school-training', title: 'Organizace a vedení odborného výcviku' },
            { id: 'school-safety', title: 'Bezpečnost při praktickém vyučování' },
            { id: 'school-currency', title: 'Aktualizace odborných znalostí a postupů' },
            { id: 'school-demonstration', title: 'Názorné předvedení pracovního postupu' },
            { id: 'school-performance', title: 'Hodnocení provedení práce a výsledku podle kritérií' },
            { id: 'school-technologies', title: 'Využití technologií příslušného oboru' },
            { id: 'school-employers', title: 'Spolupráce se zaměstnavateli při výuce' },
            { id: 'school-transfer', title: 'Propojení teorie s úkolem na pracovišti' }
        ]
    },
    // Czech working translations. The numbering follows the source inside each framework.
    {
        id: 'digcompedu-1', framework: 'DigCompEdu', title: 'Profesní zapojení učitele',
        items: [
            { id: 'digcompedu-1.1', title: 'Digitální komunikace školy' },
            { id: 'digcompedu-1.2', title: 'Spolupráce mezi pedagogy' },
            { id: 'digcompedu-1.3', title: 'Reflexe vlastní digitální praxe' },
            { id: 'digcompedu-1.4', title: 'Průběžné profesní vzdělávání pomocí digitálních zdrojů' }
        ]
    },
    {
        id: 'digcompedu-2', framework: 'DigCompEdu', title: 'Digitální zdroje pro výuku',
        items: [
            { id: 'digcompedu-2.1', title: 'Výběr digitálních zdrojů' },
            { id: 'digcompedu-2.2', title: 'Tvorba a úpravy digitálního obsahu' },
            { id: 'digcompedu-2.3', title: 'Správa, ochrana a sdílení zdrojů' }
        ]
    },
    {
        id: 'digcompedu-3', framework: 'DigCompEdu', title: 'Vyučování a učení',
        items: [
            { id: 'digcompedu-3.1', title: 'Využívání technologií při výuce' },
            { id: 'digcompedu-3.2', title: 'Vedení a podpora žáků' },
            { id: 'digcompedu-3.3', title: 'Společné učení žáků' },
            { id: 'digcompedu-3.4', title: 'Podpora samostatného řízení vlastního učení' }
        ]
    },
    {
        id: 'digcompedu-4', framework: 'DigCompEdu', title: 'Hodnocení s využitím technologií',
        items: [
            { id: 'digcompedu-4.1', title: 'Postupy při hodnocení' },
            { id: 'digcompedu-4.2', title: 'Interpretace dokladů o učení' },
            { id: 'digcompedu-4.3', title: 'Zpětná vazba a plánování další výuky' }
        ]
    },
    {
        id: 'digcompedu-5', framework: 'DigCompEdu', title: 'Podpora příležitostí žáků',
        items: [
            { id: 'digcompedu-5.1', title: 'Přístupnost a začleňování' },
            { id: 'digcompedu-5.2', title: 'Diferenciace a přizpůsobení výuky jednotlivci' },
            { id: 'digcompedu-5.3', title: 'Aktivní účast žáků na výuce' }
        ]
    },
    {
        id: 'digcompedu-6', framework: 'DigCompEdu', title: 'Rozvoj digitálních kompetencí žáků',
        items: [
            { id: 'digcompedu-6.1', title: 'Informační a mediální gramotnost' },
            { id: 'digcompedu-6.2', title: 'Digitální komunikace a spolupráce' },
            { id: 'digcompedu-6.3', title: 'Vytváření digitálního obsahu' },
            { id: 'digcompedu-6.4', title: 'Odpovědné používání technologií' },
            { id: 'digcompedu-6.5', title: 'Řešení problémů pomocí digitálních technologií' }
        ]
    },
    {
        id: 'unesco-ai-1', framework: 'UNESCO AI CFT', title: 'AI z hlediska člověka',
        items: [
            { id: 'unesco-ai-1.1', title: 'Možnost člověka jednat a rozhodovat' },
            { id: 'unesco-ai-1.2', title: 'Lidská odpovědnost za rozhodnutí s využitím AI' },
            { id: 'unesco-ai-1.3', title: 'Společenská odpovědnost' }
        ]
    },
    {
        id: 'unesco-ai-2', framework: 'UNESCO AI CFT', title: 'Etika umělé inteligence',
        items: [
            { id: 'unesco-ai-2.1', title: 'Etické principy AI' },
            { id: 'unesco-ai-2.2', title: 'Bezpečné a odpovědné používání AI' },
            { id: 'unesco-ai-2.3', title: 'Společná tvorba etických pravidel' }
        ]
    },
    {
        id: 'unesco-ai-3', framework: 'UNESCO AI CFT', title: 'Principy a využití AI',
        items: [
            { id: 'unesco-ai-3.1', title: 'Základní postupy a příklady využití AI' },
            { id: 'unesco-ai-3.2', title: 'Dovednosti pro práci s nástroji AI' },
            { id: 'unesco-ai-3.3', title: 'Tvorba s využitím AI' }
        ]
    },
    {
        id: 'unesco-ai-4', framework: 'UNESCO AI CFT', title: 'Pedagogické využití AI',
        items: [
            { id: 'unesco-ai-4.1', title: 'Výuka s podporou AI' },
            { id: 'unesco-ai-4.2', title: 'Propojení AI s pedagogickými postupy' },
            { id: 'unesco-ai-4.3', title: 'Proměna pedagogické praxe s využitím AI' }
        ]
    },
    {
        id: 'unesco-ai-5', framework: 'UNESCO AI CFT', title: 'AI pro profesní rozvoj',
        items: [
            { id: 'unesco-ai-5.1', title: 'AI pro vlastní celoživotní učení' },
            { id: 'unesco-ai-5.2', title: 'AI pro společné učení v organizaci' },
            { id: 'unesco-ai-5.3', title: 'AI pro proměnu profesní praxe' }
        ]
    }
];
