import React, { useState } from "react";
import {
  BookOpen,
  Users,
  Library,
  ChevronLeft,
  ChevronRight,
  Plus,
  CalendarDays,
  ArrowRight,
  ArrowUpRight,
  MapPin,
  NotebookPen,
  ShieldCheck,
  BookMarked,
} from "lucide-react";
import {
  today,
  offset,
  profiles,
  templates,
  people,
  prepare,
  status,
} from "./model";
import {
  useApp,
  dates,
  workFor,
  sortLessons,
  Avatar,
  Cover,
  Icon,
  Badge,
  Heading,
  Tabs,
} from "./ui";

function Queue() {
  const { pending, lesson, open, teacher, t } = useApp();
  return (
    <div>
      {pending.length === 0 && <p>{t("Vše je vyřízeno.", "All caught up.")}</p>}
      {pending.map((w) => {
        const l = lesson(w.lesson);
        return (
          <button
            className="listrow queue"
            key={l.id + w.user}
            onClick={() => open(l, w.user)}
          >
            <span className={"symbol " + w.state}>
              {w.state === "ready" ? (
                <ShieldCheck />
              ) : w.state === "submitted" ? (
                <NotebookPen />
              ) : (
                <BookMarked />
              )}
            </span>
            <div>
              <b>
                {
                  {
                    submitted: "Ohodnotit práci",
                    ready: "Ověřit připravenost",
                    returned: "Zapracovat připomínky",
                    approved: "Doplnit reflexi",
                    allowed: "Zahájit výcvik",
                  }[w.state]
                }
              </b>
              <small>
                {teacher && profiles[w.user].name + " · "}
                {l.title}
              </small>
            </div>
            <ChevronRight />
          </button>
        );
      })}
    </div>
  );
}
function Today() {
  const { profile, teacher, data, go, edit, open, pending, show, t, en } =
    useApp();
  const [day, setDay] = useState(today());
  const lessons = data.lessons.filter((l) => l.date === day).sort(sortLessons);
  const primary =
    data.lessons.find((l) => pending.some((w) => w.lesson === l.id)) ||
    lessons.find((l) => !workFor(data, l)) ||
    data.lessons.find((l) => !workFor(data, l));
  return (
    <>
      <Heading title={t("Dobrý den, ", "Hello, ") + profile.voc + "."}>
        <div className="date">
          <CalendarDays />
          {dates(today(), en)}
        </div>
      </Heading>
      <section className="hero">
        <div>
          <h2>
            {teacher
              ? t("Co dnes chcete učit?", "What will you teach today?")
              : primary?.title || "Tvůj pokrok"}
          </h2>
          <div className="actions">
            <button
              className="primary"
              onClick={() =>
                teacher ? edit() : primary ? open(primary) : go(3)
              }
            >
              {teacher ? <Plus /> : <ArrowRight />}
              {teacher
                ? t("Připravit novou výuku", "Plan a lesson")
                : primary
                  ? "Otevřít zadání"
                  : "Moje portfolio"}
            </button>
            <button className="plain" onClick={() => go(teacher ? 3 : 1)}>
              {teacher ? <Library /> : <BookOpen />}
              {teacher ? t("Z knihovny", "From library") : "Moje výuka"}
            </button>
          </div>
        </div>
      </section>
      <div className="columns home">
        <section>
          <div className="sectionTitle">
            <h2>
              {day === today()
                ? t("Dnešní výuka", "Today’s lessons")
                : dates(day, en, true)}
            </h2>
            <div className="row">
              {day !== today() && (
                <button className="link" onClick={() => setDay(today())}>
                  Dnes
                </button>
              )}
              <Icon
                label="Předchozí den"
                onClick={() => setDay(offset(day, -1))}
              >
                <ChevronLeft />
              </Icon>
              <Icon label="Další den" onClick={() => setDay(offset(day, 1))}>
                <ChevronRight />
              </Icon>
            </div>
          </div>
          {lessons.map((l) => (
            <LessonRow l={l} key={l.id} />
          ))}
          {!lessons.length && (
            <div className="empty">
              <CalendarDays />
              <p>Na tento den není naplánovaná výuka.</p>
              {teacher && (
                <button
                  className="link"
                  onClick={() => edit(prepare("", "lesson", day))}
                >
                  <Plus />
                  Přidat výuku
                </button>
              )}
            </div>
          )}
          <button className="link" onClick={() => go(1)}>
            {t("Veškerá výuka", "All lessons")} <ArrowRight />
          </button>
        </section>
        <section className="attention">
          <div className="sectionTitle">
            <h2>{t("K vyřízení", "To do")}</h2>
            <span className="count">{pending.length}</span>
          </div>
          <Queue />
          <button className="link" onClick={() => show("roles")}>
            {t("Změnit roli v demu", "Switch demo role")} <ArrowRight />
          </button>
        </section>
      </div>
    </>
  );
}
function LessonRow({ l, full = false }) {
  const { open, data, teacher, en } = useApp();
  const w = workFor(data, l);
  const mins =
    Number(l.time.slice(0, 2)) * 60 + Number(l.time.slice(3)) + l.minutes;
  return (
    <button className="lesson" onClick={() => open(l)}>
      <span className="time">
        <b>{l.time}</b>
        <small>
          {full
            ? dates(l.date, en, true)
            : String(Math.floor(mins / 60) % 24).padStart(2, "0") +
              ":" +
              String(mins % 60).padStart(2, "0")}
        </small>
      </span>
      <Cover l={l} />
      <div className="info">
        <b>{l.title}</b>
        <small>
          <Users />
          2. A <em /> <MapPin />
          {l.place}
        </small>
      </div>
      <Badge
        value={
          teacher ? (l.published ? "published" : "draft") : w?.state || "Zadáno"
        }
      />
      <ChevronRight />
    </button>
  );
}
function Lessons() {
  const { teacher, edit, data, t } = useApp(),
    [filter, set] = useState(0);
  const filtered = data.lessons
    .filter(
      (l) =>
        filter === 0 ||
        (filter === 1
          ? teacher
            ? !l.published
            : workFor(data, l)?.state !== "done"
          : teacher
            ? l.published
            : workFor(data, l)?.state === "done"),
    )
    .sort(sortLessons);
  return (
    <>
      <Heading
        title={teacher ? t("Moje výuka", "Teaching") : t("Výuka", "Learning")}
      >
        {teacher && (
          <button className="primary" onClick={() => edit()}>
            <Plus />
            Připravit novou výuku
          </button>
        )}
      </Heading>
      <Tabs
        items={
          teacher
            ? ["Vše", "Rozpracováno", "Zveřejněno"]
            : ["Vše", "Probíhající", "Dokončeno"]
        }
        active={filter}
        set={set}
      />
      {filtered.map((l) => (
        <LessonRow key={l.id} full l={l} />
      ))}
      {!filtered.length && <p>Žádná výuka v této části.</p>}
    </>
  );
}
function Learners() {
  const { data, lesson, open } = useApp();
  return (
    <>
      <Heading title="Moji žáci" />
      <h2>2. A · Odborná škola</h2>
      <div className="grid">
        {people.map((id) => (
          <article key={id}>
            <div className="row">
              <Avatar id={id} />
              <h3>{profiles[id].name}</h3>
            </div>
            <p>
              {
                data.works.filter((w) => w.user === id && w.state === "done")
                  .length
              }{" "}
              dokončeno z {data.lessons.filter((l) => l.published).length}{" "}
              zadání
            </p>
            {data.works
              .filter((w) => w.user === id)
              .map((w) => (
                <button
                  className="listrow"
                  key={w.lesson}
                  onClick={() => open(lesson(w.lesson), id)}
                >
                  <div>
                    <b>{lesson(w.lesson).title}</b>
                    <small>{status[w.state]}</small>
                  </div>
                  <ChevronRight />
                </button>
              ))}
          </article>
        ))}
      </div>
    </>
  );
}
function LibraryPage() {
  const { edit } = useApp();
  return (
    <>
      <Heading title="Moje knihovna" />
      <p>
        Upravitelné náměty pro výuku v Plzni. Obsah čeká na odborné schválení
        školy.
      </p>
      <div className="gallery">
        {templates.map((l) => (
          <button
            className="tile"
            key={l.title}
            onClick={() => edit({ ...l, date: today() })}
          >
            <Cover l={l} />
            <small>
              {l.skill} · {l.minutes} min
            </small>
            <h3>
              {l.title} <ArrowUpRight />
            </h3>
            <p>{l.goal}</p>
          </button>
        ))}
      </div>
    </>
  );
}

export { Queue, Today, LessonRow, Lessons, Learners, LibraryPage };
