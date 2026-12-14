import { createRoot } from "react-dom/client";
import "@fontsource-variable/manrope";
import "@fontsource-variable/source-serif-4";
import "./style.css";
import React, { useState, useEffect, useRef } from "react";
import {
  Sun,
  BookOpen,
  Users,
  Library,
  Leaf,
  ChevronDown,
  ChevronRight,
  Search,
  Bell,
  ArrowRight,
  Menu,
  X,
  School,
  Check,
  FolderOpen,
  ChevronsUpDown,
  Settings2,
  ClipboardCheck,
  Globe2,
  Compass,
} from "lucide-react";
import { profiles, prepare, status } from "./model";
import { AppContext, useApp, waiting, Avatar, Cover, Icon } from "./ui";
import { Queue, Today, Lessons, Learners, LibraryPage } from "./dashboard";
import { Editor } from "./Editor";
import { Detail } from "./Review";
import { Diary, Portfolio, Career, Growth } from "./Portfolio";
const nav = {
  teacher: [
    ["Dnes", "Today", Sun],
    ["Moje výuka", "Teaching", BookOpen],
    ["Moji žáci", "Learners", Users],
    ["Moje knihovna", "Library", Library],
    ["Můj rozvoj", "Development", Leaf],
  ],
  learner: [
    ["Dnes", "Today", Sun],
    ["Výuka", "Learning", BookOpen],
    ["Odborný výcvik", "Training", ClipboardCheck],
    ["Portfolio", "Portfolio", FolderOpen],
    ["Kariéra", "Career", Compass],
  ],
};
async function request(payload) {
  const res = await fetch("/api/state", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Ante": "demo" },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw Error(data.error);
  return data;
}
function App() {
  const [data, setData] = useState(null),
    [route, setRoute] = useState({ page: 0 }),
    [modal, setModal] = useState(""),
    [notice, setNotice] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [en, setEn] = useState(localStorage.anteLang === "en");
  const t = (a, b) => (en ? b : a);
  const timer = useRef();
  function toast(message) {
    setNotice(message);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setNotice(""), 3400);
  }
  function go(page = 0, extra = {}) {
    setError("");
    setModal("");
    setRoute({ page, ...extra });
    window.scrollTo(0, 0);
  }
  function show(key) {
    setError("");
    setModal(key);
  }
  async function post(action, body = {}, after) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const next = await request({
        action,
        actor: data?.user,
        version: data?.version,
        ...body,
      });
      setData(next);
      after?.(next);
    } catch (e) {
      setError(
        e.message === "Failed to fetch"
          ? "Spojení se přerušilo. Zkuste to znovu."
          : e.message,
      );
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    post("open");
  }, []);
  useEffect(() => {
    if (!data || busy) return;
    let active = true,
      loading = false;
    async function sync() {
      if (document.hidden || loading) return;
      loading = true;
      try {
        const next = await request({
          action: "sync",
          version: data.version,
          actor: data.user,
        });
        if (!active || next.unchanged) return;
        if (next.room !== data.room || next.user !== data.user) {
          go();
          setData(next);
          return;
        }
        if (next.version > data.version) {
          if (route.page === "editor" && route.id) {
            const found = next.lessons.find((l) => l.id === route.id);
            if (
              JSON.stringify(found) !==
              JSON.stringify(data.lessons.find((l) => l.id === route.id))
            ) {
              setError(
                "Tento koncept se změnil na jiném zařízení. Před další úpravou jej znovu otevřete.",
              );
              return;
            }
          }
          setData(next);
        }
      } catch (e) {
        if (active && navigator.onLine) setError(e.message);
      } finally {
        loading = false;
      }
    }
    const timer = setInterval(sync, 5500);
    window.addEventListener("focus", sync);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("focus", sync);
    };
  }, [data, busy, route]);
  useEffect(() => {
    document.documentElement.lang = en ? "en" : "cs";
    const key = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        show("search");
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [en]);
  if (!data)
    return (
      <div className="loading">
        {error || "Načítám výuku…"}
        {error && <button onClick={() => post("open")}>Opakovat</button>}
      </div>
    );
  const { user } = data,
    teacher = user === "teacher",
    profile = profiles[user],
    items = nav[teacher ? "teacher" : "learner"];
  const pending = data.works.filter((w) =>
    teacher
      ? waiting(w)
      : ["approved", "allowed", "returned"].includes(w.state),
  );
  const { page } = route;
  const lesson = (id) => data.lessons.find((l) => l.id === id);
  function open(l, who = user) {
    if (l)
      go(!l.published ? "editor" : "detail", {
        id: l.id,
        who,
        back: typeof page === "number" ? page : 1,
      });
  }
  function edit(l = prepare()) {
    go("editor", { initial: l, back: typeof page === "number" ? page : 1 });
  }
  const Pages = teacher
    ? [Today, Lessons, Learners, LibraryPage, Growth]
    : [Today, Lessons, Diary, Portfolio, Career];
  const Page = Pages[page] || { editor: Editor, detail: Detail }[page];
  function sidebar() {
    return (
      <>
        <button className="brand" onClick={() => go()}>
          <img src="/mark.svg" alt="" />
          <span>
            ANTE<small>ACADEMY</small>
          </span>
        </button>
        <nav>
          {items.map(([cs, eng, I], i) => (
            <button
              key={i}
              className={
                (typeof page === "number" ? page : route.back) === i
                  ? "active"
                  : ""
              }
              onClick={() => go(i)}
            >
              <I />
              {t(cs, eng)}
              {teacher && i === 4 && <span className="adapt">ADAPTIO</span>}
            </button>
          ))}
        </nav>
        <div className="bottom">
          <button className="sideAction" onClick={() => show("settings")}>
            <Settings2 />
            {t("Nastavení", "Settings")}
          </button>
          <button className="profile" onClick={() => show("roles")}>
            <Avatar id={user} />
            <span>
              <b>{profile.name}</b>
              <small>
                {profile.role} · {profile.group}
              </small>
            </span>
            <ChevronsUpDown size={16} />
          </button>
        </div>
      </>
    );
  }
  const value = {
    data,
    user,
    teacher,
    pending,
    go,
    show,
    route,
    post,
    toast,
    open,
    edit,
    lesson,
    profile,
    items,
    busy,
    t,
    en,
    setEn,
    setError,
  };
  return (
    <AppContext.Provider value={value}>
      <aside>{sidebar()}</aside>
      <div className="shell">
        <header>
          <span className="mobile">
            <Icon label="Menu" onClick={() => show("menu")}>
              <Menu />
            </Icon>
            <img width="32" src="/mark.svg" alt="Ante" />
          </span>
          <div className="school">
            <School />
            Akademie hotelnictví a cestovního ruchu <span>Plzeň</span>
          </div>
          <div className="tools">
            <button onClick={() => show("search")} className="search">
              <Search />
              <span>{t("Hledat", "Search")}</span>
              <kbd>⌘ K</kbd>
            </button>
            <Icon
              label={t("Oznámení", "Notifications")}
              onClick={() => show("alerts")}
            >
              <Bell />
              {!!pending.length && <i />}
            </Icon>
            <button className="demo" onClick={() => show("roles")}>
              <span>Demo</span>
              {profile.role}
              <ChevronDown size={15} />
            </button>
          </div>
        </header>
        <main key={page + ":" + (route.id || "") + ":" + user}>
          <Page />
        </main>
      </div>
      {modal && (
        <Popup key={modal} modal={modal} error={error}>
          {modal === "menu" && sidebar()}
        </Popup>
      )}
      {error && !modal && (
        <div className="toast error" role="alert">
          {error}
          <Icon label="Zavřít" onClick={() => setError("")}>
            <X />
          </Icon>
        </div>
      )}
      {notice && (
        <div className="toast" role="status">
          <Check />
          {notice}
        </div>
      )}
    </AppContext.Provider>
  );
}
function Popup({ modal, children, error }) {
  const ref = useRef(),
    [q, Q] = useState(""),
    { data, user, go, show, post, open, teacher, en, setEn, t } = useApp();
  useEffect(() => {
    ref.current.showModal();
  }, []);
  const choices = data.lessons.filter((l) =>
    (l.title + " " + l.skill + " " + l.place)
      .toLowerCase()
      .includes(q.toLowerCase()),
  );
  return (
    <dialog
      ref={ref}
      onCancel={() => show("")}
      onClick={(e) => {
        if (e.target === ref.current) show("");
      }}
    >
      <div className="modal">
        <div className="row split">
          <h2>
            {
              {
                search: t("Hledat ve výuce", "Search lessons"),
                roles: t("Vyzkoušet jinou roli", "Try another role"),
                alerts: t("Oznámení", "Notifications"),
                settings: t("Nastavení", "Settings"),
              }[modal]
            }
          </h2>
          <Icon label="Zavřít" onClick={() => show("")}>
            <X />
          </Icon>
        </div>
        {children}
        {modal === "roles" && (
          <>
            <p>
              Samostatné demo s fiktivní třídou. Všechny role sdílejí jednu
              ukázku. Vkládejte pouze zkušební údaje.
            </p>
            {Object.entries(profiles).map(([id, p]) => (
              <button
                key={id}
                className="listrow"
                onClick={() => post("switch", { user: id }, () => go())}
              >
                <Avatar id={id} />
                <div>
                  <b>{p.name}</b>
                  <small>
                    {p.role} · {p.group}
                  </small>
                </div>
                {id === user ? <Check /> : <ChevronRight />}
              </button>
            ))}
            <button className="link" onClick={() => show("settings")}>
              Propojit další zařízení <ArrowRight />
            </button>
          </>
        )}
        {modal === "settings" && (
          <>
            <label>
              <Globe2 /> {t("Jazyk navigace", "Navigation language")}
              <select
                value={en ? "en" : "cs"}
                onChange={(e) => {
                  localStorage.anteLang = e.target.value;
                  setEn(e.target.value === "en");
                }}
              >
                <option value="cs">Čeština</option>
                <option value="en">English · preview</option>
              </select>
            </label>
            <hr />
            <h3>Propojení zařízení</h3>
            <p>
              Kód dává přístup ke všem rolím této ukázky. Zadejte ho jen na svém
              dalším zařízení. Data se po 14 dnech nečinnosti smažou.
            </p>
            <code>{data.room}</code>
            <label>
              Kód jiného dema
              <input value={q} onChange={(e) => Q(e.target.value.trim())} />
            </label>
            <button
              disabled={!q}
              className="primary"
              onClick={() => post("join", { room: q, user }, () => go())}
            >
              Přejít do dema
            </button>
          </>
        )}
        {modal === "alerts" && <Queue />}
        {modal === "search" && (
          <>
            <input
              aria-label="Hledat"
              autoFocus
              placeholder="Název, obor nebo učebna"
              value={q}
              onChange={(e) => Q(e.target.value)}
            />
            {choices.map((l) => (
              <button className="listrow" key={l.id} onClick={() => open(l)}>
                <Cover l={l} />
                <div>
                  <b>{l.title}</b>
                  <small>{l.skill}</small>
                </div>
                <ChevronRight />
              </button>
            ))}
            {!choices.length && <p>Žádné výsledky. Zkuste jiný výraz.</p>}
          </>
        )}
        {error && <p role="alert">{error}</p>}
      </div>
    </dialog>
  );
}
createRoot(document.getElementById("root")).render(<App />);
