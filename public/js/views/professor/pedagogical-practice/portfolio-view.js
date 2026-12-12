import { LitElement, html, css, nothing } from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import { Localized } from '../../../utils/localization-mixin.js';
import { PracticeService } from '../../../services/practice-service.js';
import { portfolioGuide, practiceTime, observedDurations, practicePercent } from '../../../shared/journeys/practice.mjs';
import { auth } from '../../../firebase-init.js';
import { onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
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
        const totalTeacherTime = this.observations.reduce((total, record) => total + observedDurations(record).teacher, 0);
        this.stats = {
            totalObservations: this.observations.filter(item => item.status === 'finished' || practiceTime(item.endTime) !== null).length,
            teachingHours: (totalTeacherTime / 3_600_000).toFixed(1),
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
                        const label = this.t(`microteaching.criteria.${key}`, this.t('common.other'));
                        weaknesses.push(`${label} (${data.value === 'no' ? 'Ne' : 'Částečně'})`);
                    }
                });
            }
        });
        return weaknesses.length > 0 ? weaknesses.join(", ") : "Nebyly zjištěny žádné specifické slabiny.";
    }

    _getRatioText() {
        if (!this.observations || this.observations.length === 0) return "Žádná data z náslechů.";
        const sum = { teacher: 0, student: 0, other: 0 };
        for (const observation of this.observations) {
            const times = observedDurations(observation);
            for (const group of Object.keys(sum)) sum[group] += times[group];
        }
        if (!sum.teacher && !sum.student && !sum.other) return 'Nedostatek dat pro výpočet poměru.';
        return `Učitel ${practicePercent(sum, 'teacher')} %, žáci ${practicePercent(sum, 'student')} %, ostatní činnosti ${practicePercent(sum, 'other')} %.`;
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
        if (typeof autoTable === 'object' && autoTable.applyPlugin) autoTable.applyPlugin(jsPDF);
        const doc = new jsPDF();
        addCzechFont(doc);
        const margin = 20;
        const bottom = doc.internal.pageSize.getHeight() - margin;
        let y = margin;
        function heading(title, size = 15) {
            if (y + 22 > bottom) { doc.addPage(); y = margin; }
            doc.setFont('Roboto', 'normal');
            doc.setFontSize(size);
            doc.text(title, margin, y);
            y += 6;
        }
        function table(headers, rows) {
            if (!rows.length) return;
            doc.autoTable({
                startY: y, margin: { left: margin, right: margin, top: margin, bottom: margin },
                head: [headers], body: rows, theme: 'grid',
                styles: { font: 'Roboto', fontStyle: 'normal', cellPadding: 2, overflow: 'linebreak' },
                headStyles: { fontStyle: 'normal', fillColor: [74, 52, 105] },
            });
            y = doc.lastAutoTable.finalY + 10;
        }
        const shownDate = record => {
            const time = practiceTime(record.startTime) ?? practiceTime(record.createdAt);
            return time === null ? 'Datum neuvedeno' : new Date(time).toLocaleString('cs-CZ');
        };
        heading(this.t('portfolio.export_title'), 21);
        const user = auth.currentUser;
        const author = this.portfolio.studentId === user.uid && (user.displayName || user.email);
        table(['Portfolio', 'Údaj'], [
            [this.t('portfolio.generated_on'), new Date().toLocaleDateString('cs-CZ')],
            ...(author ? [['Autor portfolia', author]] : []),
        ]);
        if (this.observations.length) {
            heading('Náslechy ve výuce');
            table(['Náslech', 'Stav', 'Učitel', 'Žáci', 'Ostatní'], this.observations.map(record => {
                const times = observedDurations(record);
                const measured = times.teacher + times.student + times.other;
                const share = key => measured ? practicePercent(times, key) + ' %' : '—';
                return [shownDate(record), record.status === 'recording' ? 'Rozpracovaný' : 'Uložený', share('teacher'), share('student'), share('other')];
            }));
            const notes = [];
            for (const record of this.observations) {
                for (const [key, answer] of Object.entries(record.questions || {})) {
                    if (String(answer || '').trim()) notes.push([shownDate(record), this.t('observation.questions.' + key, this.t('common.other')), answer]);
                }
                for (const entry of record.timeline || []) {
                    if (entry?.note?.trim()) notes.push([shownDate(record), this.t('observation.btn.' + entry.type, this.t('common.other')), entry.note]);
                }
            }
            table(['Náslech', 'Otázka nebo činnost', 'Vlastní zápis'], notes);
        }
        if (this.analyses.length) {
            heading('Rozbory vlastních výstupů');
            const criteria = [];
            for (const record of this.analyses) {
                const goal = record.goalFormulation || 'Cíl dosud neuveden';
                const items = Object.entries(record.criteria || {}).filter(([, item]) => item?.value || item?.comment?.trim());
                if (!items.length) criteria.push([goal, '—', '—', '']);
                for (const [key, item] of items) {
                    const value = item.value ? this.t('microteaching.status.' + item.value, this.t('common.other')) : '—';
                    criteria.push([goal, this.t('microteaching.criteria.' + key, this.t('common.other')), value, item.comment || '']);
                }
            }
            table(['Cíl', 'Kritérium', 'Posouzení', 'Doklad nebo poznámka'], criteria);
        }
        heading('Vlastní reflexe praxe');
        const swot = this.portfolio.swot || {};
        table(['Sebehodnocení', 'Vlastní zápis'], [
            ['Silné stránky', swot.strengths], ['Slabé stránky', swot.weaknesses],
            ['Příležitosti', swot.opportunities], ['Hrozby', swot.threats],
            ['Celkové zhodnocení', this.portfolio.selfReflection],
        ].map(([label, value]) => [label, String(value || '').trim() || 'Nevyplněno']));
        if (this.aiFeedback) {
            heading(this.aiFeedback.simulated ? this.t('portfolio.feedback_example') : 'Hodnocení AI mentora');
            table(['Oblast', 'Zpětná vazba'], [
                ['Kritický postřeh', this.aiFeedback.criticalObservation],
                ['Doporučení', this.aiFeedback.actionableTip],
            ].filter(([, text]) => text));
        }
        if (y + 25 > bottom) { doc.addPage(); y = margin; }
        y += 12;
        doc.setFontSize(10);
        doc.line(margin, y, margin + 60, y);
        doc.text('Podpis studenta', margin, y + 6);
        doc.line(130, y, 190, y);
        doc.text('Podpis garanta', 130, y + 6);
        doc.save('portfolio.pdf');
    }

    _openPart(tab, record = null) {
        this.dispatchEvent(new CustomEvent('practice-open', { bubbles: true, detail: { tab, record } }));
    }

    _recordList(tab, rows) {
        const observation = tab === 'observations';
        return html`<section class="min-w-0">
            <h3 class="font-bold text-slate-800">${observation ? 'Náslechy' : 'Vlastní výstupy'} (${rows.length})</h3>
            ${rows.length ? html`<ul class="mt-2 space-y-1">
                ${rows.map((row, index) => {
                    const stamp = practiceTime(row.startTime) ?? practiceTime(row.createdAt);
                    const date = stamp !== null ? new Date(stamp).toLocaleString('cs-CZ', { dateStyle: 'medium', timeStyle: 'short' }) : '';
                    const detail = observation ? row.status === 'recording' ? 'Rozpracovaný náslech' : 'Záznam náslechu'
                        : row.goalFormulation || 'Rozpracovaný výstup';
                    return html`<li><button type="button" class="rounded-lg text-left text-indigo-800 underline py-2"
                        @click=${() => this._openPart(tab, row)}>${detail}${date ? ' · ' + date : ' · ' + (rows.length - index)}</button></li>`;
                })}
            </ul>` : html`<p class="mt-1 text-slate-600">${observation ? 'Zatím žádný náslech.' : 'Zatím žádný rozbor výstupu.'}</p>`}
            <button type="button" @click=${() => this._openPart(tab)} class="text-indigo-800 font-semibold pt-2">
                ${observation ? 'Založit nový náslech' : 'Založit nový rozbor'}</button>
        </section>`;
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
        const hasRecords = this.observations.length || this.analyses.length;
        const step = !hasRecords ? 'collect' : !String(this.portfolio.selfReflection || '').trim() ? 'reflect' : 'export';

        return html`
            <div class="space-y-5 pb-8 w-full">
                <ante-module-guide .guide=${portfolioGuide} .step=${step} audience=${this.studentId ? 'student' : 'teacher'}></ante-module-guide>
                <!-- Header -->
                <div class="flex flex-wrap gap-3 justify-between items-start">
                    <div>
                        <h1 class="text-3xl font-extrabold text-slate-900 tracking-tight mb-2">${this.t('portfolio.title', 'Reflexe (Portfólio)')}</h1>
                        <p class="text-slate-500 max-w-2xl">
                            ${this.t('portfolio.subtitle', 'Finální agregace dat pro zápočet...')}
                        </p>
                    </div>
                    <button
                        @click="${this._generatePDF}"
                        class="bg-indigo-600 text-white px-6 py-3 rounded-lg hover:bg-indigo-700 transition-colors flex items-center gap-2 shadow-lg hover:shadow-xl transform hover:-translate-y-0.5 font-bold">
                        ${this.t('portfolio.export_btn', 'Stáhnout Portfólio (PDF)')}
                    </button>
                </div>

                <section class="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
                    <h2 class="text-xl font-bold text-slate-800">Moje záznamy z praxe</h2>
                    <div class="grid gap-4 md:grid-cols-2">
                        ${this._recordList('observations', this.observations)}
                        ${this._recordList('microteaching', this.analyses)}
                    </div>
                </section>

                <!-- AI Insight Section -->
                <div class="bg-slate-50 border border-slate-200 rounded-xl p-6">
                    <div class="flex justify-between items-center mb-4">
                        <h2 class="text-xl font-bold text-slate-800 flex items-center gap-2">
                            Hodnocení AI Mentora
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
                                    Kritický postřeh
                                </div>
                                <p class="text-amber-900 text-sm leading-relaxed">
                                    ${this.aiFeedback.criticalObservation}
                                </p>
                            </div>

                            <!-- Actionable Tip -->
                            <div class="bg-green-50 border border-green-200 rounded-lg p-4">
                                <div class="font-bold text-green-800 mb-2 flex items-center gap-2">
                                    Doporučení pro příště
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
                            <label for="portfolio-strengths" class="block font-bold text-green-800 mb-2">${this.t('portfolio.swot.strengths', 'Silné stránky')}</label>
                            <textarea id="portfolio-strengths"
                                .value="${swot.strengths || ''}"
                                @input="${e => this._handleSwotChange('strengths', e.target.value)}"
                                class="w-full h-32 rounded-lg border-green-200 bg-white focus:border-green-500 focus:ring-green-500"
                                placeholder="${this.t('portfolio.swot.strengths_ph', 'V čem jste dobří?')}"></textarea>
                        </div>
                        <!-- Weaknesses -->
                        <div class="p-6 bg-red-50/30">
                            <label for="portfolio-weaknesses" class="block font-bold text-red-800 mb-2">${this.t('portfolio.swot.weaknesses', 'Slabé stránky')}</label>
                            <textarea id="portfolio-weaknesses"
                                .value="${swot.weaknesses || ''}"
                                @input="${e => this._handleSwotChange('weaknesses', e.target.value)}"
                                class="w-full h-32 rounded-lg border-red-200 bg-white focus:border-red-500 focus:ring-red-500"
                                placeholder="${this.t('portfolio.swot.weaknesses_ph', 'Kde máte rezervy?')}"></textarea>
                        </div>
                        <!-- Opportunities -->
                        <div class="p-6 bg-blue-50/30 border-t border-slate-100">
                            <label for="portfolio-opportunities" class="block font-bold text-blue-800 mb-2">${this.t('portfolio.swot.opportunities', 'Příležitosti')}</label>
                            <textarea id="portfolio-opportunities"
                                .value="${swot.opportunities || ''}"
                                @input="${e => this._handleSwotChange('opportunities', e.target.value)}"
                                class="w-full h-32 rounded-lg border-blue-200 bg-white focus:border-blue-500 focus:ring-blue-500"
                                placeholder="${this.t('portfolio.swot.opportunities_ph', 'Co vám může pomoci růst?')}"></textarea>
                        </div>
                        <!-- Threats -->
                        <div class="p-6 bg-amber-50/30 border-t border-slate-100">
                            <label for="portfolio-threats" class="block font-bold text-amber-800 mb-2">${this.t('portfolio.swot.threats', 'Hrozby')}</label>
                            <textarea id="portfolio-threats"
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
                        <textarea aria-label="${this.t('portfolio.reflection.title')}"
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
