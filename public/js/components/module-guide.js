import {workedExample} from '../shared/worked-examples.mjs';
import {LitElement, html, css, nothing} from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';

function localMedia(media) {
  if (!media || !media.alt || !/^\/(?!\/)[\w/.%-]+\.(?:webp|jpe?g|png)$/i.test(media.src || '')) return null;
  try {
    const url = new URL(media.src, location.origin);
    return url.origin === location.origin ? {src: url.pathname, alt: media.alt} : null;
  } catch { return null; }
}

export class ModuleGuide extends LitElement {
  static properties = {
    guide: {attribute: false},
    step: {type: String},
    audience: {type: String},
    compact: {type: Boolean, reflect: true},
  };

  static styles = css`
    :host {
      display: block; min-inline-size: 0; container-type: inline-size;
      font: 400 .94rem/1.48 var(--studio-sans, "Segoe UI", sans-serif);
      --paper: #fff; --ink: #271f38; --muted: #574e65; --line: #ded8e5;
      --accent: #6133ad; --tint: #f5f0ff; --sample: #fcfaf5; --note: #766135;
      color: var(--ink); margin-block: .65rem 1.15rem; overflow-wrap: anywhere;
    }
    :host-context([data-theme="dark"]) {
      --paper: #262230; --ink: #f4effb; --muted: #d0c6d9; --line: #574d65;
      --accent: #ccb0ff; --tint: #36294b; --sample: #312e2c; --note: #e2c997;
    }
    *, *::before, *::after { box-sizing: border-box; }
    p, ol, dl, dt, dd { margin: 0; }
    .guide { display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(15rem,.85fr);
      background: var(--paper); border: 1px solid var(--line); border-radius: .85rem;
      box-shadow: 0 2px 6px #21153108; overflow: hidden; }
    .work, .sample { padding: clamp(.9rem, 2cqi, 1.5rem); min-width: 0; }
    .location { display: flex; flex-wrap: wrap; align-items: baseline; gap: .35rem .7rem;
      font-size: .79rem; font-weight: 700; color: var(--muted); }
    .position { padding: .18rem .48rem; border-radius: .3rem; background: var(--tint);
      color: var(--accent); font-size: .72rem; white-space: nowrap; letter-spacing: .015em; }
    .action { margin: .45rem 0 .22rem; font-size: clamp(1.13rem, 2.2cqi, 1.5rem);
      line-height: 1.21; font-weight: 750; letter-spacing: -.025em; color: var(--ink); }
    .task { color: var(--ink); }
    ol { display: flex; flex-wrap: wrap; gap: .25rem .4rem; list-style: none; padding: 0; margin-block-start: .7rem; }
    li { display: inline-flex; gap: .4rem; align-items: baseline; font-size: .78rem; color: var(--muted); }
    li+li::before { content: '›'; color: var(--muted); }
    li[aria-current="step"] { color: var(--accent); font-weight: 750; }
    .roles { display: grid; gap: .22rem; border-top: 1px solid var(--line); margin-top: .75rem; padding-top: .65rem; }
    .roles div { display: grid; grid-template-columns: minmax(4.5rem, auto) 1fr; gap: .5rem; }
    .roles dt, .sample dt { font-weight: 700; }
    .roles dt, .roles dd { font-size: .82rem; }
    .roles dd, .note { color: var(--muted); }
    .sample { background: var(--sample); border-inline-start: 1px solid var(--line); }
    .sample-label { font-weight: 750; color: var(--note); font-size: .73rem; letter-spacing: .055em; text-transform: uppercase; }
    .sample-title { font-weight: 740; font-size: 1.05rem; line-height: 1.32; margin: .25rem 0 .55rem; }
    .with-photo { display: grid; grid-template-columns: minmax(0,1fr) clamp(4rem,9cqi,8rem); align-items: start; gap: .8rem; }
    img { width: 100%; aspect-ratio: 1.22; border-radius: .4rem; object-fit: cover; }
    .sample dl { display: grid; gap: .4rem; }
    .sample dt { display: inline; font-size: .8rem; margin-inline-end: .45rem; color: var(--muted); }
    .sample dd { display: inline; font-size: .86rem; }
    details { margin-top: .38rem; } summary { cursor: pointer; color: var(--accent); font-weight: 700; font-size: .81rem; width: fit-content; padding: .22rem 0; }
    summary:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }
    .artifact {display:inline-block;color:var(--accent);font-weight:700;font-size:.8rem;margin-top:.5rem;text-underline-offset:.17em}.artifact:focus-visible {outline:2px solid currentColor;outline-offset:3px}
    .note { font-size: .77rem; margin-top: .45rem; }
    :host([compact]) .work, :host([compact]) .sample { padding-block: .8rem; }
    :host([compact]) .action { font-size: 1.1rem; } :host([compact]) ol { margin-block-start: .4rem; }
    @container (max-width: 690px) {
      .guide { grid-template-columns: 1fr; }
      .sample { border-inline-start: 0; border-top: 1px solid var(--line); }
      .with-photo { grid-template-columns: minmax(0,1fr) 5rem; }
      .work,.sample { padding: .9rem 1rem; }
    }
    @media print { :host { break-inside: avoid; } .guide { box-shadow: none; } }
  `;

  willUpdate(changed) {
    if ((changed.has('guide') && changed.get('guide')?.id !== this.guide?.id) || changed.has('audience')) {
      this.renderRoot?.querySelectorAll('details[open]').forEach(node => { node.open = false; });
    }
  }

  _rows(rows) {
    return html`<dl>${rows.map(row => html`<div><dt>${row.label}</dt><dd>${row.value}</dd></div>`)}</dl>`;
  }

  render() {
    const guide = this.guide;
    if (!guide?.steps?.length || !guide.example) return nothing;
    const index = guide.steps.findIndex(item => item.id === this.step);
    const current = index < 0 ? null : guide.steps[index];
    const en = guide.language === 'en';
    const roles = [
      {label: guide.teacherLabel || (en ? 'Teacher' : 'Učitel'), text: guide.teacher},
      {label: guide.learnerLabel || 'Student', text: guide.learner},
    ];
    if (this.audience === 'student') roles.reverse();
    const example = guide.example;
    const rows = (example.rows || []).filter(row => row?.value !== '' && row?.value != null);
    const visible = rows.length > 3 ? 2 : rows.length;
    const photo = localMedia(example.media);
    const artifact=example.kind==='live' ? null : workedExample(guide.id,guide.language || 'cs');
    const sampleLabel = example.kind === 'live' ? (en ? 'Preview of your work' : 'Náhled z vaší práce') : (en ? 'Illustrative outcome' : 'Modelová ukázka výsledku');
    return html`<section class="guide" aria-label=${(en ? 'Workflow · ' : 'Průběh · ') + guide.title} lang=${en ? 'en' : 'cs'}>
      <div class="work">
        <p class="location"><span>${guide.title}</span>${current ? html`<span class="position">${en ? 'Step' : 'Krok'} ${index + 1} ${en ? 'of' : 'z'} ${guide.steps.length}</span>` : nothing}</p>
        <p class="action">${current?.label || (en ? 'Workflow' : 'Postup práce')}</p>
        ${current ? html`<p class="task">${current.task}</p>` : nothing}
        <ol aria-label=${en ? 'Module steps' : 'Kroky v tomto modulu'}>${guide.steps.map(item => html`<li aria-current=${item === current ? 'step' : nothing}>${item.label}</li>`)}</ol>
        <dl class="roles">${roles.filter(role => role.text).map(role => html`<div><dt>${role.label}</dt><dd>${role.text}</dd></div>`)}</dl>
      </div>
      <aside class="sample" aria-label=${sampleLabel}>
        <p class="sample-label">${example.label || sampleLabel}</p>
        <p class="sample-title">${example.title}</p>
        <div class=${photo ? 'with-photo' : ''}><div>${this._rows(rows.slice(0,visible))}
          ${rows.length > visible ? html`<details><summary>${en ? 'Full example' : 'Celá ukázka'}</summary>${this._rows(rows.slice(visible))}</details>` : nothing}
        </div>${photo ? html`<img src=${photo.src} alt=${photo.alt} loading="lazy">` : nothing}</div>
        ${artifact ? html`<a class="artifact" href=${artifact.href} target="_blank" rel="noopener noreferrer">${artifact.label} <span aria-hidden="true">↗︎</span></a>` : nothing}
        ${example.note ? html`<p class="note">${example.note}</p>` : nothing}
      </aside>
    </section>`;
  }
}
if (!customElements.get('ante-module-guide')) customElements.define('ante-module-guide', ModuleGuide);
