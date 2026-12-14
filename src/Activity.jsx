import React, { useState } from "react";
import { ArrowRight, Camera } from "lucide-react";
import { modes, blocks, checks, quiz } from "./model";
import { Rehearsal } from "./Rehearsal";
import { useApp, dates, Cover, Confirm } from "./ui";
import { History } from "./Review";

function Summary({ l }) {
  return (
    <article className="summary">
      <Cover l={l} />
      <small>
        {modes[l.mode][0]} · {l.skill}
      </small>
      <h3>{l.title || "Nová výuka"}</h3>
      <p>{l.goal}</p>
      <small>
        {dates(l.date, false, true)} · {l.time} · {l.minutes} min · {l.place}
      </small>
    </article>
  );
}
function Safety({ l, start }) {
  const [checked, C] = useState(checks.map(() => false)),
    [answer, A] = useState(-1);
  return (
    <article>
      <h2>Než začneš</h2>
      <p>{l.safety}</p>
      <h3>Co uděláš při zjištění závady na pomůcce?</h3>
      {quiz.map((q, i) => (
        <label className="check" key={i}>
          <input
            type="radio"
            name="quiz"
            checked={answer === i}
            onChange={() => A(i)}
          />
          {q}
        </label>
      ))}
      <hr />
      <h3>Kontrola připravenosti</h3>
      {checks.map((q, i) => (
        <Confirm
          key={i}
          checked={checked[i]}
          set={(v) => C(checked.map((a, j) => (j === i ? v : a)))}
        >
          {q}
        </Confirm>
      ))}
      <p>
        Digitální příprava nenahrazuje poučení ani dohled na pracovišti. Vyčkej
        na osobní souhlas vyučujícího.
      </p>
      <button
        className="primary"
        disabled={!checked.every(Boolean) || answer < 0}
        onClick={() => start({ checked, answer })}
      >
        Požádat o souhlas
      </button>
    </article>
  );
}
function Activity({ l, w, preview = false }) {
  const { post, toast, busy, setError } = useApp();
  const [answers, A] = useState(
      l.blocks.map((_, i) => w?.rounds.at(-1)?.answers[i] || ""),
    ),
    [photo, F] = useState(""),
    [reflect, R] = useState(""),
    [ok, O] = useState(false),
    [mock, M] = useState("new");
  const [layout, setLayout] = useState([null, null, null, null]);
  const state = preview ? mock : w?.state || "new",
    practical = l.mode === "practice";
  const ready =
    (!practical && state === "new") ||
    state === "allowed" ||
    state === "returned";
  const act = (action, payload) => {
    if (preview) {
      if (action === "ready" && payload.answer !== 1)
        return setError("Zopakuj si, co uděláš při zjištění závady.");
      setError("");
      M(action === "ready" ? "allowed" : "submitted");
      toast("Pouze náhled · bez uložení");
      return;
    }
    post(action, { ...payload, id: l.id }, () => {
      toast("Uloženo");
      window.scrollTo(0, 0);
    });
  };
  return (
    <div className="columns editor learning">
      <section>
        {preview && (
          <p>
            Pohled studenta · Ukázka bez uložení. Souhlas učitele se v náhledu
            simuluje.
          </p>
        )}
        {practical && state === "new" && (
          <>
            {l.blocks
              .filter((b) => b.type === "note")
              .map((b, i) => (
                <p className="prose" key={i}>
                  {b.text}
                </p>
              ))}
            <Safety l={l} start={(p) => act("ready", p)} />
          </>
        )}
        {state === "ready" && (
          <article>
            <h2>Čekáš na souhlas učitele</h2>
            <p>Začni až po osobním ověření učitelem.</p>
          </article>
        )}
        {state === "submitted" && (
          <article>
            <h2>Práce odevzdána</h2>
            <p>
              {preview
                ? "Zkušební průchod je hotový."
                : "Jakmile učitel práci zkontroluje, uvidíš zde zpětnou vazbu."}
            </p>
            {preview && (
              <button className="plain" onClick={() => M("new")}>
                Projít znovu
              </button>
            )}
          </article>
        )}
        {w?.rounds.length > 0 && <History l={l} w={w} />}
        {ready && l.table && <Rehearsal layout={layout} set={setLayout} />}
        {ready && (
          <>
            <h2>{state === "returned" ? "Oprava práce" : "Tvoje zadání"}</h2>
            {l.blocks.map((b, i) => (
              <article key={i}>
                <small>{blocks[b.type]}</small>
                <p className="prose">{b.text}</p>
                {b.type !== "note" && (
                  <textarea
                    placeholder="Tvoje odpověď…"
                    aria-label={"Odpověď " + (i + 1)}
                    maxLength={4000}
                    value={answers[i]}
                    onChange={(e) =>
                      A(answers.map((a, j) => (i === j ? e.target.value : a)))
                    }
                  />
                )}
              </article>
            ))}
            <article>
              <label>
                <Camera /> Fotografie výsledku{" "}
                {practical ? "· povinná" : "· volitelná"}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => {
                    const f = e.target.files[0];
                    F("");
                    if (!f) return;
                    if (f.size > 4500000) {
                      e.target.value = "";
                      return setError("Zvol menší fotografii do 4,5 MB.");
                    }
                    const fr = new FileReader();
                    fr.onload = () => F(fr.result);
                    fr.readAsDataURL(f);
                  }}
                />
              </label>
              <small>
                Jen ukázkové snímky bez lidí a osobních údajů. JPG, PNG nebo
                WebP do 4,5 MB.
              </small>
              {practical && (
                <button
                  className="link"
                  onClick={async () => {
                    const r = await fetch("/" + l.cover + ".webp");
                    const fr = new FileReader();
                    fr.onload = () => F(fr.result);
                    fr.readAsDataURL(await r.blob());
                  }}
                >
                  Použít ukázkovou fotografii
                </button>
              )}
              {photo && (
                <img className="attachment" src={photo} alt="Vybraná ukázka" />
              )}
            </article>
            <button
              disabled={busy}
              className="primary"
              onClick={() => act("submit", { answers, photo, layout })}
            >
              Odevzdat práci <ArrowRight />
            </button>
          </>
        )}
        {state === "approved" && (
          <article>
            <h2>Reflexe</h2>
            <p>
              {dates(l.date)} · {l.place} · {l.minutes} min · {l.skill}
            </p>
            <label>
              Co se ti povedlo a co příště změníš?
              <textarea
                value={reflect}
                maxLength={2000}
                onChange={(e) => R(e.target.value)}
              />
            </label>
            <Confirm checked={ok} set={O}>
              Potvrzuji správnost záznamu.
            </Confirm>
            <button
              disabled={!ok || busy}
              className="primary"
              onClick={() =>
                act("reflect", { reflection: reflect, confirm: ok })
              }
            >
              Uložit do portfolia
            </button>
          </article>
        )}
        {state === "done" && <NextStep w={w} l={l} />}
      </section>
      <section>
        <Summary l={l} />
        <article>
          <h3>Jak se práce hodnotí</h3>
          {l.criteria.map((c, i) => (
            <p key={i}>
              {i + 1}. {c} · 1–4 body
            </p>
          ))}
          <small>
            Po schválení práce doplníš reflexi a uložíš výsledek do portfolia.
          </small>
        </article>
      </section>
    </div>
  );
}
function NextStep({ w, l }) {
  const { go } = useApp();
  const scores = w.rounds.at(-1).review.scores;
  return (
    <article>
      <h3>Moje reflexe</h3>
      <p>{w.reflection}</p>
      <h3>Další krok</h3>
      <p>
        {Math.min(...scores) < 3
          ? "Procvič si s učitelem kritérium „" +
            l.criteria[scores.indexOf(Math.min(...scores))] +
            "“. Zkus postup vysvětlit na druhém příkladu."
          : "Zvládáš obě kritéria samostatně. Ukaž spolužákovi, jak postup upravíš pro jinou situaci."}
      </p>
      <button className="link" onClick={() => go(3)}>
        Moje portfolio <ArrowRight />
      </button>
    </article>
  );
}

export { Summary, Activity };
