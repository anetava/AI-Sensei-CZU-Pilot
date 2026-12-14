import React, { useEffect, useRef, useState } from "react";
import { RotateCcw, Check, Cuboid } from "lucide-react";
const tools = ["Vidlička", "Nůž", "Lžíce", "Sklenice"];
const places = [
  "Vlevo od talíře",
  "Vpravo u talíře",
  "Vpravo vně",
  "Nad špičkou nože",
];
const hints = [
  "Vidlička patří po levé ruce.",
  "Nůž polož vpravo u talíře, ostřím dovnitř.",
  "Polévku podáváme první. Lžíce proto patří vpravo zvenku.",
  "Sklenice na vodu patří nad špičku nože.",
];
const blank = [null, null, null, null];
export function Rehearsal({ layout, set }) {
  const ref = useRef(),
    view = useRef();
  const [selected, S] = useState(0),
    [coords, C] = useState([]),
    [angle, A] = useState(69),
    [flat, F] = useState(false),
    [failure, E] = useState(false),
    [check, H] = useState(false);
  useEffect(() => {
    let alive = true;
    import("./table")
      .then(({ createTable }) => {
        if (alive) {
          view.current = createTable(ref.current);
          C(view.current.draw((angle * Math.PI) / 180, layout));
        }
      })
      .catch(() => {
        if (alive) {
          F(true);
          E(true);
        }
      });
    return () => {
      alive = false;
      view.current?.dispose();
    };
  }, []);
  useEffect(() => {
    if (view.current) C(view.current.draw((angle * Math.PI) / 180, layout));
  }, [layout, angle]);
  function place(slot) {
    const next = layout.map((v, i) =>
      slot === i ? selected : v === selected ? null : v,
    );
    set(next);
    const n = tools.findIndex((t, i) => !next.includes(i));
    S(n === -1 ? selected : n);
    H(false);
  }
  const wrong = tools.findIndex((t, i) => layout[i] !== i);
  return (
    <article className="lab">
      <div className="row split">
        <h2>
          <Cuboid /> Nácvik prostírání
        </h2>
        {!failure && (
          <button className="link" onClick={() => F(!flat)}>
            {flat ? "3D" : "2D"}
          </button>
        )}
      </div>
      <p>
        Prostři k polévce a hlavnímu chodu. Vyber předmět a klepni na jeho
        místo. Potom si prohlédni stůl z jiného úhlu.
      </p>
      <div className="choices">
        {tools.map((name, i) => (
          <button key={i} aria-pressed={selected === i} onClick={() => S(i)}>
            {layout.includes(i) && <Check />}
            {name}
          </button>
        ))}
      </div>
      <div className={flat ? "table flat" : "table"}>
        <canvas
          hidden={flat}
          ref={ref}
          aria-label="Stůl s talířem a ubrouskem"
        />
        {places.map((label, i) => (
          <button
            key={i}
            className={
              check
                ? layout[i] === i
                  ? "good"
                  : "wrong"
                : layout[i] !== null
                  ? "placed"
                  : ""
            }
            aria-label={label + " · " + (tools[layout[i]] || "volné")}
            style={
              flat
                ? {}
                : { left: coords[i]?.[0] + "%", top: coords[i]?.[1] + "%" }
            }
            onClick={() => place(i)}
          >
            {flat ? label + " · " + (tools[layout[i]] || "volné") : i + 1}
          </button>
        ))}
      </div>
      {!flat && (
        <label className="row">
          Úhel pohledu
          <input
            type="range"
            min="38"
            max="90"
            value={angle}
            onChange={(e) => A(+e.target.value)}
          />
          {angle}°
        </label>
      )}
      <div className="actions">
        <button className="primary" onClick={() => H(true)}>
          Zkontrolovat
        </button>
        <button
          className="plain"
          onClick={() => {
            set(blank);
            S(0);
            H(false);
          }}
        >
          <RotateCcw />
          Znovu
        </button>
      </div>
      {check && (
        <p role="status">
          {wrong < 0
            ? "Výborně. Všechny čtyři předměty jsou na svém místě. Jak by se rozmístění změnilo bez polévky?"
            : hints[wrong]}
        </p>
      )}
    </article>
  );
}
