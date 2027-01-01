"use strict";
const wilkerstat = "Wilkerstat SE2026 BPS";
const villageMetrics = {
  total: "Jumlah penduduk",
  male: "Penduduk laki-laki",
  female: "Penduduk perempuan",
  family: "Jumlah keluarga",
  area: "Luas wilayah (km²)",
  density: "Kepadatan (jiwa/km²)",
  ratio: "Rasio jenis kelamin",
  rt: "Jumlah RT",
  rw: "Jumlah RW",
};
const villageSource = (key) =>
  ["rt", "rw"].includes(key) ? wilkerstat : "Dukcapil 2025";
const villageNumber = (n) => Number(n.toFixed(2));
for (const [key, name] of Object.entries(villageMetrics))
  $("villageMetric").add(new Option(name, key));

// The first seven digits of each village code identify its district.
const districtData = {};
for (const [code, village] of Object.entries(villageData)) {
  const district = (districtData[code.slice(0, 7)] ??= {
    count: 0,
    ages: village.ages.map(() => [0, 0]),
  });
  district.count++;
  for (const field of ["male", "female", "total", "family", "area", "rt", "rw"])
    district[field] = (district[field] ?? 0) + village[field];
  village.ages.forEach(([male, female], i) => {
    district.ages[i][0] += male;
    district.ages[i][1] += female;
  });
}
for (const d of Object.values(districtData)) {
  d.density = d.total / d.area;
  d.ratio = (100 * d.male) / d.female;
}

function profileLocator(p, district, regions) {
  const field = district ? "idkec" : "iddesa";
  const parent = district ? "Kabupaten Blora" : "Kecamatan " + title(p.nmkec);
  const name = title(district ? p.nmkec : p.nmdesa);
  const neighbours = [];
  let selected;
  for (const { shapes, bounds } of regions) {
    const area = shapes[0].properties;
    if (!district && area.idkec !== p.idkec) continue;
    if (area[field] === p[field])
      selected = { shapes, bounds, color: "#f59b32", outline: "#923f08" };
    else neighbours.push({ shapes, color: "#c6e2db", outline: "#56847d" });
  }
  const canvas = document.createElement("canvas");
  canvas.width = 880;
  canvas.height = 760;
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", "Posisi " + name + " di " + parent);
  const ctx = canvas.getContext("2d");
  ctx.scale(4, 4);
  ctx.lineWidth = 0.9;
  // Paint the selected area last so its boundary remains visible.
  const { xOf, yOf } = drawBoundaries(
    ctx,
    [...neighbours, selected],
    110,
    95,
    190,
    166,
  );
  const b = selected.bounds;
  if (
    Math.max(
      xOf(b.getEast()) - xOf(b.getWest()),
      yOf(b.getSouth()) - yOf(b.getNorth()),
    ) < 13
  ) {
    const center = b.getCenter();
    ctx.beginPath();
    ctx.arc(xOf(center.lng), yOf(center.lat), 9, 0, Math.PI * 2);
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
  $("locatorMap").replaceChildren(canvas);
  $("locatorTitle").textContent = "Posisi di " + parent;
  $("locatorName").textContent = name;
  $("locatorOthers").textContent = district
    ? "Kecamatan lain"
    : "Desa/kelurahan lain";
  return { canvas, parent };
}

function showVillage(p, key, d, regions) {
  const locator = profileLocator(p, Boolean(d.count), regions);
  const dialog = $("villageInfo");
  $("profileLevel").textContent = d.count
    ? "Potensi kecamatan"
    : "Potensi desa / kelurahan";
  $("villageName").textContent = title(d.count ? p.nmkec : p.nmdesa);
  $("villageDistrict").textContent = d.count
    ? d.count + " desa/kelurahan · " + p.idkec
    : "Kec. " + title(p.nmkec) + " · " + p.iddesa;
  const stats = $("villageStats");
  stats.replaceChildren();
  for (const [field, label] of Object.entries(villageMetrics)) {
    const row = document.createElement("div"),
      dt = document.createElement("dt"),
      dd = document.createElement("dd");
    dt.textContent = label;
    dd.textContent = fmt(villageNumber(d[field]));
    row.classList.toggle("selectedMetric", field === key);
    row.append(dt, dd);
    stats.append(row);
  }
  const chart = $("ageChart"),
    peak = Math.max(...d.ages.flat());
  chart.replaceChildren();
  d.ages.forEach(([male, female], i) => {
    const row = document.createElement("div");
    const age = ageLabel(i);
    for (const [j, v] of [male, age, female].entries()) {
      const cell = document.createElement("span");
      cell.textContent = j === 1 ? v : fmt(v);
      if (j !== 1) cell.style.setProperty("--bar", (100 * v) / peak + "%");
      row.append(cell);
    }
    chart.prepend(row);
  });
  $("profileMessage").hidden = true;
  $("profilePdf").onclick = () =>
    saveProfile(
      d,
      $("villageName").textContent,
      $("villageDistrict").textContent,
      d.count ? p.idkec : p.iddesa,
      locator,
    );
  dialog.showModal();
  dialog.scrollTop = 0;
}

function ageLabel(i) {
  return i === 15 ? ">75" : i * 5 + "–" + (i * 5 + 4);
}

async function saveProfile(d, name, description, code, locator) {
  const button = $("profilePdf"),
    message = $("profileMessage");
  button.disabled = true;
  message.hidden = true;
  try {
    await document.fonts.ready;
    const sheet = document.createElement("canvas");
    sheet.width = 2400;
    sheet.height = 3396;
    const ctx = sheet.getContext("2d");
    ctx.scale(3, 3);
    const ink = "#14383d",
      muted = "#46636b",
      green = "#006959",
      male = "#007781",
      female = "#b53d5e";
    function rect(x, y, w, h, color) {
      ctx.fillStyle = color;
      ctx.fillRect(x, y, w, h);
    }
    function text(
      value,
      x,
      y,
      size,
      weight = 600,
      color = ink,
      align = "left",
      width = 710,
    ) {
      ctx.fillStyle = color;
      ctx.font = weight + " " + size + "px Jakarta, sans-serif";
      ctx.textAlign = align;
      ctx.fillText(value, x, y, width);
    }
    rect(0, 0, 800, 1132, "white");
    rect(0, 0, 800, 9, green);
    const logo = document.querySelector("img.brand");
    if (logo.naturalWidth) ctx.drawImage(logo, 40, 30, 36, 36);
    text("Jatikuat", 81, 56, 21, 800, green);
    text(
      d.count ? "PROFIL KECAMATAN" : "PROFIL DESA / KELURAHAN",
      756,
      54,
      14,
      800,
      green,
      "right",
    );
    text(name, 44, 112, 36, 800);
    text(description + "  ·  Kabupaten Blora", 44, 143, 17, 600, muted);
    rect(524, 170, 232, 238, "#f4f8f8");
    text(locator.parent, 640, 194, 15, 800, ink, "center", 218);
    ctx.drawImage(locator.canvas, 530, 196, 220, 190);
    rect(540, 385, 12, 12, "#f59b32");
    text(name, 560, 396, 14, 700, ink, "left", 186);
    Object.entries(villageMetrics).forEach(([field, label], i) => {
      const x = 44 + (i % 3) * 160,
        y = 170 + Math.floor(i / 3) * 82;
      rect(x, y, 152, 74, i === 0 ? green : "#edf5f3");
      text(
        label,
        x + 9,
        y + 25,
        13,
        600,
        i === 0 ? "white" : muted,
        "left",
        134,
      );
      text(
        fmt(villageNumber(d[field])),
        x + 9,
        y + 57,
        24,
        800,
        i === 0 ? "white" : ink,
      );
    });
    text(
      "Rasio jenis kelamin menunjukkan jumlah laki-laki per 100 perempuan.",
      44,
      433,
      14,
      500,
      muted,
    );
    text("Piramida penduduk", 44, 486, 24, 800);
    text("2025  ·  Jiwa", 756, 486, 16, 700, muted, "right");
    text("Laki-laki", 196, 524, 16, 800, male, "center");
    text("Umur (tahun)", 400, 524, 14, 700, muted, "center");
    text("Perempuan", 604, 524, 16, 800, female, "center");
    const peak = Math.max(...d.ages.flat());
    d.ages.forEach(([m, f], i) => {
      const y = 550 + (15 - i) * 27;
      if (i % 2) rect(44, y - 12, 712, 26, "#f4f8f8");
      const left = (240 * m) / peak;
      rect(357 - left, y - 8, left, 16, male);
      rect(443, y - 8, (240 * f) / peak, 16, female);
      text(fmt(m), 105, y + 5, 15, 700, ink, "right");
      text(ageLabel(i), 400, y + 5, 15, 700, ink, "center");
      text(fmt(f), 695, y + 5, 15, 700);
    });
    rect(44, 981, 712, 1, "#bdd5d1");
    text("Penduduk dan luas wilayah · Dukcapil 2025", 44, 1011, 14, 700, muted);
    text("RT dan RW · " + wilkerstat, 44, 1035, 14, 700, muted);
    text(
      "RT dan RW dihitung per desa dari pasangan RT–RW dan nomor RW unik pada nama SLS.",
      44,
      1059,
      14,
      500,
      muted,
    );
    text("BPS Kabupaten Blora", 756, 1100, 15, 800, green, "right");
    await downloadCanvas(
      sheet,
      true,
      "Jatikuat_Profil_" +
        (d.count ? "Kecamatan_" : "Desa_") +
        name.replaceAll(" ", "-") +
        "_" +
        code +
        ".pdf",
    );
  } catch {
    message.textContent = "PDF gagal dibuat. Silakan coba lagi.";
    message.hidden = false;
  } finally {
    button.disabled = false;
  }
}
