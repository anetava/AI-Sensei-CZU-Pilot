export type AssessmentKind = 'quiz' | 'test';
type Answer = {question:string, answer:string};

export function validAttemptId(id: unknown): id is string {
    return typeof id === 'string' && /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i.test(id);
}

// Interpret the same three published shapes the original editor and lesson viewer accept.
export function scoreAssessment(lesson: Record<string, any>, kind: AssessmentKind, supplied: unknown) {
    let content = lesson[kind] || lesson[kind + 'Data'];
    const invalid = () => new Error('Zadání nebo odpovědi se změnily. Znovu otevřete lekci.');
    if (typeof content === 'string') {
        try { content = JSON.parse(content); } catch { throw invalid(); }
    }
    const questions = Array.isArray(content) ? content : content?.questions;
    if (!Array.isArray(questions) || !questions.length || !Array.isArray(supplied) || questions.length !== supplied.length) throw invalid();
    let correct = 0;
    const answers: Answer[] = questions.map((item, index) => {
        const choice = supplied[index];
        if (typeof item?.question_text !== 'string' || !Array.isArray(item.options) || !Number.isInteger(item.correct_option_index) ||
            typeof item.options[item.correct_option_index] !== 'string' || choice?.question !== item.question_text ||
            typeof choice.answer !== 'string' || !item.options.includes(choice.answer)) throw invalid();
        if (choice.answer === item.options[item.correct_option_index]) correct++;
        return {question:item.question_text, answer:choice.answer};
    });
    const title = typeof content.title === 'string' && content.title ? content.title : (kind === 'quiz' ? 'Kvíz' : 'Test');
    return {answers, correct, totalQuestions:questions.length, score:correct / questions.length, scoreUnit:'fraction', [kind+'Title']:title};
}

export function sameAnswers(first: unknown, second: Answer[]): boolean {
    return Array.isArray(first) && first.length === second.length && first.every((v,i) =>
        v?.question === second[i].question && v?.answer === second[i].answer);
}
