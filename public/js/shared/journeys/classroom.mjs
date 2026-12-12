// Parallel Czech and English guides for the classroom activities that support those languages.
function guides(language) {
    const copy = (cs, en) => language === 'en' ? en : cs;
    const step = (id, cs, en, taskCs, taskEn) => ({ id, label: copy(cs, en), task: copy(taskCs, taskEn) });
    const row = (cs, en, valueCs, valueEn) => ({ label: copy(cs, en), value: copy(valueCs, valueEn) });
    const projectExample = {
        title: copy('Obhajoba rozdělené dodávky', 'Defending a split delivery'),
        rows: [
            row('Rozhodnutí', 'Decision', 'V pátek odešleme 35 z 50 kusů. Zbývajících 15 předáme v pondělí.', 'Ship 35 of the 50 units on Friday and deliver the remaining 15 on Monday.'),
            row('Důkaz', 'Evidence', 'Kontrola jednoho kusu trvá 8 minut. Na první zásilku potřebujeme 280 z dostupných 300 minut.', 'Each inspection takes 8 minutes. The first shipment needs 280 of the 300 minutes available.'),
            row('Komentář učitele', 'Teacher comment', 'Výpočet dokládá, že první termín stihnete. Porovnejte ještě cenu dvou zásilek s cenou zpoždění.', 'Your calculation supports meeting the first deadline. Compare the cost of two shipments with the cost of delay.')
        ]
    };
    const planRole = copy('Připravíte zakázku, role a úkoly pro jednotlivé etapy. Zveřejníte je ve vybrané třídě.', 'Prepare the brief, roles and tasks for each milestone, then publish to a class.');
    const project = {
        id: 'project-plan', title: copy('Od zakázky k obhajobě', 'From project brief to defence'),
        teacher: planRole,
        learner: copy('Student si vybere roli, splní její úkoly a odevzdá vlastní obhajobu rozhodnutí. Posoudíte ji v tomto projektu.', 'Learners pick a role, work through their tasks and submit a reasoned decision for you to review in this project.'),
        steps: [
            step('choose', 'Vybrat zadání', 'Choose a brief', 'Otevřete připravenou zakázku. Nejdříve ji můžete upravit soukromě.', 'Open a ready-made brief. You can edit it privately first.'),
            step('edit', 'Připravit práci', 'Prepare the work', 'Projděte zadání, role a úkoly. V náhledu níže ověřte, co si student přečte před zahájením práce.', 'Review the brief, roles and tasks. Check the learner preview before publishing.'),
            step('publish', 'Zveřejnit ve třídě', 'Publish to class', 'Vyberte třídu a potvrďte zveřejnění. Studenti projekt otevřou v detailu své třídy.', 'Select a class and confirm publication. Learners can open the project from their class.'),
            step('review', 'Posoudit obhajoby', 'Review defences', 'Otevřete odevzdanou práci. Posuďte důkaz, rozhodnutí a obhajobu a napište konkrétní doporučení.', 'Open a submission. Assess the evidence, decision and defence, then give a specific recommendation.')
        ], example: projectExample
    };
    const projectStudent = {
        id: 'project-work', title: copy('Vaše práce na zakázce', 'Your project work'),
        teacher: copy('Učitel určil role a úkoly. Po odevzdání přečte vaši obhajobu a připojí vlastní posouzení.', 'Your teacher set the roles and tasks. They can read and assess your submitted defence.'),
        learner: copy('Pracujete za jednu roli. Při obhajobě použijete údaj z podkladu a vysvětlíte vlastní rozhodnutí.', 'Work in one role. In your defence, use evidence from the source to explain your own decision.'),
        steps: [
            step('role', 'Převzít roli', 'Choose a role', 'Přečtěte si zakázku a vyberte roli. Zpřístupní se její úkoly a podklady.', 'Read the brief and choose a role to see its tasks and source material.'),
            step('work', 'Splnit úkoly', 'Work on tasks', 'Začněte u označené etapy. Splněné úkoly zaškrtněte a potřebný údaj si poznamenejte pro obhajobu.', 'Start at the marked milestone. Check off your tasks and keep a useful piece of evidence for the defence.'),
            step('defend', 'Doložit rozhodnutí', 'Defend a decision', 'V portfoliu vyberte variantu, uveďte důkaz a porovnejte důsledky. Rozepsanou práci můžete uložit před odevzdáním.', 'In your portfolio, choose an option, cite evidence and compare the consequences. You can save a draft before submitting.'),
            step('feedback', 'Přečíst posouzení', 'Read feedback', 'Pod odevzdanou prací uvidíte posouzení svého učitele. Jestliže požádá o opravu, otevřete tam jeho pokyn.', 'Read the assessment below your submission. If your teacher requests a revision, open their instructions there.')
        ], example: projectExample
    };
    const projectTasks = {
        id: 'project-tasks', title: copy('Role a etapy projektu', 'Project roles and milestones'),
        teacher: copy('Učitel vám připravil role a úkoly pro každou etapu.', 'Your teacher prepared the roles and tasks for each milestone.'),
        learner: copy('Zvolíte si roli a ve svém seznamu označujete splněné úkoly.', 'Choose a role and mark your completed tasks in its checklist.'),
        steps: [
            step('role', 'Vybrat roli', 'Choose a role', 'Přečtěte si popis rolí a jejich odpovědnosti.', 'Read the role descriptions and responsibilities.'),
            step('work', 'Projít etapy', 'Work through milestones', 'V seznamu úkolů označte dokončené položky své role.', 'In your role checklist, mark the tasks you have completed.'),
            step('done', 'Zkontrolovat dokončení', 'Check completion', 'Zkontrolujte seznam své role. Omylem označený úkol můžete znovu otevřít.', 'Review your role checklist. You can reopen an item you marked by mistake.')
        ],
        example: { title: copy('Pracovní seznam plánovače', 'A planner’s checklist'), rows: [
            row('Úkol', 'Task', 'Vyčíslete potřebný čas kontroly první zásilky.', 'Calculate the time needed to inspect the first delivery.'),
            row('Dokončení', 'Completion', 'Výpočet je hotový. Plánovač si může označit tento úkol a pokračovat v další etapě.', 'The calculation is ready. The planner can mark this item and move on to the next milestone.')
        ] }
    };
    const projectPlanTasks = {
        ...project, id:'project-plan-tasks', title:copy('Plán projektu pro třídu','A class project plan'), learner:copy('Student sleduje úkoly své role a označuje dokončené položky.', 'Learners follow their role tasks and check off completed items.'),
        steps:project.steps.filter(s=>s.id!=='review').map(s=>s.id!=='edit' ? s : step('edit','Připravit práci','Prepare the work','Upravte role, etapy a úkoly. Pokud chcete odevzdané obhajoby, doplňte také rozhodovací zadání s podklady.','Edit roles, milestones and tasks. To collect written defences, also add a decision brief with sources.')),
        example:projectTasks.example
    };
    const liveExample = {
        title: copy('Hlasování před plánováním zakázky', 'A poll before planning a commission'),
        rows: [
            row('Otázka', 'Question', 'Který údaj potřebujeme k odhadu počtu zkontrolovaných kusů?', 'Which information determines how many units we can inspect?'),
            row('Výsledek třídy', 'Class result', 'Čas kontroly jednoho kusu · 8 hlasů. Počet krabic ve skladu · 2 hlasy.', 'Inspection time per unit · 8 votes. Boxes in stock · 2 votes.'),
            row('Další výuka', 'Teaching response', 'Učitel s třídou ověří výpočet na jednom příkladu a může otevřít další otázku.', 'The teacher works through one calculation with the class and can open a follow-up poll.')
        ]
    };
    const live = {
        id:'live-classroom', title:copy('Otázka pro celou třídu', 'Ask your class one question'),
        teacher:copy('Otevřete jednu otázku se dvěma až čtyřmi možnostmi. Uvidíte počet hlasů pro každou možnost.', 'Open a question with two to four options. You see the vote count for each option.'),
        learner:copy('Student otevře svoji třídu, vybere odpověď a do uzavření ji může změnit.', 'Learners open their class and choose an answer. They may change it until the poll closes.'),
        steps:[
            step('prepare','Připravit otázku','Set a question','Zvolte třídu a napište otázku s různými odpověďmi. Hlasování začne až po otevření otázky.','Select a class and enter a question with distinct answers. Voting starts when you open the poll.'),
            step('vote','Sledovat hlasování','Follow voting','Požádejte studenty, aby otevřeli svoji třídu. Počty hlasů se zde průběžně aktualizují.','Ask learners to open their class. The counts update here as votes arrive.'),
            step('closed','Vyhodnotit odpovědi','Discuss the result','Proberte rozložení odpovědí se třídou. Pro ověření porozumění můžete otevřít další otázku.','Discuss the distribution with the class. Open a follow-up question to check understanding.')
        ], example:liveExample
    };
    const liveStudent = {...live, id:'live-answer', title:copy('Vaše odpověď v hodině','Your answer in class'),
        teacher:copy('Učitel otevře otázku a sleduje počty hlasů pro jednotlivé možnosti.', 'Your teacher opens the question and sees the vote counts for each option.'),
        learner:copy('Vyberete jednu odpověď ve své třídě. Vlastní volbu můžete změnit, dokud je otázka otevřená.', 'Choose one answer in your class. You may change it while the question is open.'),
        steps:[
            step('prepare','Otevřít otázku','Wait for the question','Jakmile učitel zahájí hlasování, otázka se objeví v tomto prostoru.','The question appears here when your teacher opens the poll.'),
            step('vote','Vybrat odpověď','Choose an answer','Přečtěte si otázku a vyberte jednu možnost. Uvidíte, která odpověď byla uložena.','Read the question and choose one option. You will see which answer was saved.'),
            step('answered','Ověřit volbu','Check your answer','Vaše volba je uložená. Do uzavření otázky ji můžete změnit výběrem jiné možnosti.','Your answer is saved. You can change it by choosing another option before voting closes.'),
            step('closed','Probrat výsledek','Discuss the result','Hlasování skončilo. Zkontrolujte zde svoji odpověď a proberte ji s učitelem.','Voting has closed. Check your answer here and discuss it with your teacher.')
        ], example:{
            title:copy('Potvrzení ve studentském portálu','Confirmation in the learner portal'),
            rows:[
                row('Otázka','Question','Který údaj potřebujete pro odhad kapacity dílny?','Which information do you need to estimate workshop capacity?'),
                row('Vaše uložená odpověď','Your saved answer','Čas kontroly jednoho kusu.','Inspection time per unit.'),
                row('Po uzavření','After voting closes','Uvidíte svoji volbu. Společný výsledek můžete probrat s učitelem.','You can see your choice and discuss the class result with your teacher.')
            ]
        }};
    const decision = {
        id:'decision-lab', title:copy('Dvě rozhodnutí a jejich důsledky','Two decisions and their consequences'),
        teacher:copy('Můžete si projít stejný případ jako studenti. Pro posouzení požádejte studenta o staženou obhajobu.', 'Try the same case as your learners. For assessment, ask them to share their downloaded defence.'),
        learner:copy('Student rozhoduje v měnící se situaci. Obě volby, podklady a reflexe ukládá do vlastního portfolia.', 'Learners make two decisions as the situation changes. They save both choices, the evidence and a reflection to their own portfolio.'),
        steps:[
            step('case','Otevřít případ','Open a case','Vyberte situaci podle oboru nebo cíle výuky. Každý případ můžete později vyřešit i jinou cestou.','Choose a situation by subject or learning goal. You can revisit a case and try a different path.'),
            step('first','Rozhodnout poprvé','Make a first decision','Prohlédněte si podklady. Vyberte postup a konkrétní zdroj a vysvětlete, proč vás vede k této volbě.','Read the sources. Choose a course of action and a specific source, then explain how it informed your choice.'),
            step('change','Reagovat na důsledek','Respond to the consequence','Přečtěte si důsledek první volby. Nyní odůvodněte další krok v nové situaci.','Read the consequence of your first choice. Justify your next action for the new situation.'),
            step('reflect','Napsat reflexi','Write a reflection','Uveďte, který údaj byste příště ověřili dříve. Poté uložte celý pokus do svého portfolia.','Explain what you would verify earlier next time, then save the complete attempt to your portfolio.'),
            step('portfolio','Otevřít obhajobu','Review the defence','V portfoliu otevřete svůj pokus. Můžete stáhnout záznam s oběma volbami nebo vyzkoušet jinou cestu.','Open the attempt in your portfolio. Download the record of both decisions or try a different path.')
        ],
        example:{title:copy('Záznam rozhodnutí při přípravě semináře','A decision record for a seminar'),rows:[
            row('První volba','First decision','Rezervuji dvě menší místnosti. V seznamu je 24 přihlášených a jedna místnost má jen 16 míst.','Book two small rooms. There are 24 registrations and a single room seats only 16.'),
            row('Změna situace','Changed situation','Druhý lektor onemocněl. Z rozvrhu vyplývá, že lze vystřídat obě skupiny po sobě.','The second tutor is unavailable. The timetable allows the groups to take turns.'),
            row('Reflexe','Reflection','Před rezervací příště ověřím dostupnost lektorů a čas pro střídání skupin.','Next time I will confirm tutor availability and time for a changeover before booking.')
        ]}
    };
    const decisionStudent = {...decision,
        teacher:copy('Učitel s vámi může probrat staženou obhajobu, kterou mu předáte.', 'Your teacher can discuss the defence you download and share with them.'),
        learner:copy('Dvakrát se rozhodnete, připojíte podklad a napíšete reflexi. Hotový pokus najdete ve svém portfoliu.', 'Make two decisions, cite your evidence and reflect. Your saved attempt appears in your portfolio.')
    };
    const agent = {
        id:'agent-studio', title:copy('Od vlastního podkladu ke konceptu lekce','From your source to a lesson draft'),
        teacher:copy('Vyberete vlastní lekci a cíl. Návrh připravíte podle šablony nebo dostupného modelu, zkontrolujete podklady a schválíte obsah.', 'Choose your own lesson and an objective. Prepare a proposal using a template or an available model, check its sources and approve the content.'),
        learner:copy('Student uvidí zveřejněnou lekci ve své třídě. Přidáte-li v editoru výukový scénář, vyplní jeho fáze a předá vám práci k posouzení.', 'Learners see the published lesson in their class. If you add a teaching scenario in the editor, they complete its phases and submit their work to you.'),
        steps:[
            step('setup','Připravit metodu','Set up the method','Zadejte název a cíl, vyberte vlastní zdrojovou lekci a kroky. Šablona připraví návrh i bez cloudové AI.','Enter a name and objective, then choose your source lesson and steps. The template works without a cloud model.'),
            step('review','Prověřit návrh','Check the proposal','U každé části porovnejte text s citací z podkladu. Text přímo upravte a rozhodněte, zda vytvoříte koncept.','Compare each section with its source quotation. Edit the text and decide whether to create a draft.'),
            step('draft','Otevřít koncept lekce','Open the lesson draft','Otevřete koncept v editoru. Chcete-li sbírat práce, přidejte výukový scénář. Zvolte třídu a zveřejněte lekci.','Open the draft in the lesson editor. To collect student work, add a teaching scenario. Select a class and publish the lesson.')
        ],
        example:{title:copy('Otázka vytvořená z vlastního podkladu','A question built from your source'),rows:[
            row('Podklad učitele','Teacher source','„Během dne rostlina využívá světlo při fotosyntéze.“','“During the day, a plant uses light for photosynthesis.”'),
            row('Zadání pro studenta','Learner prompt','Označte slova, která popisují úlohu světla. Co z této věty můžete vyvodit a co už by vyžadovalo další podklad?','Identify the words describing the role of light. What can you infer from this sentence and what would require another source?'),
            row('Kontrola učitele','Teacher review','Před zveřejněním ověřím, že odpověď lze odůvodnit úryvkem a že se otázka shoduje s cílem lekce.','Before publishing, check whether the excerpt supports an answer and the question meets the lesson objective.')
        ]}
    };
    const entries = {project,projectStudent,projectTasks,projectPlanTasks,live,liveStudent,decision,decisionStudent,agent};
    for (const guide of Object.values(entries)) guide.language = language;
    return entries;
}

const catalog = {cs:guides('cs'), en:guides('en')};
export function previewExcerpt(value, maxLength = 220) {
    const text=String(value || '').trim();
    return text.length > maxLength ? text.slice(0,maxLength-1).trimEnd()+'…' : text;
}

export function classroomJourneys(language) {
    return language === 'en' ? catalog.en : catalog.cs;
}
