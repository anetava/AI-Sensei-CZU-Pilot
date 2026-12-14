import React, { useState } from "react";
import { Copy } from "lucide-react";
import { today, profiles, people, blocks, status } from "./model";
import {
  useApp,
  fmt,
  picture,
  workFor,
  waiting,
  Badge,
  Heading,
  Tabs,
  Back,
  Confirm,
} from "./ui";
import { Summary, Activity } from "./Activity";

function Detail() {
  const { data, lesson, route, teacher, edit, user, post, toast } = useApp();
  const l = lesson(route.id);
  const [tab, T] = useState(0),
    [who, W] = useState(
      people.includes(route.who)
        ? route.who
        : people.find((id) => waiting(workFor(data, l, id) || {})) || people[0],
    );
  if (!l) return <Back />;
  const w = workFor(data, l, teacher ? who : user);
  return (
    <>
      <Back />
      <Heading title={l.title}>
        {teacher && (
          <button
            className="plain"
            onClick={() =>
              edit({ ...l, id: undefined, published: false, date: today() })
            }
          >
            <Copy />
            Vytvořit kopii
          </button>
        )}
      </Heading>
      {teacher && (
        <Tabs
          items={["Pohled učitele", "Pohled studenta"]}
          active={tab}
          set={T}
        />
      )}
      {!teacher || tab === 1 ? (
        <Activity l={l} w={teacher ? undefined : w} preview={teacher} />
      ) : (
        <>
          <div className="columns editor grading">
            <section>
              <h2>Práce žáků</h2>
              <div className="choices">
                {people.map((id) => (
                  <button
                    key={id}
                    onClick={() => W(id)}
                    aria-pressed={who === id}
                  >
                    {profiles[id].name} ·{" "}
                    {status[workFor(data, l, id)?.state] || "Zadáno"}
                  </button>
                ))}
              </div>
              {!w && <p>Žák zatím neodevzdal práci.</p>}
              {w && <Review w={w} l={l} key={who + w.state} />}
            </section>
            <section>
              <Summary l={l} />
              <article>
                <h3>Postup učitele</h3>
                <p>{l.guide}</p>
                {l.mode === "practice" && <p>{l.safety}</p>}
                <h3>Výstup žáka</h3>
                {l.table && <p>3D nácvik prostírání · volitelné procvičení</p>}
                {l.blocks
                  .filter((b) => b.type !== "note")
                  .map((b, i) => (
                    <p key={i}>{b.text}</p>
                  ))}
                <h3>Kritéria</h3>
                <p>{l.criteria.join(" · ")}</p>
                <small>
                  Po schválení a reflexi se výsledek propojí s portfoliem.
                </small>
              </article>
            </section>
          </div>
        </>
      )}
    </>
  );
}
function History({ l, w, pin, setPin }) {
  return w.rounds.map((r, i) => {
    const editable = setPin && !r.review,
      point = r.review?.pin || (!r.review && pin);
    return (
      <article key={r.at}>
        <small>
          Verze {i + 1} · {fmt(r.at)}
        </small>
        {r.practiceScore !== undefined && (
          <p>Digitální nácvik · správně umístěno {r.practiceScore} ze 4</p>
        )}
        {r.answers.map(
          (a, j) =>
            a && (
              <div key={j}>
                <h3>{l.blocks[j].text}</h3>
                <p className="prose">{a}</p>
              </div>
            ),
        )}
        {r.photo && (
          <>
            <div
              className={"pin " + (editable ? "mark" : "")}
              onClick={(e) => {
                if (editable) {
                  const rect = e.currentTarget.getBoundingClientRect();
                  setPin([
                    (e.clientX - rect.x) / rect.width,
                    (e.clientY - rect.y) / rect.height,
                  ]);
                }
              }}
            >
              <img alt="Výsledek práce" src={picture(r.photo)} />
              {point && (
                <i
                  style={{
                    left: point[0] * 100 + "%",
                    top: point[1] * 100 + "%",
                  }}
                />
              )}
            </div>
            {editable &&
              (point ? (
                <button className="link" onClick={() => setPin(null)}>
                  Zrušit označení
                </button>
              ) : (
                <small>
                  Klepnutím na fotografii označte detail pro zpětnou vazbu.
                </small>
              ))}
          </>
        )}
        {r.review && (
          <div className="review">
            <Badge
              value={r.review.result === "approved" ? "Schváleno" : "K opravě"}
            />
            <p className="prose">{r.review.feedback}</p>
            {l.criteria.map((c, j) => (
              <small key={j}>
                {c} · {r.review.scores[j]} / 4
              </small>
            ))}
            <small>
              {profiles.teacher.name} · {fmt(r.review.at)}
            </small>
          </div>
        )}
      </article>
    );
  });
}
function Review({ l, w }) {
  const { post, toast, busy } = useApp();
  const [confirm, C] = useState(false),
    [feedback, F] = useState(""),
    [scores, S] = useState([0, 0]),
    [pin, P] = useState(null);
  const act = (action, body) =>
    post(action, { id: l.id, user: w.user, ...body }, () => toast("Uloženo"));
  const review = (result) =>
    act("review", { result, feedback, scores, pin, confirm });
  return (
    <>
      <Badge value={w.state} />
      {w.requested && (
        <article>
          <h3>BOZP · {fmt(w.requested)}</h3>
          <p>Vstupní otázka zodpovězena správně.</p>
          {w.checked.map((c) => (
            <small key={c}>✓ {c}</small>
          ))}
          {w.allowed ? (
            <p>Souhlas vyučujícího · {fmt(w.allowed)}</p>
          ) : (
            <>
              <Confirm checked={confirm} set={C}>
                Osobně jsem ověřila připravenost, poučení a zajištění dohledu.
              </Confirm>
              <button
                disabled={!confirm || busy}
                className="primary"
                onClick={() => act("allow", { confirm })}
              >
                Povolit výcvik
              </button>
            </>
          )}
        </article>
      )}
      <History l={l} w={w} pin={pin} setPin={P} />
      {w.state === "submitted" && (
        <article>
          <h2>Hodnocení</h2>
          <small>
            1 · začíná &nbsp; 2 · s pomocí &nbsp; 3 · samostatně &nbsp; 4 · s
            jistotou
          </small>
          {l.criteria.map((c, i) => (
            <div key={i}>
              <h3>{c}</h3>
              <Tabs
                items={[1, 2, 3, 4]}
                active={scores[i] - 1}
                set={(n) => S(scores.map((s, j) => (i === j ? n + 1 : s)))}
              />
            </div>
          ))}
          <label>
            Zpětná vazba
            <textarea
              value={feedback}
              maxLength={2000}
              onChange={(e) => F(e.target.value)}
            />
          </label>
          {l.mode === "practice" && (
            <Confirm checked={confirm} set={C}>
              Potvrzuji skutečné provedení výkonu.
            </Confirm>
          )}
          <div className="actions">
            <button
              className="plain"
              disabled={busy}
              onClick={() => review("returned")}
            >
              Vrátit k opravě
            </button>
            <button
              className="primary"
              disabled={busy}
              onClick={() => review("approved")}
            >
              Schválit práci
            </button>
          </div>
        </article>
      )}
      {w.reflection && (
        <article>
          <h3>Reflexe žáka</h3>
          <p>{w.reflection}</p>
        </article>
      )}
    </>
  );
}

export { Detail, History };
