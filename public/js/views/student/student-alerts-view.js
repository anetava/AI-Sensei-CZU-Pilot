import { LitElement, html, nothing } from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import { Localized } from '../../utils/localization-mixin.js';
import { translationService } from '../../utils/translation-service.js';
import { auth } from '../../firebase-init.js';
import { studentAlerts, changeAlertPreference } from '../../services/student-alerts.js';

const labels = {
    cs: {
        title:'Upozornění', description:'Zadání z odborného výcviku a zpětná vazba od vašich učitelů.', refresh:'Obnovit přehled',
        loading:'Načítám zadání a vaše hodnocení…', failed:'Upozornění se nepodařilo načíst. Zkuste přehled obnovit.',
        saveFailed:'Nastavení se nepodařilo uložit. Akci můžete zopakovat.', saved:'Nastavení upozornění bylo uloženo.',
        assignment:'Zadání čeká na odevzdání', revision:'Učitel žádá dopracování', feedback:'Učitel předal zpětnou vazbu',
        open:'Otevřít zadání', read:'Přečíst zpětnou vazbu', revise:'Otevřít zadání k dopracování',
        pin:'Přednostní', snooze:'Odložit do zítřka', close:'Uzavřít upozornění', restore:'Vrátit do přehledu',
        reflect:'Po přečtení zpětné vazby můžete doplnit vlastní reflexi.', prepare:'Nejprve si projděte přípravu a odpovězte na vstupní otázku.',
        active:'K vyřízení', hidden:'Odložená a uzavřená upozornění', closed:'Uzavřené upozornění', postponed:'Odloženo do',
        empty:'Mezi zkontrolovanými zadáními teď nemáte žádné otevřené upozornění.',
        scope:'Přehled zahrnuje až šest vašich tříd a dvanáct posledních fotografických zadání každé třídy.',
        limited:'Další zadání jsou mimo tento výběr.', all:'Procházet všechna zadání ve výcviku',
        back:'Zpět na upozornění', missing:'Toto fotografické zadání není v dostupných třídách.'
    },
    en: {
        title:'Notifications',description:'Practical assignments and feedback from your teachers.',refresh:'Refresh notifications',
        loading:'Loading assignments and feedback…',failed:'Could not load notifications. Refresh to try again.',
        saveFailed:'Could not save your preference. Try again.',saved:'Notification preference saved.',
        assignment:'Assignment awaiting submission',revision:'Your teacher has requested a revision',feedback:'Teacher feedback is available',
        open:'Open assignment',read:'Read feedback',revise:'Open assignment for revision',pin:'Prioritise',snooze:'Snooze until tomorrow',
        reflect:'After reading the feedback, you can add a personal reflection.', prepare:'Start with the preparation and the introductory question.',
        close:'Dismiss notification',restore:'Restore notification',active:'Needs attention',hidden:'Snoozed and dismissed',closed:'Dismissed',postponed:'Snoozed until',
        empty:'You have no open notifications in the assignments checked.',scope:'Up to six of your classes and the twelve latest photo assignments per class are checked.',
        limited:'There are assignments outside this selection.', all:'Browse all practical assignments',back:'Back to notifications',missing:'This photo assignment is unavailable in your classes.'
    },
    'pt-br': {
        title:'Notificações',description:'Atividades práticas e devolutivas dos seus professores.',refresh:'Atualizar notificações',
        loading:'Carregando atividades e devolutivas…',failed:'Não foi possível carregar as notificações. Atualize para tentar novamente.',
        saveFailed:'Não foi possível salvar. Tente novamente.',saved:'Preferência salva.',
        assignment:'Atividade aguardando entrega',revision:'O professor pediu uma revisão',feedback:'Devolutiva do professor disponível',
        open:'Abrir atividade',read:'Ler devolutiva',revise:'Abrir atividade para revisão',pin:'Priorizar',snooze:'Adiar até amanhã',
        reflect:'Depois de ler a devolutiva, você pode registrar sua reflexão.', prepare:'Comece pela preparação e responda à pergunta inicial.',
        close:'Encerrar notificação',restore:'Restaurar notificação',active:'A tratar',hidden:'Adiadas e encerradas',closed:'Encerrada',postponed:'Adiada até',
        empty:'Nenhuma notificação aberta nas atividades verificadas.',scope:'São verificadas até seis turmas e as doze atividades fotográficas mais recentes de cada uma.',
        limited:'Há atividades fora desta seleção.', all:'Ver todas as atividades práticas',back:'Voltar às notificações',missing:'Esta atividade fotográfica não está disponível nas suas turmas.'
    }
};
export const studentAlertLabels = language => labels[language] || labels.cs;

class StudentAlertsView extends Localized(LitElement) {
    static properties = { uid: {}, items: {state:true}, preferences: {state:true}, limited:{state:true}, loading:{state:true}, failed:{state:true}, busy:{state:true}, message:{state:true} };
    createRenderRoot() { return this; }
    connectedCallback() {
        super.connectedCallback();
        if (this.hasUpdated) this.load();
    }
    updated(changed) {
        if (changed.has('uid')) this.load();
    }
    disconnectedCallback() {
        super.disconnectedCallback();
        this.epoch = null;
        clearTimeout(this.timer);
    }
    get l() { return studentAlertLabels(translationService.currentLanguage); }
    async load() {
        const uid = this.uid, epoch = this.epoch = Symbol();
        clearTimeout(this.timer);
        this.loading = true; this.failed = false; this.message = ''; this.busy = false; this.items = [];
        try {
            const result = await studentAlerts(uid);
            if (this.epoch !== epoch || auth.currentUser?.uid !== uid) return;
            this.items = result.items; this.preferences = result.preferences; this.limited = result.limited;
            this.scheduleExpiry();
        } catch { if (this.epoch === epoch) this.failed = true; }
        finally { if (this.epoch === epoch) this.loading = false; }
    }
    scheduleExpiry() {
        clearTimeout(this.timer);
        const now = Date.now(), future = [...this.preferences.values()].map(value => value.hideUntil).filter(time => time > now);
        if (future.length) this.timer = setTimeout(() => { this.requestUpdate(); this.scheduleExpiry(); }, Math.min(...future) - now + 50);
    }
    async act(id, action) {
        if (this.busy) return;
        const uid = this.uid, epoch = this.epoch;
        this.busy = true; this.message = '';
        try {
            const preference = await changeAlertPreference(uid, id, action);
            if (this.epoch !== epoch || auth.currentUser?.uid !== uid) return;
            this.preferences = new Map(this.preferences).set(id, preference);
            this.scheduleExpiry();
            this.message = 'saved';
            if (action !== 'pin') {
                await this.updateComplete;
                if (this.epoch === epoch) this.querySelector('[data-notice-heading]')?.focus();
            }
        } catch { if (this.epoch === epoch) this.message = 'saveFailed'; }
        finally { if (this.epoch === epoch) this.busy = false; }
    }
    row(item, hidden) {
        const l=this.l, p=this.preferences.get(item.id) || {};
        return html`<li class="growth-item"><div>
            <p class="growth-meta">${item.group} · ${l[item.kind]}</p><h3>${item.title}</h3>
            ${item.canReflect ? html`<p>${l.reflect}</p>` : item.kind === 'assignment' && item.hasPreparation ? html`<p>${l.prepare}</p>` : nothing}
            ${hidden ? html`<p>${p.hideUntil === -1 ? l.closed : l.postponed + ' ' + new Date(p.hideUntil).toLocaleDateString(translationService.currentLanguage)}</p>` : nothing}
            <div class="growth-actions">
                <a class="growth-primary" href=${item.href}>${l[{assignment:'open',revision:'revise',feedback:'read'}[item.kind]]}</a>
                ${hidden ? html`<button class="growth-secondary" ?disabled=${this.busy} @click=${() => this.act(item.id,'restore')}>${l.restore}</button>`
                    : html`<button class="growth-secondary" aria-pressed=${String(!!p.pin)} ?disabled=${this.busy} @click=${() => this.act(item.id,p.pin ? 'unpin' : 'pin')}>${l.pin}</button>
                        <button class="growth-secondary" ?disabled=${this.busy} @click=${() => this.act(item.id,'snooze')}>${l.snooze}</button>
                        <button class="growth-secondary" ?disabled=${this.busy} @click=${() => this.act(item.id,'close')}>${l.close}</button>`}
            </div></div></li>`;
    }
    render() {
        const l=this.l, active=[], hidden=[], now=Date.now();
        for (const item of this.items || []) {
            const until=this.preferences?.get(item.id)?.hideUntil || 0;
            (until === -1 || until > now ? hidden : active).push(item);
        }
        active.sort((a,b) => Number(!!this.preferences.get(b.id)?.pin) - Number(!!this.preferences.get(a.id)?.pin));
        return html`<section class="growth-workspace" aria-labelledby="student-notice-title">
            <header class="growth-header"><h1 id="student-notice-title" class="growth-title" tabindex="-1" data-notice-heading>${l.title}</h1><p>${l.description}</p></header>
            <div class="growth-section"><button class="growth-secondary" ?disabled=${this.loading || this.busy} @click=${this.load}>${l.refresh}</button>
            ${this.loading ? html`<p role="status">${l.loading}</p>` : this.failed ? html`<p role="alert" class="growth-error">${l.failed}</p>` : html`
                <h2>${l.active}</h2>${active.length ? html`<ul class="growth-list">${active.map(row=>this.row(row,false))}</ul>` : html`<p>${l.empty}</p>`}
                ${hidden.length ? html`<details><summary>${l.hidden} (${hidden.length})</summary><ul class="growth-list">${hidden.map(row=>this.row(row,true))}</ul></details>` : nothing}
                <p class="growth-meta">${l.scope} ${this.limited ? html`${l.limited} <a href="#student/practice">${l.all}</a>` : ''}</p>`}
            <p role="status" class=${this.message === 'saveFailed' ? 'growth-error' : 'growth-status'}>${this.message ? l[this.message] : ''}</p></div>
        </section>`;
    }
}
customElements.define('student-alerts-view', StudentAlertsView);
