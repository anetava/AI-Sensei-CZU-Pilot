// Coordinates use model squares. The same geometry drives the drawing and the route checks.
const table = {
    name: 'Stůl', width: 1.50, depth: 1.02,
    places: [
        { name: 'U vstupu', x: 3, y: 2 },
        { name: 'Ve středu sálu', x: 4, y: 4.55 },
        { name: 'U východní stěny', x: 6.7, y: 4.65 },
    ],
};
const cart = {
    name: 'Servírovací vozík', width: 0.72, depth: 0.70,
    places: [
        { name: 'U výdejní uličky', x: 4, y: 4.55 },
        { name: 'U odbočení ke stolům', x: 5.5, y: 3.2 },
        { name: 'U západní stěny', x: 1.45, y: 3.55 },
    ],
};
const hatch = { name: 'Výdejní pult', x: 1.9, y: 5.87, width: 2.5, depth: 0.22 };
const routes = [
    { name: 'Host', radius: 0.35, color: '#6740a2', wash: '#e5d9fa',
        points: [[0.35, 2], [5.5, 2], [5.5, 4.6]], sections: ['od vstupu k odbočení', 'od odbočení k místu hosta'] },
    { name: 'Obsluha', radius: 0.40, color: '#00675c', wash: '#bfebe0',
        points: [[1, 5.2], [4, 5.2], [4, 3.8]], sections: ['od výdeje k odbočení', 'od odbočení k servisnímu bodu'] },
];
const scenario = 'Upravte stůl a vozík tak, aby host došel od vstupu k místu a obsluha od výdeje k servisnímu bodu. Na každé straně osy potřebuje host více než 0,35 políčka a obsluha více než 0,40 políčka. Půdorysy nábytku se nesmějí překrývat.';
const number = new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 2 });
const fmt = value => number.format(value);
const pointText = ([x, y]) => '(' + fmt(x) + ' / ' + fmt(y) + ')';
const geometry = (item, index) => ({ ...item.places[index], name: item.name, width: item.width, depth: item.depth });
const bounds = item => [item.x - item.width / 2, item.y - item.depth / 2, item.x + item.width / 2, item.y + item.depth / 2];

function routeCheck(route, items) {
    const checks = [];
    for (let i = 1; i < route.points.length; i++) {
        const [ax, ay] = route.points[i - 1];
        const [bx, by] = route.points[i];
        for (const item of items) {
            const [x0, y0, x1, y1] = bounds(item);
            // Both scenario routes are orthogonal; interval gaps give the exact segment-to-box distance.
            const dx = Math.max(0, x0 - Math.max(ax, bx), Math.min(ax, bx) - x1);
            const dy = Math.max(0, y0 - Math.max(ay, by), Math.min(ay, by) - y1);
            checks.push({ section: route.sections[i - 1], name: item.name.toLocaleLowerCase('cs'), distance: Math.hypot(dx, dy) });
        }
    }
    const hits = checks.filter(check => check.distance <= route.radius + 1e-8);
    if (hits.length) {
        const text = hits.map(hit => 'Úsek ' + hit.section + ' – ' + hit.name + ' (odstup od osy ' + fmt(hit.distance) + ')').join('. ');
        return { clear: false, text: route.name + ' má na trase překážku. ' + text + '. Požadovaný odstup je větší než ' + fmt(route.radius) + ' políčka.' };
    }
    const nearest = checks.reduce((a, b) => a.distance <= b.distance ? a : b);
    return { clear: true, text: route.name + ' má volnou trasu. Nejtěsnější úsek vede ' + nearest.section + '. Nejblíž stojí ' + nearest.name + ', rezerva za okrajem koridoru je ' + fmt(nearest.distance - route.radius) + ' políčka.' };
}

function evaluateLayout(items) {
    const result = routes.map(route => routeCheck(route, items));
    for (let i = 0; i < items.length; i++) {
        for (const other of items.slice(i + 1)) {
            const first = items[i];
            const overlapX = (first.width + other.width) / 2 - Math.abs(first.x - other.x);
            const overlapY = (first.depth + other.depth) / 2 - Math.abs(first.y - other.y);
            if (overlapX > 1e-8 && overlapY > 1e-8) result.push({ clear: false, text: first.name + ' a ' + other.name.toLocaleLowerCase('cs') + ' mají společnou plochu ' + fmt(overlapX * overlapY) + ' čtverečního políčka.' });
        }
    }
    return result;
}

function drawRoom(canvas, items, camera) {
    const size = canvas.getBoundingClientRect();
    if (!size.width || !size.height) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.round(size.width), height = Math.round(size.height);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(ratio, ratio);
    const angle = camera.angle * Math.PI / 180;
    const c = Math.cos(angle), s = Math.sin(angle);
    const elevation = camera.top ? Math.PI / 2 : 0.64;
    const se = Math.sin(elevation), ce = Math.cos(elevation);
    const flat = (x, y, z) => [(x - 4) * c - (y - 3) * s, ((x - 4) * s + (y - 3) * c) * se - z * ce];
    const corners = [0, 8].flatMap(x => [0, 6].flatMap(y => [-0.15, 1.1].map(z => flat(x, y, z))));
    const xs = corners.map(p => p[0]), ys = corners.map(p => p[1]);
    const left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...ys), bottom = Math.max(...ys);
    const scale = Math.min((width - 32) / (right - left), (height - 24) / (bottom - top)) * camera.zoom / 100;
    function project([x, y, z = 0]) {
        const [u, v] = flat(x, y, z);
        return [width / 2 + (u - (right + left) / 2) * scale, height / 2 + (v - (top + bottom) / 2) * scale];
    }
    function path(points, close = false) {
        ctx.beginPath();
        points.map(project).forEach(([x, y], i) => { if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
        if (close) ctx.closePath();
    }
    function polygon(points, color, outline) {
        path(points, true);
        ctx.fillStyle = color;
        ctx.fill();
        if (outline) { ctx.strokeStyle = outline; ctx.lineWidth = 0.7; ctx.stroke(); }
    }
    function line(points, color, lineWidth, dash = []) {
        path(points);
        ctx.strokeStyle = color;
        ctx.lineWidth = lineWidth;
        ctx.setLineDash(dash);
        ctx.stroke();
        ctx.setLineDash([]);
    }
    function disc(x, y, radius, z = 0) {
        return Array.from({ length: 28 }, (_, i) => {
            const theta = i * Math.PI / 14;
            return [x + Math.cos(theta) * radius, y + Math.sin(theta) * radius, z];
        });
    }
    const floor = [[0, 0], [8, 0], [8, 6], [0, 6]];
    const base = floor.map(([x, y]) => [x, y, -0.15]);
    polygon(base, '#b8afcf');
    for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        polygon([base[i], base[j], floor[j], floor[i]], '#c6bdd9', '#b6adc6');
    }
    polygon(floor, '#fcfaf6', '#a299b5');
    for (let x = 1; x < 8; x++) line([[x, 0], [x, 6]], '#e4dfdf', 0.8);
    for (let y = 1; y < 6; y++) line([[0, y], [8, y]], '#e4dfdf', 0.8);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (const [index, route] of routes.entries()) {
        for (let i = 1; i < route.points.length; i++) {
            const [ax, ay] = route.points[i - 1], [bx, by] = route.points[i];
            const length = Math.hypot(bx - ax, by - ay);
            const ox = (by - ay) * route.radius / length, oy = (ax - bx) * route.radius / length;
            polygon([[ax + ox, ay + oy], [bx + ox, by + oy], [bx - ox, by - oy], [ax - ox, ay - oy]], route.wash);
        }
        route.points.forEach(([x, y]) => polygon(disc(x, y, route.radius), route.wash));
        line(route.points, route.color, width > 450 ? 2.5 : 2, index ? [5, 4] : []);
        const [sx, sy] = route.points[0], [ex, ey] = route.points.at(-1), [px, py] = route.points.at(-2);
        const length = Math.hypot(ex - px, ey - py), dx = (ex - px) / length, dy = (ey - py) / length;
        polygon(disc(sx, sy, 0.11), '#fff', route.color);
        polygon([[ex, ey], [ex - dx * 0.29 - dy * 0.15, ey - dy * 0.29 + dx * 0.15], [ex - dx * 0.29 + dy * 0.15, ey - dy * 0.29 - dx * 0.15]], route.color);
    }
    const faces = [];
    let groupDepth, layer = 0;
    const objectDepth = item => (item.x * s + item.y * c) * ce;
    function face(points, color, outline) {
        const depth = points.reduce((n, [x, y, z]) => n + (x * s + y * c) * ce + z * se, 0) / points.length;
        faces.push({ points, color, outline, groupDepth, layer, depth });
    }
    function box(x, y, w, d, z, h, palette) {
        const x0 = x - w / 2, x1 = x + w / 2, y0 = y - d / 2, y1 = y + d / 2, hi = z + h;
        if (!camera.top) {
            const nx = s >= 0 ? x1 : x0, ny = c >= 0 ? y1 : y0;
            face([[nx, y0, z], [nx, y1, z], [nx, y1, hi], [nx, y0, hi]], palette[1], '#44375244');
            face([[x0, ny, z], [x1, ny, z], [x1, ny, hi], [x0, ny, hi]], palette[2], '#44375244');
        }
        face([[x0, y0, hi], [x1, y0, hi], [x1, y1, hi], [x0, y1, hi]], palette[0], '#44375266');
    }
    const [desk, trolley] = items;
    for (const obj of items) {
        const [x0, y0, x1, y1] = bounds(obj);
        polygon([[x0 + 0.06, y0 + 0.06], [x1 + 0.06, y0 + 0.06], [x1 + 0.06, y1 + 0.06], [x0 + 0.06, y1 + 0.06]], '#30263d21');
    }
    const wood = ['#e7b984', '#986b50', '#b28762'], metal = ['#8ed0c3', '#3f807a', '#599a90'];
    const dark = ['#555267', '#393949', '#434151'];
    groupDepth = objectDepth(hatch);
    box(hatch.x, hatch.y, hatch.width, hatch.depth, 0, 0.81, ['#d6c6e8', '#87769b', '#a693b9']);
    groupDepth = objectDepth(desk);
    for (const x of [-0.60, 0.60]) for (const y of [-0.37, 0.37]) box(desk.x + x, desk.y + y, 0.095, 0.095, 0, 0.68, wood);
    layer = 1;
    box(desk.x, desk.y, desk.width, desk.depth, 0.68, 0.1, wood);
    layer = 2;
    for (const x of [-0.39, 0.39]) {
        face(disc(desk.x + x, desk.y, 0.21, 0.797), '#fbf7f1', '#745b49');
        face(disc(desk.x + x, desk.y, 0.145, 0.802), '#e6ded5', '#b29f91');
    }
    groupDepth = objectDepth(trolley);
    for (const x of [-0.27, 0.27]) for (const y of [-0.25, 0.25]) {
        layer = 0;
        box(trolley.x + x, trolley.y + y, 0.12, 0.12, 0.015, 0.12, dark);
        layer = 2;
        box(trolley.x + x, trolley.y + y, 0.05, 0.05, 0.13, 0.61, metal);
    }
    layer = 1;
    box(trolley.x, trolley.y, trolley.width, trolley.depth, 0.17, 0.06, metal);
    layer = 3;
    box(trolley.x, trolley.y, trolley.width, trolley.depth, 0.65, 0.06, metal);
    layer = 4;
    box(trolley.x, trolley.y + 0.25, 0.59, 0.05, 0.73, 0.06, dark);
    faces.sort((a, b) => a.groupDepth - b.groupDepth || a.layer - b.layer || a.depth - b.depth)
        .forEach(f => polygon(f.points, f.color, f.outline));
}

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
    draw() { drawRoom(this.shadowRoot.querySelector('canvas'), this.items, this.camera); }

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
        this.checked = evaluateLayout(this.items);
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
