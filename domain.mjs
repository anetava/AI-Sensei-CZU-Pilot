import { randomUUID } from "node:crypto";
import { modes, blocks, checks, people, covers } from "./src/model.js";
export function assert(
  ok,
  message = "Tuto akci teď nelze provést.",
  status = 422,
) {
  if (!ok) throw Object.assign(new Error(message), { status });
}
function str(x, max = 3000, required = true) {
  assert(
    typeof x === "string" && x.length <= max && (!required || x.trim()),
    "Zkontrolujte délku a vyplnění polí.",
  );
  return x.trim();
}
export function visible(data, user) {
  if (user === "teacher") return { ...data, user };
  return {
    version: data.version,
    user,
    lessons: data.lessons
      .filter((l) => l.published)
      .map(({ guide, ...l }) => l),
    works: data.works.filter((w) => w.user === user),
  };
}
function validate(l, published) {
  assert(
    l &&
      typeof l.mode === "string" &&
      Object.hasOwn(modes, l.mode) &&
      covers.includes(l.cover),
  );
  assert(
    /^\d{4}-\d\d-\d\d$/.test(l.date) &&
      Number.isFinite(Date.parse(l.date)) &&
      new Date(l.date).toISOString().slice(0, 10) === l.date &&
      /^([01]\d|2[0-3]):[0-5]\d$/.test(l.time),
    "Zkontrolujte datum a čas.",
  );
  assert(
    Number.isInteger(l.minutes) && l.minutes >= 5 && l.minutes <= 480,
    "Délka musí být 5 až 480 minut.",
  );
  assert(Array.isArray(l.criteria) && l.criteria.length === 2);
  assert(
    Array.isArray(l.blocks) &&
      l.blocks.length <= 24 &&
      (!published || l.blocks.some((b) => b?.type !== "note")),
    "Přidejte alespoň jeden úkol nebo otázku. Limit je 24 bloků.",
  );
  return {
    published,
    table: l.mode === "practice" && l.table === true,
    title: str(l.title, 120),
    mode: l.mode,
    cover: l.cover,
    date: l.date,
    time: l.time,
    minutes: l.minutes,
    goal: str(l.goal, 500, published),
    skill: str(l.skill, 100, published),
    guide: str(l.guide, 1200, published),
    place: str(l.place, 100, published),
    safety: str(l.safety, 1200, published && l.mode === "practice"),
    criteria: l.criteria.map((c) => str(c, 200, published)),
    blocks: l.blocks.map((b) => {
      assert(b && typeof b.type === "string" && Object.hasOwn(blocks, b.type));
      return { type: b.type, text: str(b.text, 3000, published) };
    }),
  };
}
export function change(d, user, b, photo) {
  const teacher = user === "teacher",
    at = new Date().toISOString();
  const admin = () => assert(teacher, "Jen pro vyučující.", 403);
  if (["draft", "publish"].includes(b.action)) {
    admin();
    const item = validate(b.lesson, b.action === "publish");
    if (b.lesson.id) {
      const old = d.lessons.find((l) => l.id === b.lesson.id);
      assert(old && !old.published, "Publikovaná zadání nelze přepsat.", 409);
      Object.assign(old, item);
      return old.id;
    }
    item.id = randomUUID();
    d.lessons.unshift(item);
    return item.id;
  }
  if (b.action === "growth") {
    admin();
    d.growth.unshift({ goal: str(b.goal, 300), proof: str(b.proof, 2000), at });
    return;
  }
  const l = d.lessons.find((l) => l.id === b.id && l.published);
  assert(l, "Výuka není dostupná.", 404);
  const who = teacher ? b.user : user;
  assert(
    people.includes(who) && (!b.user || b.user === who),
    "Neplatný profil.",
    403,
  );
  let w = d.works.find((w) => w.lesson === l.id && w.user === who);
  const practical = l.mode === "practice";
  if (!w) {
    w = { user: who, lesson: l.id, state: "new", rounds: [] };
    d.works.push(w);
  }
  switch (b.action) {
    case "ready":
      assert(
        !teacher &&
          practical &&
          w.state === "new" &&
          checks.every((_, i) => b.checked?.[i] === true),
      );
      assert(b.answer === 1, "Zopakuj si, co uděláš při zjištění závady.");
      Object.assign(w, { checked: checks, requested: at, state: "ready" });
      break;
    case "allow":
      admin();
      assert(w.state === "ready" && b.confirm === true);
      Object.assign(w, { allowed: at, state: "allowed" });
      break;
    case "submit":
      assert(
        !teacher &&
          (w.state === "returned" ||
            w.state === (practical ? "allowed" : "new")),
        "Pro výcvik potřebuješ souhlas učitele.",
        403,
      );
      assert(!practical || photo, "Přilož fotografii výsledku.");
      assert(Array.isArray(b.answers) && b.answers.length === l.blocks.length);
      const practiceScore =
        l.table &&
        Array.isArray(b.layout) &&
        b.layout.length === 4 &&
        b.layout.some((n) => n !== null)
          ? b.layout.filter((n, i) => n === i).length
          : undefined;
      w.rounds.push({
        at,
        photo,
        practiceScore,
        answers: l.blocks.map((block, i) =>
          block.type === "note" ? "" : str(b.answers[i], 4000),
        ),
      });
      w.state = "submitted";
      break;
    case "review": {
      admin();
      assert(
        w.state === "submitted" && ["returned", "approved"].includes(b.result),
      );
      assert(
        Array.isArray(b.scores) &&
          b.scores.length === 2 &&
          b.scores.every((n) => [1, 2, 3, 4].includes(n)),
        "Vyhodnoťte obě kritéria.",
      );
      assert(
        !practical || b.result !== "approved" || b.confirm === true,
        "Potvrďte provedení výkonu.",
      );
      const round = w.rounds.at(-1);
      let pin;
      if (b.pin) {
        assert(
          round.photo &&
            Array.isArray(b.pin) &&
            b.pin.length === 2 &&
            b.pin.every((n) => Number.isFinite(n) && n >= 0 && n <= 1),
        );
        pin = b.pin;
      }
      round.review = {
        scores: b.scores,
        feedback: str(b.feedback, 2000),
        pin,
        result: b.result,
        at,
      };
      w.state = b.result;
      break;
    }
    case "reflect":
      assert(!teacher && w.state === "approved" && b.confirm === true);
      Object.assign(w, {
        reflection: str(b.reflection, 2000),
        state: "done",
        completed: at,
      });
      break;
    default:
      assert(false);
  }
}
