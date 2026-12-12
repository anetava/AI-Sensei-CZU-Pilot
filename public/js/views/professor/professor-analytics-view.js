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

const scoreBands=['90–100%', '80–<90%', '70–<80%', '60–<70%', '<60%'];

export class ProfessorAnalyticsView extends Localized(LitElement) {
    static properties = {
        _analyticsData: { state: true, type: Object },
        _isLoading: { state: true, type: Boolean },
        _error: { state: true, type: String },

        // Research Engine State
        _classes: { state: true, type: Array },
        _classesError: { state:true },
        _selectedClassId: { state: true, type: String },
        _selectedTopic: { state: true },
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
        this._themeObserver = new MutationObserver(()=>{
            this._renderCharts();
            this._renderClassCharts();
        });
        this._themeObserver.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
        await this._fetchData();
        if(this.isConnected) await this._fetchClasses();
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        this._themeObserver?.disconnect();
        if (this._reportUnsubscribe) this._reportUnsubscribe();
        this._activityChart?.destroy(); this._gradesChart?.destroy(); this._knowledgeChart?.destroy();
    }

    async _fetchData() {
        const uid=auth.currentUser?.uid;
        this._isLoading = true;
        this._error = null;
        try {
            const result=await this._dataService.getAdvancedAnalytics();
            if(this.isConnected && uid===auth.currentUser?.uid)this._analyticsData=result;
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
        this._classesError = false;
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
            if(this.isConnected && user.uid===auth.currentUser?.uid)this._classesError=true;
            console.error("Error fetching classes:", e);
        }
    }

    _selectClass(classId) {
        this._selectedClassId = classId;
        this._selectedTopic=0;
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
        if (!this._isLoading && this._analyticsData && ['_analyticsData','_isLoading','_currentLang'].some(key=>changedProperties.has(key))) {
            this._renderCharts();
        }
        if (this._classReport && ['_classReport','_isLoading','_currentLang','_selectedTopic'].some(key=>changedProperties.has(key))) {
            this._renderClassCharts();
        }
    }

    _chartTheme() {
        const colors=getComputedStyle(this);
        const color=colors.getPropertyValue('--academy-muted').trim() || '#555a54';
        const line=colors.getPropertyValue('--academy-rule').trim() || '#d7d6cf';
        return {ticks:{color},grid:{color:line}};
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
                        backgroundColor: '#925067',
                        borderRadius: 2,
                        hoverBackgroundColor: '#68283e'
                    }]
                },
                options: { responsive: true, maintainAspectRatio: false, animation:false, plugins: { legend: { display: false } }, scales: { x: {...this._chartTheme(),grid:{display:false}}, y:this._chartTheme() } }
            });
        }

        // 2. Grade Distribution (Global)
        const ctxGrades = this.querySelector('#gradesChart')?.getContext('2d');
        if (ctxGrades) {
            if (this._gradesChart) this._gradesChart.destroy();
            this._gradesChart = new Chart(ctxGrades, {
                type: 'bar',
                data: {
                    labels: scoreBands,
                    datasets: [{
                        label: this.t('research.student_count'),
                        data: this._analyticsData.charts.grades,
                        backgroundColor: ['#354b48','#617873','#ac9b86','#b97870','#873c50'],
                        borderRadius: 2
                    }]
                },
                options: { responsive: true, maintainAspectRatio: false, animation:false, plugins: { legend: { display: false } }, scales: { x: {...this._chartTheme(),grid:{display:false}}, y:this._chartTheme() } }
            });
        }
    }

    _renderClassCharts() {
        if (!this._classReport || !this._classReport.metrics?.cognitive?.knowledgeHeatmap) return;

        // 3. Knowledge Heatmap (Class Specific)
        const ctxKnowledge = this.querySelector('#knowledgeChart')?.getContext('2d');
        if (ctxKnowledge) {
            if (this._knowledgeChart) this._knowledgeChart.destroy();

            const data = this._reportTopics();
            const labels = data.map(d => d.topic.length > 23 ? d.topic.substring(0, 22) + '…' : d.topic);
            const values = data.map(d => d.failureRate);
            const dark=document.documentElement.dataset.theme==='dark';

            this._knowledgeChart = new Chart(ctxKnowledge, {
                type: 'bar',
                data: {
                    labels: labels,
                    datasets: [{
                        label: this.t('research.failure_rate'),
                        data: values,
                        backgroundColor: values.map((value,i) => i===(this._selectedTopic || 0) ? (dark?'#edb6c3':'#793345') : (dark?'#afa3a1':'#988884')),
                        borderRadius: 2
                    }]
                },
                options: {
                    indexAxis: 'y',
                    responsive: true,
                    maintainAspectRatio: false,
                    animation:false,
                    onClick:(_event,elements)=>{if(elements.length)this._selectedTopic=elements[0].index;},
                    plugins: { legend: { display: false } },
                    scales: { x: { ...this._chartTheme(),beginAtZero: true, max: 100 }, y:{...this._chartTheme(),grid:{display:false}} }
                }
            });
        }
    }
    _reportTopics() {
        return (this._classReport?.metrics?.cognitive?.knowledgeHeatmap || [])
            .filter(t=>typeof t.topic==='string' && Number.isFinite(t.failureRate) && t.attempts>0);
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


    _observation(topic) {
        const lang=this._currentLang || 'cs',pct=new Intl.NumberFormat(lang,{maximumFractionDigits:1}).format(topic.failureRate)+' %';
        if(lang==='en')return `${pct} of ${topic.attempts} scored attempts were below 50%.`;
        if(lang==='pt-br')return `${pct} de ${topic.attempts} tentativas avaliadas ficaram abaixo de 50%.`;
        return `Podíl výsledků pod 50 % činí ${pct}. Počet hodnocených pokusů: ${topic.attempts}.`;
    }
    render() {
        if(this._isLoading)return html`<p role="status" class="p-6">${this.t('common.loading')}</p>`;
        if(this._error)return html`<section class="p-6"><p role="alert">${this._error}</p><button @click=${()=>this._fetchData()}>${this.t('common.reload')}</button></section>`;
        const metrics=this._analyticsData, report=this._classReport;
        const percent=n=>n==null?this.t('research.no_measurement'):new Intl.NumberFormat(this._currentLang,{maximumFractionDigits:1,style:'percent'}).format(n/100);
        const cs={topic:'Detail lekce',next:'Další krok ve výuce',check:'Ověřte porozumění krátkou úlohou a porovnejte další pokus.',few:'Zatím máte k dispozici jediný pokus. Pro rozhodnutí o další výuce si vyžádejte další doklad.',positive:'U této lekce nebyl žádný z hodnocených pokusů pod polovinou bodů. Další ověření lze zaměřit na přenos do nové situace.',open:'Otevřít vybranou třídu',summary:'Výsledky ve vašich třídách',data:'Hodnoty grafu',visual:'Graf podle lekce'};
        const en={topic:'Lesson detail',next:'Next teaching step',check:'Check understanding with a short task and compare the next attempt.',few:'A single attempt is available. Gather more evidence before making a teaching decision.',positive:'No scored attempts for this lesson fell below half marks. Consider checking transfer to a new situation.',open:'Open selected class',summary:'Results across your classes',data:'Chart values',visual:'Chart by lesson'};
        const pt={topic:'Detalhe da aula',next:'Próximo passo no ensino',check:'Verifique a compreensão com uma tarefa curta e compare a próxima tentativa.',few:'Há apenas uma tentativa. Reúna mais evidências antes de decidir.',positive:'Nenhuma tentativa avaliada ficou abaixo da metade dos pontos. Verifique a aplicação em uma nova situação.',open:'Abrir a turma selecionada',summary:'Resultados das suas turmas',data:'Dados do gráfico',visual:'Gráfico por aula'};
        const w=this._currentLang==='en'?en:this._currentLang==='pt-br'?pt:cs;
        const topics=this._reportTopics();
        const choice=topics[this._selectedTopic] || topics[0];
        const facts=[
            [this.t('research.roster'),metrics.students],
            [this.t('research.weekly_active'),percent(metrics.engagement),this.t('research.share_of_roster',{count:metrics.active,total:metrics.students})],
            [this.t('research.observed_score'),percent(metrics.average),this.t('research.valid_scores',{count:metrics.scored,total:metrics.submissions})],
            [this.t('research.weekly_attempts'),metrics.recent,metrics.missingDates?this.t('research.date_exclusions',{count:metrics.missingDates}):'']
        ];
        return html`<section class="analysis-page"><style>
            .analysis-page{--edge:var(--studio-rule,#d6cfca);--muted:var(--studio-muted,#605b59);--link:var(--studio-deep,#792d42);--paper:var(--studio-paper,#fffdf9);color:var(--studio-ink,#272629);width:100%;margin:auto;padding:clamp(1rem,3vw,2.4rem);line-height:1.55}
            .analysis-page h1,.analysis-page h2,.analysis-page h3,.analysis-page p{margin:0}.analysis-page h1{font-size:clamp(2rem,4vw,3.8rem);line-height:1.05;font-weight:650;letter-spacing:-.05em}.analysis-page h2{font-size:clamp(1.35rem,2.35vw,1.95rem);font-weight:650;line-height:1.18;letter-spacing:-.035em}.analysis-page h3{font-size:1.05rem;font-weight:650}
            .analysis-page header,.analysis-page .controls{display:flex;align-items:end;justify-content:space-between;gap:1rem;flex-wrap:wrap}
            .analysis-page header{padding-bottom:1.3rem}.analysis-page header>div>p,.analysis-page .muted,.analysis-page small{color:var(--muted)}
            .analysis-page .anal-section{padding:1.4rem 0;border-top:1px solid var(--edge)}.analysis-page section+section{margin-top:.75rem}
            .analysis-page .controls{margin:.8rem 0 1.15rem;justify-content:start;align-items:end}
            .analysis-page label{display:grid;font-size:.92rem;font-weight:620;gap:.22rem}
            .analysis-page :is(button,select){border:1px solid var(--edge);background:var(--paper);color:inherit;min-height:2.7rem;border-radius:.28rem;font:inherit;padding:.45rem .8rem}
            .analysis-page :is(a,button,select,summary):focus-visible{outline:3px solid var(--link);outline-offset:3px}.analysis-page .primary{background:var(--link);color:var(--paper);border-color:var(--link)}
            .analysis-page .chart-frame{position:relative;height:clamp(12rem,27vw,17rem);min-width:0}.analysis-page .split{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:clamp(1rem,3vw,3.4rem)}
            .analysis-page .guidance{padding:1.15rem;border-inline-start:3px solid var(--link);background:var(--studio-lilac,#f3e8e7);align-self:start;display:grid;gap:.65rem}
            .analysis-page a,.analysis-page summary{color:var(--link);text-decoration:underline;text-underline-offset:.18em;font-weight:650;cursor:pointer}
            .analysis-page .facts{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));margin:1rem 0 1.4rem;border-block:1px solid var(--edge)}
            .analysis-page .facts>div{padding:.75rem .9rem .75rem 0;min-width:0}.analysis-page dt{font-size:.9rem}.analysis-page dd{font-weight:630;line-height:1.3;font-size:clamp(1.45rem,2.65vw,2rem);margin:.35rem 0;font-variant-numeric:tabular-nums}
            .analysis-page .export{display:flex;gap:.45rem;flex-wrap:wrap;padding:.55rem 0}.analysis-page .details{margin-top:.65rem}
            @media(max-width:720px){.analysis-page .split{grid-template-columns:1fr}.analysis-page .facts{grid-template-columns:repeat(2,minmax(0,1fr))}}
            </style>
            <header><div><h1>${this.t('research.overview')}</h1><p>${this.t('research.overview_desc')}</p></div><button @click=${()=>this._fetchData()}>${this.t('common.reload')}</button></header>
            <section class="anal-section"><h2>${this.t('research.engine_title')}</h2>
                <div class="controls"><label>${this.t('research.select_class_label')}
                  <select @change=${e=>this._selectClass(e.target.value)}><option value="" disabled ?selected=${!this._selectedClassId}>${this.t('research.select_class_placeholder')}</option>
                  ${this._classes.map(c=>html`<option value=${c.id} ?selected=${this._selectedClassId===c.id}>${c.name || c.title}</option>`)}</select></label>
                  ${this._selectedClassId?html`<button class="primary" @click=${this._handleGenerateReport} ?disabled=${this._generatingReport}>${this.t('research.generate_report')}</button>`:nothing}
                </div>
                ${this._classesError?html`<p role="alert">${this.t('classes.fetch_error')} <button @click=${()=>this._fetchClasses()}>${this.t('common.reload')}</button></p>`:
                  !this._selectedClassId?html`<p class="muted">${this.t('research.select_class_prompt')}</p>`:html`
                  ${this._reportError?html`<p role="alert">${this.t('research.report_access')}</p>`:nothing}
                  ${choice?html`<div class="split"><div><h3>${this.t('research.below_half')}</h3><div class="chart-frame"><canvas role="img" aria-label=${w.visual} id="knowledgeChart"></canvas></div></div>
                    <aside class="guidance"><label>${w.topic}<select @change=${e=>{this._selectedTopic=Number(e.target.value);}} .value=${String(topics.indexOf(choice))}>
                        ${topics.map((item,i)=>html`<option value=${i} ?selected=${item===choice}>${item.topic}</option>`)}</select></label>
                      <p>${this._observation(choice)}</p><h3>${w.next}</h3><p>${choice.attempts<2?w.few:choice.failureRate>0?w.check:w.positive}</p>
                      <a href=${'#class-detail/'+encodeURIComponent(this._selectedClassId)}>${w.open}</a></aside></div>` :
                      html`<p class="muted">${report?this.t('research.no_measurement'):this.t('research.report_empty')}</p>`}
                  ${report?.metrics?.behavioral?html`<details class="details"><summary>${this.t('research.class_resilience')}</summary><p>${report.metrics.behavioral.crisisCount ? report.metrics.behavioral.avgCrisisResolutionSeconds+' s' : this.t('research.no_measurement')}</p></details>
                    <small>${this.t('research.measured_cases',{count:report.metrics.behavioral.crisisCount})}</small>`:nothing}
                  <div class="export"><button @click=${()=>this._handleExport('csv')} ?disabled=${this._exporting}>${this.t('research.export_csv')}</button>
                    <button @click=${()=>this._handleExport('json')} ?disabled=${this._exporting}>${this.t('research.export_json')}</button></div><small>${this.t('research.summary_export')}</small>
                  ${report?.generatedAt?.toDate ? html`<p><small>${this.t('research.last_generated')} ${report.generatedAt.toDate().toLocaleString(this._currentLang)}</small></p>`:nothing}`}
                  <p role="status">${this._actionMessage}</p></section>
            <section class="anal-section"><h2>${w.summary}</h2><dl class="facts">${facts.map(([name,value,detail])=>html`<div><dt>${name}</dt><dd>${value}</dd>${detail?html`<small>${detail}</small>`:nothing}</div>`)}</dl>
               <div class="split"><div><h3>${this.t('research.global_activity')}</h3><div class="chart-frame"><canvas id="activityChart" role="img" aria-label=${this.t('research.global_activity')}></canvas></div>
               <details><summary>${w.data}</summary><ol>${(metrics.charts?.activity || []).map((value,index,all)=>{
                    const date=new Date();date.setDate(date.getDate()-(all.length-1-index));
                    return html`<li>${date.toLocaleDateString(this._currentLang)} · ${value}</li>`;
               })}</ol></details></div><div><h3>${this.t('research.percent_bands')}</h3>
               ${metrics.scored ? html`<div class="chart-frame"><canvas id="gradesChart" role="img" aria-label=${this.t('research.percent_bands')}></canvas></div>
               <details><summary>${w.data}</summary><ul>${(metrics.charts?.grades || []).map((value,i)=>html`<li>${scoreBands[i]} · ${value}</li>`)}</ul></details>`:html`<p>${this.t('research.no_measurement')}</p>`}</div></div>
            </section><details class="details"><summary>${this._currentLang==='en'?'How to use this report':this._currentLang==='pt-br'?'Como usar este relatório':'Jak číst výsledky'}</summary><ante-module-guide .guide=${supportJourneys.analytics} .step=${report?'review':this._selectedClassId?'generate':'select'} audience="teacher"></ante-module-guide></details>
        </section>`;
    }
}

customElements.define('professor-analytics-view', ProfessorAnalyticsView);
