export const projectPhases = ['design', 'run', 'outputs', 'assessment'];

export function evidenceState(row) {
    if (row.roundState === 'requested') return 'waitingStudent';
    if (row.roundState === 'submitted' || !row.review) return 'waitingTeacher';
    return 'reviewed';
}

export function evidenceCounts(rows) {
    const totals = {submitted:rows.length, waitingTeacher:0, waitingStudent:0, reviewed:0};
    for (const row of rows) totals[evidenceState(row)]++;
    return totals;
}

export function displayedDate(value, locale='cs') {
    if (!value) return '';
    const calendar = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
    const date = calendar ? new Date(value+'T12:00:00') : value?.toDate?.() || new Date(value);
    if (!Number.isFinite(date.getTime())) return '';
    return new Intl.DateTimeFormat(locale,{day:'numeric',month:'short',year:'numeric'}).format(date);
}

export function milestoneSuggestions(value) {
    if (!Array.isArray(value)) return [];
    return value.slice(0,8).filter(x=>x && typeof x.title==='string' && x.title.trim()).map(x=>({
        title:x.title.trim().slice(0,160),
        description:typeof x.description==='string' ? x.description.trim().slice(0,1800) : '',
        tasks:Array.isArray(x.tasks) ? x.tasks.filter(y=>typeof y==='string' && y.trim()).slice(0,12).map(y=>y.trim().slice(0,700)) : []
    }));
}

// Append new IDs. Already checked tasks keep their stable milestone/role/index positions.
export function appendMilestones(project, suggestions, roleId, makeId=()=>crypto.randomUUID()) {
    if (!project?.roles?.some(role=>role.id===roleId)) return project;
    const milestones=[...(project.milestones || [])], roleTasks={...project.role_tasks};
    for(const suggestion of milestoneSuggestions(suggestions)) {
        const id='milestone-'+makeId();
        milestones.push({id,title:suggestion.title,description:suggestion.description});
        roleTasks[id]={[roleId]:suggestion.tasks};
    }
    return {...project,milestones,role_tasks:roleTasks};
}
