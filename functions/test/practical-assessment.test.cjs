const test = require('node:test');
const assert = require('node:assert/strict');
const { practicalAssessment } = require('../lib/practical-assessment');
test('photo grading requires explicit and consistent grade, decision and feedback', () => {
    for (const grade of ['A', 'B', 'C', 'D', 'F', 'N/A']) {
        const status = ['F', 'N/A'].includes(grade) ? 'fail' : 'pass';
        const raw = { grade, status, feedback: ' Popis spoje. ' };
        assert.deepEqual(practicalAssessment(raw), { grade, result: status, feedback: 'Popis spoje.' });
        for (const change of [
            { status: undefined },
            { status: 'maybe' },
            { grade: 'E' },
            { feedback: '  ' },
            { status: status === 'pass' ? 'fail' : 'pass' },
        ])
            assert.throws(() => practicalAssessment({ ...raw, ...change }));
    }
});
