/** Authored Czech examples. Stable keys identify roles, milestones and past decisions. */
export const projectExamples = [
    {
        id: 'skolni-dvur',
        audience: 'ZŠ · přírodověda',
        title: 'Kam umístit stín na školním dvoře?',
        brief: 'Školní rada má prostředky na zastínění jediného místa. Navrhněte, kam stín umístit, a doložte, komu bude řešení sloužit.',
        source: 'Modelové pozorování ve 12 hodin: lavičky využilo 18 osob za 15 minut, pět z nich zde zůstalo déle než 5 minut. U čekacího místa prošlo 32 osob, z toho tři zde zůstaly déle než 5 minut. Pozorování pochází z jediného dne.',
        question: 'Pracovník údržby může připravit jen jedno místo. Co doporučíte?',
        options: ['Zastínit lavičky', 'Zastínit čekací místo'],
        consequences: [
            'Delší pobyt získá stín, průchozí prostor zůstane bez změny.',
            'Stín zasáhne více průchozích, lidé u laviček jej nevyužijí.',
        ],
        roles: [
            ['Pozorovatel', 'Porovnáte údaje a odhalíte omezení vzorku.', 'Práce s daty'],
            ['Návrhář', 'Přeložíte závěry pozorování do proveditelného návrhu.', 'Návrh řešení'],
        ],
        stages: [
            [
                'Mapa uživatelů',
                'Rozlište průchod a delší pobyt.',
                'Sečtěte pozorované osoby a vyznačte délku pobytu.',
                'Nakreslete obě místa a popište potřeby jejich uživatelů.',
            ],
            [
                'Dvě varianty',
                'Porovnejte přínos a omezení obou míst.',
                'Uveďte, jaké údaje chybějí pro spravedlivé srovnání.',
                'Představte dvě varianty a u obou pojmenujte nevýhodu.',
            ],
            [
                'Návrh pro radu',
                'Obhajte prioritu školy a navrhněte další ověření.',
                'Vyberte pozorování, které může původní závěr změnit.',
                'Připravte dvouminutové doporučení pro školní radu.',
            ],
        ],
    },
    {
        id: 'dilna',
        audience: 'SOŠ · provoz',
        title: 'Zakázka v dílně s omezenou kapacitou',
        brief: 'Dílna slíbila zákazníkovi 40 držáků. Připravte proveditelnou nabídku dodání a obhajte, jak ověříte kvalitu.',
        source: 'Fiktivní zakázka: do pátku je k dispozici 300 minut čistého pracovního času. Jeden přijatelný kus vyžaduje 8 minut včetně kontroly. Zákazník potřebuje alespoň 24 kusů v pátek, zbytek může převzít v pondělí.',
        question: 'Jaký závazek předložíte odběrateli?',
        options: ['Navrhnout dvě dodávky', 'Dohodnout přesun celé zakázky'],
        consequences: [
            'Dvě expedice zvýší náklady na balení, zákazník může část použít ihned.',
            'Jediná expedice ušetří balení, odběratel musí změnit plán páteční montáže.',
        ],
        roles: [
            ['Plánovač', 'Spočítáte čas a kapacitu pro sjednaný výstup.', 'Plánování výroby'],
            ['Koordinátor zakázky', 'Připravíte varianty a kontrolu převzetí.', 'Jednání se zákazníkem'],
        ],
        stages: [
            [
                'Kapacita',
                'Vymezte termín a omezení zakázky.',
                'Spočítejte nejvyšší počet kontrolovaných kusů do pátku.',
                'Vypište závazné požadavky odběratele.',
            ],
            [
                'Nabídka',
                'Sestavte dvě varianty plnění.',
                'Připravte časový rozpis obou variant.',
                'Formulujte nabídku s termínem, který je možné dodržet.',
            ],
            [
                'Předání',
                'Obhajte dohodu a kritérium kvality.',
                'Doložte rezervu a pojmenujte nejistotu výpočtu.',
                'Navrhněte způsob, jak zákazník potvrdí kvalitu a převzetí.',
            ],
        ],
    },
    {
        id: 'poradna',
        audience: 'VŠ a firmy · služby',
        title: 'Jak zkrátit čekání v poradně?',
        brief: 'Tým poradny má navrhnout čtyřtýdenní pilot. Sestavte návrh změny a uveďte, jak zjistíte její dopad na dostupnost konzultací.',
        source: 'Syntetické údaje za týden: 20 dlouhých a 30 krátkých požadavků. Medián čekání byl 11 a 5 dní. Pět osob nedokončilo webovou rezervaci. Rozpočet pokryje jednu změnu, příčinu nedokončených rezervací neznáme.',
        question: 'Kterou změnu jako první pilotně ověříte?',
        options: ['Vyhradit blok krátkých konzultací', 'Přidat asistovanou rezervaci'],
        consequences: [
            'Krátké požadavky dostanou vlastní čas; zbývá ověřit dopad na čekání u dlouhých konzultací.',
            'Přístup bude snazší lidem s obtížemi při rezervaci; počet dostupných termínů se nezvýší.',
        ],
        roles: [
            ['Analytik', 'Vyberete ukazatel, výchozí stav a srovnání.', 'Interpretace důkazů'],
            ['Garant služby', 'Posoudíte dostupnost služby pro různé uživatele.', 'Návrh služby'],
        ],
        stages: [
            [
                'Diagnóza',
                'Oddělte pozorování od domněnek.',
                'Označte použitelná data a mezery v jejich výkladu.',
                'Popište zkušenosti dvou typů uživatelů.',
            ],
            [
                'Pilotní změna',
                'Navrhněte podmínky čtyřtýdenního ověření.',
                'Vyberte měřitelný ukazatel a vysvětlete, proč jej použijete.',
                'Upřesněte nároky na pracovníky a omezení přístupu.',
            ],
            [
                'Obhajoba',
                'Rozhodněte, kdy pilot rozšířit, upravit nebo zastavit.',
                'Předložte kritérium úspěchu a možné zkreslení.',
                'Připravte vysvětlení přínosu a rizik pro vedení poradny.',
            ],
        ],
    },
];

export function createExample(example) {
    const roles = example.roles.map(([title, description, skill], index) => ({
        id: 'role-' + (index + 1),
        title,
        description,
        skills: [skill],
    }));
    const role_tasks = {};
    const milestones = example.stages.map(([title, description, ...tasks], index) => {
        const id = 'etapa-' + (index + 1);
        role_tasks[id] = Object.fromEntries(roles.map((role, i) => [role.id, [tasks[i]]]));
        return { id, title, description,
            ...(example.deliverables?.[index] ? {deliverable:example.deliverables[index]} : {}),
            ...(example.checkpoints?.[index] ? {checkpoint:example.checkpoints[index]} : {})
        };
    });
    const lab = {
        brief: example.brief,
        source: example.source,
        question: example.question,
        options: example.options.map((label, i) => ({ label, consequence: example.consequences[i] })),
    };
    return { roles, milestones, role_tasks, lab,
        ...(example.model ? {template:example.id, outcome:example.outcome, reflection:example.reflection} : {})
    };
}

export function validLab(lab) {
    const filled = (value) => typeof value === 'string' && value.trim().length > 0;
    return Boolean(
        lab &&
            filled(lab.brief) &&
            filled(lab.source) &&
            filled(lab.question) &&
            Array.isArray(lab.options) &&
            lab.options.length === 2 &&
            lab.options.every((option) => filled(option?.label) && filled(option.consequence)),
    );
}

export function currentMilestone(project, role, completed) {
    return project.milestones.findIndex((milestone) =>
        (project.role_tasks?.[milestone.id]?.[role] || []).some(
            (_task, index) => !completed.includes(milestone.id + '_' + role + '_' + index),
        ),
    );
}
