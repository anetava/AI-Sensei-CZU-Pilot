// Each phase defines an action and the evidence a learner can produce.
// The proportions allocate the available lesson time across those actions.
export const methodCatalog = [
  ['project', 'Projektová výuka', 'Project-based learning', [2,5,3], [
    ['Zakázka', 'Vymezte uživatele a problém. Domluvte se, podle čeho poznáte užitečný výsledek.', 'Potřeba uživatele a kritérium úspěchu.', 'Brief', 'Identify the user and the problem. Agree on what would make the result useful.', 'User need and success criterion.'],
    ['Prototyp', 'Navrhněte malý ověřitelný výstup. Rozdělte práci a vytvořte první verzi.', 'Popis prototypu a váš konkrétní příspěvek.', 'Prototype', 'Design a small testable product. Share the work and make a first version.', 'Prototype description and your contribution.'],
    ['Obhajoba', 'Představte výsledek uživateli nebo spolužákovi. Zapracujte jednu připomínku.', 'Co jste upravili a proč?', 'Defence', 'Present the result to a user or peer. Act on one suggestion.', 'What did you change and why?']]],
  ['problem', 'Problémová výuka', 'Problem-based learning', [2,5,3], [
    ['Co chybí?', 'Vymezte problém a rozlište známá fakta od chybějících informací.', 'Jedno ověřené zjištění a dvě otázky.', 'Define the problem', 'Separate known facts from missing information.', 'One verified fact and two questions.'],
    ['Alternativy', 'Navrhněte dvě řešení a pro obě odhadněte nároky a důsledky.', 'Dvě řešení a jejich omezení.', 'Alternatives', 'Propose two solutions and compare costs and consequences.', 'Two solutions and their limitations.'],
    ['Volba řešení', 'Zvolte postup. Určete, kdy by přestal fungovat.', 'Doporučení s podmínkou platnosti.', 'Select a solution', 'Choose an approach and identify when it would fail.', 'Recommendation with a condition.']]],
  ['challenge', 'Výuka prostřednictvím výzvy', 'Challenge-based learning', [2,4,4], [
    ['Výzva', 'Převeďte obecný problém na výzvu, jejíž výsledek lze změřit.', 'Výzva a měřitelný ukazatel.', 'Challenge', 'Turn a broad concern into a measurable challenge.', 'Challenge and indicator.'],
    ['Pokus v malém', 'Naplánujte a proveďte malou změnu nebo ji ověřte na modelu.', 'Postup a výchozí stav.', 'Small trial', 'Carry out a small intervention or test it with a model.', 'Procedure and baseline.'],
    ['Dopad', 'Porovnejte výsledek s výchozím stavem a navrhněte druhý pokus.', 'Pozorovaná změna a následující krok.', 'Impact', 'Compare the result with your baseline and propose another trial.', 'Observed change and next step.']]],
  ['inquiry', 'Badatelská výuka', 'Inquiry-based learning', [2,5,3], [
    ['Hypotéza', 'Položte zkoumatelnou otázku. Předpovězte, jaký výsledek by vaši hypotézu zpochybnil.', 'Otázka, hypotéza a podmínka vyvrácení.', 'Hypothesis', 'Ask a testable question. Predict a result that would challenge your hypothesis.', 'Question, hypothesis and disconfirming result.'],
    ['Důkazy', 'Vyberte podklady nebo měření. Zaznamenejte pozorování odděleně od výkladu.', 'Dvě pozorování s uvedením zdroje.', 'Evidence', 'Select sources or measurements. Record observations separately from interpretation.', 'Two sourced observations.'],
    ['Závěr', 'Porovnejte pozorování s předpovědí a uveďte, co ještě nevíte.', 'Závěr, jeho omezení a nová otázka.', 'Conclusion', 'Compare observations with your prediction and identify an uncertainty.', 'Conclusion, limitation and new question.']]],
  ['case', 'Případová výuka', 'Case-based learning', [3,4,3], [
    ['Rekonstrukce případu', 'Z podkladu sestavte krátkou časovou osu. Oddělte události a domněnky.', 'Časová osa se dvěma ověřenými fakty.', 'Reconstruct the case', 'Build a timeline from the supplied case. Separate events from assumptions.', 'Timeline with two verified facts.'],
    ['Pohledy aktérů', 'Srovnejte zájmy dvou účastníků a určete rozhodovací bod.', 'Zájmy aktérů a místo střetu.', 'Stakeholders', 'Compare two participants’ interests and identify a decision point.', 'Interests and point of conflict.'],
    ['Rozhodnutí', 'Přijměte rozhodnutí a uveďte, které nové zjištění by je změnilo.', 'Stanovisko opřené o konkrétní fakt z případu.', 'Decision', 'Make a decision and identify information that might change it.', 'Position grounded in a specific case fact.']]],
  ['experience', 'Zkušenostní učení', 'Experiential learning', [4,3,3], [
    ['Zkušenost', 'Vyzkoušejte modelovou situaci. Popište, co jste skutečně udělali.', 'Stručný záznam jednání.', 'Experience', 'Try a model situation and record what you actually did.', 'Short account of your actions.'],
    ['Ohlédnutí', 'Porovnejte očekávání s průběhem. Pojmenujte okamžik překvapení.', 'Rozdíl mezi očekáváním a skutečností.', 'Reflect', 'Compare the outcome with expectations and identify a surprise.', 'Difference between expectation and experience.'],
    ['Přenos', 'Odvoďte pravidlo a ověřte je v jiné situaci.', 'Pravidlo a zkouška v novém kontextu.', 'Transfer', 'Derive a principle and test it in a different setting.', 'Principle and transfer example.']]],
  ['flipped', 'Převrácená třída', 'Flipped classroom', [2,5,3], [
    ['Vstupní otázka', 'Vybavte si hlavní myšlenku z materiálu k domácí přípravě. Označte nejasnost.', 'Hlavní myšlenka a otázka k objasnění.', 'Opening question', 'Recall a central idea from the preparation material and identify a doubt.', 'Key idea and clarification question.'],
    ['Použití ve třídě', 'Použijte myšlenku na nový příklad a ve dvojici porovnejte postup.', 'Vyřešený příklad a jedna odlišnost v postupu.', 'In-class application', 'Apply the idea to a new example and compare approaches with a partner.', 'Worked example and a difference between approaches.'],
    ['Návrat k otázce', 'Odpovězte na původní nejasnost s oporou v příkladu.', 'Revidovaná odpověď s odkazem na použitý materiál.', 'Revisit', 'Resolve your original question using the example.', 'Revised answer citing the preparation material.']]],
  ['design', 'Design thinking', 'Design thinking', [3,4,3], [
    ['Potřeba člověka', 'Zjistěte, jak zadanou situaci vnímá uživatel. Formulujte jeho potřebu vlastními slovy.', 'Pozorování nebo výrok uživatele a jeho potřeba.', 'User need', 'Investigate how a user experiences the situation. Restate their need.', 'Observation or quote and a user need.'],
    ['Návrhy a model', 'Nakreslete tři možnosti. Jednu rychle převedete do jednoduchého modelu.', 'Tři možnosti a popis vybraného modelu.', 'Ideas and model', 'Sketch three possibilities. Turn one into a quick model.', 'Three ideas and a model description.'],
    ['Test s uživatelem', 'Nechte model někoho vyzkoušet. Sledujte jeho chování a upravte návrh.', 'Jedno pozorování a odpovídající změna.', 'User test', 'Ask someone to try your model. Observe and revise it.', 'Observation and corresponding change.']]],
  ['cooperative', 'Kooperativní učení', 'Cooperative learning', [2,5,3], [
    ['Rozdělení expertizy', 'Rozdělte si části tématu tak, aby každý přinesl jinou informaci.', 'Váš díl a jeho význam pro tým.', 'Divide expertise', 'Divide the topic so each member contributes different information.', 'Your part and its value to the group.'],
    ['Skládání poznatků', 'Vysvětlete svůj díl ostatním. Společně propojte poznatky do jednoho řešení.', 'Společný závěr a jeho vazba na váš příspěvek.', 'Combine knowledge', 'Teach your part and connect the contributions into one solution.', 'Group conclusion linked to your contribution.'],
    ['Individuální ověření', 'Bez pomoci vysvětlete také příspěvek jiného člena týmu.', 'Samostatné vysvětlení části spolužáka.', 'Individual check', 'Explain a teammate’s contribution independently.', 'An independent explanation of a peer’s part.']]],
  ['differentiated', 'Diferencovaná výuka', 'Differentiated instruction', [2,5,3], [
    ['Volba opory', 'Vyberte cestu k cíli. Můžete využít vzor, otázky k postupu nebo otevřený problém.', 'Zvolená cesta a důvod volby.', 'Choose support', 'Choose a worked model, guiding questions or an open problem.', 'Chosen route and reason.'],
    ['Práce zvolenou cestou', 'Vypracujte úkol s vybranou oporou a porovnejte výsledek s cílem.', 'Výsledek a použitá opora.', 'Work your route', 'Complete the task using your support and check against the objective.', 'Result and support used.'],
    ['Společné kritérium', 'Předveďte výsledek podle společného kritéria. Určete oporu pro příští úkol.', 'Důkaz splnění cíle a příští volba.', 'Common criterion', 'Demonstrate the result against the common criterion and choose your next support.', 'Evidence of achievement and next choice.']]],
  ['adaptive', 'Adaptivní učení', 'Adaptive learning', [2,5,3], [
    ['Diagnostická úloha', 'Vyřešte vstupní příklad a označte krok, který vyžadoval pomoc.', 'Výchozí řešení a obtížný krok.', 'Diagnostic task', 'Solve an initial example and identify a difficult step.', 'Initial solution and difficult step.'],
    ['Další cesta', 'Pokud jste postup zvládli, změňte podmínku zadání. Jinak zopakujte obtížný krok podle vzoru.', 'Zvolená větev a výsledek druhého pokusu.', 'Next route', 'If successful, vary one condition. Otherwise retry the difficult step using a model.', 'Chosen branch and second result.'],
    ['Nová kontrola', 'Ověřte svůj postup na čerstvém příkladu bez vzoru.', 'Co již umíte a kde požádáte o podporu?', 'New check', 'Test your approach on a fresh example without a model.', 'What can you do independently and where do you need help?']]],
  ['competency', 'Kompetenční učení', 'Competency-based learning', [2,5,3], [
    ['Popis výkonu', 'Převeďte cíl na pozorovatelné jednání. Domluvte kritérium kvality.', 'Pozorovatelný výkon a kritérium.', 'Define performance', 'Translate the objective into observable action and agree on a quality criterion.', 'Performance and criterion.'],
    ['Provedení', 'Předveďte postup na autentickém úkolu a zaznamenejte klíčové rozhodnutí.', 'Záznam výkonu a rozhodnutí.', 'Demonstrate', 'Carry out an authentic task and record a key decision.', 'Record of performance and decision.'],
    ['Doložení kompetence', 'Spojte konkrétní důkaz s kritériem a určete nejbližší krok k samostatnosti.', 'Důkaz, kritérium a další krok.', 'Show competence', 'Map evidence to the criterion and identify a step towards independence.', 'Evidence, criterion and next step.']]],
  ['simulation', 'Simulace a hraní rolí', 'Simulation and role play', [2,5,3], [
    ['Převzetí role', 'Vyjasněte si záměr své role a co zatím nemůžete vědět.', 'Role, záměr a omezení.', 'Take a role', 'Clarify the role’s goal and the limits of its information.', 'Role, goal and limitation.'],
    ['Setkání', 'Odehrajte jednání. V rozhodujícím okamžiku zvolte jednu ze dvou reakcí.', 'Rozhodnutí a pozorovaný důsledek.', 'Encounter', 'Act out the encounter. Choose between two reactions at a turning point.', 'Decision and observed consequence.'],
    ['Rozbor role', 'Vystupte z role a posuďte, jak by dopadla druhá reakce.', 'Alternativa a zdůvodněný předpoklad.', 'Debrief', 'Step out of character and consider the alternative response.', 'Alternative and reasoned prediction.']]],
  ['debate', 'Diskuse a argumentace', 'Discussion and argumentation', [2,5,3], [
    ['Teze', 'Formulujte sporné tvrzení a vymezte používané pojmy.', 'Jedna přezkoumatelná teze.', 'Claim', 'Formulate a debatable claim and define your terms.', 'A contestable claim.'],
    ['Argument a námitka', 'Podložte tezi důkazem. Přesně reprodukujte nejsilnější námitku druhé strany.', 'Důkaz, jeho zdroj a námitka.', 'Argument and objection', 'Support your claim with evidence. Represent the strongest objection fairly.', 'Evidence, source and objection.'],
    ['Revize stanoviska', 'Upravte rozsah tvrzení tak, aby odpovídal dostupným důkazům.', 'Původní a revidované stanovisko.', 'Revise the claim', 'Adjust the scope of your claim to fit the evidence.', 'Original and revised positions.']]],
  ['socratic', 'Sokratovský dialog', 'Socratic dialogue', [2,5,3], [
    ['Tvrzení k prověření', 'Vyslovte výchozí tvrzení a vlastními slovy vysvětlete hlavní pojem.', 'Tvrzení a pracovní definice.', 'Initial claim', 'State a claim and define the central term in your own words.', 'Claim and working definition.'],
    ['Řetězec otázek', 'Ve dvojici položte otázku na předpoklad, důkaz a protipříklad. Vyměňte si role.', 'Otázka, která změnila vaše uvažování.', 'Question chain', 'In pairs ask about an assumption, evidence and a counterexample. Swap roles.', 'A question that changed your thinking.'],
    ['Zpřesnění', 'Formulujte přesnější tvrzení a pojmenujte otevřenou otázku.', 'Zpřesněné tvrzení a otázka.', 'Refine', 'Restate your claim more precisely and identify an open question.', 'Refined claim and question.']]],
  ['micro', 'Mikroučení', 'Microlearning', [2,3,3], [
    ['Jeden pojem', 'Vyberte jediný pojem a vytvořte pro něj stručný příklad.', 'Pojem a jeden příklad.', 'One concept', 'Select one concept and give a brief example.', 'Concept and example.'],
    ['Vybavení zpaměti', 'Zakryjte podklad a jednou větou vysvětlete význam pojmu.', 'Vlastní definice bez nápovědy.', 'Recall', 'Hide the source and explain the concept in one sentence.', 'Unaided definition.'],
    ['Minipřenos', 'Použijte pojem v nové větě nebo krátké situaci a porovnejte jej s původním příkladem.', 'Nový příklad a rozlišující znak.', 'Quick transfer', 'Use the concept in a new situation and compare it with your first example.', 'New example and distinguishing feature.']]],
  ['mastery', 'Učení do zvládnutí', 'Mastery learning', [3,4,3], [
    ['První ověření', 'Vyřešte úlohu podle předem dohodnutého kritéria úspěchu.', 'První pokus a kritérium.', 'Initial check', 'Attempt a task against an agreed success criterion.', 'First attempt and criterion.'],
    ['Cílená oprava', 'Označte konkrétní rozdíl vůči kritériu. Procvičte tento krok nebo zdůvodněte úplné řešení.', 'Opravený krok nebo vysvětlení úplného řešení.', 'Targeted correction', 'Identify a gap relative to the criterion and practise that step, or justify a complete solution.', 'Corrected step or justification.'],
    ['Nezávislý pokus', 'Vyřešte obdobnou úlohu bez opory a doložte splnění stejného kritéria.', 'Výsledek druhého pokusu a související důkaz.', 'Independent retry', 'Solve a parallel task independently against the same criterion.', 'Second result and evidence.']]],
  ['gamification', 'Gamifikace', 'Gamification', [2,5,3], [
    ['Pravidlo postupu', 'Stanovte podmínku odemčení další části a vyberte si výchozí výzvu.', 'Výzva a ověřitelná podmínka postupu.', 'Progress rule', 'Set an unlock condition and choose an initial challenge.', 'Challenge and observable unlock condition.'],
    ['Průchod výzvou', 'Vyzkoušejte strategii. Zaznamenejte rozhodnutí, výsledek a případnou změnu strategie.', 'Záznam tahu a jeho důsledku.', 'Play the challenge', 'Try a strategy and record your decision, result and possible adjustment.', 'Move and consequence.'],
    ['Převod do praxe', 'Vysvětlete, jakou znalost vyžadoval postup, a použijte ji mimo herní zadání.', 'Příklad použití mimo hru.', 'Transfer beyond play', 'Explain the knowledge behind your move and apply it outside the game.', 'Example beyond the game.']]],
  ['formative', 'Formativní hodnocení', 'Formative assessment', [3,3,4], [
    ['První verze', 'Vytvořte krátký výstup a označte místo, kde potřebujete zpětnou vazbu.', 'První verze a otázka.', 'First version', 'Produce a short response and identify where feedback would help.', 'First version and a question.'],
    ['Popisná zpětná vazba', 'Porovnejte práci s kritériem a požádejte o jediný proveditelný návrh.', 'Konkrétní návrh navázaný na kritérium.', 'Descriptive feedback', 'Compare work to a criterion and ask for one actionable suggestion.', 'Specific suggestion linked to the criterion.'],
    ['Zapracování', 'Upravte vybranou část a ukažte rozdíl oproti první verzi.', 'Nová verze a vysvětlení úpravy.', 'Act on feedback', 'Revise a part of your work and identify the difference.', 'Revision and rationale.']]],
  ['peer', 'Vzájemné učení', 'Peer learning', [3,4,3], [
    ['Vlastní vysvětlení', 'Připravte příklad pro spolužáka a otázku, která ověří porozumění.', 'Příklad a ověřovací otázka.', 'Prepare to teach', 'Prepare a peer example and a question to check understanding.', 'Example and check question.'],
    ['Výměna rolí', 'Střídejte se v roli vysvětlujícího a posluchače. Nechte partnera přeformulovat vaši myšlenku.', 'Co partner pochopil a kde nastalo nedorozumění?', 'Swap roles', 'Alternate between explaining and listening. Ask your partner to restate your idea.', 'What did your partner understand or misinterpret?'],
    ['Přesnější vysvětlení', 'Vytvořte společně druhý příklad, který původní nedorozumění napraví.', 'Druhý příklad a proč funguje.', 'Refine the explanation', 'Create another example together that resolves the misunderstanding.', 'Second example and why it works.']]],
  ['reflection', 'Reflektivní učení', 'Reflective learning', [3,4,3], [
    ['Popis situace', 'Popište konkrétní okamžik vlastní práce v pozorovatelných krocích.', 'Stručný věcný popis situace.', 'Describe the situation', 'Describe a moment of your work in observable steps.', 'Factual account of the situation.'],
    ['Výklad', 'Vysvětlete důvod svého rozhodnutí a zvažte odlišné vysvětlení výsledku.', 'Rozhodnutí a dvě možná vysvětlení.', 'Interpret', 'Explain your decision and consider another explanation for the result.', 'Decision and two interpretations.'],
    ['Příští pokus', 'Naplánujte jedno nové jednání a určete, podle čeho poznáte změnu.', 'Konkrétní příští krok a ukazatel změny.', 'Next attempt', 'Plan a new action and define an indicator of change.', 'Next step and indicator.']]]
].map(([id, cs, en, weights, rows]) => ({
  id, names: {cs, en}, weights, phases: rows.map(([title, action, evidence, enTitle, enAction, enEvidence]) => ({
    cs: {title, action, evidence}, en: {title: enTitle, action: enAction, evidence: enEvidence}
  }))
}));
