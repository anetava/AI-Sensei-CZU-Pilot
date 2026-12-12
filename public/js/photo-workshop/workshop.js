import { LitElement, html, nothing } from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import { repeat } from 'https://cdn.jsdelivr.net/npm/lit-html@3.3.3/directives/repeat.js';
import {
    collection,
    doc,
    getDoc,
    getDocs,
    onSnapshot,
    orderBy,
    query,
    runTransaction,
    serverTimestamp,
    writeBatch,
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { auth, db } from '../firebase-init.js';
import { Localized } from '../utils/localization-mixin.js';
import { translationService } from '../utils/translation-service.js';
import { photoLabels } from './labels.mjs';
import { preparePhoto, saveResponse } from './store.js';

const input = 'block w-full rounded-xl border border-slate-300 p-3 text-slate-900 bg-white';
const button = 'rounded-xl border border-indigo-300 px-4 py-2 font-semibold text-indigo-800 bg-white';
const primary = 'rounded-xl bg-indigo-600 px-4 py-2 font-semibold text-white';
const card = 'space-y-4 rounded-2xl bg-white border border-slate-200 p-5';
class PhotoPanel extends Localized(LitElement) {
    createRenderRoot() {
        return this;
    }
    get l() {
        return photoLabels(translationService.currentLanguage);
    }
    errorMessage(e) {
        return e.message === 'stale' ? this.l.stale : this.l.failed;
    }
}

class PhotoWorkshop extends PhotoPanel {
    static properties = {
        groupId: {},
        host: {},
        teacher: { type: Boolean },
        tasks: { state: true },
        selected: { state: true },
        creating: { state: true },
        jpeg: { state: true },
        busy: { state: true },
        message: { state: true },
        failed: { state: true },
    };
    get tasksRef() {
        return collection(db, 'groups', this.groupId, 'workshopHosts', this.host, 'photos');
    }
    willUpdate() {
        const scope = JSON.stringify([auth.currentUser?.uid, this.groupId, this.host, this.teacher]);
        if (scope === this.scope) return;
        this.scope = scope;
        this.stop?.();
        this.tasks = null;
        this.selected = '';
        this.creating = false;
        this.jpeg = '';
        this.busy = false;
        this.message = '';
        this.failed = false;
        this.imageRequest = 0;
        if (!this.groupId || !this.host || !auth.currentUser) return;
        this.stop = onSnapshot(
            query(this.tasksRef, orderBy('createdAt', 'desc')),
            (snap) => {
                if (this.scope !== scope) return;
                this.tasks = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
                if (!this.tasks.some((task) => task.id === this.selected)) this.selected = this.tasks[0]?.id || '';
            },
            () => {
                if (this.scope === scope) {
                    this.tasks = [];
                    this.failed = true;
                }
            },
        );
    }
    disconnectedCallback() {
        this.stop?.();
        this.scope = null;
        super.disconnectedCallback();
    }
    async choosePhoto(event, sample = false) {
        const scope = this.scope,
            token = ++this.imageRequest,
            form = event.currentTarget.closest('form');
        this.jpeg = '';
        this.message = this.l.working;
        this.busy = true;
        try {
            let file = event.target.files?.[0];
            if (sample) {
                const response = await fetch('/workshop-joint.jpg');
                if (!response.ok) throw Error('file');
                file = new File([await response.blob()], 'workshop-joint.jpg', { type: 'image/jpeg' });
            }
            const jpeg = await preparePhoto(file);
            if (this.scope !== scope || this.imageRequest !== token) return;
            if (sample) {
                form.elements.title.value = this.l.sampleTitle;
                form.elements.prompt.value = this.l.samplePrompt;
                form.elements.alt.value = this.l.sampleAlt;
            }
            this.jpeg = jpeg;
            this.message = '';
        } catch {
            if (this.scope === scope && this.imageRequest === token) this.message = this.l.fileError;
        } finally {
            if (this.scope === scope && this.imageRequest === token) this.busy = false;
        }
    }
    async publish(event) {
        event.preventDefault();
        if (this.busy) return;
        const form = event.currentTarget,
            values = new FormData(form);
        const data = Object.fromEntries(['title', 'alt', 'prompt'].map((key) => [key, values.get(key).trim()]));
        if (!this.jpeg || Object.values(data).some((v) => !v)) {
            this.message = this.l.imageMissing;
            return;
        }
        const scope = this.scope,
            ref = doc(this.tasksRef),
            batch = writeBatch(db);
        this.busy = true;
        batch.set(ref, { ...data, createdAt: serverTimestamp(), closed: false });
        batch.set(doc(ref, 'material', 'image'), { jpeg: this.jpeg });
        try {
            await batch.commit();
            if (this.scope === scope) {
                this.selected = ref.id;
                this.creating = false;
                this.jpeg = '';
                this.message = '';
                form.reset();
            }
        } catch (e) {
            if (this.scope === scope) this.message = this.errorMessage(e);
        } finally {
            if (this.scope === scope) this.busy = false;
        }
    }
    newTask() {
        const l = this.l;
        return html`<form class="space-y-3" @submit=${this.publish}>
            <label
                >${l.ownPhoto}<input
                    class=${input}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    @change=${(e) => this.choosePhoto(e)}
            /></label>
            <button
                type="button"
                class=${button}
                ?disabled=${this.busy}
                @click=${(e) => this.choosePhoto(e, true)}
            >
                ${l.sample}
            </button>
            ${this.jpeg
                ? html`<img
                      alt=""
                      style="max-height:14rem;max-width:100%"
                      src=${'data:image/jpeg;base64,' + this.jpeg}
                  />`
                : nothing}
            <label class="block">${l.title}<input class=${input} name="title" required maxlength="140" /></label>
            <label class="block">${l.alt}<textarea class=${input} name="alt" required maxlength="400"></textarea></label>
            <label class="block"
                >${l.prompt}<textarea class=${input} name="prompt" required maxlength="1600"></textarea>
            </label>
            <button class=${primary} ?disabled=${this.busy || !this.jpeg}>${l.publish}</button>
        </form>`;
    }
    render() {
        const l = this.l,
            task = this.tasks?.find((t) => t.id === this.selected);
        if (!this.groupId || !this.host) return nothing;
        return html`<section class=${card}>
            <h2 class="text-xl font-bold">${l.heading}</h2>
            ${this.failed
                ? html`<p role="alert">
                      ${l.failed}
                      <button
                          class=${button}
                          @click=${() => {
                              this.scope = null;
                              this.requestUpdate();
                          }}
                      >
                          ${l.retry}
                      </button>
                  </p>`
                : this.tasks === null
                  ? l.loading
                  : html`
                        ${this.tasks.length
                            ? html`<label class="block"
                                  >${l.tasks}<select
                                      class=${input}
                                      .value=${this.creating ? '' : this.selected}
                                      @change=${(e) => {
                                          this.selected = e.target.value;
                                          this.imageRequest++;
                                          this.busy = false;
                                          this.creating = false;
                                          this.jpeg = '';
                                          this.message = '';
                                      }}
                                  >
                                      <option value="" disabled>${l.select}</option>
                                      ${this.tasks.map(
                                          (t) =>
                                              html`<option
                                                  value=${t.id}
                                                  ?selected=${t.id === this.selected && !this.creating}
                                              >
                                                  ${t.title} · ${t.closed ? l.closed : l.open}
                                              </option>`,
                                      )}
                                  </select></label
                              >`
                            : html`<p>${l.empty}</p>`}
                        ${this.teacher && !this.creating
                            ? html`<button
                                  class=${button}
                                  @click=${() => {
                                      this.creating = true;
                                      this.jpeg = '';
                                      this.message = '';
                                  }}
                              >
                                  ${l.create}
                              </button>`
                            : nothing}
                        ${this.teacher && this.creating
                            ? this.newTask()
                            : task
                              ? repeat(
                                    [task],
                                    (t) => this.scope + t.id,
                                    (t) =>
                                        html`<photo-exercise
                                            .task=${t}
                                            .taskRef=${doc(this.tasksRef, t.id)}
                                            .teacher=${this.teacher}
                                        ></photo-exercise>`,
                                )
                              : nothing}
                    `}${this.message ? html`<p role="status">${this.message}</p>` : nothing}
        </section>`;
    }
}
customElements.define('photo-workshop', PhotoWorkshop);

class PhotoExercise extends PhotoPanel {
    static properties = {
        task: { attribute: false },
        taskRef: { attribute: false },
        teacher: { type: Boolean },
        jpeg: { state: true },
        rows: { state: true },
        inspected: { state: true },
        history: { state: true },
        draft: { state: true },
        zone: { state: true },
        message: { state: true },
        busy: { state: true },
        failed: { state: true },
    };
    connectedCallback() {
        super.connectedCallback();
        this.watchExercise();
    }
    watchExercise() {
        this.stop?.();
        this.pictureStop?.();
        this.scope = null;
        const generation = (this.generation = Symbol()),
            uid = auth.currentUser.uid,
            task = this.taskRef;
        this.rows = null;
        this.jpeg = '';
        this.draft = null;
        this.history = [];
        this.zone = -1;
        this.message = '';
        this.failed = false;
        const valid = () => this.generation === generation && auth.currentUser?.uid === uid;
        const fail = () => {
            if (valid()) {
                this.failed = true;
                this.jpeg = '';
                this.rows = null;
                this.history = [];
            }
        };
        this.pictureStop = onSnapshot(
            doc(task, 'material', 'image'),
            (snap) => {
                if (!valid()) return;
                if (!snap.exists()) {
                    fail();
                    return;
                }
                this.jpeg = snap.data().jpeg;
            },
            fail,
        );
        const answers = collection(task, 'answers');
        this.stop = onSnapshot(
            this.teacher ? answers : doc(answers, uid),
            (snap) => {
                if (!valid()) return;
                this.rows = this.teacher
                    ? snap.docs.map((d) => ({ ...d.data(), id: d.id }))
                    : snap.exists()
                      ? [{ ...snap.data(), id: uid }]
                      : [];
                if (!this.rows.some((row) => row.id === this.inspected)) this.inspected = this.rows[0]?.id || '';
                this.loadDetails();
            },
            fail,
        );
    }
    disconnectedCallback() {
        this.generation = null;
        this.stop?.();
        this.pictureStop?.();
        this.scope = null;
        super.disconnectedCallback();
    }
    async loadDetails() {
        const row = this.rows.find((r) => r.id === this.inspected);
        const key = JSON.stringify([this.inspected, row?.attempt, row?.state]);
        if (this.scope === key) return;
        this.scope = key;
        this.history = [];
        this.draft = null;
        this.zone = -1;
        this.message = '';
        const generation = this.generation,
            uid = auth.currentUser?.uid;
        const valid = () => this.scope === key && this.generation === generation && auth.currentUser?.uid === uid;
        try {
            if (row?.previous) {
                const list = await getDocs(
                    query(collection(this.taskRef, 'answers', row.id, 'history'), orderBy('attempt')),
                );
                if (valid()) this.history = list.docs.map((s) => s.data());
            }
            if (!this.teacher && (!row || row.state === 'revise')) {
                const stored = (await getDoc(doc(this.taskRef, 'drafts', uid))).data();
                if (!valid()) return;
                const current = stored?.attempt === (row?.attempt || 0) + 1;
                this.draft = current
                    ? stored
                    : {
                          observation: row?.observation || '',
                          action: row?.action || '',
                          zone: row?.zone ?? -1,
                          version: stored?.version || 0,
                      };
                this.zone = this.draft.zone;
            }
        } catch {
            if (valid()) this.failed = true;
        }
    }
    async perform(operation) {
        if (this.busy) return;
        const generation = this.generation;
        this.busy = true;
        this.message = '';
        try {
            await operation();
        } catch (e) {
            if (this.generation === generation) this.message = this.errorMessage(e);
        } finally {
            if (this.generation === generation) this.busy = false;
        }
    }
    async save(event, submit) {
        event.preventDefault();
        const form = event.currentTarget.closest('form'),
            data = new FormData(form);
        const value = {
            zone: this.zone,
            observation: data.get('observation').trim(),
            action: data.get('action').trim(),
        };
        if (submit && (value.zone < 0 || !value.observation || !value.action)) {
            this.message = this.l.required;
            return;
        }
        const user = auth.currentUser,
            attempt = (this.rows[0]?.attempt || 0) + 1,
            version = this.draft.version,
            key = this.scope;
        await this.perform(async () => {
            await saveResponse(
                db,
                this.taskRef,
                user.uid,
                (user.displayName || user.uid).slice(0, 160),
                value,
                attempt,
                version,
                submit,
            );
            if (!submit && this.isConnected && this.scope === key) {
                this.draft = { ...value, version: version + 1 };
                this.message = this.l.saved;
            }
        });
    }
    async review(event, row) {
        event.preventDefault();
        const data = new FormData(event.currentTarget),
            feedback = data.get('feedback').trim(),
            state = event.submitter?.value;
        if (!feedback || !['revise', 'accepted'].includes(state)) {
            this.message = this.l.needFeedback;
            return;
        }
        const answer = doc(this.taskRef, 'answers', row.id);
        await this.perform(() =>
            runTransaction(db, async (tx) => {
                const current = (await tx.get(answer)).data();
                if (current?.state !== 'submitted' || current.attempt !== row.attempt) throw Error('stale');
                tx.update(answer, { state, feedback, reviewedAt: serverTimestamp() });
            }),
        );
    }
    toggleClosed() {
        const ref = this.taskRef,
            closed = this.task.closed;
        return this.perform(() =>
            runTransaction(db, async (tx) => {
                if ((await tx.get(ref)).data()?.closed !== closed) throw Error('stale');
                tx.update(ref, { closed: !closed });
            }),
        );
    }
    picture(zone, editable) {
        const l = this.l;
        return html`<div style="position:relative;width:fit-content;max-width:100%;margin:auto">
                <img
                    src=${'data:image/jpeg;base64,' + this.jpeg}
                    alt=${this.task.alt}
                    style="display:block;width:auto;max-width:100%;max-height:30rem"
                />
                <div
                    role="group"
                    aria-label=${l.pick}
                    style="position:absolute;inset:0;display:grid;grid-template-columns:repeat(3,1fr);grid-template-rows:repeat(3,1fr)"
                >
                    ${l.zones.map((name, i) =>
                        editable
                            ? html`<button
                                  type="button"
                                  aria-label=${name}
                                  aria-pressed=${zone === i}
                                  style="border:1px solid rgba(255,255,255,.55);background:transparent"
                                  @click=${() => {
                                      this.zone = i;
                                  }}
                              >
                                  ${zone === i ? this.marker() : nothing}
                              </button>`
                            : html`<span aria-hidden="true" style="display:grid;place-items:center"
                                  >${zone === i ? this.marker() : nothing}</span
                              >`,
                    )}
                </div>
            </div>
            <p>${editable ? l.pick : ''} ${zone >= 0 ? l.zones[zone] : ''}</p>`;
    }
    marker() {
        return html`<span
            aria-hidden="true"
            style="display:inline-grid;place-items:center;border:3px solid white;background:#4338ca;color:white;border-radius:50%;width:2rem;height:2rem"
            >●</span
        >`;
    }
    record(row) {
        const l = this.l;
        return html`<h4 class="font-bold">${l.attempt} ${row.attempt} · ${l[row.state]}</h4>
            <p><strong>${l.pick}</strong> · ${l.zones[row.zone]}</p>
            <p class="whitespace-pre-wrap"><strong>${l.observation}</strong><br />${row.observation}</p>
            <p class="whitespace-pre-wrap"><strong>${l.action}</strong><br />${row.action}</p>
            ${row.feedback
                ? html`<p class="whitespace-pre-wrap"><strong>${l.feedback}</strong><br />${row.feedback}</p>`
                : nothing}`;
    }
    render() {
        const l = this.l;
        if (this.failed)
            return html`<p role="alert">
                ${l.failed} <button type="button" class=${button} @click=${this.watchExercise}>${l.retry}</button>
            </p>`;
        if (!this.jpeg || !this.rows) return html`<p>${l.loading}</p>`;
        const row = this.rows.find((r) => r.id === this.inspected);
        const editable = !this.teacher && !this.task.closed && (!row || row.state === 'revise') && !!this.draft;
        return html`<article class="space-y-4">
            <h3 class="font-bold text-lg">${this.task.title}</h3>
            <p class="whitespace-pre-wrap">${this.task.prompt}</p>
            ${this.teacher
                ? html`<button class=${button} ?disabled=${this.busy} @click=${this.toggleClosed}>
                          ${this.task.closed ? l.reopen : l.close}
                      </button>
                      ${this.rows.length
                          ? html`<label class="block"
                                >${l.responses}<select
                                    class=${input}
                                    @change=${(e) => {
                                        this.inspected = e.target.value;
                                        this.loadDetails();
                                    }}
                                >
                                    ${this.rows.map(
                                        (r) =>
                                            html`<option value=${r.id} ?selected=${this.inspected === r.id}>
                                                ${r.name} · ${l[r.state]}
                                            </option>`,
                                    )}
                                </select></label
                            >`
                          : html`<p>${l.none}</p>`}`
                : nothing}
            ${this.picture(editable ? this.zone : (row?.zone ?? -1), editable)} ${row ? this.record(row) : nothing}
            ${this.history.length
                ? html`<details>
                      <summary>${l.history}</summary>
                      ${this.history.map((r) => html`<div class="my-4 space-y-2">${this.record(r)}</div>`)}
                  </details>`
                : nothing}
            ${editable
                ? html`<form class="space-y-3" @submit=${(e) => this.save(e, true)}>
                      <label class="block"
                          >${l.observation}<textarea
                              class=${input}
                              name="observation"
                              required
                              maxlength="1600"
                              .value=${this.draft.observation}
                          ></textarea>
                      </label>
                      <label class="block"
                          >${l.action}<textarea
                              class=${input}
                              name="action"
                              required
                              maxlength="1600"
                              .value=${this.draft.action}
                          ></textarea>
                      </label>
                      <button
                          class=${button}
                          type="button"
                          ?disabled=${this.busy}
                          @click=${(e) => this.save(e, false)}
                      >
                          ${l.save}
                      </button>
                      <button class=${primary} ?disabled=${this.busy}>${l.send}</button>
                  </form>`
                : nothing}
            ${this.teacher && row?.state === 'submitted'
                ? repeat(
                      [row],
                      (r) => r.id + ':' + r.attempt,
                      (r) =>
                          html`<form @submit=${(e) => this.review(e, r)} class="space-y-3">
                              <label class="block"
                                  >${l.feedback}<textarea
                                      class=${input}
                                      required
                                      name="feedback"
                                      maxlength="2000"
                                  ></textarea>
                              </label>
                              <button class=${button} value="revise" ?disabled=${this.busy || this.task.closed}>
                                  ${l.return}
                              </button>
                              <button class=${primary} value="accepted" ?disabled=${this.busy}>${l.accept}</button>
                          </form>`,
                  )
                : nothing}
            ${this.message ? html`<p role="status">${this.message}</p>` : nothing}
        </article>`;
    }
}
customElements.define('photo-exercise', PhotoExercise);
