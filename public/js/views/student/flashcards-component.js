import { LitElement, html, nothing } from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import {
  arrayUnion,
  doc,
  getDoc,
  runTransaction,
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { auth, db } from '../../firebase-init.js';
import { translationService } from '../../utils/translation-service.js';
import { makeDeck, readCards, rateCard, reviewQueue } from './retrieval-schedule.mjs';

const copy = {
  cs: {
    title: 'Kartičky',
    review: 'Procvičit vybavení',
    browse: 'Prohlédnout všechny',
    empty: 'Tato sada zatím nemá kartičky.',
    waiting: 'Načítám kartičky…',
    error: 'Rozvrh se nepodařilo načíst. Kartičky můžete procházet.',
    retry: 'Zkusit znovu',
    due: 'K procvičení',
    prompt: 'Nejprve odpovězte zpaměti.',
    note: 'Moje odpověď (volitelné, pouze pro toto porovnání)',
    reveal: 'Porovnat s odpovědí',
    answer: 'Odpověď na kartičce',
    self: 'Jak se vám podařilo odpověď vybavit?',
    again: 'Ještě procvičit · za 10 minut',
    known: 'Vybavil/a jsem si',
    saved: 'Další opakování této kartičky',
    complete: 'Pro tuto chvíli máte procvičeno.',
    next: 'Nejbližší opakování',
    previous: 'Předchozí',
    following: 'Další',
    flip: 'Otočit kartičku',
    failed: 'Výsledek se nepodařilo uložit. Můžete jej uložit znovu.',
    saving: 'Ukládám…',
    browseHint: 'Prohlížení nemění termíny opakování.',
  },
  en: {
    title: 'Flashcards',
    review: 'Recall practice',
    browse: 'Browse all cards',
    empty: 'This deck has no cards yet.',
    waiting: 'Loading flashcards…',
    error: 'The review schedule could not be loaded. You can still browse the cards.',
    retry: 'Try again',
    due: 'Due to practise',
    prompt: 'First try answering from memory.',
    note: 'My answer (optional, just for this comparison)',
    reveal: 'Compare with the answer',
    answer: 'Answer on the card',
    self: 'How well did you recall the answer?',
    again: 'Practise again · in 10 minutes',
    known: 'I recalled it',
    saved: 'Review this card again on',
    complete: 'You have finished this practice session.',
    next: 'Next review',
    previous: 'Previous',
    following: 'Next',
    flip: 'Turn card over',
    failed: 'Could not save your review. You can try saving it again.',
    saving: 'Saving…',
    browseHint: 'Browsing does not reschedule your cards.',
  },
  'pt-br': {
    title: 'Cartões',
    review: 'Praticar de memória',
    browse: 'Ver todos os cartões',
    empty: 'Ainda não há cartões neste conjunto.',
    waiting: 'Carregando cartões…',
    error: 'Não foi possível carregar o agendamento. Você ainda pode ver os cartões.',
    retry: 'Tentar de novo',
    due: 'Para praticar',
    prompt: 'Primeiro, tente responder de memória.',
    note: 'Minha resposta (opcional, apenas para esta comparação)',
    reveal: 'Comparar com a resposta',
    answer: 'Resposta do cartão',
    self: 'Você conseguiu lembrar a resposta?',
    again: 'Praticar de novo · em 10 minutos',
    known: 'Lembrei',
    saved: 'Próxima revisão deste cartão',
    complete: 'Você terminou esta sessão de prática.',
    next: 'Próxima revisão',
    previous: 'Anterior',
    following: 'Próximo',
    flip: 'Virar o cartão',
    failed: 'Não foi possível salvar. Tente novamente.',
    saving: 'Salvando…',
    browseHint: 'Visualizar os cartões não altera o agendamento.',
  },
};
export class FlashcardsComponent extends LitElement {
  static properties = {
    cards: { type: Array },
    lessonId: { type: String },
    deck: { state: true },
    records: { state: true },
    mode: { state: true },
    index: { state: true },
    revealed: { state: true },
    note: { state: true },
    now: { state: true },
    lastDue: { state: true },
    loading: { state: true },
    readError: { state: true },
    writeError: { state: true },
    saving: { state: true },
    uid: { state: true },
  };
  constructor() {
    super();
    this.cards = [];
    this.lessonId = null;
    this.uid = null;
    this.deck = [];
    this.records = {};
    this.mode = 'review';
    this.index = 0;
    this.revealed = false;
    this.note = '';
    this.now = Date.now();
    this.epoch = 0;
    this.loading = true;
    this.saving = false;
  }
  createRenderRoot() {
    return this;
  }
  connectedCallback() {
    super.connectedCallback();
    this.stopLang = translationService.subscribe(() => this.requestUpdate());
    this.stopAuth = onAuthStateChanged(auth, (user) => {
      this.uid = user?.uid || null;
    });
    this.onVisible = () => {
      if (!document.hidden && !this.note && !this.revealed) {
        this.now = Date.now();
        this._wake();
      }
    };
    document.addEventListener('visibilitychange', this.onVisible);
    if (this.hasUpdated) this._load(true);
  }
  disconnectedCallback() {
    this.stopLang?.();
    this.stopAuth?.();
    clearTimeout(this.timer);
    document.removeEventListener('visibilitychange', this.onVisible);
    this.epoch++;
    super.disconnectedCallback();
  }
  willUpdate(changed) {
    if (changed.has('cards') || changed.has('lessonId') || changed.has('uid')) this._load();
  }
  _clearAnswer() {
    this.note = '';
    this.revealed = false;
    this.writeError = false;
  }
  _ref(uid, lesson) {
    return doc(db, 'students', uid, 'progress', lesson);
  }
  _current(epoch) {
    return this.isConnected && this.epoch === epoch;
  }
  async _load(force = false) {
    // Snapshot updates to unrelated lesson fields may recreate the same authored card array.
    const signature = JSON.stringify([this.uid, this.lessonId, this.cards]);
    if (!force && signature === this.deckVersion) return;
    this.deckVersion = signature;
    const epoch = ++this.epoch,
      uid = this.uid,
      lesson = this.lessonId;
    this.loading = true;
    this.saving = false;
    this.readError = false;
    this.lastDue = null;
    this.records = {};
    this.index = 0;
    this.deck = [];
    this._clearAnswer();
    clearTimeout(this.timer);
    try {
      const deck = await makeDeck(this.cards);
      if (!this._current(epoch)) return;
      this.deck = deck;
      if (uid && lesson && deck.length) {
        const snap = await getDoc(this._ref(uid, lesson));
        if (!this._current(epoch) || auth.currentUser?.uid !== uid) return;
        this.records = snap.data()?.cardReviews || {};
        this.mode = 'review';
      } else this.mode = 'browse';
    } catch {
      if (this._current(epoch)) {
        if (!this.deck.length) this.deck = readCards(this.cards);
        this.readError = true;
        this.mode = 'browse';
      }
    } finally {
      if (this._current(epoch)) {
        this.now = Date.now();
        this.loading = false;
        this._wake();
      }
    }
  }
  _future() {
    const dates = this.deck
      .map((card) => this.records[card.id]?.dueAt)
      .filter((value) => Number.isFinite(value) && value > this.now);
    return dates.length ? Math.min(...dates) : null;
  }
  _wake() {
    clearTimeout(this.timer);
    const next = this._future();
    if (next)
      this.timer = setTimeout(
        () => {
          // Keep a currently revealed answer attached to its card while the clock advances.
          if (!this.revealed && !this.note) {
            this.now = Date.now();
            this._wake();
          }
        },
        Math.min(Math.max(100, next - Date.now() + 30), 86400000),
      );
  }
  _cursor() {
    return this.mode === 'browse' ? this.deck[this.index] : reviewQueue(this.deck, this.records, this.now)[0];
  }
  _switch(mode) {
    this.mode = mode;
    this.index = 0;
    this.now = Date.now();
    this._clearAnswer();
    this._wake();
  }
  _flip() {
    this.revealed = !this.revealed;
  }
  _move(by) {
    this.index = Math.max(0, Math.min(this.deck.length - 1, this.index + by));
    this._clearAnswer();
  }
  async _rate(recalled) {
    const epoch = this.epoch,
      uid = this.uid,
      lesson = this.lessonId,
      card = this._cursor();
    if (
      this.saving ||
      !card ||
      !this.revealed ||
      !uid ||
      auth.currentUser?.uid !== uid ||
      !lesson ||
      this.mode !== 'review'
    )
      return;
    this.saving = true;
    this.writeError = false;
    const time = Date.now();
    const cardIds = this.deck.map((item) => item.id);
    try {
      const ref = this._ref(uid, lesson);
      const updated = await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        if (auth.currentUser?.uid !== uid) throw new Error('Review account changed');
        const records = snap.data()?.cardReviews || {};
        const result = rateCard(records[card.id], recalled, time);
        const updatedRecords = { ...records, [card.id]: result };
        const completed = cardIds.every((id) => updatedRecords[id]?.version === 1);
        if (result !== records[card.id]) {
          const marks =
            completed && !snap.data()?.completedSections?.includes('flashcards')
              ? { completedSections: arrayUnion('flashcards') }
              : {};
          if (snap.exists()) tx.update(ref, { ['cardReviews.' + card.id]: result, ...marks });
          else tx.set(ref, { cardReviews: { [card.id]: result }, ...marks });
        }
        return updatedRecords;
      });
      if (!this._current(epoch) || auth.currentUser?.uid !== uid || lesson !== this.lessonId) return;
      this.records = updated;
      this.now = Date.now();
      this.lastDue = updated[card.id].dueAt;
      this._clearAnswer();
      this._wake();
      if (this.deck.every((item) => updated[item.id]?.version === 1))
        this.dispatchEvent(new CustomEvent('flashcards-completed', { bubbles: true, composed: true }));
    } catch {
      if (this._current(epoch)) this.writeError = true;
    } finally {
      if (this._current(epoch)) this.saving = false;
    }
  }
  render() {
    const language = translationService.currentLanguage,
      t = copy[language] || copy.cs,
      card = this._cursor();
    const date = (v) =>
      new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' }).format(v);
    const button = 'rounded-xl border border-slate-200 px-4 py-2 font-semibold text-indigo-700 bg-white';
    const action = 'rounded-xl bg-indigo-600 px-4 py-2 font-semibold text-white';
    if (this.loading) return html`<p role="status">${t.waiting}</p>`;
    return html`<section class="max-w-2xl mx-auto py-8 space-y-4">
      <h2 class="text-2xl font-bold text-slate-900">${t.title}</h2>
      ${this.readError
        ? html`<p role="status">
            ${t.error} <button class=${button} @click=${() => this._load(true)}>${t.retry}</button>
          </p>`
        : nothing}
      ${this.deck.length
        ? html`<div class="flex flex-wrap gap-2">
              ${this.uid && this.lessonId && !this.readError
                ? html`<button
                    class=${this.mode === 'review' ? action : button}
                    aria-pressed=${String(this.mode === 'review')}
                    ?disabled=${this.saving}
                    @click=${() => this._switch('review')}
                  >
                    ${t.review}
                  </button>`
                : nothing}
              <button
                class=${this.mode === 'browse' ? action : button}
                aria-pressed=${String(this.mode === 'browse')}
                ?disabled=${this.saving}
                @click=${() => this._switch('browse')}
              >
                ${t.browse}
              </button>
            </div>
            <p role="status" class="text-slate-600">
              ${this.lastDue ? t.saved + ' ' + date(this.lastDue) : nothing}
              ${this.writeError ? t.failed : nothing}
            </p>
            ${this.mode === 'browse'
              ? html`<p class="text-slate-600">${t.browseHint}</p>
                  <button
                    class="block w-full rounded-2xl border border-slate-200 p-8 text-center bg-white"
                    aria-label=${t.flip}
                    aria-pressed=${String(this.revealed)}
                    @click=${this._flip}
                  >
                    <span class="block text-xs font-bold text-indigo-600"
                      >${this.index + 1} / ${this.deck.length}</span
                    >
                    <span class="block text-2xl font-semibold text-slate-900"
                      >${this.revealed ? card.back : card.front}</span
                    >
                  </button>
                  <div class="flex justify-between">
                    <button class=${button} ?disabled=${this.index === 0} @click=${() => this._move(-1)}>
                      ${t.previous}</button
                    ><button
                      class=${button}
                      ?disabled=${this.index >= this.deck.length - 1}
                      @click=${() => this._move(1)}
                    >
                      ${t.following}
                    </button>
                  </div>`
              : card
                ? html`<article class="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
                    <p class="text-sm text-indigo-700">
                      ${t.due} · ${reviewQueue(this.deck, this.records, this.now).length}
                    </p>
                    <h3 class="text-xl font-semibold">${card.front}</h3>
                    <p>${t.prompt}</p>
                    <label class="block"
                      >${t.note}<textarea
                        rows="2"
                        maxlength="1500"
                        .value=${this.note}
                        ?readOnly=${this.revealed}
                        @input=${(e) => {
                          this.note = e.target.value;
                        }}
                        class="block w-full rounded-xl border border-slate-200 p-2"
                      ></textarea>
                    </label>
                    ${!this.revealed
                      ? html`<button class=${action} @click=${this._flip}>${t.reveal}</button>`
                      : html`<div class="p-3 bg-indigo-50 rounded-xl">
                            <strong>${t.answer}</strong>
                            <p>${card.back}</p>
                          </div>
                          <p>${t.self}</p>
                          <div class="flex flex-wrap gap-2">
                            <button
                              class=${button}
                              ?disabled=${this.saving}
                              @click=${() => this._rate(false)}
                            >
                              ${t.again}</button
                            ><button
                              class=${action}
                              ?disabled=${this.saving}
                              @click=${() => this._rate(true)}
                            >
                              ${t.known}</button
                            >${this.saving ? t.saving : nothing}
                          </div>`}
                  </article>`
                : html`<article class="rounded-2xl border border-slate-200 bg-white p-6">
                    <h3 class="text-xl font-semibold">${t.complete}</h3>
                    <p>${this._future() ? t.next + ' · ' + date(this._future()) : nothing}</p>
                  </article>`} `
        : html`<p>${t.empty}</p>`}
    </section>`;
  }
}
customElements.define('flashcards-component', FlashcardsComponent);
