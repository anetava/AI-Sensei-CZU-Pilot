export const architectGuide = {
  id:'architect',title:'Architekt předmětu',
  teacher:'Rozložíte obsah předmětu na propojené cíle a u každého určíte, co má student prokázat.',
  learner:'Mapu připravuje učitel. Studenti dostanou konkrétní zadání ve zveřejněné lekci.',
  steps:[
    {id:'source',label:'Vybrat sylabus',task:'Nahrajte PDF sylabu. V testovacím kabinetu si můžete otevřít modelovou mapu.'},
    {id:'map',label:'Sestavit mapu',task:'Ze zpracovaného sylabu nechte sestavit mapu navazujících cílů.'},
    {id:'read',label:'Prozkoumat vazby',task:'Vyberte jeden cíl a přečtěte si, jaký výkon k němu patří.'}
  ],
  example:{title:'Od přečtení grafu k obhajobě závěru',rows:[
    {label:'Výchozí cíl',value:'Student vyhledá hodnoty ze dvou měření a porovná je.'},
    {label:'Navazující cíl',value:'Svůj závěr doloží oběma hodnotami a uvede, co graf neukazuje.'}
  ]}
};
export const adminGuides = {
  'admin-dashboard':{
    id:'admin-dashboard',title:'Administrace systému',teacherLabel:'Správce',learnerLabel:'Uživatel',
    teacher:'Vyberete správu uživatelů nebo výchozí nastavení tvorby materiálů.',learner:'Do správy vstupuje správce platformy.',
    steps:[{id:'select',label:'Vybrat oblast správy',task:'Pro změnu role otevřete správu uživatelů. Pro parametry generování otevřete nastavení AI.'}],
    example:{title:'Práva pro nového vyučujícího',rows:[{label:'Účet',value:'Vyhledejte školní účet podle e-mailu.'},{label:'Výsledek',value:'U správného účtu je po potvrzení uvedena role profesora.'}]}
  },
  'admin-users':{
    id:'admin-users',title:'Správa uživatelů',teacherLabel:'Správce',learnerLabel:'Uživatel',
    teacher:'Podle e-mailu najdete existující účet a zkontrolujete jeho roli.',learner:'Při práci v aplikaci používá oprávnění své role.',
    steps:[{id:'find',label:'Najít účet',task:'Vyhledejte správný e-mail a přečtěte si dosavadní roli.'},{id:'role',label:'Nastavit roli',task:'Zvolte příslušnou roli a po uložení ověřte údaj na kartě.'}],
    example:{title:'Zařazení vyučujícího',rows:[{label:'Vybraný účet',value:'Modelový pedagog'},{label:'Přiřazená role',value:'Profesor'}]}
  },
  'admin-settings':{
    id:'admin-settings',title:'Nastavení AI',teacherLabel:'Správce',learnerLabel:'Student',
    teacher:'Nastavíte výchozí rozsah generovaných materiálů a pokyny pro jejich přípravu.',learner:'Pracuje s materiálem, který učitel zkontroloval a zveřejnil.',
    steps:[{id:'edit',label:'Upravit výchozí hodnoty',task:'Zkontrolujte hodnotu u příslušného typu materiálu.'},{id:'save',label:'Uložit nastavení',task:'Změnu potvrďte tlačítkem pro uložení.'}],
    example:{title:'Výchozí délka prezentace',rows:[{label:'Nastavení',value:'8 snímků'},{label:'Kontrola',value:'Vyučující před zveřejněním projde připravenou prezentaci.'}]}
  }
};
