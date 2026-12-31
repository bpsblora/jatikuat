import { DatabaseSync } from "node:sqlite";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { join } from "node:path";
import { runInNewContext } from "node:vm";

export function setupRT(dir) {
  const file = join(dir, "akses-rt.json");
  const code = () => randomBytes(24).toString("base64url");
  if (!existsSync(file))
    writeFileSync(
      file,
      JSON.stringify({ petugas: code(), admin: code() }, null, 2),
      { flag: "wx", mode: 0o600 },
    );
  console.log("Berkas akses privat tersimpan di", file);
}

let shapes, geo, db;
function inside(id, lat, lng) {
  if (!shapes) {
    const raw = readFileSync(
      new URL("./js/peta/FINAL_SLS_202513316.js", import.meta.url),
      "utf8",
    );
    const ctx = {};
    runInNewContext(
      readFileSync(new URL("./vendor/geo.js", import.meta.url), "utf8"),
      ctx,
    );
    geo = ctx.geo;
    shapes = new Map(
      JSON.parse(
        raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1),
      ).features.map((f) => [f.properties.idsubsls, f]),
    );
  }
  return shapes.has(id) && geo.inside([lng, lat], shapes.get(id));
}
function validCode(expected, input) {
  if (typeof expected !== "string" || expected.length < 24) return false;
  const a = Buffer.from(expected),
    b = Buffer.from(input);
  return a.length === b.length && timingSafeEqual(a, b);
}
export async function handleRT(req, res, dir, origins) {
  function answer(status, data = {}) {
    res.writeHead(status, {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    });
    res.end(JSON.stringify(data));
  }
  if (!origins.has(req.headers.origin)) return answer(403);
  res.setHeader("Access-Control-Allow-Origin", req.headers.origin);
  res.setHeader("Vary", "Origin");
  if (req.method === "OPTIONS") {
    res.setHeader("Access-Control-Allow-Methods", "POST");
    res.setHeader(
      "Access-Control-Allow-Headers",
      "Authorization, Content-Type",
    );
    return answer(204);
  }
  if (req.method !== "POST") return answer(405);
  try {
    const file = join(dir, "akses-rt.json");
    if (!existsSync(file)) return answer(503);
    const secrets = JSON.parse(readFileSync(file, "utf8"));
    const token =
      req.headers.authorization?.match(/^Bearer ([\w-]+)$/)?.[1] || "";
    const admin = validCode(secrets.admin, token);
    if (!admin && !validCode(secrets.petugas, token)) return answer(401);
    let body = "";
    req.setEncoding("utf8");
    for await (const chunk of req) {
      body += chunk;
      if (body.length > 2500) return answer(413);
    }
    const d = JSON.parse(body);
    if (!db) {
      db = new DatabaseSync(join(dir, "lokasi-rt.sqlite"));
      db.exec(`CREATE TABLE IF NOT EXISTS tags (
        id INTEGER PRIMARY KEY, chief TEXT NOT NULL, partner TEXT NOT NULL, activity TEXT NOT NULL, sls TEXT NOT NULL,
        lat REAL NOT NULL,lng REAL NOT NULL, created TEXT DEFAULT CURRENT_TIMESTAMP,
        state TEXT DEFAULT 'pending', decided TEXT
      )`);
    }
    if (d.action === "login") return answer(200, { admin });
    if (d.action === "markers") {
      return answer(200, {
        rows: db
          .prepare(
            "SELECT id,chief,sls,lat,lng FROM tags WHERE state='approved'",
          )
          .all(),
      });
    }
    if (d.action === "submit") {
      const { chief, partner, activity, sls, lat, lng } = d;
      if (
        ![chief, partner, activity].every(
          (x, i) =>
            typeof x === "string" &&
            x.trim().length > 0 &&
            x.length <= (i === 2 ? 140 : 100),
        ) ||
        d.consent !== true ||
        !Number.isFinite(lat) ||
        !Number.isFinite(lng) ||
        !inside(sls, lat, lng)
      )
        return answer(400);
      db.prepare(
        "INSERT INTO tags(chief,partner,activity,sls,lat,lng) VALUES (?,?,?,?,?,?)",
      ).run(chief.trim(), partner.trim(), activity.trim(), sls, lat, lng);
      return answer(201);
    }
    if (!admin) return answer(403);
    if (d.action === "list")
      return answer(200, {
        rows: db
          .prepare(
            "SELECT * FROM tags WHERE state!='rejected' ORDER BY state DESC,id DESC",
          )
          .all(),
      });
    if (
      d.action === "decide" &&
      Number.isSafeInteger(d.id) &&
      ["approved", "rejected"].includes(d.state)
    ) {
      const done = db
        .prepare(
          "UPDATE tags SET state=?, decided=CURRENT_TIMESTAMP WHERE id=? AND (state='pending' OR (state='approved' AND ?='rejected'))",
        )
        .run(d.state, d.id, d.state);
      return answer(done.changes ? 200 : 409);
    }
    return answer(400);
  } catch (err) {
    return answer(err instanceof SyntaxError ? 400 : 500);
  }
}
