import { buildMethodScenario } from '../../public/js/pedagogy/method-engine.mjs';
import { createExample, projectExamples } from '../../public/js/project-lab/catalog.mjs';

// Released as sample lessons. Responses and grades are always produced by the person testing.
export function sampleCourses(ownerId, classId, createdAt) {
  const common = {
    ownerId, createdAt, assignedToGroups: [classId], language: 'cs',
    status: 'published', isPublished: true,
  };
  const inquiry = 'Co vypovídají údaje o cestě do školy?';
  const workshop = projectExamples.find(example => example.id === 'dilna');
  const scenario = buildMethodScenario({
    topic: inquiry, language: 'cs', method: 'inquiry', minutes: 45, level: 'intermediate',
    objectives: [
      'Rozlišíte, co dokládá školní dotazník a co krátké pozorování u vchodu.',
      'Navrhnete způsob, jak ověřit vlastní závěr na širším vzorku.'
    ]
  });
  return {
    'lessons/skolni-doprava': {
      ...common, id: 'skolni-doprava', title: inquiry, topic: 'Ověřování tvrzení',
      subject: 'Mediální a datová gramotnost', materials: [],
      text_content: [
        '## Otázka školní rady',
        'Fiktivní škola připravuje návrh bezpečnějšího příchodu před vyučováním. Ověřte tvrzení „většina žáků dojíždí autem“. Pracujte pouze s následujícími dvěma modelovými podklady.',
        '### Podklad A · dobrovolný dotazník',
        'Za týden odpovědělo 40 ze 160 oslovených žáků. Osmnáct respondentů vybralo auto, třináct veřejnou dopravu a devět chůzi. Žáci uváděli svůj nejčastější způsob dopravy za poslední měsíc.',
        '### Podklad B · ranní pozorování',
        'V úterý mezi 7:35 a 7:45 spočítala školní rada u bočního vchodu 22 příchozích. Z auta vystoupilo 14 z nich. U hlavního vchodu se v tu dobu neměřilo.',
        '### Vaše doporučení',
        'U každého podkladu pojmenujte, koho zahrnuje a kdo v něm chybí. Spočítejte podíl za jeho vlastní vzorek. Napište, které tvrzení lze obhájit, a doporučte jedno další měření.'
      ].join('\n\n'),
      quiz: {title:'Co skutečně říkají údaje?', questions:[
        {question_text:'Jaká část respondentů zvolila auto?', options:['45 %','25 %','64 %'], correct_option_index:0},
        {question_text:'Kolik oslovených žáků dotazník nevyplnilo?', options:['40','120','160'], correct_option_index:1},
        {question_text:'Co můžeme tvrdit na základě ranního pozorování?', options:['Všichni žáci jezdí autem.','Většina školy chodí pěšky.','Ze sledovaných 22 příchozích vystoupilo 14 z auta.'], correct_option_index:2}
      ]},
      test: {title:'Závěry pro školní radu', questions:[
        {question_text:'Co by zpřesnilo druhý podklad?', options:['Měření u více vchodů v různých dnech.','Stejných 22 osob započítat dvakrát.'], correct_option_index:0},
        {question_text:'Proč odpovědi a pozorování nemáme jednoduše sečíst?', options:['Žádný člověk nebyl v obou vzorcích.','Vzorky se mohou překrývat a měřily odlišné věci.'], correct_option_index:1}
      ]},
      flashcards: {cards: [
        {front:'Kolik oslovených žáků vyplnilo dotazník?', back:'40 ze 160 oslovených, tedy 25 %. Způsob dopravy zbývajících 120 neznáme.'},
        {front:'Jaký podíl respondentů uvedl cestu autem?', back:'18 ze 40 respondentů, tedy 45 %. Výsledek platí pro tuto skupinu respondentů.'},
        {front:'Co omezuje závěr z úterního pozorování?', back:'Počítalo se u jediného vchodu deset minut během jediného rána. Žáci přicházející jinudy nebo jindy mohou mít jiný způsob dopravy.'},
        {front:'Proč nemáme oba počty přímo sečíst?', back:'První podklad zjišťoval obvyklé chování za měsíc, druhý zachytil jedinou cestu. Navíc nevíme, kdo je v obou vzorcích.'}
      ]},
      methodScenario: {...scenario, revision: 'sample-inquiry-transport-v1', approvedBy: ownerId}
    },
    'lessons/projekt-dilna': {
      ...common, id: 'projekt-dilna', title: workshop.title, topic: workshop.title,
      subject: 'Odborné vzdělávání', type: 'project', contentType: 'project',
      projectParams: {duration: '2 weeks', complexity: 'intermediate'},
      projectData: createExample(workshop),
    },
  };
}
