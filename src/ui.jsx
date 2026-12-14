import React, { createContext, useContext } from "react";
import { ArrowLeft } from "lucide-react";
import { status } from "./model";

const AppContext = createContext(null);
const useApp = () => useContext(AppContext);
const dates = (day, en = false, short = false) =>
  new Date(day + "T12:00Z").toLocaleDateString(en ? "en-GB" : "cs-CZ", {
    weekday: short ? undefined : "long",
    day: "numeric",
    month: short ? "short" : "long",
    year: short ? undefined : "numeric",
  });
const fmt = (d) =>
  new Date(d).toLocaleString("cs-CZ", {
    dateStyle: "short",
    timeStyle: "short",
  });
const picture = (id) => (id === "meal" ? "/meal.webp" : "/api/photo/" + id);
const workFor = (data, l, user = data.user) =>
  data.works.find((w) => w.user === user && w.lesson === l.id);
const waiting = (w) => ["submitted", "ready"].includes(w.state);
const sortLessons = (a, b) => (a.date + a.time).localeCompare(b.date + b.time);
function Avatar({ id }) {
  return <img className="avatar" alt="" src={"/" + id + ".webp"} />;
}
function Cover({ l }) {
  return <img className="cover" alt="" src={"/" + l.cover + ".webp"} />;
}
function Icon({ label, children, ...rest }) {
  return (
    <button
      type="button"
      className="icon"
      title={label}
      aria-label={label}
      {...rest}
    >
      {children}
    </button>
  );
}
function Badge({ value }) {
  return <span className={"badge " + value}>{status[value] || value}</span>;
}
function Heading({ title, children }) {
  return (
    <div className="heading">
      <h1>{title}</h1>
      {children}
    </div>
  );
}
function Tabs({ items, active, set }) {
  return (
    <div className="tabs">
      {items.map((s, i) => (
        <button
          key={i}
          type="button"
          aria-pressed={i === active}
          onClick={() => set(i)}
        >
          {s}
        </button>
      ))}
    </div>
  );
}
function Back({ children = "Zpět", dirty = false }) {
  const { go, route } = useApp();
  return (
    <button
      className="back"
      onClick={() => {
        if (!dirty || window.confirm("Opustit přípravu bez uložení změn?"))
          go(route.back);
      }}
    >
      <ArrowLeft />
      {children}
    </button>
  );
}
function Confirm({ checked, set, children }) {
  return (
    <label className="check">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => set(e.target.checked)}
      />
      {children}
    </label>
  );
}

export {
  AppContext,
  useApp,
  dates,
  fmt,
  picture,
  workFor,
  waiting,
  sortLessons,
  Avatar,
  Cover,
  Icon,
  Badge,
  Heading,
  Tabs,
  Back,
  Confirm,
};
