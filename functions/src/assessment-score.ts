export type AssessmentKind = 'quiz' | 'test';
type Answer = {question:string, answer:string};

export function validAttemptId(id: unknown): id is string {
    return typeof id === 'string' && /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i.test(id);
}

// Interpret the published assessment shapes accepted by the original editor and lesson viewer.
export function scoreAssessment(lesson: Record<string, any>, kind: AssessmentKind, supplied: unknown, key?: {revision?:unknown,indices?:unknown}) {
    let content = lesson[kind] ?? lesson[kind + 'Data'];
    const invalid = () => new Error('Zadání nebo odpovědi se změnily. Znovu otevřete lekci.');
    if (typeof content === 'string') {
        try { content = JSON.parse(content); } catch { throw invalid(); }
    }
    if (kind === 'test' && Array.isArray(content?.test)) content = content.test;
    let questions = Array.isArray(content) ? content : content?.questions;
    if (kind === 'test' && !questions?.length && Array.isArray(lesson.content?.questions)) {
        questions = lesson.content.questions;
    }
    if (!Array.isArray(questions) || !questions.length || !Array.isArray(supplied) || questions.length !== supplied.length) throw invalid();
    const revision=lesson[kind+'KeyRevision'];
    const indices=key?.indices;
    if(revision && (key?.revision!==revision || !Array.isArray(indices) || indices.length!==questions.length))throw invalid();
    let correct = 0;
    const answers: Answer[] = questions.map((item, index) => {
        const choice = supplied[index];
        const answerIndex=revision && Array.isArray(indices)?indices[index]:(item?.correct_option_index??item?.correct);
        if (typeof item?.question_text !== 'string' || !Array.isArray(item.options) || !Number.isInteger(answerIndex) ||
            typeof item.options[answerIndex] !== 'string' || choice?.question !== item.question_text ||
            typeof choice.answer !== 'string' || !item.options.includes(choice.answer)) throw invalid();
        if (choice.answer === item.options[answerIndex]) correct++;
        return {question:item.question_text, answer:choice.answer};
    });
    const title = typeof content?.title === 'string' && content.title ? content.title : (kind === 'quiz' ? 'Kvíz' : 'Test');
    return {answers, correct, totalQuestions:questions.length, score:correct / questions.length, scoreUnit:'fraction', [kind+'Title']:title};
}

export function sameAnswers(first: unknown, second: Answer[]): boolean {
    return Array.isArray(first) && first.length === second.length && first.every((v,i) =>
        v?.question === second[i].question && v?.answer === second[i].answer);
}
