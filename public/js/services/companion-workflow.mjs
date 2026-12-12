import {sourceText, templateSections, validateProfile} from './agent-workflow.mjs';

const routeAreas = {
    'project-editor':'project',
    practice:'practice',
    'case-studio':'audit', university:'audit',
    feedback:'feedback', analytics:'feedback', 'student-profile':'feedback', students:'feedback', interactions:'feedback', learners:'feedback', 'class-detail':'feedback',
    adaptio:'growth', 'growth-portfolio':'growth', 'pedagogical-practice':'growth', observer:'growth'
};

const areas = {
    lesson: {
        tools:['plan','assess'],
        cs:['Příprava hodiny','Jak mají žáci na konci hodiny použít to, co se naučili?','Sestavit průběh hodiny','Navrhni učební činnost a jedno ověření učení. Odliš zadání pro žáka od pokynu pro učitele.'],
        en:['Lesson planning','What should learners be able to do by the end of the lesson?','Outline the lesson','Plan a learning activity and one way to check understanding. Distinguish learner tasks from teacher instructions.'],
        steps:{
            plan:{cs:['Práce se zdrojem','Vyberte krátký úryvek k cíli „{goal}“. Nechte žáky nejprve samostatně vyřešit příklad a ve dvojici vysvětlit, o kterou část podkladu se opírají.'],en:['Work with the source','Choose a short extract for “{goal}”. Ask learners to solve an example individually, then explain to a partner which part of the source supports their approach.']},
            assess:{cs:['Výstupní otázka','Zadejte obdobný příklad s jednou změněnou podmínkou. Žák odevzdá řešení a větu o tom, proč původní postup platí či neplatí. Podle této odpovědi naplánujte další hodinu.'],en:['Exit question','Set a similar example with one changed condition. Learners submit their solution and one sentence on why the original approach still works or needs changing. Use the responses to plan the next lesson.']}
        }
    },
    project: {
        tools:['project','assess'],
        cs:['Projektová výuka','Co má tým vytvořit nebo obhájit?','Navrhnout milníky','Navrhni konkrétní projektový milník, týmové role, průběžný doklad práce a ověřitelné kritérium pro obhajobu.'],
        en:['Project teaching','What should the team produce or defend?','Outline milestones','Propose a concrete project milestone, team roles, interim evidence and an observable criterion for the final defence.'],
        steps:{
            project:{cs:['Pracovní verze výstupu','Tým připraví první použitelnou verzi pro cíl „{goal}“. Autor doloží jedno rozhodnutí podkladem. Ověřovatel zkusí výstup použít a zaznamená jednu připomínku.'],en:['First working version','The team makes a first usable version for “{goal}”. A maker documents a decision with evidence. A reviewer tests the work and records one change.']},
            assess:{cs:['Obhajoba úpravy','Tým odevzdá původní a upravenou verzi. V obhajobě ukáže konkrétní rozdíl, uvede důvod úpravy a ověří, zda se výsledek přiblížil zadání.'],en:['Defend the revision','The team submits its first and revised versions. In its defence, it identifies a specific change, explains why it was made and tests whether it better meets the brief.']}
        }
    },
    practice: {
        tools:['plan','assess'],
        cs:['Odborný výcvik','Jaký pozorovatelný výkon má žák doložit?','Sestavit pozorovací list','Navrhni pozorovací list podle schváleného školního podkladu. Nevymýšlej bezpečnostní normy, pracovní parametry ani mezní hodnoty.'],
        en:['Practical training','What observable performance should the learner document?','Build an observation sheet','Use the approved school source to propose an observation sheet. Do not invent safety standards, practical settings or thresholds.'],
        steps:{
            plan:{cs:['Před zahájením','K cíli „{goal}“ vyberte školou schválený postup a označte kontrolní bod. Žák vysvětlí, podle které části postupu učitel pozná připravenost.'],en:['Before starting','For “{goal}”, choose an approved school procedure and mark a checkpoint. The learner explains which part of the procedure demonstrates readiness.']},
            assess:{cs:['Fotografie a kontrola','Žák pořídí povolenou fotografii výsledku, označí detail a zapíše, co na něm skutečně vidí. Následuje porovnání s kritériem ze zadání a případná oprava.'],en:['Photograph and check','The learner takes an authorised photograph of the result, marks one detail and records what they can observe. They then compare it with the criterion in the brief and revise if needed.']}
        }
    },
    audit:{
        tools:['curriculum','assess'],
        cs:['Ověřování a kazuistiky','Které tvrzení mají studenti prověřit?','Připravit postup ověření','Navrhni postup ověřování. Odděl tvrzení AI, odborný důkaz a vlastní odůvodněné rozhodnutí. Nevytvářej fiktivní citace nebo výsledky ověřování.'],
        en:['Cases and verification','Which claim should students verify?','Plan a verification task','Separate the AI claim, independent evidence and the student’s justified decision. Do not fabricate citations or verification results.'],
        steps:{
            curriculum:{cs:['Tvrzení a důkaz','Pro „{goal}“ nechte studenta zaznamenat původní zadání a skutečnou odpověď AI. Vybere jedno ověřitelné tvrzení, vyhledá nezávislý odborný zdroj a označí přesné místo, o které se opírá.'],en:['Claim and evidence','For “{goal}”, ask the student to record the original task and the actual AI answer. They select one testable claim, locate an independent specialist source and identify the exact supporting passage.']},
            assess:{cs:['Vlastní rozhodnutí','Student rozhodne, zda důkaz tvrzení potvrzuje, vyvrací, nebo zatím nestačí. Vyžádejte si vysvětlení souvislosti a jednu podmínku, při které by se závěr změnil.'],en:['Independent decision','The student decides whether the evidence supports, contradicts or cannot settle the claim. Ask them to justify the link and give a condition that would change the conclusion.']}
        }
    },
    feedback:{
        tools:['assess'],
        cs:['Zpětná vazba','Ke kterému kritériu chcete dát zpětnou vazbu?','Připravit osnovu zpětné vazby','Navrhni strukturu lidské zpětné vazby k zadanému kritériu. Nepřiděluj známku a nepředpokládej, co student odevzdal.'],
        en:['Feedback','Which criterion do you want to give feedback on?','Outline feedback','Structure teacher feedback for the supplied criterion. Do not assign a grade or assume what a student submitted.'],
        steps:{
            assess:{cs:['Doklad, otázka a další pokus','Ke kritériu „{goal}“ vyberte konkrétní místo v odevzdané práci. Popište, co už dokládá. Položte jednu otázku k chybějícímu důkazu a určete, co má žák při dalším odevzdání změnit.'],en:['Evidence, question and next attempt','For “{goal}”, select a specific part of the submitted work. Describe what it demonstrates. Ask one question about a missing piece of evidence and specify what the learner should change for their next submission.']}
        }
    },
    growth:{
        tools:['classroom','assess'],
        cs:['ADAPTIO · profesní rozvoj','Co chcete změnit ve své příští hodině?','Naplánovat pokus v hodině','Navrhni malou změnu v jednání učitele a způsob, jak vyhodnotit reakce žáků. Nevymýšlej skutečná pozorování.'],
        en:['ADAPTIO · professional learning','What would you like to change in your next lesson?','Plan a classroom trial','Suggest a small change in teaching and a way to observe learner responses. Do not invent observations.'],
        steps:{
            classroom:{cs:['Jeden nový postup','Vyberte krátký okamžik v hodině, kdy vyzkoušíte „{goal}“. Předem určete, co uděláte jinak a podle které viditelné reakce žáků poznáte změnu.'],en:['One change to teaching','Identify a brief moment in class to try “{goal}”. Beforehand, write down what you will do differently and which observable learner response you will watch for.']},
            assess:{cs:['Záznam po hodině','Zapište jednu pozorovanou situaci nebo anonymní ukázku práce. Odlište popis od své interpretace a rozhodněte, co při dalším pokusu zopakujete nebo upravíte.'],en:['After the lesson','Record one observed situation or anonymised piece of work. Separate your observation from its interpretation and decide what to repeat or change the next time.']}
        }
    }
};

export function companionContext(view, language='cs'){
    const id=routeAreas[String(view).split('/')[0]] || 'lesson';
    const languageKey=language==='en'?'en':'cs';
    const item=areas[id];
    const [title,question,action,instructions]=item[languageKey];
    return {id,title,question,action,instructions,tools:item.tools,steps:item.steps,language:languageKey};
}

export function companionSources(lessons, uid){
    if(!uid || !Array.isArray(lessons)) return [];
    return lessons.filter(lesson=>lesson?.ownerId===uid && lesson.id && sourceText(lesson).length>=8);
}

export function companionDraft(context, goal, lesson){
    const objective=goal.trim();
    const source=sourceText(lesson);
    const profile=validateProfile({name:(context.title+' · '+objective).slice(0,80),objective,instructions:context.instructions,
        lessonId:lesson?.id || 'manual',tools:context.tools});
    const sections=templateSections(profile,source,context.language).map(section=>({
        ...section,text:context.steps[section.id][context.language][1].replace('{goal}',()=>objective)
    }));
    return {profile,sections,source,language:context.language};
}

export function orderedSections(context, draft){
    return context.tools.map(id=>draft.sections.find(section=>section.id===id)).filter(Boolean);
}

export function worksheetText(context, draft, sourceTitle=''){
    const en=context.language==='en';
    const lines=[draft.profile.name,draft.mode==='model'?(en?'AI proposal for teacher review':'Návrh AI ke kontrole učitelem'):(en?'Editable teaching template':'Upravitelná metodická šablona'),'',draft.profile.objective];
    for(const section of orderedSections(context,draft)){
        lines.push('',context.steps[section.id][context.language][0],section.text);
        if(section.quote) lines.push((en?'Source':'Podklad')+' · '+sourceTitle,'„'+section.quote+'“');
    }
    return lines.join('\n');
}
