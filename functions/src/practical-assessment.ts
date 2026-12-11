export function practicalAssessment(value: unknown) {
    if (!value || typeof value !== 'object') throw new Error('Missing photo assessment');
    const { grade, status, feedback } = value as Record<string, unknown>;
    if (
        typeof grade !== 'string' ||
        !['A', 'B', 'C', 'D', 'F', 'N/A'].includes(grade) ||
        status !== (['F', 'N/A'].includes(grade) ? 'fail' : 'pass') ||
        typeof feedback !== 'string' ||
        !feedback.trim() ||
        feedback.length > 2000
    ) {
        throw new Error('Invalid photo assessment');
    }
    return { grade, result: status, feedback: feedback.trim() };
}
