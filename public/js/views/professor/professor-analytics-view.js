import '../../components/module-guide.js';
import {supportJourneys} from '../../shared/journeys/support.mjs';
import { LitElement, html, nothing } from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import { ProfessorDataService } from '../../services/professor-data-service.js';
import { Localized } from '../../utils/localization-mixin.js';
import { httpsCallable } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-functions.js";
import { collection, query, where, getDocs, doc, onSnapshot } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { functions, db, auth } from '../../firebase-init.js';
import { getCollectionPath } from '../../utils/utils.js';
import Chart from 'https://cdn.jsdelivr.net/npm/chart.js/auto/+esm';

export class ProfessorAnalyticsView extends Localized(LitElement) {
    static properties = {
        _analyticsData: { state: true, type: Object },
        _isLoading: { state: true, type: Boolean },
        _error: { state: true, type: String },

        // Research Engine State
        _classes: { state: true, type: Array },
        _selectedClassId: { state: true, type: String },
        _classReport: { state: true, type: Object },
        _reportError: { state: true },
        _actionMessage: { state:true },
        _generatingReport: { state: true, type: Boolean },
        _exporting: { state: true, type: Boolean }
    };

    constructor() {
        super();
        this._analyticsData = null;
        this._isLoading = true;
        this._error = null;
        this._dataService = new ProfessorDataService();
        this._activityChart = null;
        this._gradesChart = null;
        this._knowledgeChart = null;

        this._classes = [];
        this._selectedClassId = '';
        this._classReport = null;
        this._generatingReport = false;
        this._exporting = false;
        this._reportUnsubscribe = null;
    }

    createRenderRoot() { return this; }

    async connectedCallback() {
        super.connectedCallback();
        await this._fetchData();
        if(this.isConnected) await this._fetchClasses();
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        if (this._reportUnsubscribe) this._reportUnsubscribe();
        this._activityChart?.destroy(); this._gradesChart?.destroy(); this._knowledgeChart?.destroy();
    }

    async _fetchData() {
        this._isLoading = true;
        this._error = null;
        try {
            this._analyticsData = await this._dataService.getAdvancedAnalytics();
        } catch (e) {
            console.error("Error loading analytics:", e);
            this._error = this.t('research.load_failed');
        } finally {
            this._isLoading = false;
        }
    }

    async _fetchClasses() {
        const user = auth.currentUser;
        if (!user) return;

        try {
            const groupsPath = getCollectionPath('groups');
            const q = query(collection(db, groupsPath), where("ownerId", "==", user.uid));
            const snap = await getDocs(q);
            if (!this.isConnected || auth.currentUser?.uid !== user.uid) return;
            this._classes = snap.docs.map(d => ({ ...d.data(), id: d.id }));

            // Auto-select first class if available
            if (this._classes.length > 0 && !this._selectedClassId) {
                this._selectClass(this._classes[0].id);
            }
        } catch (e) {
            console.error("Error fetching classes:", e);
        }
    }

    _selectClass(classId) {
        this._selectedClassId = classId;
        this._reportError = false;
        this._actionMessage = '';
        this._classReport = null;

        if (this._reportUnsubscribe) {
            this._reportUnsubscribe();
            this._reportUnsubscribe = null;
        }

        if (classId) {
            const reportRef = doc(db, 'groups', classId, 'analytics', 'latest_report');
            this._reportUnsubscribe = onSnapshot(reportRef, (docSnap) => {
                if (this._selectedClassId !== classId) return;
                if (docSnap.exists() && docSnap.get('version') === 2) {
                    this._classReport = docSnap.data();
                    this.requestUpdate();
                } else {
                    this._classReport = null;
                }
            }, () => {
                if(this._selectedClassId === classId) { this._classReport=null; this._reportError=true; }
            });
        }
    }

    updated(changedProperties) {
        if (!this._isLoading && this._analyticsData) {
            this._renderCharts();
        }
        if (this._classReport) {
            this._renderClassCharts();
        }
    }

    _renderCharts() {
        if (!this._analyticsData || !this._analyticsData.charts) return;

        // 1. Activity Heatmap (Global)
        const ctxActivity = this.querySelector('#activityChart')?.getContext('2d');
        if (ctxActivity) {
            if (this._activityChart) this._activityChart.destroy();
            const activityLabels = [];
            for (let i = 13; i >= 0; i--) {
                const d = new Date();
                d.setDate(d.getDate() - i);
                activityLabels.push(d.toLocaleDateString(this._currentLang, { day: 'numeric', month: 'numeric' }));
            }
            this._activityChart = new Chart(ctxActivity, {
                type: 'bar',
                data: {
                    labels: activityLabels,
                    datasets: [{
                        label: this.t('research.submission_events'),
                        data: this._analyticsData.charts.activity,
                        backgroundColor: '#6366f1',
                        borderRadius: 4,
                        hoverBackgroundColor: '#4f46e5'
                    }]
                },
                options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { grid: { display: false } } } }
            });
        }

        // 2. Grade Distribution (Global)
        const ctxGrades = this.querySelector('#gradesChart')?.getContext('2d');
        if (ctxGrades) {
            if (this._gradesChart) this._gradesChart.destroy();
            this._gradesChart = new Chart(ctxGrades, {
                type: 'bar',
                data: {
                    labels: ['90–100%', '80–<90%', '70–<80%', '60–<70%', '<60%'],
                    datasets: [{
                        label: this.t('research.student_count'),
                        data: this._analyticsData.charts.grades,
                        backgroundColor: ['#22c55e', '#84cc16', '#eab308', '#f97316', '#ef4444'],
                        borderRadius: 4
                    }]
                },
                options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { grid: { display: false } } } }
            });
        }
    }

    _renderClassCharts() {
        if (!this._classReport || !this._classReport.metrics?.cognitive?.knowledgeHeatmap) return;

        // 3. Knowledge Heatmap (Class Specific)
        const ctxKnowledge = this.querySelector('#knowledgeChart')?.getContext('2d');
        if (ctxKnowledge) {
            if (this._knowledgeChart) this._knowledgeChart.destroy();

            const data = this._classReport.metrics.cognitive.knowledgeHeatmap; // [{topic, failureRate}]
            const labels = data.map(d => d.topic.length > 15 ? d.topic.substring(0, 15) + '...' : d.topic);
            const values = data.map(d => d.failureRate);

            this._knowledgeChart = new Chart(ctxKnowledge, {
                type: 'bar',
                data: {
                    labels: labels,
                    datasets: [{
                        label: this.t('research.failure_rate'),
                        data: values,
                        backgroundColor: values.map(v => v > 50 ? '#ef4444' : '#eab308'),
                        borderRadius: 4
                    }]
                },
                options: {
                    indexAxis: 'y',
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: { legend: { display: false } },
                    scales: { x: { beginAtZero: true, max: 100 } }
                }
            });
        }
    }

    async _handleGenerateReport() {
        if (!this._selectedClassId) return;
        this._generatingReport = true;
        this._actionMessage = '';
        const id=this._selectedClassId;
        try {
            const func = httpsCallable(functions, 'generateClassReport');
            await func({ classId:id });
            if (this._selectedClassId !== id) return;
            this._selectClass(id);
            this._actionMessage=this.t('research.report_ready');
            // Snapshot listener will update UI
        } catch (e) {
            console.error("Report gen failed:", e);
            if(id===this._selectedClassId)this._actionMessage=this.t('research.report_failed');
        } finally {
            this._generatingReport = false;
        }
    }

    async _handleExport(format) {
        if (!this._selectedClassId) return;
        this._exporting = true;
        this._actionMessage = '';
        const id=this._selectedClassId;
        try {
            const func = httpsCallable(functions, 'exportAnonymizedData');
            const result = await func({classId:id,format});
            if (id !== this._selectedClassId) return;
            const data = result.data;
            if (typeof data?.content !== 'string') throw new Error('Invalid class export');
            const url = URL.createObjectURL(new Blob([data.content],{type:format==='csv'?'text/csv;charset=utf-8':'application/json'}));
            const a = document.createElement('a');
            a.href=url; a.download='ante-class-summary.'+format;
            document.body.appendChild(a); a.click(); a.remove();
            setTimeout(()=>URL.revokeObjectURL(url),1000);
            this._actionMessage=this.t('research.export_ready');
        } catch (e) {
            if (id===this._selectedClassId) this._actionMessage=e.code === 'functions/failed-precondition' ? this.t('research.export_threshold') : this.t('research.export_failed');
        } finally {
            this._exporting = false;
        }
    }

    _renderMetricCard(title, value, detail) {
        return html`<div class="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
            <h3 class="text-sm font-bold text-slate-600">${title}</h3>
            <div class="text-3xl font-extrabold text-slate-900 mt-2">${value}</div>
            ${detail ? html`<p class="text-xs text-slate-600 mt-2">${detail}</p>` : nothing}
        </div>`;
    }

    render() {
        if (this._isLoading) {
            return html`<div class="flex justify-center items-center h-full"><div class="spinner w-10 h-10 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin"></div></div>`;
        }

        if (this._error) return html`<div class="text-center p-10 text-red-500">${this._error}</div>`;

        const metrics = this._analyticsData;
        const percent = n => n === null ? this.t('research.no_measurement') : new Intl.NumberFormat(this._currentLang,{maximumFractionDigits:1,style:'percent'}).format(n/100);

        return html`
            <div class="h-full flex flex-col bg-slate-50 overflow-hidden">
                <header class="bg-white p-6 md:px-8 md:py-6 border-b border-slate-200 flex-shrink-0">
                    <div class="max-w-7xl mx-auto w-full flex justify-between items-end">
                        <div>
                            <h1 class="text-2xl md:text-3xl font-extrabold text-slate-900 tracking-tight">${this.t('research.overview')}</h1>
                            <p class="text-slate-500 mt-1 font-medium text-sm">${this.t('research.overview_desc')}</p>
                        </div>
                        <button aria-label="${this.t('common.reload')}" @click="${() => this._fetchData()}" class="p-2 text-slate-400 hover:text-indigo-600 bg-slate-50 rounded-lg">🔄</button>
                    </div>
                </header>

                <div class="flex-grow overflow-y-auto p-6 md:p-8">
                    <div class="max-w-7xl mx-auto space-y-10">

                        <ante-module-guide .guide=${supportJourneys.analytics}
                            .step=${this._classReport ? 'review' : this._selectedClassId ? 'generate' : 'select'} audience="teacher"></ante-module-guide>
                        <!-- GLOBAL METRICS -->
                        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                            ${this._renderMetricCard(this.t('research.roster'),metrics.students)}
                            ${this._renderMetricCard(this.t('research.weekly_active'),percent(metrics.engagement),this.t('research.share_of_roster',{count:metrics.active,total:metrics.students}))}
                            ${this._renderMetricCard(this.t('research.observed_score'),percent(metrics.average),this.t('research.valid_scores',{count:metrics.scored,total:metrics.submissions}))}
                            ${this._renderMetricCard(this.t('research.weekly_attempts'),metrics.recent,metrics.missingDates?this.t('research.date_exclusions',{count:metrics.missingDates}):'')}
                        </div>

                        <!-- GLOBAL CHARTS -->
                        <div class="grid grid-cols-1 lg:grid-cols-3 gap-6 h-80">
                            <div class="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 lg:col-span-2 flex flex-col">
                                <h3 class="text-lg font-bold text-slate-800 mb-4">${this.t('research.global_activity')}</h3>
                                <div class="flex-grow relative w-full h-full min-h-0"><canvas id="activityChart"></canvas></div>
                            </div>
                            <div class="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 flex flex-col">
                                <h3 class="text-lg font-bold text-slate-800 mb-4">${this.t('research.percent_bands')}</h3>
                                ${metrics.scored ? html`<div class="flex-grow relative w-full h-full min-h-0"><canvas id="gradesChart"></canvas></div>` : html`<p class="text-slate-600">${this.t('research.no_measurement')}</p>`}
                            </div>
                        </div>

                        <!-- RESEARCH ENGINE SECTION -->
                        <div class="bg-slate-900 rounded-3xl p-8 text-white shadow-xl relative overflow-hidden">
                            <div class="absolute top-0 right-0 w-64 h-64 bg-indigo-600 rounded-full blur-3xl -mr-16 -mt-16 opacity-20 pointer-events-none"></div>

                            <div class="relative z-10 flex flex-col md:flex-row justify-between items-start md:items-center gap-6 mb-8 border-b border-slate-700 pb-8">
                                <div>
                                    <h2 class="text-2xl font-bold flex items-center gap-3">
                                        <span class="text-3xl">🔬</span> ${this.t('research.engine_title')}
                                    </h2>
                                    <p class="text-slate-400 mt-2">${this.t('research.engine_desc')}</p>
                                </div>
                                <div class="flex items-center gap-3 bg-slate-800 p-2 rounded-xl">
                                    <span class="text-sm font-bold text-slate-400 px-2">${this.t('research.select_class_label')}</span>
                                    <select
                                        class="bg-slate-700 text-white border-none rounded-lg py-2 px-4 focus:ring-2 focus:ring-indigo-500 outline-none font-bold"
                                        @change="${(e) => this._selectClass(e.target.value)}">
                                        <option value="" disabled ?selected="${!this._selectedClassId}">${this.t('research.select_class_placeholder')}</option>
                                        ${this._classes.map(c => html`
                                            <option value="${c.id}" ?selected="${this._selectedClassId === c.id}">${c.name}</option>
                                        `)}
                                    </select>
                                </div>
                            </div>

                            ${this._selectedClassId ? html`
                                <div class="grid grid-cols-1 lg:grid-cols-3 gap-8">
                                    <!-- Controls -->
                                    <div class="space-y-4">
                                        <div class="bg-slate-800/50 p-6 rounded-2xl border border-slate-700">
                                            <h3 class="font-bold text-lg mb-4">${this.t('research.actions')}</h3>
                                            <button @click="${this._handleGenerateReport}" ?disabled="${this._generatingReport}"
                                                class="w-full py-3 bg-indigo-600 hover:bg-indigo-500 rounded-xl font-bold transition-all mb-3 flex justify-center items-center gap-2">
                                                ${this._generatingReport ? html`<div class="spinner w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>` : '📊'}
                                                ${this.t('research.generate_report')}
                                            </button>
                                            <div class="grid grid-cols-2 gap-3">
                                                <button @click="${() => this._handleExport('json')}" ?disabled="${this._exporting}"
                                                    class="py-3 bg-slate-700 hover:bg-slate-600 rounded-xl font-bold transition-all flex justify-center items-center gap-2">
                                                    ${this.t('research.export_json')}
                                                </button>
                                                <button @click="${() => this._handleExport('csv')}" ?disabled="${this._exporting}"
                                                    class="py-3 bg-slate-700 hover:bg-slate-600 rounded-xl font-bold transition-all flex justify-center items-center gap-2">
                                                    ${this.t('research.export_csv')}
                                                </button>
                                            </div>
                                            <p class="mt-4 text-xs text-slate-300">${this.t('research.summary_export')}</p>
                                            <p role="status" class="mt-2 text-sm text-white">${this._actionMessage}</p>
                                            ${this._classReport ? html`
                                                <div class="mt-4 text-xs text-slate-500 text-center">
                                                    ${this.t('research.last_generated')} ${this._classReport.generatedAt?.toDate ? this._classReport.generatedAt.toDate().toLocaleString(this._currentLang) : '—'}
                                                </div>
                                            ` : nothing}
                                        </div>

                                        <!-- Simple Metrics -->
                                        ${this._classReport ? html`
                                            <div class="bg-slate-800/50 p-6 rounded-2xl border border-slate-700">
                                                <h3 class="font-bold text-slate-400 text-xs uppercase mb-4">${this.t('research.class_resilience')}</h3>
                                                <p class="text-2xl font-bold">${this._classReport.metrics.behavioral.crisisCount ? this._classReport.metrics.behavioral.avgCrisisResolutionSeconds + ' s' : this.t('research.no_measurement')}</p>
                                                <p class="text-sm text-slate-300">${this.t('research.measured_cases',{count:this._classReport.metrics.behavioral.crisisCount})}</p>
                                            </div>
                                        ` : nothing}
                                    </div>

                                    <!-- Charts -->
                                    <div class="lg:col-span-2 bg-slate-800/50 p-6 rounded-2xl border border-slate-700 flex flex-col">
                                        <h3 class="font-bold text-lg mb-2">${this.t('research.below_half')}</h3>
                                        ${this._classReport?.metrics.cognitive.knowledgeHeatmap.length
                                            ? html`<div class="flex-grow relative h-64"><canvas id="knowledgeChart"></canvas></div>`
                                            : html`<div class="flex-grow flex items-center justify-center text-slate-500 italic">${this._reportError ? this.t('research.report_access') : this._classReport ? this.t('research.no_measurement') : this.t('research.report_empty')}</div>`
                                        }
                                    </div>
                                </div>
                            ` : html`
                                <div class="text-center py-12 text-slate-500">
                                    <div class="text-4xl mb-4 opacity-50">👈</div>
                                    <p>${this.t('research.select_class_prompt')}</p>
                                </div>
                            `}
                        </div>

                    </div>
                </div>
            </div>
        `;
    }
}

customElements.define('professor-analytics-view', ProfessorAnalyticsView);
