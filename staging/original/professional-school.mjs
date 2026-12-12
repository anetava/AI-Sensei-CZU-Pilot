// Fictional identities for the private cabinet and its emulator tests.
export const schoolId = 'horizont';

export const demoPeople = Object.freeze({
  mentor: {
    uid: 'preview-mentor', role: 'professor', email: 'mentor@ante.test',
    displayName: 'Lenka Březinová',
  },
  experienced: {
    uid: 'preview-zkuseny-ucitel', role: 'professor', email: 'pedagog@ante.test',
    displayName: 'Jakub Vavřín',
  },
  director: {
    uid: 'preview-reditelka', role: 'professor', email: 'reditelka@ante.test',
    displayName: 'Zora Jasanová',
  },
  instructor: {
    uid: 'preview-instruktor', role: 'student', email: 'instruktor@ante.test',
    displayName: 'Leo Šípek',
  },
  learner2: {
    uid: 'preview-student-2', role: 'student', email: 'klara@ante.test',
    displayName: 'Klára Jahodová',
  },
  learner3: {
    uid: 'preview-student-3', role: 'student', email: 'vit@ante.test',
    displayName: 'Vít Javor',
  },
});

export const schoolAccounts = Object.freeze({
  ...demoPeople,
  professor: {
    uid: 'preview-ucitel',
    role: 'professor',
    email: 'ucitel@ante.test',
    displayName: 'Ukázkový učitel',
  },
  student: {
    uid: 'preview-student',
    role: 'student',
    email: 'student@ante.test',
    displayName: 'Ukázkový student',
  },
});
export function schoolFixtures() {
  const school = `institutions/${schoolId}`;
  const classId = 'ukazkova-trida';
  const { mentor, experienced, director, instructor, learner2, learner3 } = demoPeople;
  const members = [
    ['preview-ucitel', 'teacher', 'Ukázkový učitel', [classId]],
    ['preview-student', 'student', 'Ukázkový student', [classId]],
    [mentor.uid, 'teacher', mentor.displayName, []],
    [experienced.uid, 'teacher', experienced.displayName, []],
    [director.uid, 'admin', director.displayName, []],
    [instructor.uid, 'instructor', instructor.displayName, []],
    [learner2.uid, 'student', learner2.displayName, [classId]],
    [learner3.uid, 'student', learner3.displayName, [classId]],
  ];
  const documents = {
    [school]: { name: 'Akademie Horizont' },
    [school+'/classes/'+classId]: {title:'Ukázková třída',teacherId:'preview-ucitel'},
    [`${school}/mentorAssignments/preview-ucitel`]: {
      teacherId: 'preview-ucitel', mentorId: mentor.uid, kind: 'induction',
      teacherName: 'Ukázkový učitel', mentorName: mentor.displayName, assignedAt:null,
    },
  };
  for (const [uid, role, displayName, classIds] of members) {
    documents[`${school}/members/${uid}`] = { role, displayName, classIds };
  }
  return documents;
}

// Both the private cabinet and authenticated emulator start from this same roster.
export function professionalSchoolDocuments(now) {
  const rooms = 'ukazkova-trida';
  const records = schoolFixtures();
  const classroomRoster = [];
  for (const user of Object.values(schoolAccounts)) {
    const member = records['institutions/' + schoolId + '/members/' + user.uid];
    const joins = member?.role === 'student' && member.classIds.includes(rooms);
    records['users/' + user.uid] = {
      ...user,name:user.displayName,institutionId:schoolId,
      memberOfGroups: joins ? [rooms] : [],createdAt:now
    };
    if (user.role === 'student') records['students/' + user.uid] = {...records['users/'+user.uid]};
    if (joins) classroomRoster.push(user.uid);
  }
  records['groups/' + rooms] = {
    title:'Ukázková třída',name:'Ukázková třída',ownerId:schoolAccounts.professor.uid,ownerName:schoolAccounts.professor.displayName,
    joinCode:'ANTE00',studentIds:classroomRoster,students:classroomRoster,createdAt:now,
  };
  records['institutions/'+schoolId+'/mentorAssignments/'+schoolAccounts.professor.uid].assignedAt = now;
  return records;
}
