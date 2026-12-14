import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import sharp from "sharp";
import { prepare, checks } from "../src/model.js";
const base = "http://127.0.0.1:3167/api/";
const child = spawn(process.execPath, ["server.mjs"], {
  env: { ...process.env, PORT: "3167", DB_FILE: ":memory:" },
});
before(async () => await once(child.stdout, "data"));
after(() => child.kill());
async function client() {
  let cookie = "",
    state;
  async function post(action, attrs = {}, status = 200) {
    const res = await fetch(base + "state", {
      method: "POST",
      headers: { "X-Ante": "demo", "Content-Type": "application/json", cookie },
      body: JSON.stringify({
        action,
        actor: state?.user,
        version: state?.version,
        ...attrs,
      }),
    });
    if (res.headers.has("set-cookie"))
      cookie = res.headers.get("set-cookie").split(";")[0];
    const obj = await res.json();
    assert.equal(res.status, status, JSON.stringify(obj.error));
    if (res.ok) state = obj;
    return obj;
  }
  await post("open");
  return {
    post,
    get state() {
      return state;
    },
    photo: (id) => fetch(base + "photo/" + id, { headers: { cookie } }),
  };
}
test("Sessions start in distinct rooms and cannot overwrite a foreign draft", async () => {
  const a = await client(),
    b = await client();
  assert.notEqual(a.state.room, b.state.room);
  const lesson = a.state.lessons.find((l) => !l.published);
  await b.post("publish", { lesson }, 409);
  await b.post("join", { room: "0".repeat(24), user: "teacher" }, 422);
  assert.equal(b.state.works.length, 3);
});
test("Student cannot see drafts, guide, peer work or submit for others", async () => {
  const a = await client();
  const lesson = a.state.lessons.find((l) => !l.published);
  const s = await a.post("switch", { user: "eliska" });
  assert(!s.lessons.some((l) => l.guide || !l.published));
  assert(s.works.every((w) => w.user === "eliska"));
  await a.post("publish", { lesson }, 403);
  await a.post("submit", { user: "adam", id: s.lessons[1].id }, 403);
  await a.post("submit", { id: lesson.id }, 404);
  await a.post("growth", { goal: "x", proof: "y" }, 403);
  await a.post("switch", { user: "principal" }, 422);
});
test("Practice enforces quiz and approval. Photos are decoded, stripped and scoped to room and actor.", async () => {
  const a = await client(),
    t = await client(),
    other = await client();
  const id = a.state.lessons[0].id;
  const req = { id, checked: checks.map(() => true), answer: 1 };
  const data = await sharp({
    create: { width: 20, height: 30, channels: 3, background: "#124523" },
  })
    .withMetadata()
    .jpeg()
    .toBuffer();
  const photo = "data:image/jpeg;base64," + data.toString("base64");
  const input = { id, answers: ["", "výkon"], photo };
  await a.post("switch", { user: "eliska" });
  await a.post("submit", input, 403);
  await a.post("ready", { ...req, answer: 0 }, 422);
  await a.post("ready", { ...req, checked: [true] }, 422);
  await a.post("ready", req);
  await a.post("allow", { id, confirm: true }, 403);
  await a.post("submit", input, 403);
  await t.post("join", { room: a.state.room, user: "teacher" });
  await t.post("allow", { id, user: "eliska", confirm: false }, 422);
  await t.post("allow", { id, user: "eliska", confirm: true });
  await a.post("submit", input, 409);
  await a.post("open");
  await a.post(
    "submit",
    { ...input, photo: "data:image/jpeg;base64,abc" },
    422,
  );
  await a.post("submit", { ...input, photo: null }, 422);
  const submitted = await a.post("submit", input);
  const file = submitted.works.find((w) => w.lesson === id).rounds[0].photo;
  const result = await t.photo(file);
  assert.equal(result.status, 200);
  const info = await sharp(Buffer.from(await result.arrayBuffer())).metadata();
  assert.equal(info.format, "webp");
  assert.equal(info.exif, undefined);
  assert.equal((await other.photo(file)).status, 404);
  await a.post("switch", { user: "adam" });
  assert.equal((await a.photo(file)).status, 404);
  await t.post("open");
  const review = {
    id,
    user: "eliska",
    scores: [4, 3],
    feedback: "OK",
    result: "approved",
  };
  await t.post("review", review, 422);
  await t.post("review", { ...review, confirm: true });
  await t.post("review", { ...review, confirm: true }, 422);
  await a.post("switch", { user: "eliska" });
  await a.post("reflect", { id, confirm: true, reflection: "Doplním detaily" });
  await a.post("reflect", { id, confirm: true, reflection: "Duplicita" }, 422);
});
test("No empty publication or overwriting published lessons. Session guard and stale writes fail closed.", async () => {
  const a = await client();
  const l = prepare("Příprava");
  await a.post("publish", { lesson: { ...l, blocks: [] } }, 422);
  await a.post("draft", { lesson: l, version: 0 }, 409);
  await a.post("draft", { lesson: l, actor: "adam" }, 409);
  const d = await a.post("draft", { lesson: l });
  const lesson = { ...l, id: d.saved };
  await a.post("publish", { lesson });
  await a.post("draft", { lesson }, 409);
  assert.equal(
    (await fetch(base + "state", { method: "POST", body: "{}" })).status,
    403,
  );
  assert.equal((await fetch(base + "../server.mjs")).status, 404);
});
