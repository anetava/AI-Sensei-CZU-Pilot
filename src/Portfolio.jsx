import React, { useState } from "react";
import { ChevronRight, ArrowRight, ArrowUpRight, Printer } from "lucide-react";
import { profiles, templates } from "./model";
import { useApp, dates, fmt, picture, sortLessons, Heading, Tabs } from "./ui";
import { LessonRow } from "./dashboard";

function Diary() {
  const { data, lesson, open } = useApp();
  const [tab, T] = useState(0),
    [from, F] = useState(""),
    [to, D] = useState("");
  const list = data.lessons
    .filter((l) => l.mode === "practice")
    .sort(sortLessons);
  const entries = data.works.filter((w) => {
    const l = lesson(w.lesson);
    return (
      l.mode === "practice" &&
      w.state === "done" &&
      (!from || l.date >= from) &&
      (!to || l.date <= to)
    );
  });
  return (
    <>
      <Heading title="Odborný výcvik" />
      <Tabs items={["Zadání", "Deník výcviku"]} active={tab} set={T} />
      {!tab ? (
        list.map((l) => <LessonRow l={l} full key={l.id} />)
      ) : (
        <>
          <h2>Deník výcviku · {profiles[data.user].name}</h2>
          <div className="actions filters">
            <label>
              Od
              <input
                type="date"
                value={from}
                onChange={(e) => F(e.target.value)}
              />
            </label>
            <label>
              Do
              <input
                type="date"
                value={to}
                onChange={(e) => D(e.target.value)}
              />
            </label>
            <button
              className="plain"
              disabled={!entries.length}
              onClick={() => window.print()}
            >
              <Printer />
              Tisk / PDF
            </button>
          </div>
          {!entries.length && (
            <p>
              V tomto období zatím nejsou žádné potvrzené výkony. Po hodnocení
              doplň reflexi.
            </p>
          )}
          {entries.map((w) => {
            const l = lesson(w.lesson),
              r = w.rounds.at(-1);
            return (
              <article key={l.id}>
                <h2>{l.title}</h2>
                <p>
                  {dates(l.date)} · {l.place} · {l.minutes} min · {l.skill}
                </p>
                <p>{r.answers.join(" ")}</p>
                <img
                  className="attachment"
                  src={picture(r.photo)}
                  alt="Doklad výkonu"
                />
                <p>
                  {profiles.teacher.name} · {fmt(r.review.at)} ·{" "}
                  {r.review.feedback}
                </p>
                <p>
                  {l.criteria
                    .map((c, i) => c + " " + r.review.scores[i] + "/4")
                    .join(" · ")}
                </p>
                <p>
                  Reflexe · {fmt(w.completed)} · {w.reflection}
                </p>
                <button className="link" onClick={() => open(l)}>
                  Zobrazit postup <ArrowRight />
                </button>
              </article>
            );
          })}
        </>
      )}
    </>
  );
}
function Portfolio() {
  const { data, lesson, open, go } = useApp();
  const done = data.works.filter((w) => w.state === "done");
  return (
    <>
      <Heading title="Moje portfolio" />
      <p>
        {profiles[data.user].name} · {done.length} dokončených prací · Soukromá
        sbírka
      </p>
      {!done.length && (
        <article>
          <h2>První práce v portfoliu</h2>
          <p>
            Odevzdej zadání, projdi si hodnocení a doplň reflexi. Tady pak
            najdeš výstup i s potvrzenou kompetencí.
          </p>
          <button className="primary" onClick={() => go(1)}>
            Vybrat zadání
          </button>
        </article>
      )}
      <div className="gallery">
        {done.map((w) => {
          const l = lesson(w.lesson),
            r = w.rounds.at(-1);
          return (
            <button key={l.id} className="tile" onClick={() => open(l)}>
              <img
                className="cover"
                src={r.photo ? picture(r.photo) : "/" + l.cover + ".webp"}
                alt=""
              />
              <small>
                {l.skill} · {dates(l.date, false, true)}
              </small>
              <h3>
                {l.title}
                <ArrowUpRight />
              </h3>
              <p>{w.reflection}</p>
            </button>
          );
        })}
      </div>
    </>
  );
}
function Career() {
  const { data, lesson, go } = useApp();
  const done = data.works
    .filter((w) => w.state === "done")
    .map((w) => lesson(w.lesson).skill);
  return (
    <>
      <Heading title="Kariéra" />
      <p>
        Prozkoumej obory podle vlastních prací. Přehled je soukromý a vychází z
        názvů kompetencí.
      </p>
      {[
        "Koordinátor akcí",
        "Průvodce cestovního ruchu",
        "Vedoucí restaurace",
      ].map((role, i) => (
        <article key={i}>
          <h2>{role}</h2>
          {[
            [1, 3],
            [2, 4],
            [0, 5],
          ][i].map((j) => (
            <button
              className="listrow"
              key={j}
              onClick={() => go(done.includes(templates[j].skill) ? 3 : 1)}
            >
              <div>
                <b>{templates[j].skill}</b>
                <small>
                  {done.includes(templates[j].skill)
                    ? "Doloženo v portfoliu"
                    : "Námět k procvičení · " + templates[j].title}
                </small>
              </div>
              <ChevronRight />
            </button>
          ))}
        </article>
      ))}
    </>
  );
}
function Growth() {
  const { post, data, toast } = useApp(),
    [goal, G] = useState(""),
    [proof, P] = useState("");
  return (
    <>
      <Heading title="Můj rozvoj" />
      <section className="hero">
        <div>
          <small>ADAPTIO · MIKROLEKCE · 5 MIN</small>
          <h2>Počkejte na odpověď.</h2>
        </div>
      </section>
      <div className="columns editor">
        <article>
          <h2>Práce s tichem</h2>
          <p>
            Po otevřené otázce vydržte alespoň tři sekundy. Žáci získají čas
            uspořádat si myšlenky. Než někoho vyvoláte, nechte všechny napsat
            první větu odpovědi.
          </p>
          <label>
            Můj cíl
            <input
              value={goal}
              placeholder="Čeho si chci všimnout?"
              maxLength={300}
              onChange={(e) => G(e.target.value)}
            />
          </label>
          <h3>Vyzkoušejte si to</h3>
          <p>
            Položte kolegovi otázku „Jak byste přivítali nespokojeného hosta?“
            Odpočítejte tři sekundy a nechte ho domluvit. Postup pak použijte ve
            třídě.
          </p>
          <label>
            Reflexe a důkaz z výuky
            <textarea
              value={proof}
              maxLength={2000}
              onChange={(e) => P(e.target.value)}
              placeholder="Co se změnilo? Uveďte příklad bez osobních údajů."
            />
          </label>
          <button
            className="primary"
            onClick={() =>
              post("growth", { goal, proof }, () => {
                toast("Uloženo");
                P("");
                G("");
              })
            }
          >
            Uložit do profesního portfolia
          </button>
        </article>
        <section>
          <h2>Profesní portfolio</h2>
          {!data.growth.length && (
            <p>Po mikrolekci sem uložte první postřeh z praxe.</p>
          )}
          {data.growth.map((r) => (
            <article key={r.at}>
              <small>{fmt(r.at)}</small>
              <h3>{r.goal}</h3>
              <p>{r.proof}</p>
            </article>
          ))}
        </section>
      </div>
    </>
  );
}

export { Diary, Portfolio, Career, Growth };
