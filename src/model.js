export const profiles = {
  teacher: {
    name: "Tereza Novotná",
    voc: "Terezo",
    role: "Učitelka",
    group: "Plzeň",
  },
  eliska: {
    name: "Eliška Veselá",
    voc: "Eliško",
    role: "Žákyně",
    group: "2. A",
  },
  adam: { name: "Adam Černý", voc: "Adame", role: "Student", group: "2. A" },
};
export const today = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Prague" }).format(
    new Date(),
  );
export function offset(date, n) {
  const d = new Date(date + "T12:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export const blocks = {
  note: "Výklad",
  task: "Zadání",
  question: "Otázka",
  audit: "Ověření tvrzení",
  reflect: "Reflexe",
  team: "Týmový úkol",
};
export const modes = {
  lesson: [
    "Lekce",
    "Na příkladu ukažte postup a nechte žáky popsat jednotlivé kroky.",
    "Popiš postup vlastními slovy a uveď příklad použití.",
    "question",
  ],
  practice: [
    "Odborný výcvik",
    "Předveďte výkon, osobně ověřte připravenost a dohlížejte na práci.",
    "Předveď postup pod dohledem. Vyfoť výsledek bez osob a popiš práci.",
    "task",
  ],
  project: [
    "Projekt",
    "Rozdělte role v týmu a domluvte si kontrolní bod v polovině práce.",
    "Rozdělte si role, vytvořte návrh a otestujte ho. Popiš svůj přínos a dolož, jak jste návrh vylepšili.",
    "team",
  ],
  case: [
    "Případová studie",
    "Představte dilema, odhalte zbývající fakta až po prvním návrhu řešení.",
    "Porovnej dvě možnosti řešení. Kterou zvolíš a co tím riskuješ?",
    "question",
  ],
  audit: [
    "AI audit",
    "Vložte do výkladu konkrétní odpověď AI k ověření. Projděte se třídou sporné body.",
    "Vyber tvrzení z odpovědi AI. Uveď dohledatelný zdroj, cituj důkaz a napiš opravenou formulaci.",
    "audit",
  ],
};
export const checks = [
  "Mám vhodný pracovní oděv a obuv.",
  "Zkontroloval/a jsem čistotu pracoviště a stav pomůcek.",
  "Rozumím pokynům k bezpečnosti a hygieně. Vím, kdy práci přerušit.",
];
export const quiz = [
  "Závadu vyřeším po dokončení práce.",
  "Přeruším práci a upozorním vyučujícího.",
  "Použiji pomůcku jen na krátkou dobu.",
];
export const covers = [
  "service",
  "tasting",
  "travel",
  "hotel",
  "kitchen",
  "study",
  "budget",
  "meal",
];
export function prepare(title = "", mode = "lesson", date = today()) {
  const [, guide, task, type] = modes[mode];
  return {
    title,
    mode,
    date,
    time: "08:00",
    minutes: 45,
    place: "Učebna 12",
    cover: mode === "practice" ? "service" : "study",
    goal: title ? "Vysvětlit a v praxi použít téma „" + title + "“." : "",
    skill: "Řešení problémů",
    guide,
    criteria: ["Věcná správnost", "Zdůvodnění postupu"],
    blocks: [{ type, text: task }],
    safety:
      "Dodržuj pokyny vyučujícího a místní pravidla BOZP. Poškozené pomůcky nepoužívej. Závadu ihned ohlas.",
  };
}
export const templates = [
  [
    "Slavnostní prostírání",
    "practice",
    "service",
    "Technika obsluhy",
    "Připravit místo pro hosta podle tříchodového menu.",
    "Připrav čistý ubrus, talíř, příbory, sklenici a ubrousek. Příbory řaď zvenčí podle pořadí chodů. Sklenici postav nad špičku nože.",
    "Prostři pro jednoho hosta k polévce, hlavnímu chodu a dezertu. Přilož fotografii a zdůvodni rozmístění inventáře.",
    "Správné pořadí příborů",
    "Čistota a souměrnost",
  ],
  [
    "Komunikace s hostem",
    "case",
    "hotel",
    "Hotelnictví",
    "Vyřešit reklamaci s respektem k hostovi i možnostem hotelu.",
    "Host přijíždí po dlouhé cestě. Pokoj bude volný až za 40 minut. Jiný je volný ihned, ale nemá výhled, který si host zaplatil.",
    "Napiš první tři věty rozhovoru. Navrhni dvě řešení a zdůvodni, které nabídneš jako první.",
    "Srozumitelnost nabídky",
    "Respekt k volbě hosta",
  ],
  [
    "Itinerář na míru",
    "project",
    "travel",
    "Cestovní ruch",
    "Sestavit proveditelný itinerář s rezervou.",
    "Navrhněte jednodenní cestu z Plzně pro 12 hostů. Rozpočet je 800 Kč na osobu včetně dopravy.",
    "Rozdělte si dopravu a program. Odevzdej harmonogram, výpočet ceny, variantu pro déšť a svůj podíl na projektu.",
    "Dodržení rozpočtu",
    "Reálné časy přesunů",
  ],
  [
    "Kalkulace ceny menu",
    "lesson",
    "tasting",
    "Podnikání",
    "Rozlišit náklady a přirážku a navrhnout prodejní cenu.",
    "Suroviny na 10 porcí stojí 720 Kč. Celková práce a režie stojí 480 Kč. V tomto příkladu nepočítáme s DPH.",
    "Jaká je cena jedné porce s přirážkou 25 % k celkovým nákladům? Ukaž výpočet.",
    "Zahrnutí režie",
    "Výpočet přirážky",
  ],
  [
    "Jak ověřit výstup AI",
    "audit",
    "study",
    "Lyceum",
    "Rozlišit tvrzení, zdroj a ověřitelný důkaz.",
    "Modelová odpověď AI k auditu „Karlův most založil Karel IV. roku 1348 a byl dokončen ještě v témže roce.“",
    "Rozděl odpověď na tvrzení. Ke každému najdi důvěryhodný pramen, zapiš odkaz a dolož opravu.",
    "Dohledatelné zdroje",
    "Přesnost opravy",
  ],
  [
    "Prezentace hlavního chodu",
    "practice",
    "meal",
    "Gastronomie",
    "Sestavit vyváženou kompozici na talíři.",
    "Použij připravené suroviny ve cvičné kuchyni. Ponech volný okraj a zvol jeden výrazný prvek.",
    "Vyfoť talíř shora. Vysvětli volbu barev a rozmístění přílohy.",
    "Čistý okraj",
    "Vyváženost kompozice",
  ],
].map(([title, mode, cover, skill, goal, note, text, a, b], i) => ({
  ...prepare(title, mode),
  table: i === 0,
  cover,
  skill,
  goal,
  place: [
    "Cvičná restaurace",
    "Recepce",
    "Učebna 8",
    "Učebna 12",
    "Mediální dílna",
    "Cvičná kuchyně",
  ][i],
  minutes: mode === "practice" ? 90 : 45,
  criteria: [a, b],
  blocks: [
    { type: "note", text: note },
    { type: modes[mode][3], text },
  ],
}));
export const status = {
  draft: "Rozpracováno",
  published: "Připraveno",
  ready: "Čeká na souhlas",
  allowed: "Povoleno",
  submitted: "K hodnocení",
  returned: "K opravě",
  approved: "K reflexi",
  done: "Dokončeno",
};
export const people = ["eliska", "adam"];
