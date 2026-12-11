import { validCapacity } from './workshop-capacity.mjs';

// Stable case, choice and source IDs form part of version 1 of the saved attempt format.
const text = (cs, en) => ({ cs, en });
const source = (id, title, body) => ({ id, title, body });
const choice = (id, label, consequence, next) => ({ id, label, consequence, next });
const step = (prompt, options) => ({ prompt, options });

export const cases = {
  workshop: {
    title: text('Dílna před zavírací dobou', 'The workshop before closing'),
    field: text('Odborný výcvik · provoz dílny', 'Vocational training · workshop operations'),
    brief: text(
      'V dílně zbývá 90 minut práce jednoho mechanika. Dvě zakázky čekají. Dohodněte se zákazníky proveditelný postup.',
      'One mechanic has 90 minutes left. Two jobs are waiting. Agree on a feasible plan with the customers.',
    ),
    goal: text(
      'Rozvrhnout kapacitu a otevřeně sdělit nejistotu zákazníkovi.',
      'Allocate capacity and communicate uncertainty to a customer.',
    ),
    sources: [
      source(
        'board',
        text('Tabule zakázek', 'Job board'),
        text(
          'Kolo A: údržba, 60 minut práce, potvrzené předání dnes v 17.00. Kolo B: nový příjem, bez rezervace.',
          'Bike A: service, 60 minutes, collection agreed for 17:00 today. Bike B: walk-in, no booking.',
        ),
      ),
      source(
        'card',
        text('Přejímací karta B', 'Intake card B'),
        text(
          'Prohlídka kola B zabere 30 minut. Oprava zabere dalších 45 minut, pouze pokud je správný díl skladem.',
          'Inspecting bike B takes 30 minutes. Repair takes another 45 minutes, provided the right part is in stock.',
        ),
      ),
      source(
        'request',
        text('Žádost zákaznice B', 'Customer B’s request'),
        text(
          '„Kolo potřebuji zítra v 8.00. Pokud to nepůjde, potřebuji to vědět dnes, abych si půjčila jiné.“',
          '“I need the bike at 08:00 tomorrow. If that is impossible, I need to know today so I can borrow one.”',
        ),
      ),
    ],
    initial: step(text('Jak začnete?', 'Where do you start?'), [
      choice(
        'inspect',
        text('Vyhradím 30 minut na prohlídku B.', 'Reserve 30 minutes to inspect B.'),
        text(
          'Prohlídka odhalila chybějící díl pro B. Do zavření zbývá 60 minut. Dodavatel nepotvrdil termín.',
          'The inspection identified a missing part for B. There are 60 minutes left. The supplier has not confirmed delivery.',
        ),
        'parts',
      ),
      choice(
        'booked',
        text('Začnu potvrzenou zakázkou A.', 'Start with the confirmed booking for A.'),
        text(
          'Kolo A je po 60 minutách připravené. Zbývá 30 minut. Zákaznice B se ptá, zda má ještě dnes zajistit náhradní kolo.',
          'Bike A is ready after 60 minutes. You have 30 minutes left. Customer B asks whether she should arrange a loan bike today.',
        ),
        'remaining',
      ),
    ]),
    branches: {
      parts: step(text('Co domluvíte na zbývající hodinu?', 'What will you agree for the remaining hour?'), [
        choice(
          'notify',
          text(
            'Dokončím A a zákaznici B hned popíšu možnosti.',
            'Finish A and explain the options to customer B now.',
          ),
          text(
            'A přebírá kolo včas. Zákaznice B může ještě dnes zařídit náhradu. Její oprava čeká na potvrzení dílu.',
            'A collects on time. Customer B has time to arrange a replacement. Her repair awaits confirmation of the part.',
          ),
        ),
        choice(
          'wait',
          text(
            'Počkám 30 minut na odpověď dodavatele a pak začnu A.',
            'Wait 30 minutes for the supplier, then start A.',
          ),
          text(
            'Dodavatel do zavření neodpoví. Na A zbude jen 30 z potřebných 60 minut a obě předání vyžadují novou domluvu.',
            'The supplier does not respond before closing. Only 30 of the required 60 minutes remain for A. Both handovers need renegotiation.',
          ),
        ),
      ]),
      remaining: step(text('Jak využijete posledních 30 minut?', 'How will you use the last 30 minutes?'), [
        choice(
          'diagnose',
          text(
            'Nabídnu prohlídku a domluvím čas telefonátu.',
            'Offer an inspection and agree a time to call.',
          ),
          text(
            'Prohlídka ukáže chybějící díl. Zákaznice zná výsledek dnes a rozhodne se pro zápůjčku.',
            'Inspection reveals a missing part. The customer learns the result today and arranges a loan bike.',
          ),
        ),
        choice(
          'promise',
          text(
            'Přislíbím ranní předání a kolo převezmu bez prohlídky.',
            'Promise morning collection and accept the bike without inspection.',
          ),
          text(
            'Díl se kontroluje až ráno. Není skladem a ranní předání nevyjde. Zákaznici chybí čas zajistit si jinou dopravu.',
            'The part is checked the next morning. It is unavailable and the morning collection fails. The customer has little time to find transport.',
          ),
        ),
      ]),
    },
  },
  guidance: {
    title: text('První schůzka v poradně', 'A first guidance appointment'),
    field: text('Profesní vzdělávání · kariérové poradenství', 'Professional learning · career guidance'),
    brief: text(
      'Klientka po přerušení studia hledá práci s předvídatelnými směnami. Máte jednu konzultaci a termín následného setkání.',
      'A client returning after a study break wants a job with predictable shifts. You have one consultation and a follow-up appointment.',
    ),
    goal: text(
      'Formulovat ověřitelný další krok a ponechat rozhodnutí klientce.',
      'Agree on a verifiable next step while preserving the client’s choice.',
    ),
    sources: [
      source(
        'client',
        text('Slova klientky', 'Client’s words'),
        text(
          '„Umím jednat s lidmi, ale nechci další kurz naslepo. Dvakrát týdně mohu dojíždět, ostatní dny potřebuji končit ve tři.“',
          '“I work well with people, but I do not want another course without a clear purpose. I can commute twice a week. Other days I must finish by three.”',
        ),
      ),
      source(
        'offers',
        text('Dvě pracovní nabídky', 'Two vacancies'),
        text(
          'Recepce vyžaduje střídání směn. Administrativní tým uvádí pružnou pracovní dobu. Ani jeden inzerát nepotvrzuje konec směny v 15.00.',
          'The reception post requires rotating shifts. The office team advertises flexible hours. Neither confirms a 15:00 finish.',
        ),
      ),
      source(
        'course',
        text('Karta kurzu', 'Course card'),
        text(
          'Kurz kancelářských aplikací trvá šest týdnů. Vstupní ukázka je zdarma. Kurz nezaručuje pracovní místo.',
          'The office software course lasts six weeks. A sample lesson is free. The course does not guarantee employment.',
        ),
      ),
    ],
    initial: step(text('Čemu věnujete úvod rozhovoru?', 'How will you open the conversation?'), [
      choice(
        'explore',
        text(
          'Nechám klientku porovnat konkrétní podmínky nabídek.',
          'Invite the client to compare the job conditions.',
        ),
        text(
          'Klientka preferuje administrativní tým, ale nezná přesnou pracovní dobu. Ptá se, co má ověřit jako první.',
          'The client prefers the office team, but does not know the exact hours. She asks what to check first.',
        ),
        'verify',
      ),
      choice(
        'training',
        text(
          'Navrhnu vstupní ukázku kurzu kancelářských aplikací.',
          'Offer a sample lesson from the office software course.',
        ),
        text(
          'Klientku ukázka zaujala. Ptá se, zda by jí kurz skutečně pomohl získat místo slučitelné s péčí o rodinu.',
          'The sample interests the client. She asks whether the course would help her find a job compatible with her care responsibilities.',
        ),
        'fit',
      ),
    ]),
    branches: {
      verify: step(text('Jaký výstup si odnese?', 'What will the client leave with?'), [
        choice(
          'check',
          text(
            'Společně sepíšeme otázky pro zaměstnavatele; klientka si zvolí další krok.',
            'Draft questions for the employer together and let the client choose her next step.',
          ),
          text(
            'Klientka si ověří pracovní dobu a na další konzultaci přinese odpověď. Přihlášku zatím může zvážit.',
            'The client will verify the working hours and bring the reply to the next meeting. She keeps the option to apply.',
          ),
        ),
        choice(
          'assume',
          text(
            'Vyložíme pružnou dobu jako potvrzení směny do tří.',
            'Treat flexible hours as confirmation of a three o’clock finish.',
          ),
          text(
            'Později se ukáže, že tým vyžaduje pravidelnou odpolední poradu. Klientka musí svou volbu znovu otevřít.',
            'It later turns out that the team requires a regular afternoon meeting. The client must reconsider her choice.',
          ),
        ),
      ]),
      fit: step(text('Co před registrací ověříte?', 'What will you check before registration?'), [
        choice(
          'compare',
          text(
            'Porovnáme požadavky místa s dovednostmi klientky a ověříme směny.',
            'Compare job requirements with the client’s skills and verify the hours.',
          ),
          text(
            'Klientka si vyžádá podmínky místa a sama rozhodne, zda jí ukázka kurzu stačí nebo chce pokračovat.',
            'The client requests the job conditions and decides whether the sample lesson was sufficient or she wants to continue.',
          ),
        ),
        choice(
          'enrol',
          text(
            'Rezervujeme celý kurz jako první krok k práci.',
            'Book the full course as a first step towards work.',
          ),
          text(
            'Klientka má termín kurzu, ale směny i potřebné dovednosti zůstávají neověřené. K rozhodnutí o práci jí stále chybí podklady.',
            'The client has a course date, but the hours and skill requirements remain unverified. She still lacks evidence to choose a job.',
          ),
        ),
      ]),
    },
  },
};

export function nextStep(scenario, decisions) {
  if (decisions.length === 0) return scenario.initial;
  if (decisions.length !== 1) return null;
  const first = scenario.initial.options.find((option) => option.id === decisions[0].choice);
  return scenario.branches[first?.next] || null;
}

export function evidenceText(value) {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= 1500;
}

export function validDecision(scenario, prior, decision) {
  const options = nextStep(scenario, prior)?.options;
  return (
    !!options?.some((option) => option.id === decision?.choice) &&
    scenario.sources.some((item) => item.id === decision.source) &&
    (!Object.hasOwn(decision, 'capacity') ||
      (scenario === cases.workshop && validCapacity(decision.capacity))) &&
    evidenceText(decision.reason)
  );
}

export function validAttempt(attempt) {
  if (attempt?.version !== 1 || !Object.hasOwn(cases, attempt.caseId)) return false;
  const scenario = cases[attempt.caseId];
  return (
    Array.isArray(attempt.decisions) &&
    attempt.decisions.length === 2 &&
    attempt.decisions.every((decision, index) =>
      validDecision(scenario, attempt.decisions.slice(0, index), decision),
    ) &&
    evidenceText(attempt.reflection)
  );
}
