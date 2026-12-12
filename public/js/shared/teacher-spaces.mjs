// Each existing deep link belongs to one workspace. School-only roles are handled by the role router.
export const teacherSpaces = [
  {id:'dashboard', href:'#dashboard', icon:'today'},
  {id:'teaching', href:'#teaching', icon:'teaching', children:['wizard','project-editor','editor','timeline','live-classroom','practice','case-studio','university','decision-lab','architect','agent-studio']},
  {id:'learners', href:'#learners', icon:'learners', children:['students','student-profile','classes','class-detail','feedback','analytics','interactions']},
  {id:'resources', href:'#resources', icon:'resources', children:['library','media','examples']},
  {id:'adaptio', href:'#adaptio/today', icon:'adaptio', children:['growth-portfolio','pedagogical-practice','observer']},
];
export const teacherSpaceFor = route => teacherSpaces.find(space => space.id === route || space.children?.includes(route));
export const isTeacherNotice = route => ['notifications','growth-alerts'].includes(route);

export const iconPaths = {
  today:'M3 8h18v13H3z M7 3v4m10-4v4 M3 11h18 M7 15h3',
  teaching:'M3 5.5c3-1 6-1 9 1 3-2 6-2 9-1V19c-3-1-6-1-9 1-3-2-6-2-9-1z M12 7v13',
  learners:'M4 20v-1a5 5 0 0 1 10 0v1 M9 12a3.5 3.5 0 1 0 0-7 3.5 3.5 0 1 0 0 7 M16 6a3 3 0 0 1 0 6m1 3a5 5 0 0 1 4 5',
  resources:'M3 4h4v16H3z M10 4h3v16h-3z M16 6l3-1 3 14-3 1z',
  adaptio:'M4 19c0-7 4-13 15-15 0 9-5 15-13 15 M5 20l9-10',
  bell:'M5 17h14l-2-3V9a5 5 0 0 0-10 0v5z M10 20c1 1 3 1 4 0',
  settings:'M12 3l8 3v6c0 5-5 8-8 10-3-2-8-5-8-10V6z',
  paperclip:'m8 13 6-6a3 3 0 0 1 4 4l-8 8a5 5 0 0 1-7-7l9-9 M6.8 15.2l7.8-7.8',
  folder:'M3 6h6l2 2h10v12H3z', book:'M5 3h13v17H6a2 2 0 0 1-2-2V5a2 2 0 0 1 1-2 M5 16h13',
  plus:'M12 5v14 M5 12h14', message:'M3 5h18v12H9l-5 4v-4H3z M7 9h10m-10 4h6',
  check:'m4 12 5 5L20 6', menu:'M4 6h16M4 12h16M4 18h16', signout:'M11 4H4v16h7 M9 12h12m-5-5 5 5-5 5',
  chart:'M3 3v17h18 M7 15v-4m5 4V7m5 8v-6', portfolio:'M3 7h18v13H3z M8 7V4h8v3 M3 12c4 3 14 3 18 0',
  list:'M4 5h2v2H4z M9 6h11 M4 11h2v2H4z M9 12h11 M4 17h2v2H4z M9 18h11',
  document:'M5 3h9l5 5v13H5z M14 3v6h5 M8 13h8m-8 4h6',
  layers:'m3 8 9-5 9 5-9 5z M3 12l9 5 9-5 M3 16l9 5 9-5',
};
