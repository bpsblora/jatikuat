// From the repo root: node scripts/import-places.mjs file.csv
// The input must contain independently collected, publishable places only.
import { readFileSync, writeFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import Papa from "../vendor/papaparse.min.js";
const read = (path) => readFileSync(path, "utf8");
const dataFile = (path) =>
  JSON.parse(
    read(path)
      .replace(/^[^=]*=/, "")
      .trim()
      .replace(/;$/, ""),
  );
const sync = process.argv[2] === "--sync";
const input = sync
  ? "https://docs.google.com/spreadsheets/d/15hhD7aCLNpBCxsQktIRvDeUkGnH4PoZG1hJNT0swiaI/edit"
  : process.argv[2];
if (!input) throw Error("Berikan path CSV atau URL Google Sheets.");
let csv;
if (input.startsWith("https://docs.google.com/spreadsheets/d/")) {
  const id = input.split("/")[5];
  if (!/^[\w-]+$/.test(id)) throw Error("ID tidak valid");
  const r = await fetch(
    "https://docs.google.com/spreadsheets/d/" +
      id +
      "/gviz/tq?tqx=out:csv&sheet=Landmark&headers=1&tq=select%20A%2CB%2CC",
    { signal: AbortSignal.timeout(60000) },
  );
  if (sync && [401, 403].includes(r.status)) {
    throw Error("Sheet Landmark tidak bisa dibaca tanpa login. Indeks lama dipertahankan.");
  }
  if (!r.ok) throw Error("Sheet tidak dapat dibaca");
  if (!r.headers.get("content-type")?.includes("csv"))
    throw Error("Bukan CSV. Periksa akses baca Sheet.");
  csv = await r.text();
} else csv = read(input);
const { data, errors } = Papa.parse(csv, {
  skipEmptyLines: "greedy",
  delimitersToGuess: [",", ";", "\t"],
});
if (errors.length) throw Error("Periksa struktur CSV");
const headers = data.shift().map((x) => x.trim().toLowerCase());
const columns = ["namaasli", "latitude", "longitude"].map((k) =>
  headers.indexOf(k),
);
if (columns.includes(-1))
  throw Error("Kolom namaAsli, latitude dan longitude wajib ada.");
const ctx = {};
for (const path of ["vendor/geo.js", "js/spatial.js"])
  runInNewContext(read(path), ctx);
const features = dataFile("js/peta/FINAL_SLS_202513316.js").features;
const index = ctx.indexBoundaries(features, []);
const regions = {};
for (const [level, key] of ["kec", "desa", "subsls"].entries()) {
  const shapes =
    level === 2
      ? features
      : JSON.parse(
          read("js/peta/FINAL_" + key.toUpperCase() + "_202513316.geojson"),
        ).features;
  for (const { properties: p } of shapes)
    regions[p["id" + key]] = p[level === 2 ? "nmsls" : "nm" + key];
}
const places = [],
  seen = new Map(),
  excluded = { private: 0, invalid: 0, outside: 0, duplicates: 0 };
const skipped = ["Baris Sheet1,Alasan"];
function add(row, source, line) {
  const name = String(row[0] ?? "")
    .replace(/\s+/g, " ")
    .trim();
  const [lat, lng] = row
    .slice(1, 3)
    .map((x) => Number(String(x).replace(",", ".")));
  if (
    !name ||
    !Number.isFinite(lat + lng) ||
    lat < -8 ||
    lat > -6 ||
    lng < 110 ||
    lng > 112
  ) {
    excluded.invalid++;
    if (line) skipped.push(line + ",Koordinat atau nama tidak valid");
    return;
  }
  if (
    /\b(?:rumah(?!\s+(?:sakit|makan|bersalin|kopi|produksi|belajar|baca|jahit|sehat|kreatif)\b)|rmh|ruma|rumh|rumahku|rumahnya|omahku|rmhku|kediaman|hunian|kontrakan|omah|kosan|residence|pribadi|private|home|house|dalem)\b|^(?:pak|mas|mbak|ibu|bpk|mbah|bp|bu|sdr)\b|(?:\d[\s.-]*){8}|@|https?:/i.test(
      name,
    )
  ) {
    excluded.private++;
    if (line) skipped.push(line + ",Periksa privasi atau nama");
    return;
  }
  const found = index.lookup(lat, lng);
  if (!found.length) {
    excluded.outside++;
    if (line) skipped.push(line + ",Di luar cakupan Sub-SLS");
    return;
  }
  const key = name.toLowerCase().replace(/[\s.,_-]+/g, "");
  const near = seen.get(key) || [];
  if (near.some(([y, x]) => Math.hypot(y - lat, x - lng) < 0.0002)) {
    excluded.duplicates++;
    if (line) skipped.push(line + ",Duplikat berdekatan");
    return;
  }
  near.push([lat, lng]);
  seen.set(key, near);
  places.push([
    name,
    lat,
    lng,
    found.length === 1 ? found[0].properties.idsubsls : null,
    source,
  ]);
}
for (const [i, row] of data.entries())
  add(
    columns.map((i) => row[i]),
    0,
    i + 2,
  );
if (process.argv[3]) writeFileSync(process.argv[3], skipped.join("\n") + "\n");
const independent = places.length;
console.log("Penyaringan data mandiri", { ...excluded });
if (!independent) throw Error("Tidak ada titik yang dapat dimuat");
for (const row of dataFile("js/places-bps.js")) add(row, 1);
console.log({
  rows: data.length,
  independent,
  patokan: places.length - independent,
  excluded,
  regions: Object.keys(regions).length,
});
if (sync) {
  const old = JSON.parse(read("js/search.json")).places.filter(
    (row) => row[4] === 0,
  ).length;
  if (independent < old * 0.9)
    throw Error(
      "Jumlah tempat turun lebih dari 10%. Periksa isi Sheet sebelum menerbitkan.",
    );
}
const counts = { independent, wilkerstat: places.length - independent };
writeFileSync("js/search.json", JSON.stringify({ regions, places, counts }));
