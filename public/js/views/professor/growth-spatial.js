import {workplaceTemplates, geometry, fmt, pointText, evaluateLayout} from '../../xr/scene.mjs';
import {paintRoom} from '../../xr/renderer.mjs';

const restaurant=workplaceTemplates.restaurant;
const [table,cart,hatch]=restaurant.objects;
const routes=restaurant.routes;
const scenario='Upravte stůl a vozík tak, aby host došel od vstupu k místu a obsluha od výdeje k servisnímu bodu. Na každé straně osy potřebuje host více než 0,35 políčka a obsluha více než 0,40 políčka. Půdorysy nábytku se nesmějí překrývat.';

const style = `
    :host {display:block;min-width:0;color:#29223a;font-family:inherit}
    * {box-sizing:border-box}
    .lesson {border:1px solid #dcd4e5;background:#fff;border-radius:20px;padding:clamp(16px,3vw,30px);display:grid;gap:18px}
    h3,h4,p,figure,fieldset,ul,ol {margin:0}
    h3 {font-size:clamp(1.3rem,2.2vw,1.8rem);line-height:1.16;letter-spacing:-.025em}
    h4,legend {font-size:1rem;font-weight:720}
    p,li,summary,label {line-height:1.5}
    .intro {display:grid;gap:8px;max-width:76ch}
    .work {display:grid;grid-template-columns:minmax(0,1.5fr) minmax(205px,.8fr);gap:clamp(12px,2vw,24px)}
    figure {min-width:0;align-self:start;border-radius:14px;overflow:hidden;border:1px solid #d8cfe1;background:#f8f6fb}
    canvas {display:block;width:100%;height:auto;aspect-ratio:1.65}
    .caption {padding:8px 14px 12px;display:grid;gap:7px}
    .keys,.camera,.buttons {display:flex;align-items:center;gap:7px 12px;flex-wrap:wrap}
    .key {display:inline-flex;align-items:center;gap:7px;font-size:.81rem;font-weight:650}
    .stroke {width:23px;border-top:3px solid #6740a2}
    .dashed {border-color:#00675c;border-top-style:dashed}
    .box {width:13px;height:12px;border:1px solid #6e5194;background:#e7b984;border-radius:2px}
    .cart {background:#8ed0c3;border-color:#48776f}
    .camera button {min-width:38px;min-height:36px;font-size:.85rem;padding:4px 9px}
    .position,fieldset,.response {display:grid;gap:10px;align-content:start;min-width:0}
    fieldset {border:0;padding:0}
    legend {padding:0 0 7px}
    label {display:grid;gap:4px;font-size:.9rem;font-weight:650}
    select,textarea,button {border:1px solid #a99cb8;border-radius:8px;font:inherit;color:inherit;background:#fff}
    select,textarea {width:100%;min-width:0;padding:9px 10px}
    textarea {min-height:112px;line-height:1.5;resize:vertical}
    button {padding:9px 13px;cursor:pointer;font-size:.9rem;font-weight:680;line-height:1.25}
    button:hover {border-color:#563380;background:#f5f0fa}
    button:disabled {opacity:.53;cursor:default}
    :is(button,input,select,textarea,summary):focus-visible {outline:3px solid #6644a7;outline-offset:3px}
    button.primary {color:#fff;background:#563380;border-color:#563380}
    button.primary:hover {background:#432765}
    .hint,.details,.last {font-size:.85rem;color:#554b60}
    details {border-top:1px solid #e6deea;padding-top:9px;min-width:0}
    summary {cursor:pointer;font-weight:650}
    details ul,.result ul {padding-inline-start:1.25em}
    details li + li,.result li + li {margin-top:5px}
    .result {border-inline-start:4px solid #6b5488;background:#f7f3fa;padding:13px 15px;display:grid;gap:6px;border-radius:0 10px 10px 0}
    .result[data-pass=true] {border-color:#276457;background:#eff7f3}
    .response {grid-template-columns:repeat(2,minmax(0,1fr))}
    .response label {align-content:start}
    .response .buttons {grid-column:1/-1}
    [hidden] {display:none!important}
    @media(max-width:850px){.work {grid-template-columns:1fr}}
    @media(max-width:560px){.response {grid-template-columns:1fr}.lesson {border-radius:14px}.camera {gap:6px}.caption{padding:7px 10px 10px}}
    @container(max-width:630px){.work,.response {grid-template-columns:minmax(0,1fr)}}
`;

const template = document.createElement('template');
template.innerHTML = `<style>${style}</style>
<section class="lesson" aria-labelledby="sp-title">
    <header class="intro"><h3 id="sp-title">3D nácvik obsluhy v restauraci</h3>
        <p>Host potřebuje dojít na své místo a obsluha přenést pokrm z výdeje. Odhadněte, co jim překáží, a změňte uspořádání. Šířky odpovídají tomuto výukovému modelu.</p></header>
    <div class="work"><figure>
        <canvas role="img" aria-label="Trojrozměrný model sálu. Plná trasa patří hostu, přerušovaná obsluze. Přesné polohy jsou v textovém půdorysu."></canvas>
        <figcaption class="caption"><div class="keys"><span class="key"><i class="stroke"></i>Host</span><span class="key"><i class="stroke dashed"></i>Obsluha</span><span class="key"><i class="box"></i>Stůl</span><span class="key"><i class="box cart"></i>Vozík</span></div>
            <div class="camera" aria-label="Pohled do sálu" role="group">
                <button type="button" data-camera="left" aria-label="Otočit doleva o 30 stupňů" title="Otočit doleva o 30°">↶</button>
                <button type="button" data-camera="right" aria-label="Otočit doprava o 30 stupňů" title="Otočit doprava o 30°">↷</button>
                <button type="button" data-camera="out" aria-label="Oddálit model" title="Oddálit">−</button>
                <button type="button" data-camera="in" aria-label="Přiblížit model" title="Přiblížit">+</button>
                <button type="button" data-camera="top" aria-pressed="false">Pohled shora</button>
            </div><span class="hint" id="view" aria-live="polite"></span>
        </figcaption></figure>
        <div class="position"><fieldset><legend>Uspořádání sálu</legend>
            <label>Umístění stolu<select id="table"></select></label>
            <label>Umístění vozíku<select id="cart"></select></label></fieldset>
            <p class="hint">Na obou stranách osy ponechte hostu více než 0,35 a obsluze více než 0,40 políčka. Nábytek se nesmí překrývat.</p>
            <button type="button" id="check" class="primary">Ověřit obě trasy</button>
            <details class="details"><summary>Textový půdorys a souřadnice</summary>
                <p>Sál má 8 × 6 políček. Souřadnice udávají (x / y) od horního levého rohu neotočeného půdorysu.</p><ul id="map"></ul>
            </details></div>
    </div>
    <div id="status" role="status" aria-live="polite" aria-atomic="true"></div>
    <form class="response" hidden>
        <label>Co změna polohy způsobila a jak to vysvětlíte žákům?<textarea id="reflection" maxlength="1600" required></textarea></label>
        <label>Co při dalším nácviku ověříte?<textarea id="next" maxlength="1000" required></textarea></label>
        <div class="buttons"><button type="submit" id="save">Uložit pokus do soukromé historie</button></div>
    </form>
</section>`;

class GrowthSpatial extends HTMLElement {
    constructor() {
        super();
        this.attachShadow({ mode: 'open' }).appendChild(template.content.cloneNode(true));
        this.camera = { angle: 150, zoom: 100, top: false };
        this.checked = null;
        this.attempt = 0;
        for (const [id, item] of [['table', table], ['cart', cart]]) {
            const select = this.el(id);
            for (const [i, place] of item.places.entries()) select.add(new Option(place.name, String(i)));
            select.addEventListener('change', () => this.updateLayout(true));
        }
        for (const button of this.shadowRoot.querySelectorAll('[data-camera]')) {
            button.addEventListener('click', () => this.changeCamera(button.dataset.camera));
        }
        this.el('check').addEventListener('click', () => this.check());
        this.shadowRoot.querySelector('form').addEventListener('submit', event => this.save(event));
    }

    el(id) { return this.shadowRoot.getElementById(id); }
    get items() { return [geometry(table, Number(this.el('table').value)), geometry(cart, Number(this.el('cart').value)), hatch]; }
    set busy(value) { this.el('save').disabled = Boolean(value); }
    get busy() { return this.el('save').disabled; }
    set saving(value) { this.busy = value; }
    get saving() { return this.busy; }

    connectedCallback() {
        this.style.containerType = 'inline-size';
        this.updateLayout();
        this.changeCamera();
        this.resize = new ResizeObserver(() => this.draw());
        this.resize.observe(this.shadowRoot.querySelector('figure'));
    }
    disconnectedCallback() { this.resize?.disconnect(); }
    draw() { paintRoom(this.shadowRoot.querySelector('canvas'), this.items, routes, this.camera); }

    changeCamera(action) {
        if (action === 'left' || action === 'right') this.camera.angle = (this.camera.angle + (action === 'left' ? -30 : 30) + 360) % 360;
        if (action === 'in' || action === 'out') this.camera.zoom = Math.max(70, Math.min(130, this.camera.zoom + (action === 'in' ? 15 : -15)));
        if (action === 'top') this.camera.top = !this.camera.top;
        this.shadowRoot.querySelector('[data-camera="in"]').disabled = this.camera.zoom >= 130;
        this.shadowRoot.querySelector('[data-camera="out"]').disabled = this.camera.zoom <= 70;
        this.shadowRoot.querySelector('[data-camera="top"]').setAttribute('aria-pressed', String(this.camera.top));
        this.el('view').textContent = (this.camera.top ? 'Půdorys' : 'Prostorový pohled') + ' · otočení ' + this.camera.angle + '° · zvětšení ' + this.camera.zoom + ' %';
        this.draw();
    }

    updateLayout(changed = false) {
        const lines = [
            ...routes.map(route => route.name + ': ' + route.points.map(pointText).join(' → ') + '.'),
            ...this.items.map(item => item.name + ': střed ' + pointText([item.x, item.y]) + ', rozměr ' + fmt(item.width) + ' × ' + fmt(item.depth) + ' políčka.'),
        ];
        this.el('map').replaceChildren(...lines.map(text => {
            const li = document.createElement('li');
            li.textContent = text;
            return li;
        }));
        if (changed) {
            this.checked = null;
            this.shadowRoot.querySelector('form').hidden = true;
            this.el('status').textContent = 'Uspořádání se změnilo. Ověřte nové polohy.';
        }
        this.draw();
    }

    check() {
        this.checked = evaluateLayout(this.items,routes);
        this.attempt++;
        const pass = this.checked.every(result => result.clear);
        const panel = document.createElement('div');
        panel.className = 'result';
        panel.dataset.pass = String(pass);
        const heading = document.createElement('h4');
        heading.textContent = 'Pokus ' + this.attempt + ' · ' + (pass ? 'Obě trasy jsou průchodné' : 'Uspořádání vyžaduje změnu');
        const list = document.createElement('ul');
        for (const result of this.checked) {
            const li = document.createElement('li');
            li.textContent = result.text;
            list.append(li);
        }
        panel.append(heading, list);
        this.el('status').replaceChildren(panel);
        this.shadowRoot.querySelector('form').hidden = false;
    }

    save(event) {
        event.preventDefault();
        if (!this.checked || this.busy) return;
        const reflection = this.el('reflection'), next = this.el('next');
        for (const field of [reflection, next]) {
            if (!field.value.trim()) { field.value = ''; field.reportValidity(); return; }
        }
        const response = [[table, 'table'], [cart, 'cart']].map(([item, id]) => {
            const place = item.places[Number(this.el(id).value)];
            return item.name + ': ' + place.name + ' ' + pointText([place.x, place.y]);
        }).join('. ');
        this.dispatchEvent(new CustomEvent('growth-save-attempt', { bubbles: true, composed: true, detail: {
            title: '3D nácvik · Uspořádání restauračního sálu',
            fields: { performance: 'simulated', prompt: scenario, response, observations: this.checked.map(result => result.text).join('\n'),
                reflection: reflection.value.trim(), pathId: 'demonstration', nextStep: next.value.trim() },
        } }));
    }
}

customElements.define('growth-spatial', GrowthSpatial);
