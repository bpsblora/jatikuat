// Build the map shared by the browser and the local RT validator.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

const dir = fileURLToPath(new URL("../js/peta/", import.meta.url));
const input =
  process.argv[2] || resolve(dir, "3316 EDIT REKON final (2).geojson");
const source = JSON.parse(readFileSync(input, "utf8").replace(/^\uFEFF/, ""));
const ids = new Set();
const fields = [
  "idkec",
  "iddesa",
  "idsls",
  "idsubsls",
  "kdkec",
  "kddesa",
  "kdsls",
  "kdsubsls",
  "nmkec",
  "nmdesa",
  "nmsls",
  "periode",
];
const metrics = ["muatan", "kk", "bstt", "bsbtt", "bstt_k"];
const missing = new Set();
if (source.type !== "FeatureCollection" || !source.features?.length)
  throw Error("GeoJSON kosong atau bukan FeatureCollection.");
const features = source.features.map(({ properties: p, geometry }, index) => {
  const id = p.idsubsls;
  const fail = (field) => {
    throw Error(`Fitur ${index + 1} (${id}) tidak valid pada ${field}`);
  };
  if (!/^3316\d{12}$/.test(id) || ids.has(id)) fail("idsubsls");
  ids.add(id);
  const properties = {};
  for (const key of fields) {
    if (typeof p[key] !== "string" || !p[key].trim()) fail(key);
    properties[key] = p[key];
  }
  if (
    p.idkec !== id.slice(0, 7) ||
    p.iddesa !== id.slice(0, 10) ||
    p.idsls !== id.slice(0, 14) ||
    p.periode !== "2025_1"
  )
    fail("kode/periode");
  for (const key of metrics) {
    if (!Object.hasOwn(p, key)) fail(key);
    const raw = String(p[key] ?? "").trim();
    if (raw && (!/^\d+$/.test(raw) || !Number.isSafeInteger(+raw))) fail(key);
    if (!raw) missing.add(id);
    properties[key] = raw === "" ? null : Number(raw);
  }
  const { type, coordinates } = geometry;
  if (!["Polygon", "MultiPolygon"].includes(type) || !coordinates.length)
    fail("geometri");
  for (const poly of type === "Polygon" ? [coordinates] : coordinates) {
    if (!poly.length) fail("poligon");
    for (const ring of poly) {
      if (
        ring.length < 4 ||
        ring[0][0] !== ring.at(-1)[0] ||
        ring[0][1] !== ring.at(-1)[1]
      )
        fail("cincin poligon");
      for (const [x, y] of ring)
        if (
          !Number.isFinite(x) ||
          !Number.isFinite(y) ||
          x < 110.8 ||
          x > 111.9 ||
          y < -7.6 ||
          y > -6.6
        )
          fail("koordinat");
    }
  }
  return { type: "Feature", properties, geometry: { type, coordinates } };
});
const data = features.map((f) => JSON.stringify(f)).join(",\n");
writeFileSync(
  resolve(dir, "FINAL_SLS_202513316.js"),
  'var batas_sls = {"type":"FeatureCollection","features":[\n' +
    data +
    "\n]};\n",
);
console.log(`${ids.size} Sub-SLS, ${missing.size} dengan indikator kosong.`);
