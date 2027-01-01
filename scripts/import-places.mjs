// Run from the project root. Pass the Overpass JSON export as the first argument.
import { readFileSync, writeFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
const read = (path) => readFileSync(path, "utf8");
const raw = JSON.parse(read(process.argv[2]));
if (raw.remark || !raw.elements?.length)
  throw Error("Incomplete Overpass export");
const { geo } = runInNewContext(read("vendor/geo.js") + ";({geo})");
const areas = JSON.parse(read("js/peta/FINAL_KEC_202513316.geojson")).features;
const inside = (x, y) => areas.some((f) => geo.inside([x, y], f));
const osm = [],
  bps = [];
for (const e of raw.elements) {
  const t = e.tags,
    { lat, lon } = e.center ?? e;
  if (!t.name || t.access === "private" || !Number.isFinite(lat + lon))
    continue;
  if (
    ["house", "residential", "apartments", "detached", "dormitory"].includes(
      t.building,
    )
  )
    continue;
  if (t.railway && !["station", "halt", "stop"].includes(t.railway)) continue;
  if (
    !t.amenity &&
    !t.shop &&
    !t.office &&
    !t.tourism &&
    !t.railway &&
    !t.leisure &&
    !t.healthcare &&
    !t.historic &&
    !t.public_transport &&
    ![
      "school",
      "hospital",
      "mosque",
      "church",
      "government",
      "train_station",
      "university",
    ].includes(t.building) &&
    !["village", "town", "hamlet", "suburb"].includes(t.place) &&
    !["peak", "spring", "waterfall"].includes(t.natural)
  )
    continue;
  if (!inside(lon, lat)) continue;
  const tag = t.amenity || t.railway || t.place || t.tourism || t.building;
  const type =
    {
      school: "Sekolah",
      hospital: "Rumah sakit",
      clinic: "Klinik",
      pharmacy: "Apotek",
      station: "Stasiun",
      bank: "Bank",
      place_of_worship: "Tempat ibadah",
      marketplace: "Pasar",
      fuel: "SPBU",
      bus_station: "Terminal",
      hamlet: "Dusun",
      town: "Kota",
      village: "Desa",
      restaurant: "Restoran",
      park: "Taman",
      hotel: "Hotel",
    }[tag] ||
    (t.shop ? "Toko" : t.office ? "Kantor" : t.tourism ? "Wisata" : "Tempat");
  osm.push([t.name.trim(), lat, lon, type, t.alt_name || t.short_name || ""]);
}
// Only named public facilities. Never include houses, owners, creators, or photo URLs.
const source = read("js/16_landmark_3316.js");
const markers = JSON.parse(
  source.slice(source.indexOf("{"), source.lastIndexOf("}") + 1),
);
for (const { geometry, properties: p } of markers.features) {
  const n = p.nama?.trim().replace(/\s+/g, " ");
  if (
    !/^(?:MASJID|MASJIDIL|MUSHOLA|MUSALA|GEREJA|SDN?|SMPN?|SMAN?|SMKN?|MIN|MTSN?|MAN|TK|PAUD|PUSKESMAS|PUSKESMAS PEMBANTU|KANTOR (?:BPS|DESA|KECAMATAN|KELURAHAN|CAMAT|POS|POLISI)|BALAI DESA|BALAI KELURAHAN|PASAR|TERMINAL|STASIUN|SPBU|RSUD|RUMAH SAKIT|POLSEK|KORAMIL|LAPANGAN|ALUN ALUN|ALUN-ALUN|GOR) .+/i.test(
      n,
    )
  )
    continue;
  if (
    /\b(RUMAH (?!SAKIT)|BP|BPK|PAK|IBU|MILIK|BATAS|RT|RW|DEPAN|BELAKANG|SAMPING|UJUNG|SEBELAH|PERBATASAN|SAWAH|KEBUN|JALAN|UTARA|SELATAN|BARAT|TIMUR)\b/i.test(
      n,
    )
  )
    continue;
  const [lon, lat] = geometry.coordinates;
  if (!inside(lon, lat)) continue;
  bps.push([n, lat, lon, "Patokan Wilkerstat"]);
}
for (const [key, data] of Object.entries({ osm, bps })) {
  console.log(key, data.length);
  const credit =
    key === "osm"
      ? "© OpenStreetMap contributors, ODbL 1.0 https://www.openstreetmap.org/copyright " +
        raw.osm3s.timestamp_osm_base
      : "Wilkerstat BPS";
  writeFileSync(
    "js/places-" + key + ".js",
    "// " +
      credit +
      "\nconst places_" +
      key +
      " = " +
      JSON.stringify(data) +
      ";\n",
  );
}
