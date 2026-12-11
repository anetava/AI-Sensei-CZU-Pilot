import {scorePercent} from './score-units.mjs';

function calendarDay(date) {
    return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000;
}

export function overviewMetrics(students, records, now = new Date()) {
    const roster = new Map(students.map(student => [student.id, []]));
    const allScores = [];
    const recent = new Set();
    const activity = Array(14).fill(0);
    let recentCount = 0, missingDates = 0, submissions = 0;
    for (const record of records) {
        if (!roster.has(record.studentId)) continue;
        submissions++;
        const value = scorePercent(record);
        if (value !== null) {
            roster.get(record.studentId).push(value);
            allScores.push(value);
        }
        const stamp = record.submittedAt;
        const date = stamp?.toDate?.() ?? (stamp instanceof Date ? stamp :
            (typeof stamp==='string' && stamp.trim() || typeof stamp==='number') ? new Date(stamp) : null);
        if (!date || !Number.isFinite(date.getTime()) || date > now) { missingDates++; continue; }
        const age = calendarDay(now) - calendarDay(date);
        if (age < 14) activity[13 - age]++;
        if (age < 7) { recent.add(record.studentId); recentCount++; }
    }
    const average = xs => xs.reduce((sum,n) => sum+n, 0) / xs.length;
    const grades = [0,0,0,0,0];
    for (const scores of roster.values()) {
        if (!scores.length) continue;
        const avg = average(scores);
        grades[avg >= 90 ? 0 : avg >= 80 ? 1 : avg >= 70 ? 2 : avg >= 60 ? 3 : 4]++;
    }
    return {
        students:roster.size, active:recent.size, engagement:roster.size ? Math.round(recent.size*100/roster.size) : null,
        average:allScores.length ? Math.round(average(allScores)*10)/10 : null,
        submissions, scored:allScores.length, missingDates, recent:recentCount, charts:{activity,grades}
    };
}
