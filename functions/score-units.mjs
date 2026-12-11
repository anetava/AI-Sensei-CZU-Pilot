// Canonical storage from quiz-component and test-component is a ratio in [0,1].
// Legacy records with explicit units can also be interpreted without guessing.
export function scorePercent(record) {
    const score = record?.score;
    const valid = (n, max) => Number.isFinite(n) && n >= 0 && n <= max;
    if (Number.isFinite(record?.scorePercent)) return valid(record.scorePercent, 100) ? record.scorePercent : null;
    if (record?.scoreUnit === 'percent') return valid(score, 100) ? score : null;
    if (record?.scoreUnit === 'points') {
        return Number.isInteger(record.totalQuestions) && record.totalQuestions > 0 && valid(score, record.totalQuestions)
            ? 100 * score / record.totalQuestions : null;
    }
    if (record?.scoreUnit && record.scoreUnit !== 'fraction') return null;
    return valid(score, 1) ? 100 * score : null;
}
