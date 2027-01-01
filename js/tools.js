"use strict";
const pages = {
  home: "Cari wilayah",
  theme: "Peta tematik",
  batch: "Koordinat massal",
  measure: "Jarak & luas",
  rt: "Lokasi ketua RT",
};
let page = "home",
  drawing = null;

const overlays = Object.fromEntries(
  Object.keys(pages).map((k) => [k, L.featureGroup()]),
);
const fmt = (n) => n.toLocaleString("id-ID", { maximumFractionDigits: 5 });
const textOf = (id) => $(id).selectedOptions[0]?.textContent || "";
const pause = () => new Promise((resolve) => setTimeout(resolve, 0));
function status(id, text, bad = false) {
  $(id).textContent = text;
  $(id).classList.toggle("bad", bad);
}
function requireValue(ok, message) {
  if (!ok) throw Error(message);
}
function action(id, out, fn) {
  $(id).onclick = async () => {
    const btn = $(id),
      old = btn.textContent;
    btn.disabled = true;
    btn.textContent = "Memproses…";
    try {
      await fn();
    } catch (e) {
      status(out, e.message, true);
    } finally {
      btn.disabled = false;
      btn.textContent = old;
    }
  };
}
function frame(group) {
  const b = group.getBounds();
  const extra =
    page === "theme" && mobile.matches
      ? Math.min($("key").offsetHeight, Math.max(0, map.getSize().y - 330))
      : 0;
  if (b.isValid())
    map.fitBounds(b, {
      paddingTopLeft: [25, mobile.matches ? 76 : 56],
      paddingBottomRight: mobile.matches ? [35, 104 + extra] : [50, 50],
      maxZoom: 17,
      animate: false,
    });
}
map.on("resize", () => {
  if (page === "theme" && overlays.theme.getLayers().length && !following)
    frame(overlays.theme);
});
function openTool() {
  if (mobile.matches) {
    $("panel").classList.add("open");
    $("closePanel").focus({ preventScroll: true });
  }
}
function switchPage(next) {
  if (drawing) finishDraw();
  if (page !== next) {
    follow(false);
    map.closePopup();
    toggleStyles(false);
    notice("");
    overlays[page].remove();
    // Empty Leaflet canvases still intercept taps meant for the next map.
    if (page === "theme") themeCanvas.remove();
    if (page === "batch") canvas.remove();
    if (page === "home") {
      version++;
      labels.remove();
      results.remove();
      homeCanvas.remove();
      if (route) {
        route.remove();
        route = null;
      }
    }
    page = next;
    $("key").hidden = page !== "theme" || !$("key").children.length;
    if (page === "home") {
      results.addTo(map);
      labels.addTo(map);
      if (!results.getLayers().length) reset();
      else fit();
    } else {
      overlays[page].addTo(map);
      if (overlays[page].getLayers().length) frame(overlays[page]);
      else if (["theme", "batch"].includes(page))
        map.setView([-7.02, 111.4], 10, { animate: false });
    }
  }
  document.body.dataset.page = page;
  updateThemeLabels();
  updateLook(page);
  for (const el of document.querySelectorAll("nav button")) {
    if (el.dataset.page === page) el.setAttribute("aria-current", "page");
    else el.removeAttribute("aria-current");
  }
  for (const key of Object.keys(pages)) $(key).hidden = key !== page;
  $("extras").hidden = page === "home";
  $("reset").hidden = page !== "home";
  $("panel").querySelector("h1").textContent =
    page === "home" ? homeHeading() : pages[page];
  $("openPanel").innerHTML =
    icon(
      page === "home"
        ? "search"
        : document.querySelector("nav [aria-current]").dataset.icon,
    ) + (page === "home" ? homeHeading() : pages[page]);
  $("panel").scrollTop = 0;
}
document.querySelectorAll("nav button").forEach(
  (btn) =>
    (btn.onclick = () => {
      switchPage(btn.dataset.page);
      if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
        const glyph = btn.querySelector("svg");
        glyph.getAnimations?.().forEach((animation) => animation.cancel());
        glyph.animate?.(
          [
            { transform: "none" },
            { transform: "translateY(-3px) scale(1.16)", offset: 0.4 },
            { transform: "translateY(1px) scale(.98)", offset: 0.8 },
            { transform: "none" },
          ],
          { duration: 300, easing: "ease-out" },
        );
      }
      openTool();
    }),
);
switchPage("home");
$("fit").onclick = () => {
  follow(false);
  if (page === "home") fit();
  else frame(overlays[page]);
};

function workbook(payload) {
  return new Promise((resolve, reject) => {
    const worker = new Worker("js/workbook.js");
    const timer = setTimeout(
      () =>
        done(null, "Berkas terlalu berat. Coba bagi menjadi beberapa bagian."),
      90000,
    );
    function done(result, error) {
      clearTimeout(timer);
      worker.terminate();
      error ? reject(Error(error)) : resolve(result);
    }
    worker.onerror = () =>
      done(null, "Pembaca berkas gagal dimuat. Muat ulang halaman.");
    worker.onmessage = (e) => done(e.data, e.data.error);
    worker.postMessage(payload);
  });
}
async function download(rows, name, csv = false) {
  const { blob } = await workbook({ rows, csv });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name + (csv ? ".csv" : ".xlsx");
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}
const dataFiles = {};
function columns(id, names, match, optional = false) {
  const el = $(id);
  el.replaceChildren();
  if (optional) el.add(new Option("Tanpa kode tugas", ""));
  names.forEach((name, i) => el.add(new Option(name, String(i))));
  const idx = names.findIndex((h) =>
    match.test(h.toLowerCase().replace(/[ _-]/g, "")),
  );
  if (idx >= 0) el.value = String(idx);
}
for (const mode of ["theme", "batch"]) {
  $(mode + "File").onchange = async (e) => {
    const input = e.target,
      file = input.files[0],
      out = mode + "Status";
    dataFiles[mode] = null;
    $(mode + "Columns").hidden = true;
    if (mode === "batch") clearBatch();
    else clearTheme();
    if (!file) return;
    input.disabled = true;
    status(out, "Membaca berkas…");
    try {
      const data = await workbook({ file, mode });
      requireValue(
        data.headers.length >= 2,
        "Diperlukan setidaknya dua kolom.",
      );
      dataFiles[mode] = data;
      if (mode === "theme") {
        columns(
          "idColumn",
          data.headers,
          /^(id(kec|desa|sls|subsls)|kode(wilayah)?)$/,
        );
        const fields = data.headers.map((h) => h.toLowerCase());
        const detected = [2, 3, 1, 0].find((level) =>
          fields.includes(codeFields[level]),
        );
        if (detected !== undefined) {
          $("level").value = String(detected);
          $("idColumn").value = String(fields.indexOf(codeFields[detected]));
        }
        columns("dataColumn", data.headers, /^(nilai|indikator|value|muatan)$/);
        if ($("dataColumn").value === $("idColumn").value)
          $("dataColumn").selectedIndex = data.headers.length - 1;
        inferScale();
      } else {
        columns("latCol", data.headers, /^(lat|lintang|latitude|y)$/);
        columns("lngCol", data.headers, /^(lng|lon|long|bujur|longitude|x)$/);
        columns(
          "targetCol",
          data.headers,
          /^(kode(tugas|wilayah)?|id(subsls|sls|desa|kec))$/,
          true,
        );
      }
      $(mode + "Columns").hidden = false;
      status(
        out,
        fmt(data.body.length) + " baris terbaca. Periksa pilihan kolom.",
      );
    } catch (err) {
      status(out, err.message, true);
      input.value = "";
    } finally {
      input.disabled = false;
    }
  };
}
const clean = (x) => String(x ?? "").trim();
function decimal(x) {
  const s = clean(x).replace(",", ".");
  return /^[-+]?(?:\d+\.?\d*|\.\d+)$/.test(s) && Number.isFinite(Number(s))
    ? Number(s)
    : NaN;
}
const codeFields = [...keys, "idsls"];
const expectedLengths = [7, 10, 16, 14];
const levelData = (level) => load(level === 3 ? 2 : level);
let customTheme = false,
  issues = [],
  themeVersion = 0;
function clearTheme() {
  resetThemeExport();
  themeVersion++;
  overlays.theme.clearLayers();
  $("key").replaceChildren();
  $("key").hidden = true;
  $("saveMap").hidden = true;
  $("saveMap").onclick = null;
  $("unmatched").hidden = true;
  issues = [];
  status("themeStatus", "");
}
let villageMode = false;
function sourceMode(custom, village = false) {
  villageMode = village;
  $("village").ariaPressed = String(village);
  $("villageForm").hidden = $("villageSource").hidden = !village;
  $("loadForm").hidden = $("loadSource").hidden = village;
  $("kecScope").hidden =
    $(village ? "villageLevel" : "loadLevel").value === "0";
  $("desaScope").hidden = village || $("loadLevel").value !== "2";
  if (!custom && !village) $("loadLevel").onchange();
  customTheme = custom;
  $("custom").ariaPressed = String(custom);
  $("builtin").ariaPressed = String(!custom && !village);
  $("customForm").hidden = !custom;
  $("builtinForm").hidden = custom;
  clearTheme();
}
$("custom").onclick = () => sourceMode(true);
$("village").onclick = () => sourceMode(false, true);
$("builtin").onclick = () => sourceMode(false);
function categories() {
  const idx = $("dataColumn").value;
  return [
    ...new Set(
      dataFiles.theme.body.map((row) => clean(row[idx])).filter(Boolean),
    ),
  ];
}
function inferScale() {
  const list = categories();
  $("scale").value =
    list.filter((v) => Number.isFinite(decimal(v))).length >= list.length * 0.9
      ? "ratio"
      : "nominal";
  $("orderBox").hidden = true;
  $("ordering").value =
    list.length <= 12
      ? list
          .sort((a, b) => a.localeCompare(b, "id", { numeric: true }))
          .join("; ")
      : "";
}
$("scale").onchange = () => {
  $("orderBox").hidden = $("scale").value !== "ordinal";
};
$("dataColumn").onchange = inferScale;
function sortCode(field) {
  return (a, b) => a.properties[field].localeCompare(b.properties[field]);
}
load(0)
  .then((features) => {
    for (const { properties: p } of [...features].sort(sortCode("idkec"))) {
      const option = new Option(label(p, 0), p.idkec);
      option.dataset.name = title(p.nmkec);
      $("kecFilter").add(option);
    }
  })
  .catch(() =>
    status(
      "themeStatus",
      "Gagal memuat daftar kecamatan. Muat ulang halaman.",
      true,
    ),
  );
$("villageLevel").onchange = () => {
  $("kecScope").hidden = $("villageLevel").value === "0";
};
$("loadLevel").onchange = () => {
  const level = +$("loadLevel").value;
  $("kecScope").hidden = level === 0;
  $("desaScope").hidden = level !== 2;
  if (level === 0) $("kecFilter").value = "";
  $("kecFilter").onchange();
};
$("kecFilter").onchange = async () => {
  const kec = $("kecFilter").value,
    d = $("desaFilter");
  d.replaceChildren(new Option("Semua desa / kelurahan", ""));
  d.disabled = true;
  if (villageMode || !kec || $("loadLevel").value !== "2") return;
  try {
    const list = await load(1);
    if ($("kecFilter").value !== kec || $("loadLevel").value !== "2") return;
    for (const { properties: p } of list
      .filter((f) => f.properties.idkec === kec)
      .sort(sortCode("iddesa"))) {
      const option = new Option(p.kddesa + " · " + title(p.nmdesa), p.iddesa);
      option.dataset.name = title(p.nmdesa);
      d.add(option);
    }
    d.disabled = false;
  } catch (e) {
    status("themeStatus", e.message, true);
  }
};
action("themeTemplate", "themeStatus", async () => {
  const level = +$("level").value,
    field = codeFields[level],
    seen = new Set();
  const rows = [[field, "Kecamatan", "Desa", "SLS", "Nilai"]];
  for (const { properties: p } of await levelData(level)) {
    if (seen.has(p[field])) continue;
    seen.add(p[field]);
    rows.push([p[field], p.nmkec, p.nmdesa || "", p.nmsls || "", ""]);
  }
  await download(rows, "Templat-" + field);
});
const ramp = ["#ffef64", "#ffb334", "#ff7027", "#d52222", "#850018"];
function shade(i, count) {
  if (count === 1) return ramp[2];
  const pos = (i * (ramp.length - 1)) / (count - 1);
  const a = Math.floor(pos);
  if (pos === a) return ramp[a];
  const channel = (n, j) => parseInt(ramp[n].slice(j, j + 2), 16);
  return (
    "#" +
    [1, 3, 5]
      .map((j) =>
        Math.round(
          channel(a, j) + (pos - a) * (channel(a + 1, j) - channel(a, j)),
        )
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
}
const measures = [...$("metric").options].map((o) => ({
  key: o.value,
  title: o.text.split(" · ")[0],
  description: o.dataset.desc,
}));
// Sum each indicator separately so that an absent value never becomes a zero.
async function loadMapFeatures(level) {
  if (level === 2) return load(2);
  const [areas, sub] = await Promise.all([load(level), load(2)]);
  const field = codeFields[level];
  const byCode = new Map();
  for (const { properties: p } of sub) {
    const code = p[field];
    if (!byCode.has(code))
      byCode.set(code, { total: 0, present: {}, values: {} });
    const group = byCode.get(code);
    group.total++;
    for (const { key } of measures) {
      if (!clean(p[key])) continue;
      group.values[key] = (group.values[key] ?? 0) + Number(p[key]);
      group.present[key] = (group.present[key] ?? 0) + 1;
    }
  }
  return areas.map((f) => {
    const group = byCode.get(f.properties[field]);
    const properties = {
      ...f.properties,
      totalSub: group?.total ?? 0,
      present: group?.present ?? {},
    };
    for (const { key } of measures)
      properties[key] = group?.values[key] ?? null;
    return { ...f, properties };
  });
}
function coverageText(present, total) {
  return fmt(present) + " dari " + fmt(total) + " Sub-SLS berdata";
}
function themeScope(level, custom) {
  const parts = [];
  if (!custom && level === 2 && $("desaFilter").value)
    parts.push($("desaFilter").selectedOptions[0].dataset.name);
  if (!custom && level > 0 && $("kecFilter").value)
    parts.push("Kecamatan " + $("kecFilter").selectedOptions[0].dataset.name);
  return [...parts, "Kabupaten Blora"].join(", ");
}
function metricHelp() {
  $("metricDesc").textContent = $("metric").selectedOptions[0].dataset.desc;
}
$("metric").onchange = metricHelp;
metricHelp();
function loadDetails(properties, active) {
  const content = info(properties, null);
  const dl = document.createElement("dl");
  dl.className = "loads";
  for (const { key, title, description } of measures) {
    const row = document.createElement("div");
    row.title = description;
    if (key === active) row.className = "current";
    const term = document.createElement("dt"),
      amount = document.createElement("dd");
    term.textContent = title;
    const value = clean(properties[key]);
    amount.textContent = value ? fmt(Number(value)) : "Tanpa data";
    row.append(term, amount);
    dl.append(row);
  }
  content.append(dl);
  if (properties.present) {
    const caption = document.createElement("p");
    caption.className = "micro";
    const present = properties.present[active] ?? 0;
    caption.textContent = coverageText(present, properties.totalSub);
    if (present < properties.totalSub) caption.classList.add("incomplete");
    content.append(caption);
  }
  return content;
}
function classify(values, scale) {
  const unique = [...new Set(values)];
  if (scale === "nominal") {
    requireValue(
      unique.length <= 12,
      "Maksimal 12 kategori nominal. Gabungkan kategori yang serupa.",
    );
    return unique
      .sort((a, b) => a.localeCompare(b, "id"))
      .map((label, i) => ({
        label,
        color: shade(i, unique.length),
        matches: (v) => v === label,
      }));
  }
  if (scale === "ordinal") {
    const order = $("ordering").value.split(";").map(clean).filter(Boolean);
    requireValue(
      order.length &&
        order.length <= 9 &&
        new Set(order).size === order.length &&
        unique.every((v) => order.includes(v)),
      "Isi urutan seluruh kategori tanpa duplikat, maksimal 9 tingkat.",
    );
    return order.map((label, i) => ({
      label,
      color: shade(i, order.length),
      matches: (v) => v === label,
    }));
  }
  const sorted = values.map(decimal).sort((a, b) => a - b);
  const cut = [
    ...new Set(
      ramp.map((_, i) => sorted[Math.ceil((sorted.length * (i + 1)) / 5) - 1]),
    ),
  ];
  return cut.map((max, i) => ({
    label: i
      ? "> " + fmt(cut[i - 1]) + " – " + fmt(max)
      : sorted[0] === max
        ? fmt(max)
        : fmt(sorted[0]) + " – " + fmt(max),
    color: shade(i, cut.length),
    matches: (v) => decimal(v) <= max,
  }));
}
function legendFor(name, classes, scale) {
  const box = document.createElement("details"),
    summary = document.createElement("summary");
  summary.textContent = "Legenda · " + name;
  box.open = !mobile.matches || classes.length <= 4;
  box.append(summary);
  for (const item of classes) {
    const row = document.createElement("div"),
      chip = document.createElement("i"),
      count = document.createElement("em");
    chip.style.backgroundColor = item.color;
    count.textContent = fmt(item.count);
    row.append(chip, item.label, count);
    box.append(row);
  }
  const note = document.createElement("small");
  note.textContent =
    { ratio: "Kuantil", nominal: "Kategori", ordinal: "Rendah ke tinggi" }[
      scale
    ] + " · Jumlah wilayah di kanan";
  box.append(note);
  $("key").replaceChildren(box);
  $("key").hidden = page !== "theme";
}
for (const input of $("theme").querySelectorAll("select,textarea"))
  input.addEventListener("change", clearTheme);
action("unmatched", "themeStatus", () =>
  download(issues, "Baris-perlu-diperiksa"),
);
action("drawTheme", "themeStatus", async () => {
  clearTheme();
  const current = themeVersion;
  const village = villageMode;
  const level = village
      ? +$("villageLevel").value
      : customTheme
        ? +$("level").value
        : +$("loadLevel").value,
    field = codeFields[level],
    scale = customTheme ? $("scale").value : "ratio";
  const profiles = level === 0 ? districtData : villageData;
  const key = $("villageMetric").value;
  const metric = village
    ? { key, title: villageMetrics[key], description: villageMetrics[key] }
    : measures[$("metric").selectedIndex];
  const name = customTheme ? textOf("dataColumn") : metric.title;
  const file = dataFiles.theme;
  if (customTheme) requireValue(file, "Pilih berkas terlebih dahulu.");
  const mode = customTheme;
  status("themeStatus", "Menyiapkan peta…");
  const features = await (village
    ? load(level)
    : mode
      ? levelData(level)
      : loadMapFeatures(level));
  if (
    current !== themeVersion ||
    mode !== customTheme ||
    file !== dataFiles.theme
  )
    return;
  const values = new Map(),
    scope = new Map();
  const area =
    mode || level === 0
      ? ""
      : (level === 2 && $("desaFilter").value) || $("kecFilter").value;
  for (const f of features) {
    const id = f.properties[field];
    if (area && !id.startsWith(area)) continue;
    if (!scope.has(id)) scope.set(id, []);
    scope.get(id).push(f);
    if (village) values.set(id, String(villageNumber(profiles[id][key])));
    else if (!customTheme) values.set(id, clean(f.properties[metric.key]));
  }
  if (customTheme) {
    const id = $("idColumn").value,
      v = $("dataColumn").value,
      seen = new Set();
    requireValue(v !== id, "Pilih kolom indikator yang berbeda dari kode.");
    issues = [[...file.headers, "Masalah"]];
    for (const row of file.body) {
      const code = clean(row[id]),
        value = clean(row[v]);
      if (!code && !value) continue;
      const reason = !scope.has(code)
        ? "Kode tidak dikenal. Perlu " + expectedLengths[level] + " digit."
        : seen.has(code)
          ? "Kode duplikat"
          : !value
            ? "Nilai kosong"
            : scale === "ratio" && !Number.isFinite(decimal(value))
              ? "Nilai bukan angka"
              : "";
      if (reason) issues.push([...row, reason]);
      if (seen.has(code)) values.delete(code);
      else if (!reason) values.set(code, value);
      seen.add(code);
    }
    $("unmatched").hidden = issues.length === 1;
  }
  const valid = [...values.values()].filter(Boolean);
  requireValue(
    valid.length,
    "Tidak ada nilai yang cocok. Periksa kode dan skala data.",
  );
  const classes = classify(valid, scale);
  classes.push({ label: "Tanpa data", color: "#cbd1d9", matches: () => true });
  classes.forEach((c) => (c.count = 0));
  const layer = L.featureGroup(),
    renderer = themeCanvas,
    matchedBounds = L.latLngBounds([]);
  let n = 0,
    totalSub = 0,
    present = 0;
  const regions = [];
  for (const [code, shapes] of scope) {
    const value = values.get(code);
    const item = value ? classes.find((c) => c.matches(value)) : classes.at(-1);
    item.count++;
    const p = shapes[0].properties;
    if (!mode && !village && level < 2) {
      totalSub += p.totalSub;
      present += p.present[metric.key] ?? 0;
    }
    const geoLayer = L.geoJSON(shapes, {
      renderer,
      style: {
        renderer,
        color: "#162f45",
        level,
        missing: !value,
        weight: 1.6,
        opacity: 1,
        fillColor: item.color,
      },
    });
    if (village)
      geoLayer
        .on("click", () => showVillage(p, key, profiles[code], regions))
        .addTo(layer);
    else
      geoLayer
        .bindPopup(() => {
          if (!mode) return loadDetails(p, metric.key);
          const content = info(
            level === 3 ? { ...p, idsubsls: code } : p,
            null,
            name + " · " + (value || "Tanpa data"),
          );
          return content;
        }, popup)
        .addTo(layer);
    const bounds = geoLayer.getBounds();
    regions.push({ shapes, color: item.color, value, bounds });
    if (value) matchedBounds.extend(bounds);
    if (++n % 500 === 0) {
      await pause();
      if (current !== themeVersion) return;
    }
  }
  if (current !== themeVersion) return;
  if (!classes.at(-1).count) classes.pop();
  overlays.theme.clearLayers().addLayer(layer);
  legendFor(name, classes, scale);
  const source = mode
    ? "Berkas pengguna"
    : village
      ? villageSource(key)
      : wilkerstat;
  $("key")
    .querySelector("small")
    .append(document.createElement("br"), "Sumber · " + source);
  const unit = ["Kecamatan", "Desa/Kelurahan", "Sub-SLS", "SLS"][level];
  const coverage = totalSub ? coverageText(present, totalSub) : "";
  const regionName = themeScope(level, mode);
  const total =
    mode || (village && ["density", "ratio"].includes(key))
      ? ""
      : village
        ? fmt(
            villageNumber(
              [...scope.keys()].reduce((sum, id) => sum + profiles[id][key], 0),
            ),
          )
        : fmt(valid.reduce((sum, v) => sum + Number(v), 0));
  const model = {
    name,
    unit,
    level,
    regionName,
    classes,
    regions,
    scale,
    coverage,
    total,
    source,
    custom: mode,
    indicator: mode
      ? name
      : metric.key === "muatan"
        ? "Muatan total"
        : metric.description.replace(/\.$/, ""),
    covered: valid.length,
  };
  bindThemeDownload(model);
  if (valid.length < scope.size && mode) {
    const zoom = document.createElement("button");
    zoom.dataset.fit = "true";
    zoom.textContent = "Fokus ke wilayah berdata";
    zoom.onclick = () => {
      follow(false);
      frame({ getBounds: () => matchedBounds });
    };
    $("key").querySelector("details").append(zoom);
  }
  status(
    "themeStatus",
    (!total ? "" : name + " · " + total + "\n") +
      fmt(valid.length) +
      " dari " +
      fmt(scope.size) +
      " wilayah memiliki data." +
      (coverage ? "\n" + coverage + "." : "") +
      (issues.length > 1
        ? " " + fmt(issues.length - 1) + " baris perlu diperiksa."
        : ""),
  );
  if (page === "theme") {
    collapse();
    follow(false);
    frame(layer);
  }
  track("theme");
});

// A 0.01 degree grid limits expensive point-in-polygon checks to nearby shapes.
let spatial;
async function boundaries() {
  if (spatial) return spatial;
  const data = await load(2);
  const cells = new Map(),
    byCode = new Map();
  const tile = (x, y) => Math.floor(x * 100) + ":" + Math.floor(y * 100);
  for (const feature of data) {
    const p = feature.properties;
    for (const key of codeFields) {
      if (!byCode.has(p[key])) byCode.set(p[key], []);
      byCode.get(p[key]).push(feature);
    }
    let w = Infinity,
      e = -Infinity,
      s = Infinity,
      n = -Infinity;
    const polygons =
      feature.geometry.type === "Polygon"
        ? [feature.geometry.coordinates]
        : feature.geometry.coordinates;
    for (const polygon of polygons)
      for (const [x, y] of polygon[0]) {
        w = Math.min(w, x);
        e = Math.max(e, x);
        s = Math.min(s, y);
        n = Math.max(n, y);
      }
    for (let i = Math.floor(w * 100); i <= Math.floor(e * 100); i++)
      for (let j = Math.floor(s * 100); j <= Math.floor(n * 100); j++) {
        const key = i + ":" + j;
        if (!cells.has(key)) cells.set(key, []);
        cells.get(key).push(feature);
      }
  }
  spatial = {
    byCode,
    lookup: (lat, lng) =>
      (cells.get(tile(lng, lat)) || []).filter((f) =>
        geo.inside([lng, lat], f),
      ),
  };
  return spatial;
}
function checkPoint(lat, lng) {
  const latitude = decimal(lat),
    longitude = decimal(lng);
  const valid = (a, b) => Math.abs(a) <= 90 && Math.abs(b) <= 180;
  if (!valid(latitude, longitude))
    return {
      warning: valid(longitude, latitude)
        ? "Kemungkinan lintang dan bujur tertukar"
        : "Koordinat tidak valid",
    };
  const found = spatial.lookup(latitude, longitude);
  const warning =
    found.length > 1
      ? "Di batas atau tumpang tindih"
      : !found.length
        ? "Di luar cakupan Sub-SLS"
        : "";
  return {
    point: [latitude, longitude],
    p: found.length === 1 ? found[0].properties : null,
    warning,
  };
}
// Minimum distance to the assigned polygons in a local tangent plane.
// Calculated only for mismatches. Cache bounds to discard distant components.
const extents = new WeakMap();
function distanceToTask(code, point) {
  const [lat, lng] = point,
    sy = 111195,
    sx = sy * Math.cos((lat * Math.PI) / 180);
  let min = Infinity;
  for (const { geometry: g } of spatial.byCode.get(code)) {
    const polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
    for (const poly of polys)
      for (const ring of poly) {
        if (!extents.has(ring)) {
          const b = [Infinity, Infinity, -Infinity, -Infinity];
          for (const [x, y] of ring) {
            b[0] = Math.min(b[0], x);
            b[1] = Math.min(b[1], y);
            b[2] = Math.max(b[2], x);
            b[3] = Math.max(b[3], y);
          }
          extents.set(ring, b);
        }
        const [w, s, e, n] = extents.get(ring);
        if (
          (Math.max(0, w - lng, lng - e) * sx) ** 2 +
            (Math.max(0, s - lat, lat - n) * sy) ** 2 >=
          min
        )
          continue;
        for (let j = 1; j < ring.length; j++) {
          const a = ring[j - 1],
            b = ring[j];
          const x = (a[0] - lng) * sx,
            y = (a[1] - lat) * sy,
            dx = (b[0] - a[0]) * sx,
            dy = (b[1] - a[1]) * sy;
          const t = Math.min(
            1,
            Math.max(0, -(x * dx + y * dy) / (dx * dx + dy * dy || 1)),
          );
          min = Math.min(min, (x + dx * t) ** 2 + (y + dy * t) ** 2);
        }
      }
  }
  return Number.isFinite(min) ? Math.round(Math.sqrt(min)) : "";
}
const resultHeaders = [
  "Kecamatan",
  "Desa",
  "SLS",
  "Kode kecamatan",
  "Kode desa",
  "Kode SLS",
  "Kode Sub-SLS",
  "Status",
  "Catatan",
  "Perkiraan jarak ke wilayah tugas (m)",
];
let batchRows = [],
  outputRows = [],
  tablePage = 0;
function clearBatch() {
  batchRows = [];
  outputRows = [];
  overlays.batch.clearLayers();
  $("downloads").hidden = true;
  status("batchStatus", "");
}
for (const id of ["latCol", "lngCol", "targetCol"]) $(id).onchange = clearBatch;
action("coordTemplate", "batchStatus", () =>
  download(
    [
      ["ID", "Latitude", "Longitude", "Kode tugas"],
      ["001", -6.9697, 111.4189, "3316100"],
      ["002", -6.9633, 111.4113, "3316050"],
    ],
    "Contoh-koordinat",
  ),
);
action("runBatch", "batchStatus", async () => {
  clearBatch();
  const file = dataFiles.batch,
    lat = $("latCol").value,
    lng = $("lngCol").value,
    target = $("targetCol").value;
  requireValue(
    lat !== lng && target !== lat && target !== lng,
    "Gunakan kolom yang berbeda.",
  );
  status("batchStatus", "Menyiapkan indeks wilayah…");
  await boundaries();
  const list = [],
    counts = new Map();
  for (const [i, row] of file.body.entries()) {
    const result = checkPoint(row[lat], row[lng]);
    const id = result.point?.join(",");
    if (id) counts.set(id, (counts.get(id) || 0) + 1);
    list.push({ ...result, id, row });
    if (i % 400 === 0) {
      status(
        "batchStatus",
        "Memeriksa " + fmt(i + 1) + " / " + fmt(file.body.length) + " titik…",
      );
      await pause();
    }
  }
  if (
    dataFiles.batch !== file ||
    lat !== $("latCol").value ||
    lng !== $("lngCol").value ||
    target !== $("targetCol").value
  )
    return;
  let ok = 0,
    matched = 0,
    duplicates = 0;
  const distances = new Map();
  for (const [index, item] of list.entries()) {
    if (index % 250 === 249) {
      await pause();
      if (dataFiles.batch !== file) return;
    }
    const { p, id, row, warning } = item;
    let distance = "";
    const flags = warning ? [warning] : [];
    if (counts.get(id) > 1) {
      flags.push("Koordinat duplikat");
      duplicates++;
    }
    if (p) matched++;
    if (target !== "") {
      const code = clean(row[target]);
      if (!code) flags.push("Kode tugas kosong");
      else if (!spatial.byCode.has(code))
        flags.push("Kode tugas tidak dikenal");
      else if (p && !codeFields.some((k) => p[k] === code)) {
        flags.push("Di luar wilayah tugas");
        const pair = id + "/" + code;
        if (!distances.has(pair))
          distances.set(pair, distanceToTask(code, item.point));
        distance = distances.get(pair);
      } else if (p) distance = 0;
    }
    if (!flags.length) ok++;
    item.status = flags.length
      ? "Perlu diperiksa"
      : target === ""
        ? "Teridentifikasi"
        : "Sesuai";
    item.note = flags.join("; ");
    item.cells = [
      ...row,
      p?.nmkec,
      p?.nmdesa,
      p?.nmsls,
      p?.idkec,
      p?.iddesa,
      p?.idsls,
      p?.idsubsls,
      item.status,
      item.note,
      distance,
    ].map((v) => v ?? "");
  }
  if (
    dataFiles.batch !== file ||
    lat !== $("latCol").value ||
    lng !== $("lngCol").value ||
    target !== $("targetCol").value
  )
    return;
  batchRows = list;
  outputRows = [
    [...file.headers, ...resultHeaders],
    ...list.map((x) => x.cells),
  ];
  status(
    "batchStatus",
    fmt(matched) +
      " / " +
      fmt(list.length) +
      " titik teridentifikasi\n" +
      fmt(ok) +
      " tanpa masalah · " +
      fmt(list.length - ok) +
      " perlu diperiksa\n" +
      fmt(duplicates) +
      " baris dengan titik duplikat",
  );
  $("downloads").hidden = false;
  track("batch");
  $("downloads").scrollIntoView({ block: "nearest" });
});
action("xlsx", "batchStatus", () => download(outputRows, "Hasil-Jatikuat"));
action("csv", "batchStatus", () =>
  download(outputRows, "Hasil-Jatikuat", true),
);
function table(reset = false) {
  if (reset) tablePage = 0;
  const q = clean($("searchRows").value).toLowerCase(),
    filter = $("rowFilter").value;
  const rows = batchRows.filter(
    (item) =>
      (!filter || filter === item.status) &&
      (!q || item.cells.join(" ").toLowerCase().includes(q)),
  );
  const table = $("records").querySelector("table");
  table.replaceChildren();
  function addRow(tr, values, tag) {
    for (const value of values) {
      const cell = document.createElement(tag);
      cell.textContent = value;
      tr.append(cell);
    }
  }
  addRow(table.createTHead().insertRow(), outputRows[0], "th");
  const body = table.createTBody();
  for (const item of rows.slice(tablePage * 40, (tablePage + 1) * 40))
    addRow(body.insertRow(), item.cells, "td");
  table.parentElement.scrollTop = 0;
  $("pageNo").textContent = rows.length
    ? tablePage + 1 + " / " + Math.ceil(rows.length / 40)
    : "Kosong";
  $("prev").disabled = !tablePage;
  $("next").disabled = (tablePage + 1) * 40 >= rows.length;
}
$("review").onclick = () => {
  $("searchRows").value = "";
  $("rowFilter").value = "";
  table(true);
  $("records").showModal();
};
$("searchRows").oninput = $("rowFilter").onchange = () => table(true);
$("prev").onclick = () => {
  tablePage--;
  table();
};
$("next").onclick = () => {
  tablePage++;
  table();
};
$("closeTable").onclick = () => $("records").close();
const canvas = L.canvas();
action("plot", "batchStatus", async () => {
  const points = batchRows.filter((r) => r.point);
  requireValue(points.length, "Tidak ada koordinat valid untuk dipetakan.");
  const layer = overlays.batch.clearLayers();
  for (const [index, item] of batchRows.entries()) {
    if (!item.point) continue;
    L.circleMarker(item.point, {
      renderer: canvas,
      radius: 6,
      color: "white",
      weight: 1,
      fillColor: item.note ? "#b83a10" : "#006f60",
      fillOpacity: 0.95,
    })
      .bindPopup(() => {
        const el = document.createElement("div");
        el.textContent = [
          "Data " + (index + 1),
          item.p?.nmdesa,
          item.p?.nmsls,
          item.status,
          item.note,
        ]
          .filter(Boolean)
          .join(" · ");
        return el;
      })
      .addTo(layer);
  }
  follow(false);
  frame(layer);
  collapse();
  notice(
    "Hijau untuk titik tanpa masalah, jingga untuk titik yang perlu diperiksa.",
  );
});

// Only one map interaction may own clicks at a time.
let areaMode = false;
const drawings = [[], []];
const countedDrawings = new WeakSet();
const points = () => drawings[Number(areaMode)];
function beginDraw(kind) {
  drawing = kind;
  follow(false);
  map.closePopup();
  collapse();
  toggleStyles(false);
  document.body.classList.add("drawing");
  $("mapAction").hidden = false;
  $("backOne").hidden = kind === "tag";
  if (map.doubleClickZoom.enabled()) {
    map.doubleClickZoom.disable();
    $("mapAction").dataset.zoom = "1";
  }
  if (kind === "measure") renderMeasure();
  else {
    $("mapAction").firstElementChild.textContent = "Ketuk lokasi rumah di peta";
    $("finish").textContent = "Batal";
  }
}
function finishDraw() {
  if (!drawing) return;
  drawing = null;
  document.body.classList.remove("drawing");
  $("mapAction").hidden = true;
  if ($("mapAction").dataset.zoom) {
    map.doubleClickZoom.enable();
    delete $("mapAction").dataset.zoom;
  }
  openTool();
}
function renderMeasure() {
  const path = points(),
    layer = overlays.measure.clearLayers(),
    enough = path.length >= (areaMode ? 3 : 2);
  const line = areaMode && enough ? [...path, path[0]] : path;
  let meters = 0;
  for (let j = 1; j < line.length; j++)
    meters += line[j - 1].distanceTo(line[j]);
  const length =
    meters >= 1000
      ? fmt(+(meters / 1000).toFixed(3)) + " km"
      : fmt(+meters.toFixed(1)) + " m";
  let summary = enough
    ? length
    : "Tambahkan " + ((areaMode ? 3 : 2) - path.length) + " titik lagi";
  let valid = enough && meters > 0;
  if (areaMode && enough) {
    const geometry = {
      type: "Polygon",
      coordinates: [line.map((p) => [p.lng, p.lat])],
    };
    const area = surveyGeo.area(geometry);
    valid = area > 0 && !surveyGeo.kinks(geometry).features.length;
    if (!valid) summary = "Periksa bentuk bidang";
    else
      summary =
        area >= 10000
          ? fmt(+(area / 10000).toFixed(3)) + " ha"
          : fmt(+area.toFixed(1)) + " m²";
  }
  // Editing or resuming a drawing should not inflate the count.
  if (!path.length) countedDrawings.delete(path);
  if (valid && drawing === "measure" && !countedDrawings.has(path)) {
    countedDrawings.add(path);
    track("measure");
  }
  if (path.length > 1)
    (areaMode && enough ? L.polygon : L.polyline)(path, {
      color: "#075cb2",
      weight: 4,
      fillOpacity: 0.22,
      interactive: false,
    }).addTo(layer);
  for (const p of path)
    L.circleMarker(p, {
      radius: 6,
      color: "#fff",
      weight: 2,
      fillColor: "#074e9b",
      fillOpacity: 1,
      interactive: false,
    }).addTo(layer);
  $("reading").replaceChildren();
  const value = document.createElement("strong");
  value.textContent = summary;
  $("reading").append(
    value,
    path.length +
      " titik" +
      (areaMode && enough ? " · Keliling " + length : ""),
  );
  $("undo").disabled =
    $("erase").disabled =
    $("backOne").disabled =
      !path.length;
  $("begin").textContent = path.length
    ? "Lanjutkan mengukur"
    : "Mulai mengukur";
  if (drawing === "measure") {
    $("mapAction").firstElementChild.textContent = summary;
    $("finish").textContent = "Selesai";
  }
}
function measureMode(area) {
  areaMode = area;
  $("distance").ariaPressed = String(!area);
  $("surface").ariaPressed = String(area);
  $("how").textContent = area
    ? "Ketuk minimal tiga sudut bidang secara berurutan. Peta menutup bidang otomatis. Hindari garis bersilangan."
    : "Ketuk minimal dua titik berurutan. Geser atau perbesar peta untuk menambah titik berikutnya.";
  renderMeasure();
}
$("surface").onclick = () => measureMode(true);
$("distance").onclick = () => measureMode(false);
$("begin").onclick = () => beginDraw("measure");
$("finish").onclick = finishDraw;
$("backOne").onclick = $("undo").onclick = () => {
  points().pop();
  renderMeasure();
};
$("erase").onclick = () => {
  points().length = 0;
  renderMeasure();
};
measureMode(false);
map.on("click", (e) => {
  if (drawing === "tag") {
    finishDraw();
    selectRT(e.latlng);
  } else if (drawing === "measure") {
    if (points().some((p) => p.equals(e.latlng))) return;
    points().push(e.latlng);
    renderMeasure();
  }
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && drawing) finishDraw();
});
