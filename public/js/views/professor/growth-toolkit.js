import { LitElement, html, nothing } from 'https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js';

const coaching = [
    {
        id: 'growth', title: 'Profesní cíl učitele', name: 'Teacher Growth Agent',
        task: 'Převeďte potřebu z poslední hodiny na jeden dosažitelný cíl a určete, na čem poznáte změnu.',
        action: 'Otevřít kouče pro profesní rozvoj', related: ['#adaptio/goals', 'Moje rozvojové cíle'],
    },
    {
        id: 'induction', title: 'Adaptační období', name: 'Adaptio Agent',
        task: 'Připravte konkrétní krok, jehož termín a podobu projednáte s uvádějícím učitelem. Skutečný průběh potvrzuje škola.',
        action: 'Připravit adaptační krok', related: ['#adaptio/start', 'Můj adaptační plán'],
    },
    {
        id: 'mentoring', title: 'Příprava mentorského rozhovoru', name: 'Mentoring Agent',
        task: 'Z popsané situace připravte otevřenou otázku pro rozhovor. Sami zvolíte, co potom vložíte do společného zápisu s mentorem.',
        action: 'Připravit otázku pro rozhovor', related: ['#adaptio/mentor', 'Společný mentoring'],
    },
    {
        id: 'instruction', title: 'Nácvik výukového postupu', name: 'Instructional Coach Agent',
        task: 'Navrhněte krátký nácvik jedné otázky nebo instrukce. Rozhodněte, co vyzkoušíte při hodině a jak zaznamenáte odezvu žáků.',
        action: 'Připravit pedagogický nácvik', related: ['#adaptio/training', 'Nácvik a pozorování'],
    },
    {
        id: 'portfolio', title: 'Výběr profesního dokladu', name: 'Teacher Portfolio Agent',
        task: 'Posuďte, co vybraný doklad skutečně zachycuje a jak popsat jeho původ. O přijetí dokladu, jeho popisu a exportu rozhodujete ve svém portfoliu.',
        action: 'Promyslet doklad s koučem', related: ['#adaptio/portfolio', 'Moje profesní portfolio'],
    },
    {
        id: 'vocational', title: 'Odborné inovace ve výuce', name: 'Vocational Innovation Agent',
        task: 'Připravte otázky pro kvalifikovaného instruktora k odbornému postupu nebo technologii, kterou jste sami vybrali. Podklady a použitelnost na pracovišti ověřujete s odborníkem.',
        action: 'Připravit otázky k odborné praxi', related: ['#adaptio/placements', 'Schválené odborné stáže'],
    },
];

const schoolDesk = 'leadership';
const tools = [
    {
        id: 'learning-intelligence', title: 'Výsledky výuky ve třídě', name: 'Learning Intelligence Agent',
        task: 'Vyberte vlastní třídu a sestavte přehled doložených výsledků. Zkontrolujte počet použitelných záznamů, než rozhodnete o dalším procvičení.',
        source: 'Členství ve třídě, přiřazené lekce a dostupné záznamy o výsledcích. Přehled počítá ukazatele podle pravidel.',
        access: 'Třídní zprávu vytváří vlastník třídy. O další výuce a případném individuálním hodnocení rozhoduje učitel.',
        audit: 'Po vyžádání se ke třídě uloží poslední sestavená zpráva s časem vytvoření. Export vyžaduje samostatnou volbu učitele.',
        href: '#analytics', action: 'Otevřít výsledky a analýzy',
    },
    {
        id: 'early-support', title: 'Podněty k včasné podpoře', name: 'Early Support Agent',
        task: 'Otevřete podklad čekající na zpětnou vazbu nebo blížící se termín. U podnětu můžete upravit prioritu, odložit jej nebo ho uzavřít.',
        source: 'Odevzdávky v omezeném výběru vlastních tříd, soukromé termíny a domluvená mentorská setkání. U podnětu uvidíte zdroj a rozsah pozorování.',
        access: 'Podněty čte přihlášený učitel podle svých oprávnění. Posouzení konkrétní práce a rozhodnutí o podpoře zůstává na něm.',
        audit: 'Osobní volba priority, odložení či uzavření se uloží k podnětu. Samotné zobrazení nevytváří záznam hodnocení žáka.',
        href: '#adaptio/alerts', action: 'Otevřít upozornění',
    },
    {
        id: 'development', title: 'Plánování rozvoje školy', name: 'School Development Agent',
        task: 'V části Metodická podpora zjistěte, ke kterým tématům existuje souhrn. V Plánech kvality můžete zapsat opatření, odpověď školy a termín přezkoumání.',
        source: 'Dobrovolné volby aktuálních učitelů dané školy. Téma se vedení zobrazí po nejméně pěti volbách.',
        access: 'Přehled otevírá člen vedení s oprávněním správce příslušné instituce. Výběr opatření a jeho zveřejnění ve škole řídí vedení.',
        audit: 'Plán se uloží po potvrzení správcem. Nese číslo verze a čas poslední změny. Výběr tématu v souhrnu sám plán nezakládá.',
        href: schoolDesk, action: 'Otevřít metodickou podporu vedení',
    },
    {
        id: 'quality', title: 'Vlastní hodnocení školy', name: 'Quality Assurance Agent',
        task: 'Ve vedení školy otevřete Plány kvality. Vyberte kritérium, zkontrolujte doklady, doplňte vlastní závěr a připravte výběr plánů k tisku.',
        source: 'Školní plány obsahují kritérium, plánovanou akci, indikátor, podklady, termín a stav.',
        access: 'Plány upravuje správce příslušné školy. Věcnou kontrolu podkladů a závěr vlastního hodnocení provádí odpovědná osoba.',
        audit: 'Změna plánu kontroluje jeho verzi. V databázi zůstává aktuální obsah a čas poslední úpravy. Export připravuje podklad pro další posouzení.',
        href: schoolDesk, action: 'Otevřít vedení školy pro práci s plány',
    },
    {
        id: 'administration', title: 'Organizace mentoringu', name: 'Administration Agent',
        task: 'Ve vedení školy otevřete Mentorské dvojice. Zvolte druh spolupráce a oba členy. Vedení může zkontrolovat existující přiřazení a ukončit je.',
        source: 'Členové jedné instituce, jejich oprávnění a současná přiřazení uvádějících nebo provázejících učitelů.',
        access: 'Dvojici určuje správce školy po kontrole členství a vhodnosti. Sdílené rozhovory konkrétní dvojice mají vlastní oprávnění.',
        audit: 'Evidence zachycuje současnou dvojici a typ mentoringu. Ukončením se současné přiřazení odstraní.',
        href: schoolDesk, action: 'Otevřít vedení školy pro přiřazení mentora',
    },
];

function leadershipLink() {
    const url = new URL(window.location.href);
    url.searchParams.set('schoolDesk', 'leadership');
    url.searchParams.delete('previewRole');
    url.hash = 'leadership';
    return url.pathname + url.search + url.hash;
}

class GrowthToolkit extends LitElement {
    static properties = { _selected: { state: true } };

    constructor() {
        super();
        this._selected = coaching[0].id;
    }

    createRenderRoot() { return this; }

    _choices(label, items) {
        return html`<optgroup label=${label}>${items.map(item => html`
            <option value=${item.id} ?selected=${item.id === this._selected}>${item.title}</option>`)}
        </optgroup>`;
    }

    render() {
        const coach = coaching.find(item => item.id === this._selected);
        const item = coach || tools.find(tool => tool.id === this._selected);
        const href = coach ? '#adaptio/coach/' + coach.id : item.href === schoolDesk ? leadershipLink() : item.href;
        return html`<section class="growth-workspace" aria-label="Spolupracovníci pro výuku a rozvoj">
            <div class="growth-section">
                <h2>Spolupracovníci pro výuku a rozvoj</h2>
                <label>Co potřebujete udělat?<select aria-label="Co potřebujete udělat?"
                    @change=${event => { this._selected = event.target.value; }}>
                    ${this._choices('Soukromý kouč · s volitelnou podporou modelu', coaching)}
                    ${this._choices('Výuka a řízení školy · výpočty a ručně potvrzené kroky', tools)}
                </select></label>
                <h3>${item.title}</h3>
                <p>${item.task}</p>
                <p class="growth-meta">${coach ? 'Soukromý kouč · metodické otázky fungují i při vypnutém modelu.' :
                    item.href === schoolDesk ? 'Pracoviště vedení · vyžaduje oprávnění správce této školy.' :
                        'Učitelský kabinet · přehled podle dostupných školních dat.'}</p>
                <div class="growth-actions"><a class="growth-primary" href=${href}>${item.action}</a>
                    ${coach ? html`<a class="growth-secondary" href=${item.related[0]}>${item.related[1]}</a>` : nothing}</div>
                <details class="growth-note">
                    <summary>Podklady, oprávnění a záznam operace</summary>
                    <dl class="growth-list">
                        <div class="growth-item"><dt><strong>Podklady</strong></dt><dd>${coach ?
                            'Pro konzultaci vyberete úryvek z vlastního uloženého cíle nebo přijatého dokladu a připíšete otázku. Metodické otázky jsou připravené také pro práci bez modelu.' : item.source}</dd></div>
                        <div class="growth-item"><dt><strong>Kdo rozhoduje</strong></dt><dd>${coach ?
                            'Povolení pro cloud potřebuje přihlášený učitel. Každé odeslání vyžaduje jeho potvrzení. Model navrhuje postup z vybraného úryvku. Učitel sám ověřuje zdroje, rozhoduje o použití a ukládá vybranou reflexi.' : item.access}</dd></div>
                        <div class="growth-item"><dt><strong>Co se zaznamená</strong></dt><dd>${coach ?
                            'U přijatého cloudového požadavku se evidují role kouče, identifikátor podkladu, čas a stav zpracování. Soukromý zápis a připojení odpovědi volíte samostatně.' : item.audit}</dd></div>
                    </dl>
                    <p class="growth-meta">${item.name}</p>
                </details>
            </div>
        </section>`;
    }
}

customElements.define('growth-toolkit', GrowthToolkit);
