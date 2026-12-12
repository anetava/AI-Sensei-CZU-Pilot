import { LitElement, html, css, nothing } from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';
import {
  standardCapacity,
  capacityRange,
  capacityResult,
  capacityEvidence,
  validCapacity,
} from './workshop-capacity.mjs';

export class WorkshopCapacityView extends LitElement {
  static properties = {
    language: { type: String },
    input: { attribute: false },
    attached: { attribute: false },
  };
  static styles = css`
    :host {
      display: block;
      margin: 1.2rem 0;
      color: #182138;
    }
    section {
      border: 1px solid #cdd4e8;
      border-radius: 0.65rem;
      background: #f8f9ff;
      padding: clamp(0.85rem, 3vw, 1.3rem);
    }
    h3,
    h4,
    p {
      margin: 0;
    }
    h3 {
      font-size: 1.08rem;
    }
    p {
      line-height: 1.45;
      margin: 0.45rem 0;
    }
    .controls {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 14rem), 1fr));
      gap: 1.1rem;
      margin: 1rem 0;
    }
    label {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: baseline;
      gap: 0.45rem;
      font-weight: 600;
    }
    label span,
    .summary {
      color: #3836a7;
      font-variant-numeric: tabular-nums;
    }
    input {
      width: 100%;
      margin: 0.3rem 0;
      accent-color: #514bd4;
    }
    figure {
      margin: 0.65rem 0;
      padding: 0.6rem 0;
    }
    .track {
      position: relative;
      height: 1.05rem;
      border-radius: 0.18rem;
      background: #e1e6f4;
    }
    .bar {
      position: absolute;
      height: 100%;
      top: 0;
    }
    .service {
      background: #393979;
    }
    .check {
      background: #6666b5;
    }
    .repair {
      background: #aaa9e8;
    }
    .limit {
      position: absolute;
      top: -0.3rem;
      bottom: -0.3rem;
      width: 0;
      border-left: 3px solid #172033;
      transform: translateX(-1.5px);
    }
    .axis {
      display: flex;
      justify-content: space-between;
      font-size: 0.78rem;
      color: #49566d;
      margin-top: 0.32rem;
    }
    .legend {
      font-size: 0.88rem;
      color: #384357;
    }
    .status {
      font-size: 1rem;
      font-weight: 650;
    }
    .hint {
      font-size: 0.88rem;
      color: #46536b;
    }
    button {
      font: inherit;
      font-weight: 650;
      border: 1px solid #aeb8d4;
      border-radius: 0.45rem;
      padding: 0.45rem 0.7rem;
      background: white;
      color: #35358b;
      cursor: pointer;
    }
    :focus-visible {
      outline: 3px solid #4f46e5;
      outline-offset: 3px;
    }
    .actions {
      display: flex;
      gap: 0.5rem;
      flex-wrap: wrap;
      margin-top: 0.7rem;
    }
    button:disabled {
      opacity: 0.6;
      cursor: default;
    }
  `;
  constructor() {
    super();
    this.language = 'cs';
    this.input = standardCapacity;
    this.attached = null;
  }
  l(cs, en) {
    return this.language === 'en' ? en : cs;
  }
  send(name, input) {
    this.dispatchEvent(new CustomEvent(name, { detail: input, bubbles: true, composed: true }));
  }
  control(key, label) {
    const value = this.input[key],
      range = capacityRange[key];
    return html`<div>
      <label for=${key}>${label}<span>${value} min</span></label>
      <input
        id=${key}
        type="range"
        min=${range.min}
        max=${range.max}
        step=${range.step}
        .value=${String(value)}
        aria-valuetext=${value + ' min'}
        @input=${(event) =>
          this.send('capacity-change', { ...this.input, [key]: Number(event.target.value) })}
      />
    </div>`;
  }
  render() {
    const settings = this.input,
      result = capacityResult(settings);
    const attached = validCapacity(this.attached),
      same =
        attached &&
        this.attached.available === settings.available &&
        this.attached.repair === settings.repair;
    const margin =
      result.margin < 0
        ? this.l('Schází', 'Shortfall') + ' ' + -result.margin + ' min'
        : result.margin > 0
          ? this.l('Zbývá', 'Spare time') + ' ' + result.margin + ' min'
          : this.l('Čas vychází přesně.', 'Exactly enough time.');
    return html`<section aria-labelledby="model-title">
      <h3 id="model-title">${this.l('Experiment s kapacitou dílny', 'Workshop capacity experiment')}</h3>
      <p class="hint">
        ${this.l(
          'Výpočet můžete přiložit jako podklad ke své aktuální volbě. Změňte čas do zavření nebo délku opravy. Jeden mechanik dokončí A (60 min), prohlédne B (30 min) a opraví B. Model předpokládá dostupný díl a žádné přestávky.',
          'Attach this calculation as evidence for your current decision. Try changing the time until closing or the repair duration. One mechanic services A (60 min), inspects B (30 min) and repairs B. The model assumes the part is in stock and no breaks are taken.',
        )}
      </p>
      <div class="controls">
        ${this.control('available', this.l('Čas do zavření', 'Time until closing'))}
        ${this.control('repair', this.l('Délka opravy B', 'Repair time for B'))}
      </div>
      <figure aria-label=${this.l('Časová osa práce v minutách', 'Timeline of work in minutes')}>
        <div class="track" aria-hidden="true">
          <span class="bar service" style="left:0;width:33.333333%"></span
          ><span class="bar check" style="left:33.333333%;width:16.666667%"></span>
          <span class="bar repair" style=${'left:50%;width:' + (settings.repair / 180) * 100 + '%'}></span
          ><i class="limit" style=${'left:' + (settings.available / 180) * 100 + '%'}></i>
        </div>
        <div class="axis" aria-hidden="true"><span>0</span><span>90</span><span>180 min</span></div>
        <figcaption class="legend">
          ${this.l('Údržba A', 'Service A')} 0–60 · ${this.l('Prohlídka B', 'Inspection B')}
          60–${result.beforeRepair} · ${this.l('Oprava B', 'Repair B')}
          ${result.beforeRepair}–${result.required} min.
          ${this.l('Černá ryska: zavření', 'Black marker: closing')} ${settings.available} min.
        </figcaption>
      </figure>
      <p class="status" role="status">
        ${this.l('Potřebný čas', 'Time required')} ${result.required} min. ${margin}
      </p>
      <div class="actions">
        <button type="button" ?disabled=${same} @click=${() => this.send('capacity-attach', { ...settings })}>
          ${this.l('Přiložit výpočet k rozhodnutí', 'Attach calculation to decision')}
        </button>
        <button type="button" @click=${() => this.send('capacity-change', { ...standardCapacity })}>
          ${this.l('Původní hodnoty', 'Original values')}
        </button>
      </div>
      ${attached
        ? html`<p class="hint">
              <strong>${this.l('Přiložený výpočet', 'Attached calculation')}</strong><br />${capacityEvidence(
                this.attached,
                this.language,
              )}
            </p>
            <button type="button" @click=${() => this.send('capacity-remove', null)}>
              ${this.l('Odebrat výpočet', 'Remove calculation')}
            </button>`
        : nothing}
    </section>`;
  }
}
customElements.define('workshop-capacity-view', WorkshopCapacityView);
