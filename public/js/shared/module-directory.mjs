import {photoJourney, observationGuide} from './journeys/practice.mjs';
import {lessonWizardGuide, lessonEditorGuide, libraryGuide, plannerGuide} from './journeys/lessons.mjs';
import {classroomJourneys} from './journeys/classroom.mjs';
import {teacherCaseGuide} from './journeys/cases.mjs';
import {professionalJourneys} from './journeys/professional.mjs';
import {supportJourneys} from './journeys/support.mjs';

// The same labels and destinations drive the directory, sidebar and location trail.
export const moduleGroups = [
  {id:'teach', label:'workbench.teach', routes:['practice','editor','live-classroom','project-editor','case-studio','university','decision-lab']},
  {id:'prepare', label:'workbench.prepare', routes:['wizard','agent-studio','library','timeline','media']},
  {id:'class', label:'workbench.class', routes:['classes','students','interactions','analytics','feedback']},
  {id:'grow', label:'workbench.grow', routes:['adaptio','pedagogical-practice','growth-portfolio','growth-alerts','observer']},
];

export const moduleLabels = {
  examples:'cabinet.examples', notifications:'cabinet.notifications', teaching:'cabinet.teaching', learners:'cabinet.learners', resources:'cabinet.resources',
  dashboard:'cabinet.dashboard', practice:'nav.practice', editor:'nav.editor', 'live-classroom':'studio.live',
  'project-editor':'studio.projects', 'case-studio':'studio.cases', university:'studio.university',
  'decision-lab':'studio.lab', wizard:'nav.new_module', 'agent-studio':'studio.agents', library:'nav.library',
  timeline:'nav.timeline', media:'nav.media', classes:'nav.classes', students:'nav.students',
  interactions:'nav.interactions', analytics:'nav.analytics', feedback:'teacher_tools.feedback',
  adaptio:'teacher_tools.adaptio', 'pedagogical-practice':'teaching_practice.title',
  'growth-portfolio':'teacher_tools.own_portfolio', 'growth-alerts':'teacher_tools.own_alerts', observer:'nav.observer',
  'class-detail':'workbench.class_detail', 'student-profile':'workbench.student_profile',
  'admin-dashboard':'nav.admin','admin-users':'nav.students','admin-settings':'nav.settings',architect:'nav.architect',
};

export function visibleModule(route, hostname) {
  return route !== 'observer' || !['ante.academy','www.ante.academy'].includes(hostname);
}

export function moduleExamples(language) {
  const classroom = classroomJourneys(language);
  return {
    practice: photoJourney('teacher','compose').guide, editor:lessonEditorGuide(null), 'live-classroom':classroom.live,
    'project-editor':classroom.project, 'case-studio':teacherCaseGuide(), university:teacherCaseGuide({university:true}),
    'decision-lab':classroom.decision, wizard:lessonWizardGuide(null), 'agent-studio':classroom.agent,
    library:libraryGuide, timeline:plannerGuide, media:supportJourneys.media, classes:supportJourneys.classes,
    students:supportJourneys.students, interactions:supportJourneys.interactions, analytics:supportJourneys.analytics,
    feedback:professionalJourneys.feedback, adaptio:professionalJourneys.today, 'pedagogical-practice':observationGuide,
    'growth-portfolio':professionalJourneys.portfolio, 'growth-alerts':professionalJourneys.alerts, observer:professionalJourneys.observer,
  };
}
