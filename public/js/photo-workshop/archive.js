import { LitElement, html, nothing } from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import { repeat } from 'https://cdn.jsdelivr.net/npm/lit-html@3.3.3/directives/repeat.js';
import {
    collection,
    onSnapshot,
    query,
    where,
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { auth, db } from '../firebase-init.js';
import { practicalResult } from './legacy-photo.js';

function time(value) {
    if (typeof value?.toMillis === 'function') return value.toMillis();
    const milliseconds = value ? new Date(value).getTime() : 0;
    return Number.isFinite(milliseconds) ? milliseconds : 0;
}
function date(value) {
    const milliseconds = time(value);
    return milliseconds ? new Date(milliseconds).toLocaleString('cs-CZ', { dateStyle: 'short', timeStyle: 'short' }) : '';
}
function byNewest(rows, field) {
    return rows.docs.map(doc => ({ ...doc.data(), id: doc.id })).sort((a,b) => time(b[field])-time(a[field]));
}

class TrainingArchive extends LitElement {
    static properties = {
        groupId: {},
        teacher: { type: Boolean },
        students: { attribute: false },
        review: { attribute: false },
        open: { state: true },
        sessions: { state: true },
        rows: { state: true },
        selected: { state: true },
        failed: { state: true },
        expanded: { state: true },
    };
    createRenderRoot() {
        return this;
    }
    willUpdate(changes) {
        if (changes.has('groupId') || changes.has('open')) this.watch();
    }
    disconnectedCallback() {
        this.stop?.();
        this.answerStop?.();
        this.epoch = null;
        super.disconnectedCallback();
    }
    watch() {
        this.expanded = new Set();
        this.stop?.();
        this.answerStop?.();
        this.selected = '';
        this.sessions = [];
        this.rows = [];
        this.failed = false;
        const epoch = (this.epoch = Symbol()),
            uid = auth.currentUser?.uid;
        if (!this.open || !uid || (this.teacher && !this.groupId)) return;
        const current = () => this.isConnected && this.epoch === epoch && uid === auth.currentUser?.uid;
        const ref = this.teacher
            ? query(collection(db, 'practical_sessions'), where('groupId', '==', this.groupId))
            : query(collection(db, 'practical_submissions'), where('studentId', '==', uid));
        this.stop = onSnapshot(
            ref,
            (snap) => {
                if (!current()) return;
                if (this.teacher) {
                    this.sessions = byNewest(snap, 'startTime').filter((s) => s.status !== 'active');
                    if (!this.sessions.some((s) => s.id === this.selected))
                        this.selectSession(this.sessions[0]?.id || '');
                } else this.rows = byNewest(snap, 'submittedAt');
            },
            () => {
                if (current()) this.failed = true;
            },
        );
    }
    selectSession(id) {
        this.answerStop?.();
        this.selected = id;
        this.rows = [];
        this.failed = false;
        if (!id) return;
        const epoch = this.epoch;
        this.answerStop = onSnapshot(
            query(collection(db, 'practical_submissions'), where('sessionId', '==', id)),
            (snap) => {
                if (this.epoch === epoch && this.selected === id) this.rows = byNewest(snap, 'submittedAt');
            },
            () => {
                if (this.epoch === epoch && this.selected === id) this.failed = true;
            },
        );
    }
    render() {
        const label = this.teacher ? 'Archiv ukončených výcviků' : 'Moje odevzdané fotografie';
        return html`<section class="rounded-xl bg-white border border-slate-200 p-4">
            <button
                type="button"
                class="font-semibold text-indigo-700"
                aria-expanded=${String(!!this.open)}
                @click=${() => (this.open = !this.open)}
            >
                ${label}
            </button>
            ${this.open
                ? html`<div class="space-y-3 mt-4">
                      ${this.teacher && this.sessions.length
                          ? html`<label class="block"
                                >Ukončený výcvik<select
                                    class="block w-full border p-2"
                                    @change=${(e) => this.selectSession(e.target.value)}
                                >
                                    ${this.sessions.map(
                                        (s) =>
                                            html`<option value=${s.id} ?selected=${s.id === this.selected}>
                                                ${date(s.startTime)} · ${s.task || s.activeTask || 'Výcvik'}
                                            </option>`,
                                    )}
                                </select></label
                            >`
                          : nothing}
                      ${this.failed
                          ? html`<p role="alert">
                                Archiv se nepodařilo načíst. <button @click=${this.watch}>Načíst znovu</button>
                            </p>`
                          : !this.rows.length
                            ? html`<p>Žádné odevzdané fotografie.</p>`
                            : repeat(
                                  this.rows,
                                  (r) => r.id,
                                  (r) => {
                                      const result = practicalResult(r);
                                      const student = (this.students || []).find((s) => s.id === r.studentId);
                                      const name = this.teacher ? (student?.name || 'Student') + ' · ' : '';
                                      const assessment = result.humanReview
                                          ? 'Hodnocení učitele'
                                          : result.status === 'evaluated'
                                            ? 'Hodnocení AI'
                                            : 'Čeká na posouzení';
                                      return html`<details
                                          class="p-3 border rounded-xl"
                                          @toggle=${(e) => {
                                              const open = new Set(this.expanded);
                                              if (e.currentTarget.open) open.add(r.id);
                                              else open.delete(r.id);
                                              this.expanded = open;
                                          }}
                                      >
                                          <summary>
                                              ${name}${date(r.submittedAt)} · ${assessment} ${result.grade || ''}
                                          </summary>
                                          ${r.task ? html`<p class="font-semibold">${r.task}</p>` : nothing}
                                          ${this.expanded?.has(r.id)
                                              ? html`<practical-photo
                                                    .path=${r.storagePath}
                                                    .legacyUrl=${r.imageUrl}
                                                    label="Odevzdaná fotografie"
                                                ></practical-photo>`
                                              : nothing}
                                          <p class="whitespace-pre-wrap">${result.feedback || ''}</p>
                                          ${this.teacher ? this.review(r) : nothing}
                                      </details>`;
                                  },
                              )}
                  </div>`
                : nothing}
        </section>`;
    }
}
customElements.define('training-archive', TrainingArchive);
