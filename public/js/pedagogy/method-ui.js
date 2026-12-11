import {translationService} from '../utils/translation-service.js';

const labels = {
  fork: ['Rozhodnutí po prvním kroku', 'Decision after step one'], choice:['Možnost', 'Option'], routeTask:['Navazující činnost', 'Follow-up activity'],
  choiceNeeded:['Nejprve uložte výstup a zvolenou možnost v prvním kroku.', 'First save your response and choice in step one.'],
  title: ['Výukový scénář', 'Teaching scenario'], editor: ['Scénář výuky', 'Lesson scenario'],
  edit: ['Připravit scénář', 'Prepare a scenario'], revise: ['Upravit scénář', 'Edit scenario'],
  intro: ['Rozvrhněte čas mezi činnosti studentů a určete, čím doloží učení.', 'Plan the time for student activities and decide what evidence they will produce.'],
  back: ['Zpět do lekce', 'Back to lesson'], topic: ['Téma', 'Topic'], goals: ['Cíle učení (každý na nový řádek)', 'Learning objectives (one per line)'],
  duration: ['Čas v minutách', 'Minutes available'], level: ['Samostatnost skupiny', 'Learner independence'], method: ['Výuková metoda', 'Teaching method'],
  beginner: ['S průběžnou oporou', 'With guided support'], intermediate: ['Samostatná práce', 'Independent work'], advanced: ['Pokročilá samostatná práce', 'Advanced independent work'],
  generate: ['Sestavit návrh', 'Build draft'], change: ['Přestavět návrh podle nastavení', 'Rebuild draft with these settings'],
  support: ['Opora pro studenty', 'Learner support'], step: ['Krok', 'Step'], name: ['Název kroku', 'Step title'],
  action: ['Pokyn pro studenty', 'Learner instructions'], evidence: ['Očekávaný výstup', 'Expected evidence'],
  approve: ['Schválit a uložit do lekce', 'Approve and save to lesson'], saved: ['Schváleno a uloženo v lekci.', 'Approved and saved to the lesson.'],
  review: ['Zkontrolujte pokyny a očekávané výstupy. Ve zveřejněné lekci se schválená verze hned zobrazí studentům.', 'Review the instructions and evidence. In a published lesson the approved version is immediately visible to students.'],
  reviseWarning: ['Změnili jste nastavení. Přestavěním vznikne nový návrh kroků.', 'Settings have changed. Rebuilding will replace the draft steps.'],
  invalid: ['Zkontrolujte téma, 1–12 cílů, vyplněné kroky a součet minut.', 'Check the topic, 1–12 objectives, all steps and the total minutes.'],
  conflict: ['Scénář mezitím změnil jiný uživatel. Zavřete editor a znovu načtěte lekci.', 'Someone else edited this scenario. Close the editor and reload the lesson.'],
  error: ['Uložení se nezdařilo. Zkontrolujte připojení a oprávnění a zkuste to znovu.', 'Could not save. Check the connection and permissions and try again.'],
  visible: ['Cíle učení', 'Learning objectives'], notes: ['Váš výstup', 'Your evidence'], save: ['Uložit výstup', 'Save evidence'],
  noteSaved: ['Výstup uložen.', 'Evidence saved.'], loadError: ['Výstupy se nepodařilo načíst.', 'Could not load your evidence.'],
  retry: ['Zkusit znovu', 'Try again'], loading: ['Načítání…', 'Loading…'], minutes: ['min', 'min'],
  studentDesc: ['Projděte činnosti a uložte výstup ke každému kroku.', 'Work through the activities and save evidence for each step.'],
  savedCount: ['Uložené výstupy', 'Saved responses'],
  workConflict: ['Uložený výstup se změnil v jiném okně. Zkopírujte si rozepsaný text a načtěte poslední verzi.', 'Your saved response changed in another window. Copy your draft and load the latest version.'],
  reload: ['Načíst poslední verzi', 'Load latest version']
};
export const methodText = key => labels[key][translationService.currentLanguage === 'en' ? 1 : 0];
