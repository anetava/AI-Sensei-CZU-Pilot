import { LitElement, html, css, nothing } from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { auth, db } from '../../firebase-init.js';
import { translationService } from '../../utils/translation-service.js';
import './workshop-capacity-view.js';
import { capacityEvidence, standardCapacity, validCapacity } from './workshop-capacity.mjs';
import { cases, nextStep, validAttempt, validDecision } from './decision-cases.mjs';

import '../../components/module-guide.js';
import { classroomJourneys, previewExcerpt } from '../../shared/journeys/classroom.mjs';

export const decisionLabLabel = (lang) =>
  lang === 'en' ? 'Decision lab' : lang === 'pt-br' ? 'Laboratório de decisões' : 'Rozhodovací laboratoř';
const uuids = /^[a-f0-9-]{36}$/;
const blankChoice = () => ({ choice: '', source: '', reason: '' });

function validDraft(draft) {
  if (
    !draft ||
    !Object.hasOwn(cases, draft.caseId) ||
    !uuids.test(draft.id) ||
    !Array.isArray(draft.decisions) ||
    draft.decisions.length > 2 ||
    !draft.current ||
    typeof draft.reflection !== 'string'
  )
    return false;
  return draft.decisions.every((decision, index) =>
    validDecision(cases[draft.caseId], draft.decisions.slice(0, index), decision),
  );
}

class DecisionLabView extends LitElement {
  static properties = {
    lang: { state: true },
    draft: { state: true },
    history: { state: true },
    notice: { state: true },
    activeId: { state: true },
    saving: { state: true },
    loading: { state: true },
    more: { state: true },
    owner: { state: true },
    localFailed: { state: true },
    historyFailed: { state: true },
  };
  static styles = css`
    :host {
      display: block;
      color: #182138;
      font: inherit;
      --ink: #3836a7;
      --line: #dce1ea;
      line-height: 1.55;
    }
    * {
      box-sizing: border-box;
    }
    h1,
    h2,
    h3,
    p {
      margin: 0;
    }
    h1 {
      font-size: clamp(1.7rem, 5vw, 2.4rem);
      line-height: 1.12;
      letter-spacing: -0.04em;
    }
    h2 {
      font-size: 1.3rem;
      line-height: 1.3;
      letter-spacing: -0.025em;
    }
    h3 {
      font-size: 1rem;
    }
    .wrap {
      min-width: 0;
      margin: 0 auto 4rem;
    }
    .top,
    .actions {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      flex-wrap: wrap;
    }
    .top {
      padding-bottom: 1.45rem;
      border-bottom: 1px solid var(--line);
      margin-bottom: 1.3rem;
    }
    .muted {
      color: #4d5b70;
    }
    section,
    article {
      margin-top: 1.25rem;
    }
    .card {
      border: 1px solid var(--line);
      border-radius: 0.7rem;
      background: white;
      padding: clamp(1rem, 3vw, 1.6rem);
    }
    .cases,
    .sources {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 15rem), 1fr));
      gap: 0.8rem;
      margin-top: 0.75rem;
    }
    .cases article {
      margin: 0;
      display: grid;
      align-content: space-between;
      gap: 0.8rem;
    }
    .field,
    .progress {
      color: var(--ink);
      font-weight: 700;
      font-size: 0.84rem;
    }
    .sources details {
      border-left: 3px solid #a6a8dd;
      background: #f4f4fb;
      padding: 0.65rem 0.8rem;
    }
    .sources p {
      margin-top: 0.45rem;
    }
    summary {
      cursor: pointer;
      font-weight: 650;
    }
    button,
    select,
    textarea {
      font: inherit;
    }
    button {
      border: 1px solid var(--line);
      background: white;
      color: var(--ink);
      padding: 0.55rem 0.9rem;
      border-radius: 0.45rem;
      font-weight: 650;
      cursor: pointer;
      text-align: left;
    }
    button.primary {
      background: var(--ink);
      color: #fff;
      border-color: var(--ink);
    }
    button:disabled {
      opacity: 0.55;
      cursor: default;
    }
    :focus-visible {
      outline: 3px solid #4f46e5;
      outline-offset: 3px;
    }
    fieldset {
      margin: 1rem 0;
      padding: 0;
      border: 0;
    }
    legend,
    .label {
      font-weight: 650;
    }
    .choice {
      display: flex;
      align-items: flex-start;
      gap: 0.6rem;
      padding: 0.65rem 0.8rem;
      border: 1px solid var(--line);
      border-radius: 0.45rem;
      margin-top: 0.45rem;
    }
    input {
      accent-color: var(--ink);
      margin-top: 0.4rem;
    }
    label {
      display: block;
    }
    select,
    textarea {
      display: block;
      width: 100%;
      margin: 0.3rem 0 1rem;
      border: 1px solid #9ca8b8;
      border-radius: 0.4rem;
      padding: 0.6rem;
      color: inherit;
      background: white;
    }
    textarea {
      min-height: 8rem;
      resize: vertical;
    }
    .result {
      padding: 0.75rem 1rem;
      border-left: 3px solid #34826a;
      background: #edf7f3;
      margin: 0.7rem 0;
    }
    .history {
      list-style: none;
      padding: 0;
    }
    .history li {
      border-bottom: 1px solid var(--line);
      padding: 0.6rem 0;
    }
    .history button {
      width: 100%;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 0.5rem;
    }
    .answer {
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
    .hint {
      font-size: 0.92rem;
      margin: 0.5rem 0;
    }
    .record {
      border-top: 1px solid var(--line);
      padding-top: 0.8rem;
      margin-top: 0.8rem;
    }
  `;
  constructor() {
    super();
    this.lang = 'cs';
    this.history = [];
    this.owner = null;
    this.notice = '';
    this.pageSize = 12;
    this.historyRequest = 0;
  }
  connectedCallback() {
    super.connectedCallback();
    this.stopLanguage = translationService.subscribe((lang) => {
      this.lang = lang === 'en' ? 'en' : 'cs';
    });
    this.stopAuth = onAuthStateChanged(auth, (user) => {
      this.owner = user?.uid || null;
      this.draft = null;
      this.activeId = null;
      this.history = [];
      this.notice = '';
      this.saving = false;
      this.localFailed = false;
      this.pageSize = 12;
      this.historyRequest++;
      if (this.owner) {
        try {
          const saved = JSON.parse(sessionStorage.getItem(this._key()));
          if (validDraft(saved)) this.draft = saved;
        } catch {
          this.localFailed = true;
        }
        this.loadHistory();
      }
    });
  }
  disconnectedCallback() {
    this.stopAuth?.();
    this.stopLanguage?.();
    this.historyRequest++;
    super.disconnectedCallback();
  }
  l(cs, en) {
    return this.lang === 'en' ? en : cs;
  }
  _key() {
    return 'ante.decision.draft.v1.' + this.owner;
  }
  _store(draft) {
    this.draft = draft;
    if (!this.owner || auth.currentUser?.uid !== this.owner) return;
    try {
      if (draft) sessionStorage.setItem(this._key(), JSON.stringify(draft));
      else sessionStorage.removeItem(this._key());
      this.localFailed = false;
    } catch {
      this.localFailed = true;
    }
  }
  _records(uid) {
    return collection(db, 'users', uid, 'decisionAttempts');
  }
  async loadHistory() {
    const uid = this.owner,
      version = ++this.historyRequest;
    this.loading = true;
    this.historyFailed = false;
    try {
      const result = await getDocs(
        query(this._records(uid), orderBy('finishedAt', 'desc'), limit(this.pageSize + 1)),
      );
      if (version !== this.historyRequest || uid !== auth.currentUser?.uid) return;
      this.more = result.docs.length > this.pageSize;
      this.history = result.docs
        .slice(0, this.pageSize)
        .map((item) => ({ ...item.data(), id: item.id }))
        .filter(validAttempt);
    } catch {
      if (version === this.historyRequest) this.historyFailed = true;
    } finally {
      if (version === this.historyRequest) this.loading = false;
    }
  }
  start(caseId) {
    if (this.draft || !this.owner || auth.currentUser?.uid !== this.owner) return;
    this.notice = '';
    this.activeId = null;
    this._store({ id: crypto.randomUUID(), caseId, decisions: [], current: blankChoice(), reflection: '' });
    this._focus();
  }
  _focus() {
    this.updateComplete.then(() => this.renderRoot.querySelector('[data-focus]')?.focus());
  }
  _edit(field, value) {
    this.notice = '';
    this._store({ ...this.draft, current: { ...this.draft.current, [field]: value } });
  }
  advance(event) {
    event.preventDefault();
    const d = this.draft;
    if (!validDecision(cases[d.caseId], d.decisions, d.current)) {
      this.notice = 'required';
      return;
    }
    this._store({
      ...d,
      decisions: [...d.decisions, { ...d.current, reason: d.current.reason.trim() }],
      current: blankChoice(),
    });
    this.notice = '';
    this._focus();
  }
  async finish(event) {
    event.preventDefault();
    const d = this.draft,
      uid = this.owner;
    if (!uid || auth.currentUser?.uid !== uid || this.saving || !d) return;
    const record = { version: 1, caseId: d.caseId, decisions: d.decisions, reflection: d.reflection.trim() };
    if (!validAttempt(record)) {
      this.notice = 'required';
      return;
    }
    this.saving = true;
    this.notice = '';
    try {
      const target = doc(this._records(uid), d.id);
      await runTransaction(db, async (tx) => {
        const previous = await tx.get(target);
        if (!previous.exists()) {
          tx.set(target, { ...record, finishedAt: serverTimestamp() });
          return;
        }
        const existing = previous.data();
        // A refresh after the server acknowledged the first save can retry this draft.
        const same =
          existing.version === record.version &&
          existing.caseId === record.caseId &&
          existing.reflection === record.reflection &&
          existing.decisions?.length === 2 &&
          record.decisions.every(
            (answer, i) =>
              ['choice', 'source', 'reason'].every((key) => existing.decisions[i]?.[key] === answer[key]) &&
              ['available', 'repair'].every(
                (key) => existing.decisions[i]?.capacity?.[key] === answer.capacity?.[key],
              ),
          );
        if (!same) throw new Error('conflicting-attempt');
      });
      if (uid !== this.owner || uid !== auth.currentUser?.uid || !this.isConnected) return;
      this._store(null);
      this.activeId = d.id;
      this.history = [{ ...record, id: d.id }, ...this.history.filter((r) => r.id !== d.id)];
      this.notice = 'saved';
      this._focus();
      await this.loadHistory();
    } catch (error) {
      if (uid === this.owner) {
        if (error.message === 'conflicting-attempt') this._store({ ...d, id: crypto.randomUUID() });
        this.notice = 'save-error';
      }
    } finally {
      if (uid === this.owner) this.saving = false;
    }
  }
  outcome(scenario, prior, d) {
    const item = nextStep(scenario, prior).options.find((choice) => choice.id === d.choice);
    return html`<div class="result">
      <strong>${this.l('Důsledek rozhodnutí', 'Decision outcome')}</strong>
      <p>${item.consequence[this.lang]}</p>
    </div>`;
  }
  sourceList(scenario) {
    return html`<section>
      <h3>${this.l('Podklady případu', 'Case evidence')}</h3>
      <div class="sources">
        ${scenario.sources.map(
          (s) =>
            html`<details>
              <summary>${s.title[this.lang]}</summary>
              <p>${s.body[this.lang]}</p>
            </details>`,
        )}
      </div>
    </section>`;
  }
  draftView() {
    const d = this.draft,
      s = cases[d.caseId],
      current = nextStep(s, d.decisions);
    return html`<article class="card">
      <p class="field">${s.field[this.lang]}</p>
      <h2 tabindex="-1" data-focus>${s.title[this.lang]}</h2>
      <p>${s.brief[this.lang]}</p>
      <button type="button" class="jump" @click=${()=>{
        const field=this.renderRoot.querySelector('[data-decision-prompt]');
        field?.focus({preventScroll:true}); field?.scrollIntoView({block:'center'});
      }}>${current ? this.l('Přejít k volbě postupu','Go to decision') : this.l('Přejít k reflexi','Go to reflection')}</button>
      ${this.sourceList(s)}
      ${current && d.caseId === 'workshop'
        ? html`<workshop-capacity-view
            .language=${this.lang}
            .input=${validCapacity(d.capacityControls) ? d.capacityControls : standardCapacity}
            .attached=${d.current.capacity}
            @capacity-change=${(e) => this._store({ ...d, capacityControls: e.detail })}
            @capacity-attach=${(e) => this._edit('capacity', e.detail)}
            @capacity-remove=${() => {
              const { capacity, ...current } = d.current;
              this._store({ ...d, current });
            }}
          ></workshop-capacity-view>`
        : nothing}
      ${d.decisions.length ? this.outcome(s, d.decisions.slice(0, -1), d.decisions.at(-1)) : nothing}
      ${current
        ? html`<form @submit=${this.advance}>
            <fieldset>
              <legend data-decision-prompt tabindex="-1">
                <span class="progress">${this.l('Rozhodnutí', 'Decision')} ${d.decisions.length + 1}/2</span
                ><br />${current.prompt[this.lang]}
              </legend>
              ${current.options.map(
                (opt) =>
                  html`<label class="choice"
                    ><input
                      required
                      type="radio"
                      name="choice"
                      .checked=${d.current.choice === opt.id}
                      @change=${() => this._edit('choice', opt.id)}
                    />${opt.label[this.lang]}</label
                  >`,
              )}
            </fieldset>
            <label
              ><span class="label"
                >${this.l('Který podklad používáte?', 'Which source supports your decision?')}</span
              ><select
                required
                .value=${d.current.source}
                @change=${(e) => this._edit('source', e.target.value)}
              >
                <option value="">${this.l('Vyberte podklad', 'Select a source')}</option>
                ${s.sources.map(
                  (item) =>
                    html`<option value=${item.id} ?selected=${d.current.source === item.id}>
                      ${item.title[this.lang]}
                    </option>`,
                )}
              </select></label
            >
            <label
              ><span class="label">${this.l('Obhajoba rozhodnutí', 'Justification')}</span
              ><textarea part="writing-field"
                required
                maxlength="1500"
                placeholder=${this.l(
                  'Který údaj ovlivnil vaši volbu a proč?',
                  'Which detail informed your choice, and why?',
                )}
                .value=${d.current.reason}
                @input=${(e) => this._edit('reason', e.target.value)}
              ></textarea>
            </label>
            <button class="primary">${this.l('Provést rozhodnutí', 'Commit decision')}</button>
          </form>`
        : html`<form @submit=${this.finish}>
            <label
              ><span class="label"
                >${this.l(
                  'Co byste příště ověřili nebo udělali jinak?',
                  'What would you verify or do differently next time?',
                )}</span
              ><textarea data-decision-prompt part="writing-field"
                required
                maxlength="1500"
                ?disabled=${this.saving}
                .value=${d.reflection}
                @input=${(e) => this._store({ ...this.draft, reflection: e.target.value })}
              ></textarea>
            </label>
            <button class="primary" ?disabled=${this.saving}>
              ${this.saving
                ? this.l('Ukládám…', 'Saving…')
                : this.l('Uložit do mého portfolia', 'Save to my portfolio')}
            </button>
          </form>`}
      <details class="record">
        <summary>${this.l('Zrušit rozpracovaný pokus', 'Discard unfinished attempt')}</summary>
        <p>
          ${this.l(
            'Rozepsané odpovědi v tomto pokusu budou odstraněny.',
            'This will remove the answers in this unfinished attempt.',
          )}
        </p>
        <button
          ?disabled=${this.saving}
          @click=${() => {
            this.notice = '';
            this._store(null);
          }}
        >
          ${this.l('Zahodit tento koncept', 'Discard this draft')}
        </button>
      </details>
    </article>`;
  }
  download(attempt) {
    const scenario = cases[attempt.caseId];
    const lines = [scenario.title[this.lang], scenario.brief[this.lang], ''];
    for (const [index, answer] of attempt.decisions.entries()) {
      const choice = nextStep(scenario, attempt.decisions.slice(0, index)).options.find(
        (item) => item.id === answer.choice,
      );
      const source = scenario.sources.find((item) => item.id === answer.source);
      lines.push(
        String(index + 1) + '. ' + choice.label[this.lang],
        source.title[this.lang],
        source.body[this.lang],
        ...(answer.capacity ? [capacityEvidence(answer.capacity, this.lang)] : []),
        answer.reason,
        choice.consequence[this.lang],
        '',
      );
    }
    lines.push(this.l('Moje reflexe', 'My reflection'), attempt.reflection);
    const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'ante-' + attempt.caseId + '-' + attempt.id + '.txt';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  review(attempt) {
    const s = cases[attempt.caseId];
    return html`<article class="card">
      <h2 data-focus tabindex="-1">${s.title[this.lang]}</h2>
      ${attempt.decisions.map((d, i) => {
        const choice = nextStep(s, attempt.decisions.slice(0, i)).options.find((x) => x.id === d.choice);
        const source = s.sources.find((x) => x.id === d.source);
        return html`<div class="record">
          <h3>${i + 1}. ${choice.label[this.lang]}</h3>
          <p class="muted">${source.title[this.lang]} · ${source.body[this.lang]}</p>
          ${d.capacity ? html`<p class="hint">${capacityEvidence(d.capacity, this.lang)}</p>` : nothing}
          <p class="answer">${d.reason}</p>
          ${this.outcome(s, attempt.decisions.slice(0, i), d)}
        </div>`;
      })}
      <h3>${this.l('Moje reflexe', 'My reflection')}</h3>
      <p class="answer">${attempt.reflection}</p>
      <p class="hint muted">
        ${this.l(
          'Při obhajobě porovnejte oba důsledky a určete, který podklad by mohl vaše rozhodnutí změnit.',
          'For your defence, compare both outcomes and identify evidence that would change your decision.',
        )}
      </p>
      <button @click=${() => this.download(attempt)}>
        ${this.l('Stáhnout obhajobu', 'Download defence')}
      </button>
      ${!this.draft
        ? html`<button @click=${() => this.start(attempt.caseId)}>
            ${this.l('Zkusit jinou cestu', 'Try a different path')}
          </button>`
        : nothing}
    </article>`;
  }
  guide() {
    const catalog=classroomJourneys(this.lang);
    const teacher=Boolean(this.closest('professor-app'));
    const base=teacher ? catalog.decision : catalog.decisionStudent;
    const saved=this.history.find(item=>item.id===this.activeId);
    const attempt=this.draft || saved;
    const stage=this.draft ? ['first','change','reflect'][this.draft.decisions.length] : saved ? 'portfolio' : 'case';
    let guide=base;
    if(attempt?.decisions.length) {
      const scenario=cases[attempt.caseId];
      const rows=attempt.decisions.map((answer,i)=>{
        const choice=nextStep(scenario,attempt.decisions.slice(0,i)).options.find(item=>item.id===answer.choice);
        const source=scenario.sources.find(item=>item.id===answer.source);
        return {label:this.l('Rozhodnutí','Decision')+' '+(i+1),value:choice.label[this.lang]+' · '+source.title[this.lang]+' · '+previewExcerpt(answer.reason)};
      });
      if(attempt.reflection?.trim()) rows.push({label:this.l('Reflexe','Reflection'),value:previewExcerpt(attempt.reflection)});
      guide={...base,example:{kind:'live',title:scenario.title[this.lang],rows}};
    }
    return html`<ante-module-guide .guide=${guide} .step=${stage}
      audience=${teacher?'teacher':'student'}></ante-module-guide>`;
  }

  render() {
    return html`<div class="wrap" lang=${this.lang}>
      <header class="top">
        <div>
          <h1>${decisionLabLabel(this.lang)}</h1>

        </div>
        <label
          >${this.l('Jazyk případu', 'Case language')}<select
            style="margin:0"
            .value=${this.lang}
            @change=${(e) => {
              this.lang = e.target.value;
            }}
          >
            <option value="cs" ?selected=${this.lang === 'cs'}>Čeština</option>
            <option value="en" ?selected=${this.lang === 'en'}>English</option>
          </select></label
        >
      </header>
      ${this.owner ? this.guide() : nothing}
      ${!this.owner
        ? html`<p>${this.l('Pro vlastní portfolio se přihlaste.', 'Sign in to use your portfolio.')}</p>`
        : html` <div role="status">
              ${this.notice === 'saved'
                ? this.l('Pokus je uložený ve vašem portfoliu.', 'Attempt saved to your portfolio.')
                : this.notice === 'save-error'
                  ? this.l(
                      'Uložení se nepodařilo. Vaše odpovědi jsou zde, uložení můžete zopakovat.',
                      'Could not save. Your answers are still here. Try saving again.',
                    )
                  : this.notice === 'required'
                    ? this.l(
                        'Vyberte odpověď, podklad a doplňte vlastní vysvětlení.',
                        'Choose an answer, a source, and include your own explanation.',
                      )
                    : nothing}
              ${this.localFailed
                ? html`<p>
                    ${this.l(
                      'Prohlížeč nemůže uchovat rozpracovaný pokus po obnovení stránky.',
                      'Your browser cannot keep this draft after a reload.',
                    )}
                  </p>`
                : nothing}
            </div>
            ${this.draft
              ? this.draftView()
              : html`<div class="cases">
                  ${Object.entries(cases).map(
                    ([id, s]) =>
                      html`<article class="card">
                        <div>
                          <p class="field">${s.field[this.lang]}</p>
                          <h2>${s.title[this.lang]}</h2>
                          <p>${s.goal[this.lang]}</p>
                        </div>
                        <button @click=${() => this.start(id)}>
                          ${this.l('Otevřít případ', 'Open case')} · ${s.title[this.lang]}
                        </button>
                      </article>`,
                  )}
                </div>`}
            <section>
              <h2>${this.l('Moje portfolio simulací', 'My simulation portfolio')}</h2>
              ${this.history.length || this.loading || this.historyFailed
                ? nothing
                : html`<p class="muted">
                    ${this.l('Zde se objeví vaše uložené pokusy.', 'Your saved attempts will appear here.')}
                  </p>`}
              ${this.historyFailed
                ? html`<p role="status">
                    ${this.l('Přehled se nepodařilo načíst.', 'The portfolio could not be loaded.')}
                    <button @click=${() => this.loadHistory()}>${this.l('Zkusit znovu', 'Retry')}</button>
                  </p>`
                : nothing}
              <ul class="history">
                ${this.history.map(
                  (item) =>
                    html`<li>
                      <button
                        aria-expanded=${String(item.id === this.activeId)}
                        @click=${() => {
                          this.activeId = this.activeId === item.id ? null : item.id;
                        }}
                      >
                        <span>${cases[item.caseId].title[this.lang]}</span
                        ><span class="muted"
                          >${item.finishedAt?.toDate?.().toLocaleString(this.lang) || ''}</span
                        ></button
                      >${this.activeId === item.id ? this.review(item) : nothing}
                    </li>`,
                )}
              </ul>
              ${this.more
                ? html`<button
                    @click=${() => {
                      this.pageSize += 12;
                      this.loadHistory();
                    }}
                  >
                    ${this.l('Načíst starší pokusy', 'Load earlier attempts')}
                  </button>`
                : nothing}
            </section>`}
    </div>`;
  }
}
customElements.define('decision-lab-view', DecisionLabView);
