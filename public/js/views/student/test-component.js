// Súbor: public/js/student/test-component.js

import { LitElement, html } from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import { showToast } from '../../utils/utils.js';
import * as firebaseInit from '../../firebase-init.js';
import { httpsCallable } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-functions.js";

// --- Sem presúvame logiku pre Firebase Function ---
let _submitTestResultsCallable = null;
function getSubmitTestResultsCallable() {
    if (!_submitTestResultsCallable) {
        if (!firebaseInit.functions) {
            console.error("CRITICAL: Firebase Functions object is still not available when trying to create submitTestResults callable!");
            throw new Error("Firebase Functions not initialized.");
        }
        _submitTestResultsCallable = httpsCallable(firebaseInit.functions, 'submitTestResults');
    }
    return _submitTestResultsCallable;
}
// --- Koniec presunutej logiky ---


export class StudentTest extends LitElement {

    // Definujeme vlastnosti (props & state)
    static get properties() {
        return {
            testData: { type: Object },
            lessonId: { type: String },
            revision: {type:String},
            userAnswers: { type: Object, state: true },
            submissionError: { state: true },
            isSubmitting: { type: Boolean, state: true },
            isSubmitted: { type: Boolean, state: true },
            score: { type: Number, state: true }
        };
    }

    // Inicializácia vlastností
    constructor() {
        super();
        this.testData = null;
        this.lessonId = null;
        this.userAnswers = {};
        this.isSubmitted = false;
        this.isSubmitting = false;
        this.score = 0;
    }

    // Vypnutie Shadow DOM, aby sme dedili Tailwind štýly
    willUpdate(changed) {
        if(changed.has('lessonId')||changed.has('revision')){
            this.userAnswers={};this.isSubmitted=false;this.isSubmitting=false;this.submissionError=null;this.score=0;this.remedialContent=null;
        }
    }

    createRenderRoot() {
        return this;
    }

    // Hlavná renderovacia metóda
    render() {
        let rawData = this.testData;
        // Safety: If backend sends JSON string, parse it
        if (typeof rawData === 'string') {
            try { rawData = JSON.parse(rawData); } catch(e) { console.error("Failed to parse test JSON", e); rawData = []; }
        }

        const questions = Array.isArray(rawData) ? rawData : (rawData?.questions || []);

        if (!questions || questions.length === 0) {
            return html`<p>Obsah testu není k dispozici nebo není ve správném formátu.</p>`;
        }

        if (this.isSubmitted) {
            return this._renderResults(questions);
        } else {
            return this._renderQuestions(questions);
        }
    }

    // Súkromná metóda na zobrazenie otázok (pôvodný `renderTest` - časť 1)
    _renderQuestions(questions) {
        // Safety for title access
        let title = 'Test';
        if (this.testData && typeof this.testData === 'object') {
            title = this.testData.title || 'Test';
        } else if (typeof this.testData === 'string') {
             try { const p = JSON.parse(this.testData); title = p.title || 'Test'; } catch(e) {}
        }

        return html`
            <h3 class="text-xl md:text-2xl font-bold mb-4">${title}</h3>
            <p class="text-slate-600 mb-6">Odpovězte na všechny otázky. Výsledky testu se započítají do vašeho hodnocení.</p>
            
            ${questions.map((q, index) => html`
                <div class="mb-6 p-4 border border-gray-200 rounded-lg bg-white shadow-sm">
                    <p class="font-semibold mb-3 text-lg">${index + 1}. ${q.question_text || 'Chybějící text otázky'}</p>
                    
                    ${(q.options || []).map((option, optionIndex) => html`
                        <label class="block p-3 border border-gray-300 rounded-md mb-2 cursor-pointer hover:bg-slate-50 transition-colors">
                            <input 
                                type="radio" 
                                name="t${index}" 
                                .value=${option} 
                                class="mr-3 transform scale-110 text-green-600"
                                ?disabled=${this.isSubmitting}
                                @change=${() => this._handleAnswerChange(index, option)}
                            >
                            ${option}
                        </label>
                    `)}
                </div>
            `)}
            
            ${this.submissionError ? html`<p role="alert" class="mb-3 text-red-700">${this.submissionError}</p>` : ''}
            <button 
                id="submit-test-btn" 
                ?disabled=${this.isSubmitting}
                @click=${this._handleSubmit}
                class="w-full bg-green-700 text-white font-bold py-3 px-4 rounded-lg text-lg hover:bg-green-800 transition-colors">
                Odevzdat test
            </button>
        `;
    }

    // Súkromná metóda na zobrazenie výsledkov (pôvodný `displayTestResults`)
    _renderResults(questions) {
        if(this.revision)return html`<section class="p-5 bg-white border border-slate-200" aria-label="Výsledek hodnocení">
            <h3 class="font-bold text-lg">Výsledek hodnocení</h3><p class="my-3 text-2xl"><strong>${this.score} / ${questions.length}</strong></p>
            <ol>${questions.map((q,i)=>html`<li class="py-2"><strong>${q.question_text}</strong><p>Vaše odpověď · ${this.userAnswers[i]}</p></li>`)}</ol></section>`;
        return html`
            <div class="text-center p-6 mb-6 rounded-xl bg-green-700 text-white shadow-lg">
                <h3 class="text-xl md:text-2xl font-bold">Váš konečný výsledek testu</h3>
                <p class="text-3xl md:text-4xl font-extrabold mt-2">${this.score} / ${questions.length}</p>
            </div>

            ${questions.map((q, index) => {
                const correctOptionIndex = q.correct_option_index;
                const correctOption = (typeof correctOptionIndex === 'number' && q.options && q.options[correctOptionIndex]) 
                                       ? q.options[correctOptionIndex] 
                                       : 'N/A (Chyba v datech)';
                const userAnswer = this.userAnswers[index];
                const isCorrect = userAnswer === correctOption;

                const userFeedbackText = isCorrect
                    ? html`<span class="text-green-600">✅ Správně!</span>`
                    : html`<span class="text-red-600">❌ Chyba. Správná odpověď: <strong>${correctOption}</strong></span>`;

                return html`
                    <div class="mb-6 p-4 border rounded-lg bg-white shadow-sm ${isCorrect ? 'border-green-500' : 'border-red-500'}">
                        <p class="font-semibold mb-3 text-lg">${index + 1}. ${q.question_text || 'Chybějící text otázky'}</p>
                        
                        ${(q.options || []).map((option, optionIndex) => {
                            let optionClass = 'block p-3 border border-gray-300 rounded-md mb-2 cursor-default opacity-70';
                            
                            if (optionIndex === correctOptionIndex) {
                                optionClass = 'block p-3 border border-green-500 rounded-md mb-2 bg-green-100 font-semibold';
                            } else if (option === userAnswer && !isCorrect) {
                                optionClass = 'block p-3 border border-red-500 rounded-md mb-2 bg-red-100 line-through';
                            }

                            return html`
                                <label class=${optionClass}>
                                    <input 
                                        type="radio" 
                                        name="t${index}" 
                                        .value=${option} 
                                        class="mr-3 transform scale-110 text-green-600"
                                        disabled
                                        .checked=${userAnswer === option}
                                    >
                                    ${option}
                                </label>
                            `
                        })}
                        <div class="mt-2 font-bold text-sm">${userFeedbackText}</div>
                    </div>
                `
            })}
        `;
    }

    // Handler pre zmenu odpovede
    _handleAnswerChange(questionIndex, selectedOption) {
        this.userAnswers = {
            ...this.userAnswers,
            [questionIndex]: selectedOption
        };
    }

    // Handler pre odovzdanie (pôvodná logika z `renderTest` listenera)
    async _handleSubmit() {
        if (this.isSubmitting || this.isSubmitted) return;
        let rawData = this.testData;
        if (typeof rawData === 'string') {
            try { rawData = JSON.parse(rawData); } catch(e) { rawData = {}; }
        }
        const questions = Array.isArray(rawData) ? rawData : (rawData?.questions || []);
        const totalQuestions = questions.length;
        const answeredQuestions = Object.keys(this.userAnswers).length;

        if (answeredQuestions < totalQuestions) {
            showToast("Prosím, odpovězte na všechny otázky!", true);
            return;
        }

        // 1. Vypočítame skóre (logika z `displayTestResults`)
        let newScore = 0;
        const answersForBackend = [];

        questions.forEach((q, index) => {
            const correctOptionIndex = q.correct_option_index;
            const correctOption = (q.options && typeof correctOptionIndex === 'number') ? q.options[correctOptionIndex] : null;
            const userAnswer = this.userAnswers[index];
            
            if (userAnswer === correctOption) {
                newScore++;
            }
            
            answersForBackend.push({ question: q.question_text, answer: userAnswer });
        });

        // 2. Odošleme na backend
        const lessonId = this.lessonId;
        const uid = firebaseInit.auth.currentUser?.uid;
        const context = JSON.stringify([uid,lessonId,this.revision||null]);
        if (this.attemptContext !== context) {
            this.attemptContext = context;
            this.attemptId = globalThis.crypto?.randomUUID?.();
        }
        this.submissionError = null;
        this.isSubmitting = true;
        try {
            const submitCallable = getSubmitTestResultsCallable();
            const response = await submitCallable({
                ...(this.attemptId ? {attemptId:this.attemptId} : {}),
                lessonId: this.lessonId,
                ...(this.revision?{assessmentRevision:this.revision}:{}),
                testTitle: this.testData.title || 'Test', 
                score: newScore / totalQuestions,
                totalQuestions: totalQuestions,
                answers: answersForBackend
            });
            if (!this.isConnected || this.lessonId !== lessonId || firebaseInit.auth.currentUser?.uid !== uid || this.attemptContext!==JSON.stringify([uid,lessonId,this.revision||null])) return;
            if(this.revision && !Number.isInteger(response.data?.correct))throw Error('Chybí potvrzený výsledek.');
            this.score = Number.isInteger(response.data?.correct) ? response.data.correct : newScore;
            this.isSubmitted = true;
            this.dispatchEvent(new CustomEvent('test-completed', {bubbles:true, composed:true}));
            showToast("Test úspěšně odevzdán a vyhodnocen!");
        } catch (error) {
            this.submissionError = "Nepodařilo se odevzdat test do databáze.";
            console.error("Error submitting test:", error);
        } finally {
            this.isSubmitting = false;
        }
    }
}

// Zaregistrujeme komponent
customElements.define('student-test', StudentTest);
