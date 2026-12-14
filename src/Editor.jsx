import React, { useState, useEffect } from "react";
import { Plus, ArrowRight, Trash2, ArrowUp, ArrowDown } from "lucide-react";
import { modes, blocks, covers } from "./model";
import { useApp, Icon, Heading, Tabs, Back, Confirm } from "./ui";
import { Activity } from "./Activity";

function Editor() {
  const { route, lesson, post, toast, go, busy, setError } = useApp();
  const [l, L] = useState(route.initial || lesson(route.id)),
    [preview, P] = useState(0);
  const dirty =
    JSON.stringify(l) !== JSON.stringify(route.initial || lesson(route.id));
  useEffect(() => {
    if (!dirty) return;
    const confirmExit = (e) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener("beforeunload", confirmExit);
    return () => window.removeEventListener("beforeunload", confirmExit);
  }, [dirty]);
  const change = (part) => L((old) => ({ ...old, ...part }));
  function setBlock(i, part) {
    change({
      blocks: l.blocks.map((b, j) => (j === i ? { ...b, ...part } : b)),
    });
  }
  function move(i, n) {
    const list = l.blocks.slice();
    list.splice(i + n, 0, list.splice(i, 1)[0]);
    change({ blocks: list });
  }
  function field(label, key, max = 100, multi = false) {
    const El = multi ? "textarea" : "input";
    return (
      <label>
        {label}
        <El
          maxLength={max}
          value={l[key]}
          onChange={(e) => change({ [key]: e.target.value })}
        />
      </label>
    );
  }
  function save(action) {
    post(action, { lesson: l }, (next) => {
      toast(action === "draft" ? "Koncept uložen" : "Zveřejněno pro 2. A");
      go(action === "draft" ? 1 : "detail", { id: next.saved, back: 1 });
    });
  }
  const mode = (m) => {
    const [name, guide, task, type] = modes[m];
    const kept = l.blocks.filter(
      (b) => !Object.values(modes).some((a) => a[2] === b.text),
    );
    change({
      mode: m,
      guide: Object.values(modes).some((a) => a[1] === l.guide)
        ? guide
        : l.guide,
      blocks: [...kept, { type, text: task }],
      cover: l.title ? l.cover : m === "practice" ? "service" : "study",
    });
  };
  return (
    <>
      <Back dirty={dirty} />
      <Heading title={l.id ? "Upravit přípravu" : "Nová výuka"} />
      <div className="row split wrap editorBar">
        <Tabs
          items={["Pohled učitele", "Pohled studenta"]}
          active={preview}
          set={P}
        />
        <div className="actions">
          <button
            disabled={busy}
            className="plain"
            onClick={() => save("draft")}
          >
            Uložit koncept
          </button>
          <button
            disabled={busy}
            className="primary"
            onClick={() => save("publish")}
          >
            Zveřejnit pro 2. A <ArrowRight />
          </button>
        </div>
      </div>
      {preview ? (
        <>
          <p>Náhled bez uložení odpovědí</p>
          <Activity l={l} preview />
        </>
      ) : (
        <div className="columns editor">
          <section>
            <label>
              Co dnes chcete učit?
              <input
                className="large"
                placeholder="Název výuky"
                maxLength={120}
                value={l.title}
                onChange={(e) => change({ title: e.target.value })}
              />
            </label>
            <div className="choices">
              {Object.entries(modes).map(([m, [name]]) => (
                <button
                  key={m}
                  aria-pressed={l.mode === m}
                  onClick={() => m !== l.mode && mode(m)}
                >
                  {name}
                </button>
              ))}
            </div>
            {field("Cíl výuky", "goal", 500, true)}
            {field("Postup učitele", "guide", 1200, true)}
            {l.mode === "practice" && (
              <Confirm checked={!!l.table} set={(table) => change({ table })}>
                Zařadit 3D nácvik prostírání
              </Confirm>
            )}
            {l.mode === "practice" &&
              field("BOZP a pracovní pomůcky", "safety", 1200, true)}
            <div className="sectionTitle">
              <h2>Aktivita žáka</h2>
              <label className="file">
                <Plus />
                Načíst text
                <input
                  type="file"
                  accept=".txt"
                  onChange={async (e) => {
                    const f = e.target.files[0];
                    if (!f) return;
                    const s = await f.slice(0, 12001).text();
                    if (s.length > 3000 || s.includes("\0"))
                      return setError("Použijte prostý text do 3 000 znaků.");
                    change({
                      blocks: [{ type: "note", text: s }, ...l.blocks],
                    });
                  }}
                />
              </label>
            </div>
            {l.blocks.map((b, i) => (
              <div className="block" key={i}>
                <div className="row">
                  <select
                    aria-label={"Druh bloku " + (i + 1)}
                    value={b.type}
                    onChange={(e) => setBlock(i, { type: e.target.value })}
                  >
                    {Object.entries(blocks).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                  <Icon
                    label="Nahoru"
                    disabled={!i}
                    onClick={() => move(i, -1)}
                  >
                    <ArrowUp />
                  </Icon>
                  <Icon
                    label="Dolů"
                    disabled={i === l.blocks.length - 1}
                    onClick={() => move(i, 1)}
                  >
                    <ArrowDown />
                  </Icon>
                  <Icon
                    label="Odebrat blok"
                    onClick={() =>
                      change({ blocks: l.blocks.filter((_, j) => j !== i) })
                    }
                  >
                    <Trash2 />
                  </Icon>
                </div>
                <textarea
                  aria-label={"Obsah bloku " + (i + 1)}
                  maxLength={3000}
                  placeholder="Pokyny pro žáky…"
                  value={b.text}
                  onChange={(e) => setBlock(i, { text: e.target.value })}
                />
              </div>
            ))}
            <button
              className="plain"
              disabled={l.blocks.length >= 24}
              onClick={() =>
                change({
                  blocks: [...l.blocks, { type: "question", text: "" }],
                })
              }
            >
              <Plus />
              Přidat blok
            </button>
          </section>
          <section>
            <article>
              <h3>2. A · Plán výuky</h3>
              <label>
                Datum
                <input
                  type="date"
                  value={l.date}
                  onChange={(e) => change({ date: e.target.value })}
                />
              </label>
              <div className="grid">
                <label>
                  Začátek
                  <input
                    type="time"
                    value={l.time}
                    onChange={(e) => change({ time: e.target.value })}
                  />
                </label>
                <label>
                  Minuty
                  <input
                    type="number"
                    min="5"
                    max="480"
                    value={l.minutes || ""}
                    onChange={(e) => change({ minutes: +e.target.value })}
                  />
                </label>
              </div>
              {field("Místo", "place")}
              <div className="covers">
                {covers.map((c, i) => (
                  <button
                    key={c}
                    aria-pressed={l.cover === c}
                    aria-label={"Fotografie " + (i + 1)}
                    onClick={() => change({ cover: c })}
                  >
                    <img src={"/" + c + ".webp"} alt="" />
                  </button>
                ))}
              </div>
            </article>
            <article>
              <h3>Výsledek a hodnocení</h3>
              <p>
                {l.mode === "practice"
                  ? "Fotografie výkonu a odpovědi"
                  : "Písemný výstup"}{" "}
                · Po hodnocení a reflexi se práce uloží do portfolia.
              </p>
              {field("Kompetence", "skill")}
              {l.criteria.map((c, i) => (
                <label key={i}>
                  Kritérium {i + 1}
                  <input
                    maxLength={200}
                    value={c}
                    onChange={(e) =>
                      change({
                        criteria: l.criteria.map((v, j) =>
                          i === j ? e.target.value : v,
                        ),
                      })
                    }
                  />
                </label>
              ))}
            </article>
          </section>
        </div>
      )}
    </>
  );
}

export { Editor };
