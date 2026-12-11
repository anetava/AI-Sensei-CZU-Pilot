export const steps = ['plan', 'difference', 'assess', 'curriculum', 'project', 'classroom'];
export const defaultSteps = steps.slice(0, 3);

export const copy = {
    cs: {
        plan: 'Scénář hodiny', difference: 'Diferenciace', assess: 'Formativní hodnocení',
        curriculum: 'Cíle a kompetence', project: 'Projektové zadání', classroom: 'Rozhodnutí během hodiny',
        prompt: 'Cíl učení', source: 'Podklad', quote: 'Citace z podkladu',
        operations: {
            curriculum: goal => 'Pro cíl „' + goal + '“ vytvořte doklad osvojení. Vyberte z úryvku pojem, vysvětlete jej vlastními slovy a použijte ho při řešení nového případu. U každého kroku zaznamenejte, podle čeho poznáte, že byl splněn.',
            project: goal => 'Připravte pro spolužáky pomůcku k cíli „' + goal + '“. Rozdělte si role autora a ověřovatele. Do prvního milníku odevzdejte vlastní otázku a citaci ze zdroje, do druhého pracovní návrh se zpětnou vazbou. Na závěr obhajte jedno týmové rozhodnutí.',
            classroom: goal => 'Pro ověření cíle „' + goal + '“ požádejte každého o vlastní větu podloženou úryvkem. Pokud většina označí oporu přesně, otevřete nový případ a nechte žáky argument upravit. Pokud oporu nenajdou, vraťte se k jedné větě z úryvku a společně rozlište tvrzení a důkaz.',
            plan: goal => 'Přečtěte vybraný úryvek. Ve dvojici objasněte, jak souvisí s cílem „' + goal + '“. Poté samostatně popište jeden příklad použití. Na závěr pojmenujte místo v textu, které vaši volbu podporuje.',
            difference: goal => 'Pracujete ke společnému cíli „' + goal + '“. S oporou: označte klíčová slova v úryvku a vysvětlete jejich vztah podle vzoru učitele. Samostatně: vytvořte vlastní příklad. Rozšíření: navrhněte případ, ve kterém by váš příklad přestal platit.',
            assess: goal => 'Odevzdejte vlastní vysvětlení k cíli „' + goal + '“. Uveďte jedno tvrzení, konkrétní místo v podkladu a vysvětlení jejich vztahu. Spolužák označí jeden dobře doložený krok a položí jednu doplňující otázku. Podle ní své vysvětlení upravte.'
        }
    },
    en: {
        plan: 'Lesson sequence', difference: 'Differentiation', assess: 'Formative assessment',
        curriculum: 'Objectives and competencies', project: 'Project brief', classroom: 'Classroom decision',
        prompt: 'Learning objective', source: 'Source', quote: 'Source quotation',
        operations: {
            curriculum: goal => 'Produce evidence of progress towards “' + goal + '”. Select a concept in the extract, explain it in your own words and apply it to a new case. Define an observable success criterion for each step.',
            project: goal => 'Create a resource for classmates working towards “' + goal + '”. Assign a designer and a reviewer. Submit an original question and quotation at milestone one, then a prototype and peer response at milestone two. Defend one team decision.',
            classroom: goal => 'Check “' + goal + '” by asking every learner to write a claim supported by the extract. If most can identify supporting evidence, offer a fresh case and ask them to revise the claim. If not, revisit one sentence together and distinguish the claim from its supporting evidence.',
            plan: goal => 'Read the selected extract. In pairs, explain how it relates to the objective “' + goal + '”. Independently describe one example of its use, then identify the passage that supports your choice.',
            difference: goal => 'Work towards the same objective: “' + goal + '”. With support: highlight key words and explain their relationship using a model. Independently: construct your own example. Extension: describe a situation in which that example breaks down.',
            assess: goal => 'Submit an explanation for the objective “' + goal + '”. Include a claim, a supporting passage and the reasoning that connects them. A peer identifies one supported step and asks a follow-up question. Revise your explanation in response.'
        }
    }
};

export function sourceText(lesson) {
    const body = lesson?.text_content || lesson?.content?.text_content;
    return typeof body === 'string' ? body.trim().slice(0, 3500) : '';
}

export function validateProfile(profile) {
    const name = profile.name.trim(), objective = profile.objective.trim();
    const tools = steps.filter(x => profile.tools.includes(x));
    if (!name || name.length > 80 || objective.length < 3 || objective.length > 500 ||
        !profile.lessonId || profile.instructions.length > 400 || (!tools.length || tools.length > 3)) throw new Error('profile');
    return {name, objective, lessonId: profile.lessonId, instructions: profile.instructions.trim(), tools};
}

export function templateSections(profile, source, lang) {
    const excerpt = source.split(/\n+/).map(s => s.trim()).find(s => s.length >= 8) || source;
    const quote = excerpt.slice(0, 200);
    return profile.tools.map(id => ({id, text: copy[lang].operations[id](profile.objective), quote}));
}

export function validSections(profile, sections, source) {
    return Array.isArray(sections) && sections.length === profile.tools.length &&
        sections.every((s, i) => s?.id === profile.tools[i] && typeof s.text === 'string' && s.text.trim().length > 0 &&
            s.text.length <= 1500 && typeof s.quote === 'string' && s.quote.trim().length >= 8 && s.quote.length <= 240 &&
            source.includes(s.quote.trim()));
}

export function lessonBody(profile, sections, title, lang) {
    const c = copy[lang];
    return ['## ' + c.prompt, profile.objective, ...sections.flatMap(s => [
        '## ' + c[s.id], s.text.trim(), c.quote + ' (' + title + ')', ...s.quote.split('\n').map(line => '> ' + line)
    ])].join('\n\n');
}
