import { createServer } from "node:http";
import { DatabaseSync } from "node:sqlite";
import { randomBytes, randomUUID } from "node:crypto";
import { readFileSync, existsSync, statSync } from "node:fs";
import { extname } from "node:path";
import sharp from "sharp";
import { seed } from "./seed.mjs";
import { assert, visible, change } from "./domain.mjs";
import { profiles } from "./src/model.js";
const db = new DatabaseSync(process.env.DB_FILE || "demo.sqlite");
db.exec(`PRAGMA journal_mode=WAL;
 CREATE TABLE IF NOT EXISTS rooms(id TEXT PRIMARY KEY, updated INTEGER, state TEXT);
 CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY,room TEXT,user TEXT,expires INTEGER);
 CREATE TABLE IF NOT EXISTS photos(id TEXT PRIMARY KEY,room TEXT,owner TEXT,data BLOB);
 CREATE TABLE IF NOT EXISTS events(room TEXT,user TEXT,action TEXT,at INTEGER,version INTEGER);`);
const sql = (s) => db.prepare(s);
const day = 86400000;
function clean() {
  sql("DELETE FROM rooms WHERE updated < ?").run(Date.now() - day * 14);
  for (const table of ["sessions", "photos", "events"])
    sql(
      "DELETE FROM " + table + " WHERE room NOT IN (SELECT id FROM rooms)",
    ).run();
  sql("DELETE FROM sessions WHERE expires < ?").run(Date.now());
}
clean();
setInterval(clean, 3600000).unref();
const token = () => randomBytes(24).toString("hex");
const roomBy = (id) => sql("SELECT state FROM rooms WHERE id=?").get(id);
async function photoData(input) {
  assert(
    typeof input === "string" &&
      /^data:image\/(jpeg|webp|png);base64,/.test(input),
    "Použijte obrázek JPG, PNG nebo WebP.",
  );
  const image = sharp(Buffer.from(input.split(",")[1], "base64"), {
    limitInputPixels: 24000000,
  });
  try {
    const { format } = await image.metadata();
    assert(["jpeg", "webp", "png"].includes(format));
    return await image
      .rotate()
      .resize({
        width: 1500,
        height: 1500,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 82 })
      .toBuffer();
  } catch {
    assert(false, "Fotografii nelze načíst. Zkuste menší JPG.");
  }
}
const mime = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css",
  ".js": "text/javascript",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".svg": "image/svg+xml",
};
createServer(async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'self'",
  );
  const send = (obj, status = 200) => {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(obj));
  };
  try {
    const path = req.url.split("?")[0];
    if (!path.startsWith("/api/")) {
      const file = "dist" + (path === "/" ? "/index.html" : path);
      assert(
        /^\/[a-zA-Z0-9._/-]*$/.test(path) &&
          !path.includes("..") &&
          mime[extname(file)] &&
          existsSync(file) &&
          statSync(file).isFile(),
        "Nenalezeno",
        404,
      );
      res.setHeader("Content-Type", mime[extname(file)]);
      return res.end(readFileSync(file));
    }
    let sid =
      req.headers.cookie?.match(/(?:^|; *)folio=([a-f0-9]{48})(?:;|$)/)?.[1] ||
      "";
    const session = () =>
      sql("SELECT room,user FROM sessions WHERE id=? AND expires>?").get(
        sid,
        Date.now(),
      );
    let s = session();
    if (path.startsWith("/api/photo/")) {
      assert(s, "Přihlaste se znovu.", 401);
      const p = sql("SELECT owner,data FROM photos WHERE id=? AND room=?").get(
        path.slice(11),
        s.room,
      );
      assert(
        p && (p.owner === s.user || s.user === "teacher"),
        "Nedostupné",
        404,
      );
      res.setHeader("Content-Type", "image/webp");
      return res.end(p.data);
    }
    assert(
      req.method === "POST" &&
        path === "/api/state" &&
        req.headers["x-ante"] === "demo" &&
        req.headers["content-type"] === "application/json",
      "Nepovolený požadavek.",
      403,
    );
    const parts = [];
    let size = 0;
    for await (const part of req) {
      size += part.length;
      assert(size < 6500000, "Soubor je příliš velký.", 413);
      parts.push(part);
    }
    let b;
    try {
      b = JSON.parse(Buffer.concat(parts));
    } catch {
      assert(false, "Neplatná data.", 400);
    }
    assert(b && typeof b.action === "string");
    s = session();
    if (b.action === "open" && !s) {
      const room = randomBytes(12).toString("hex"),
        id = token();
      sql("INSERT INTO rooms VALUES(?,?,?)").run(
        room,
        Date.now(),
        JSON.stringify(seed()),
      );
      sql("INSERT INTO sessions VALUES(?,?,?,?)").run(
        id,
        room,
        "teacher",
        Date.now() + day * 14,
      );
      res.setHeader(
        "Set-Cookie",
        "folio=" +
          id +
          "; HttpOnly; SameSite=Lax; Path=/; Max-Age=1209600" +
          (req.headers["x-forwarded-proto"] === "https" ? "; Secure" : ""),
      );
      sid = id;
      s = { room, user: "teacher" };
    }
    assert(s, "Relace skončila. Obnovte stránku.", 401);
    // Only synthetic actors exist. Simulation is confined to the browser's room.
    if (b.action === "switch" || b.action === "join") {
      if (b.action === "join") {
        assert(
          typeof b.room === "string" &&
            /^[a-f0-9]{24}$/.test(b.room) &&
            roomBy(b.room),
          "Neplatný kód prostředí.",
        );
        s.room = b.room;
      }
      assert(typeof b.user === "string" && Object.hasOwn(profiles, b.user));
      s.user = b.user;
      sql("UPDATE sessions SET user=?,room=? WHERE id=?").run(
        s.user,
        s.room,
        sid,
      );
    }
    const photo =
      b.action === "submit" && b.photo ? await photoData(b.photo) : null;
    const current = session();
    assert(
      current?.user === s.user && current.room === s.room,
      "Profil se změnil. Obnovte stránku.",
      409,
    );
    const data = JSON.parse(roomBy(s.room).state);
    let saved;
    if (b.action === "sync" && b.actor === s.user && b.version === data.version)
      return send({ unchanged: true });
    if (!["open", "join", "switch", "sync"].includes(b.action)) {
      assert(
        b.actor === s.user && b.version === data.version,
        "Data se mezitím změnila. Obnovte stránku.",
        409,
      );
      const imageId = photo ? randomUUID() : undefined;
      saved = change(data, s.user, b, imageId);
      data.version++;
      db.exec("BEGIN IMMEDIATE");
      try {
        if (photo)
          sql("INSERT INTO photos VALUES(?,?,?,?)").run(
            imageId,
            s.room,
            s.user,
            photo,
          );
        sql("UPDATE rooms SET updated=?,state=? WHERE id=?").run(
          Date.now(),
          JSON.stringify(data),
          s.room,
        );
        sql("INSERT INTO events VALUES(?,?,?,?,?)").run(
          s.room,
          s.user,
          b.action,
          Date.now(),
          data.version,
        );
        db.exec("COMMIT");
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    }
    send({ ...visible(data, s.user), room: s.room, saved });
  } catch (e) {
    if (!e.status) console.error(e.message);
    send(
      { error: e.status ? e.message : "Změnu se nepodařilo uložit." },
      e.status || 500,
    );
  }
}).listen(Number(process.env.PORT || 3000), "0.0.0.0", () =>
  console.log("ANTE • demo ready"),
);
