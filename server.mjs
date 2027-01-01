// Node 24+. Serve locally or put behind an HTTPS reverse proxy.
import { handleRT, setupRT } from "./rt-api.mjs";
import http from "node:http";
import { DatabaseSync } from "node:sqlite";
import { createReadStream, statSync, mkdirSync, writeFileSync } from "node:fs";
import { join, extname } from "node:path";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL(".", import.meta.url));
const dir = process.env.JATI_DATA || join(homedir(), "Jatikuat-statistik");
mkdirSync(dir, { recursive: true });
const db = new DatabaseSync(join(dir, "usage.sqlite"));
const names = {
  view: "Halaman dibuka",
  district: "Peta kecamatan",
  village: "Peta desa",
  sls: "Peta Sub-SLS",
  coordinate: "Cari koordinat",
  gps: "Lokasi saya",
  match: "Titik cocok dengan SLS",
  layer: "Jenis peta",
  route: "Rute ditemukan",
  maps: "Klik Google Maps",
  theme: "Peta tematik",
  batch: "Koordinat massal",
  measure: "Ukur jarak dan luas",
  geotag: "Geotagging ketua RT",
};
const keys = Object.keys(names);
const day = () => new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
db.exec(`CREATE TABLE IF NOT EXISTS counts(date TEXT,event TEXT,n INTEGER,PRIMARY KEY(date,event));
CREATE TABLE IF NOT EXISTS seen(date TEXT,id TEXT,PRIMARY KEY(date,id));`);
const count = db.prepare(
  "INSERT INTO counts VALUES(?,?,1) ON CONFLICT(date,event) DO UPDATE SET n=n+1",
);
const unique = db.prepare("INSERT OR IGNORE INTO seen VALUES(?,?)");
function record({ event, id }) {
  if (
    !keys.includes(event) ||
    typeof id !== "string" ||
    !/^[a-f0-9-]{36}$/.test(id)
  )
    return false;
  const date = day();
  db.exec("BEGIN IMMEDIATE");
  try {
    db.prepare("DELETE FROM seen WHERE date < ?").run(date);
    if (unique.run(date, id).changes) count.run(date, "unique");
    count.run(date, event);
    db.exec("COMMIT");
    return true;
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}
function report() {
  const rows = db.prepare("SELECT * FROM counts ORDER BY date DESC").all();
  const daily = {},
    totals = {};
  for (const { date, event, n } of rows) {
    daily[date] ??= {};
    daily[date][event] = n;
    totals[event] = (totals[event] || 0) + n;
  }
  const columns = ["unique", ...keys];
  const headers = ["Tanggal WIB", "Browser unik", ...Object.values(names)];
  const table = Object.entries(daily).map(([date, row]) => [
    date,
    ...columns.map((k) => row[k] || 0),
  ]);
  writeFileSync(
    join(dir, "harian.csv"),
    "\uFEFF" + [headers, ...table].map((row) => row.join(",")).join("\r\n"),
  );
  const ranking = keys
    .filter((k) => !["view", "match"].includes(k))
    .sort((a, b) => (totals[b] || 0) - (totals[a] || 0));
  const bars = (data) =>
    data
      .map(
        ([label, n]) =>
          `<div><span>${label}</span><meter min="0" max="${Math.max(1, ...data.map((x) => x[1]))}" value="${n}"></meter><b>${n}</b></div>`,
      )
      .join("");
  const days = Array.from({ length: 14 }, (_, i) =>
    new Date(Date.parse(day()) - (13 - i) * 86400000)
      .toISOString()
      .slice(0, 10),
  );
  writeFileSync(
    join(dir, "laporan.html"),
    `<!doctype html><html lang="id"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Evaluasi Jatikuat</title>
  <style>body{font:16px/1.6 system-ui;background:#eef6f5;color:#123c38;margin:4vw}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(340px,100%),1fr));gap:20px}section,article{background:white;padding:20px;border-radius:16px;overflow:auto}article{margin-top:20px}div{display:grid;grid-template-columns:44% 1fr 14%;gap:6px}meter{width:100%;height:24px}td,th{padding:10px;border-bottom:1px solid #ddd;text-align:right}b{text-align:right}h2{font-size:18px}</style>
  <h1>Penggunaan Jatikuat</h1>Per ${day()} WIB · Hari ini ${daily[day()]?.unique || 0} browser unik dan ${daily[day()]?.view || 0} pembukaan halaman.
  <main><section><h2>Browser unik · 14 hari terakhir</h2>${bars(days.map((d) => [d, daily[d]?.unique || 0]))}</section>
  <section><h2>Penggunaan fitur · Semua tanggal</h2>${bars(ranking.map((k) => [names[k], totals[k] || 0]))}</section></main>
  <article><h2>Rincian hari dengan aktivitas</h2><table><tr>${headers.map((h) => "<th>" + h + "</th>").join("")}</tr>${table.map((row) => "<tr>" + row.map((n) => "<td>" + n + "</td>").join("") + "</tr>").join("")}</table></article>
  <p>Hari tanpa data ditampilkan sebagai nol. Browser unik adalah perkiraan, satu orang dapat memakai beberapa perangkat. Jumlah tindakan tidak menunjukkan kepuasan pengguna.</p></html>`,
  );
  console.log(dir);
}
if (process.argv.includes("--report")) report();
else if (process.argv.includes("--init-rt")) setupRT(dir);
else {
  const port = Number(process.env.PORT || 4173);
  const origins = new Set(
    [
      "http://127.0.0.1:" + port,
      "http://localhost:" + port,
      process.env.JATI_ORIGIN,
    ].filter(Boolean),
  );
  const mime = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css",
    ".js": "text/javascript",
    ".png": "image/png",
    ".svg": "image/svg+xml",
    ".woff2": "font/woff2",
    ".ico": "image/x-icon",
  };
  http
    .createServer(async (req, res) => {
      if (req.url === "/rt") return handleRT(req, res, dir, origins);
      const end = (status) => {
        res.writeHead(status);
        res.end();
      };
      if (req.method === "POST" && req.url === "/events") {
        if (!origins.has(req.headers.origin)) return end(403);
        res.setHeader("Access-Control-Allow-Origin", req.headers.origin);
        let body = "";
        try {
          for await (const chunk of req) {
            body += chunk;
            if (body.length > 256) return end(413);
          }
          const data = JSON.parse(body);
          if (!data || Object.keys(data).length !== 2 || !record(data))
            return end(400);
          return end(204);
        } catch (e) {
          return end(e instanceof SyntaxError ? 400 : 500);
        }
      }
      const path = req.url.split("?")[0];
      const file = path === "/" ? "index.html" : path.slice(1);
      const type = file === "js/search.json" ? "application/json" : mime[extname(file)];
      if (
        req.method !== "GET" ||
        !type ||
        !/^(index\.html|favicon\.ico|(?:js|css|vendor|images)\/[\w./-]+)$/.test(
          file,
        ) ||
        file.includes("..")
      )
        return end(404);
      try {
        const full = join(root, file);
        const { size } = statSync(full);
        res.writeHead(200, { "Content-Type": type, "Content-Length": size });
        createReadStream(full)
          .on("error", () => res.destroy())
          .pipe(res);
      } catch {
        end(404);
      }
    })
    .listen(port, "127.0.0.1", () => console.log("http://127.0.0.1:" + port));
}
