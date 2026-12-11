import { LitElement, html, css, nothing } from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import { Localized } from '../../../utils/localization-mixin.js';
import { PracticeService } from '../../../services/practice-service.js';
import { auth } from '../../../firebase-init.js';
import { onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { TIMELINE_EVENT_TYPES } from '../../../shared-constants.js';
import { jsPDF } from 'https://cdn.jsdelivr.net/npm/jspdf@2.5.1/+esm';
import autoTable from 'https://cdn.jsdelivr.net/npm/jspdf-autotable@3.8.2/+esm';
import { addCzechFont } from '../../../utils/pdf-font-utils.js';
import { generatePortfolioFeedback } from '../../../gemini-api.js';

export class PortfolioView extends Localized(LitElement) {
    static properties = {
        portfolio: { type: Object },
        observations: { type: Array },
        analyses: { type: Array },
        loading: { type: Boolean },
        stats: { type: Object },
        isSaving: { type: Boolean },
        loadError: { state: true },
        saveError: { state: true },
        feedbackError: { state: true },
        studentId: { type: String },
        aiFeedback: { type: Object },
        isGeneratingFeedback: { type: Boolean }
    };

    constructor() {
        super();
        this.practiceService = new PracticeService();
        this.portfolio = null;
        this.observations = [];
        this.analyses = [];
        this.loading = true;
        this.isSaving = false;
        this.stats = {
            totalObservations: 0,
            teachingHours: 0
        };
        this.aiFeedback = null;
        this.isGeneratingFeedback = false;
        this._scope = null;
        this._edits = null;
    }

    createRenderRoot() { return this; }

    connectedCallback() {
        super.connectedCallback();
        this._unsubscribe = onAuthStateChanged(auth, () => this._openPortfolio());
    }

    disconnectedCallback() {
        this._unsubscribe?.();
        this._flushEdits(this._edits);
        this._edits = null;
        this._scope = null;
        super.disconnectedCallback();
    }

    willUpdate(changed) {
        if (changed.has('studentId') && this.isConnected && auth.currentUser) this._openPortfolio();
    }

    async _openPortfolio(retry = false) {
        const actor = auth.currentUser?.uid;
        const target = this.studentId || actor;
        if (!retry && this._scope && this._scope.actor === actor && this._scope.target === target) return;
        this._flushEdits(this._edits);
        const scope = { actor, target };
        this._scope = scope;
        this._edits = null;
        this.portfolio = null;
        this.observations = [];
        this.analyses = [];
        this.aiFeedback = null;
        this.isGeneratingFeedback = false;
        this.feedbackError = false;
        this.saveError = false;
        this.isSaving = false;
        this.loadError = false;
        this.loading = Boolean(actor);
        if (!actor) return;
        try {
            const { portfolio, observations, analyses } = await this.practiceService.openPortfolio(target);
            if (this._scope !== scope || auth.currentUser?.uid !== actor) return;
            this.portfolio = portfolio;
            this.observations = observations;
            this.analyses = analyses;
            this._edits = { actor, id: portfolio.id, pending: {}, running: false, timer: null };
            this._calculateStats();
        } catch (error) {
            if (this._scope === scope) this.loadError = true;
        } finally {
            if (this._scope === scope) this.loading = false;
        }
    }

    _calculateStats() {
        const totalObservations = this.observations.length;
        let totalMs = 0;

        this.observations.forEach(obs => {
            if (!obs.timeline || obs.timeline.length === 0) return;

            const endTime = obs.endTime || (obs.timeline[obs.timeline.length - 1].timestamp + 60000); // fallback 1 min

            for (let i = 0; i < obs.timeline.length; i++) {
                const event = obs.timeline[i];
                if (event.type === TIMELINE_EVENT_TYPES.TEACHER_ACTIVITY) {
                    const nextTime = (i < obs.timeline.length - 1) ? obs.timeline[i+1].timestamp : endTime;
                    totalMs += (nextTime - event.timestamp);
                }
            }
        });

        // Convert ms to hours (decimal)
        const teachingHours = (totalMs / (1000 * 60 * 60)).toFixed(1);

        this.stats = {
            totalObservations,
            teachingHours
        };
    }

    _handleSwotChange(type, value) {
        if (!this.portfolio) return;
        this.portfolio = { ...this.portfolio, swot: { ...this.portfolio.swot, [type]: value } };
        this._scheduleEdit('swot.' + type, value);
    }

    _handleReflectionChange(value) {
        if (!this.portfolio) return;
        this.portfolio = { ...this.portfolio, selfReflection: value };
        this._scheduleEdit('selfReflection', value);
    }

    _scheduleEdit(field, value) {
        const edits = this._edits;
        if (!edits || edits.actor !== auth.currentUser?.uid) return;
        edits.pending[field] = value;
        clearTimeout(edits.timer);
        this.isSaving = true;
        this.saveError = false;
        edits.timer = setTimeout(() => this._flushEdits(edits), 750);
    }

    async _flushEdits(edits) {
        if (!edits) return;
        clearTimeout(edits.timer);
        edits.timer = null;
        if (edits.running || edits.actor !== auth.currentUser?.uid || !Object.keys(edits.pending).length) return;
        const patch = edits.pending;
        edits.pending = {};
        edits.running = true;
        if (this._edits === edits) {
            this.isSaving = true;
            this.saveError = false;
        }
        try {
            await this.practiceService.updatePortfolio(edits.id, patch);
        } catch (error) {
            // Keep the most recent local value of each unsaved field for an explicit retry.
            edits.pending = { ...patch, ...edits.pending };
            if (this._edits === edits) this.saveError = true;
            return;
        } finally {
            edits.running = false;
            if (this._edits === edits) this.isSaving = Boolean(edits.timer);
        }
        if (!edits.timer && Object.keys(edits.pending).length) await this._flushEdits(edits);
    }

    // --- AI Supervisor Logic ---

    _extractWeaknesses() {
        if (!this.analyses || this.analyses.length === 0) return "Žádné mikrovýstupy k analýze.";
        const weaknesses = [];
        this.analyses.forEach(analysis => {
            if (analysis.criteria) {
                Object.entries(analysis.criteria).forEach(([key, data]) => {
                    if (data.value === 'no' || data.value === 'partial') {
                        // Use translation key or fallback
                        const label = this.t(`microteaching.criteria.${key}`, key);
                        weaknesses.push(`${label} (${data.value === 'no' ? 'Ne' : 'Částečně'})`);
                    }
                });
            }
        });
        return weaknesses.length > 0 ? weaknesses.join(", ") : "Nebyly zjištěny žádné specifické slabiny.";
    }

    _getRatioText() {
        if (!this.observations || this.observations.length === 0) return "Žádná data z náslechů.";
        let totalTeacher = 0;
        let totalStudent = 0;

        this.observations.forEach(obs => {
            if (obs.timeline) {
                const endTime = obs.endTime || (obs.timeline.length > 0 ? obs.timeline[obs.timeline.length-1].timestamp : obs.startTime);
                for (let i = 0; i < obs.timeline.length; i++) {
                    const event = obs.timeline[i];
                    const nextTime = (i < obs.timeline.length - 1) ? obs.timeline[i+1].timestamp : endTime;
                    const duration = nextTime - event.timestamp;
                    if (event.type === TIMELINE_EVENT_TYPES.TEACHER_ACTIVITY) totalTeacher += duration;
                    else if (event.type === TIMELINE_EVENT_TYPES.STUDENT_ACTIVITY) totalStudent += duration;
                }
            }
        });

        const total = totalTeacher + totalStudent;
        if (total === 0) return "Nedostatek dat pro výpočet poměru.";

        const teacherPct = Math.round((totalTeacher / total) * 100);
        const studentPct = Math.round((totalStudent / total) * 100);

        return `Učitel ${teacherPct}% vs Žáci ${studentPct}%`;
    }

    async _generateAiFeedback() {
        if (this.isGeneratingFeedback || !this.portfolio || this._scope?.actor !== auth.currentUser?.uid) return;
        const scope = this._scope;
        this.aiFeedback = null;
        this.feedbackError = false;
        this.isGeneratingFeedback = true;
        try {
            const data = {
                ratios: this._getRatioText(),
                weaknesses: this._extractWeaknesses(),
                swot: this.portfolio?.swot || {}
            };

            const result = await generatePortfolioFeedback(data);
            const feedback = result?.data;
            if (feedback?.error || typeof feedback?.criticalObservation !== 'string' || !feedback.criticalObservation.trim() ||
                typeof feedback?.actionableTip !== 'string' || !feedback.actionableTip.trim()) {
                throw new Error('Zpětná vazba nemá očekávaný formát.');
            }
            if (this._scope === scope && auth.currentUser?.uid === scope.actor) this.aiFeedback = feedback;
        } catch (error) {
            if (this._scope === scope) this.feedbackError = true;
        } finally {
            if (this._scope === scope) this.isGeneratingFeedback = false;
        }
    }

    // ---------------------------

    async _generatePDF() {
        if (!this.portfolio || this._scope?.actor !== auth.currentUser?.uid) return;
        // Fix for autoTable not being applied automatically in some ESM environments
        if (typeof autoTable === 'object' && autoTable.applyPlugin) {
            autoTable.applyPlugin(jsPDF);
        }

        const doc = new jsPDF();
        addCzechFont(doc);

        const margin = 20;
        let y = margin;

        // Header
        doc.setFontSize(22);
        doc.text(this.t('portfolio.export_title'), margin, y);
        y += 10;

        doc.setFontSize(12);
        doc.text(`${this.t('portfolio.generated_on')}: ${new Date().toLocaleDateString()}`, margin, y);
        y += 10;
        const owner = this.portfolio.studentId === auth.currentUser.uid
            ? auth.currentUser.displayName || auth.currentUser.email || auth.currentUser.uid : this.portfolio.studentId;
        doc.text(`Student: ${owner}`, margin, y);
        y += 20;

        // AI Feedback Section in PDF
        if (this.aiFeedback) {
             doc.setFillColor(240, 253, 244); // Light green background
             doc.rect(margin, y, 170, 45, 'F');

             doc.setFontSize(14);
             doc.setTextColor(22, 101, 52); // Green text
             doc.text(this.aiFeedback.simulated ? this.t('portfolio.feedback_example') : "Hodnocení AI mentora", margin + 5, y + 10);

             doc.setFontSize(11);
             doc.setTextColor(0, 0, 0);

             doc.setFont("Roboto", "bold");
             doc.text("Kritický postřeh:", margin + 5, y + 20);
             doc.setFont("Roboto", "normal");
             const obsText = doc.splitTextToSize(this.aiFeedback.criticalObservation, 160);
             doc.text(obsText, margin + 5, y + 25);

             // Calculate Y offset based on text lines
             const tipY = y + 25 + (obsText.length * 5);

             doc.setFont("Roboto", "bold");
             doc.text("Doporučení:", margin + 5, tipY);
             doc.setFont("Roboto", "normal");
             const tipText = doc.splitTextToSize(this.aiFeedback.actionableTip, 160);
             doc.text(tipText, margin + 5, tipY + 5);

             y += 55; // Move down past the box
             doc.setTextColor(0, 0, 0); // Reset color
        }

        // Section 1: Summary Table
        doc.setFontSize(16);
        doc.text("Přehled náslechů", margin, y);
        y += 10;

        const summaryData = this.observations.map(obs => [
            new Date(obs.startTime).toLocaleDateString(),
            new Date(obs.startTime).toLocaleTimeString(),
            obs.id.substring(0, 8) // Short ID as placeholder for class/school if missing
        ]);

        doc.autoTable({
            startY: y,
            head: [['Datum', 'Čas', 'ID / Třída']],
            body: summaryData,
            styles: { font: 'Roboto', fontStyle: 'normal' }
        });

        y = doc.lastAutoTable.finalY + 20;

        // Section 2: Stats Table
        doc.text("Statistika času (Učitel vs. Student)", margin, y);
        y += 10;

        const statsData = this.observations.map(obs => {
            // Recalculate % for each
            let teacherTime = 0;
            let studentTime = 0;
            let otherTime = 0;

            if (obs.timeline) {
                const endTime = obs.endTime || (obs.timeline.length > 0 ? obs.timeline[obs.timeline.length-1].timestamp : obs.startTime);
                 for (let i = 0; i < obs.timeline.length; i++) {
                    const event = obs.timeline[i];
                    const nextTime = (i < obs.timeline.length - 1) ? obs.timeline[i+1].timestamp : endTime;
                    const duration = nextTime - event.timestamp;

                    if (event.type === TIMELINE_EVENT_TYPES.TEACHER_ACTIVITY) teacherTime += duration;
                    else if (event.type === TIMELINE_EVENT_TYPES.STUDENT_ACTIVITY) studentTime += duration;
                    else otherTime += duration;
                }
            }
            const total = teacherTime + studentTime + otherTime || 1;
            const teacherPct = Math.round((teacherTime / total) * 100);
            const studentPct = Math.round((studentTime / total) * 100);

            return [
                new Date(obs.startTime).toLocaleDateString(),
                `${teacherPct}%`,
                `${studentPct}%`
            ];
        });

        doc.autoTable({
            startY: y,
            head: [['Datum', 'Čas učitele', 'Čas žáků']],
            body: statsData,
            styles: { font: 'Roboto', fontStyle: 'normal' }
        });

        y = doc.lastAutoTable.finalY + 20;

        // Section 3: Microteaching
        doc.text("Mikrovýstupy", margin, y);
        y += 10;

        const microteachingData = this.analyses.map(analysis => [
             // Goal formulation
             analysis.goalFormulation || "(Neuvedeno)",
             // Status/ID
             analysis.id.substring(0, 8)
        ]);

        doc.autoTable({
            startY: y,
            head: [['Formulace cíle', 'ID']],
            body: microteachingData,
            styles: { font: 'Roboto', fontStyle: 'normal' }
        });

        y = doc.lastAutoTable.finalY + 20;

        // Check page break
        if (y > 250) {
            doc.addPage();
            y = margin;
        }

        // Section 4: Reflection
        doc.text("Reflexe", margin, y);
        y += 10;

        // SWOT
        const swot = this.portfolio?.swot || {};
        const swotData = [
            ['Silné stránky', swot.strengths || ''],
            ['Slabé stránky', swot.weaknesses || ''],
            ['Příležitosti', swot.opportunities || ''],
            ['Hrozby', swot.threats || '']
        ];

        doc.autoTable({
            startY: y,
            body: swotData,
            theme: 'grid',
            styles: { font: 'Roboto', fontStyle: 'normal' },
            columnStyles: { 0: { fontStyle: 'bold', width: 50 } }
        });

        y = doc.lastAutoTable.finalY + 20;

        if (y > 250) {
            doc.addPage();
            y = margin;
        }

        doc.text("Celkové zhodnocení", margin, y);
        y += 10;

        const reflectionText = this.portfolio?.selfReflection || "";
        const splitText = doc.splitTextToSize(reflectionText, 170);
        doc.setFontSize(11);
        doc.text(splitText, margin, y);

        // Footer / Signature
        const pageHeight = doc.internal.pageSize.height;
        doc.line(margin, pageHeight - 30, margin + 60, pageHeight - 30);
        doc.text("Podpis studenta", margin, pageHeight - 20);

        doc.line(pageHeight - margin - 60, pageHeight - 30, pageHeight - margin, pageHeight - 30); // Right align roughly
        // Actually simplified right align:
        doc.line(130, pageHeight - 30, 190, pageHeight - 30);
        doc.text("Podpis garanta", 130, pageHeight - 20);

        doc.save('portfolio.pdf');
    }

    render() {
        if (this.loading) {
            return html`
                <div data-tour="portfolio-start" class="p-12 text-center text-slate-500">
                    ${this.t('common.loading', 'Načítám portfolio...')}
                </div>
            `;
        }

        if (!this.portfolio) {
            return html`<div class="p-6 text-slate-600" role="status">
                ${this.loadError ? this.t('portfolio.load_failed') : this.t('portfolio.sign_in_required')}
                ${this.loadError ? html`<button class="ml-3 text-indigo-700 underline" @click=${() => this._openPortfolio(true)}>
                    ${this.t('portfolio.retry_load')}</button>` : nothing}
            </div>`;
        }

        const swot = this.portfolio?.swot || {};

        return html`
            <div class="space-y-8 pb-24 max-w-6xl mx-auto p-6">
                <!-- Header -->
                <div class="flex justify-between items-start">
                    <div>
                        <h1 class="text-3xl font-extrabold text-slate-900 tracking-tight mb-2">📘 ${this.t('portfolio.title', 'Reflexe (Portfólio)')}</h1>
                        <p class="text-slate-500 max-w-2xl">
                            ${this.t('portfolio.subtitle', 'Finální agregace dat pro zápočet...')}
                        </p>
                    </div>
                    <button
                        @click="${this._generatePDF}"
                        class="bg-indigo-600 text-white px-6 py-3 rounded-lg hover:bg-indigo-700 transition-colors flex items-center gap-2 shadow-lg hover:shadow-xl transform hover:-translate-y-0.5 font-bold">
                        <span>📄</span> ${this.t('portfolio.export_btn', 'Stáhnout Portfólio (PDF)')}
                    </button>
                </div>

                <!-- AI Insight Section -->
                <div class="bg-slate-50 border border-slate-200 rounded-xl p-6">
                    <div class="flex justify-between items-center mb-4">
                        <h2 class="text-xl font-bold text-slate-800 flex items-center gap-2">
                            🤖 Hodnocení AI Mentora
                        </h2>
                        <button
                            @click="${this._generateAiFeedback}"
                            ?disabled="${this.isGeneratingFeedback}"
                            class="text-sm bg-white border border-slate-300 px-3 py-1.5 rounded-lg hover:bg-slate-50 transition-colors shadow-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed">
                            ${this.isGeneratingFeedback ? 'Analyzuji data...' : 'Vygenerovat zpětnou vazbu'}
                        </button>
                    </div>

                    ${this.feedbackError ? html`<p role="alert" class="py-2 text-red-700">${this.t('portfolio.feedback_failed')}</p>` : nothing}
                    ${this.aiFeedback?.simulated ? html`<p class="py-2 text-slate-600">${this.t('portfolio.feedback_example')}</p>` : nothing}
                    ${this.aiFeedback ? html`
                        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <!-- Critical Observation -->
                            <div class="bg-amber-50 border border-amber-200 rounded-lg p-4">
                                <div class="font-bold text-amber-800 mb-2 flex items-center gap-2">
                                    <span>🔍</span> Kritický postřeh
                                </div>
                                <p class="text-amber-900 text-sm leading-relaxed">
                                    ${this.aiFeedback.criticalObservation}
                                </p>
                            </div>

                            <!-- Actionable Tip -->
                            <div class="bg-green-50 border border-green-200 rounded-lg p-4">
                                <div class="font-bold text-green-800 mb-2 flex items-center gap-2">
                                    <span>💡</span> Doporučení pro příště
                                </div>
                                <p class="text-green-900 text-sm leading-relaxed">
                                    ${this.aiFeedback.actionableTip}
                                </p>
                            </div>
                        </div>
                    ` : html`
                        <div class="text-slate-500 text-sm italic text-center py-4">
                            Klikněte na tlačítko výše pro získání kvalitativního hodnocení vaší dosavadní praxe na základě dat.
                        </div>
                    `}
                </div>

                <!-- Dashboard Cards -->
                <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div class="bg-gradient-to-br from-indigo-500 to-purple-600 rounded-xl p-6 text-white shadow-md">
                        <div class="text-indigo-100 font-medium mb-1">${this.t('portfolio.dashboard.total_observations', 'Absolvované náslechy')}</div>
                        <div class="text-5xl font-bold">${this.stats.totalObservations}</div>
                        <div class="text-indigo-200 text-sm mt-2">${this.t('portfolio.dashboard.records_count', 'záznamů v systému')}</div>
                    </div>
                    <div class="bg-gradient-to-br from-emerald-500 to-teal-600 rounded-xl p-6 text-white shadow-md">
                        <div class="text-emerald-100 font-medium mb-1">${this.t('portfolio.dashboard.teaching_hours', 'Odučené hodiny')}</div>
                        <div class="text-5xl font-bold">${this.stats.teachingHours}</div>
                        <div class="text-emerald-200 text-sm mt-2">${this.t('portfolio.dashboard.teaching_hours_desc', 'hodin (čistého času výkladu)')}</div>
                    </div>
                </div>

                ${this.saveError ? html`<p role="alert" class="text-red-700">${this.t('portfolio.save_failed')}
                    <button class="ml-2 underline" @click=${() => this._flushEdits(this._edits)}>${this.t('portfolio.retry_save')}</button>
                </p>` : nothing}
                <!-- SWOT Analysis -->
                <div class="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                    <div class="p-6 border-b border-slate-100 flex justify-between items-center">
                        <h2 class="text-xl font-bold text-slate-800">${this.t('portfolio.swot.title', 'SWOT Analýza')}</h2>
                        ${this.isSaving ? html`<span class="text-xs text-slate-400 animate-pulse">${this.t('common.saving', 'Ukládám...')}</span>` : nothing}
                    </div>
                    <div class="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-100">
                        <!-- Strengths -->
                        <div class="p-6 bg-green-50/30">
                            <label class="block font-bold text-green-800 mb-2">💪 ${this.t('portfolio.swot.strengths', 'Silné stránky')}</label>
                            <textarea
                                .value="${swot.strengths || ''}"
                                @input="${e => this._handleSwotChange('strengths', e.target.value)}"
                                class="w-full h-32 rounded-lg border-green-200 bg-white focus:border-green-500 focus:ring-green-500"
                                placeholder="${this.t('portfolio.swot.strengths_ph', 'V čem jste dobří?')}"></textarea>
                        </div>
                        <!-- Weaknesses -->
                        <div class="p-6 bg-red-50/30">
                            <label class="block font-bold text-red-800 mb-2">🐢 ${this.t('portfolio.swot.weaknesses', 'Slabé stránky')}</label>
                            <textarea
                                .value="${swot.weaknesses || ''}"
                                @input="${e => this._handleSwotChange('weaknesses', e.target.value)}"
                                class="w-full h-32 rounded-lg border-red-200 bg-white focus:border-red-500 focus:ring-red-500"
                                placeholder="${this.t('portfolio.swot.weaknesses_ph', 'Kde máte rezervy?')}"></textarea>
                        </div>
                        <!-- Opportunities -->
                        <div class="p-6 bg-blue-50/30 border-t border-slate-100">
                            <label class="block font-bold text-blue-800 mb-2">🚀 ${this.t('portfolio.swot.opportunities', 'Příležitosti')}</label>
                            <textarea
                                .value="${swot.opportunities || ''}"
                                @input="${e => this._handleSwotChange('opportunities', e.target.value)}"
                                class="w-full h-32 rounded-lg border-blue-200 bg-white focus:border-blue-500 focus:ring-blue-500"
                                placeholder="${this.t('portfolio.swot.opportunities_ph', 'Co vám může pomoci růst?')}"></textarea>
                        </div>
                        <!-- Threats -->
                        <div class="p-6 bg-amber-50/30 border-t border-slate-100">
                            <label class="block font-bold text-amber-800 mb-2">⚠️ ${this.t('portfolio.swot.threats', 'Hrozby')}</label>
                            <textarea
                                .value="${swot.threats || ''}"
                                @input="${e => this._handleSwotChange('threats', e.target.value)}"
                                class="w-full h-32 rounded-lg border-amber-200 bg-white focus:border-amber-500 focus:ring-amber-500"
                                placeholder="${this.t('portfolio.swot.threats_ph', 'Co vás může ohrozit?')}"></textarea>
                        </div>
                    </div>
                </div>

                <!-- Global Reflection -->
                <div class="bg-white rounded-xl shadow-sm border border-slate-200">
                    <div class="p-6 border-b border-slate-100">
                        <h2 class="text-xl font-bold text-slate-800">${this.t('portfolio.reflection.title', 'Celkové zhodnocení praxe')}</h2>
                    </div>
                    <div class="p-6">
                        <textarea
                            .value="${this.portfolio?.selfReflection || ''}"
                            @input="${e => this._handleReflectionChange(e.target.value)}"
                            class="w-full h-64 rounded-lg border-slate-300 focus:border-indigo-500 focus:ring-indigo-500"
                            placeholder="${this.t('portfolio.reflection.placeholder', 'Popište celkový průběh...')}"></textarea>
                    </div>
                </div>
            </div>
        `;
    }
}
customElements.define('portfolio-view', PortfolioView);
