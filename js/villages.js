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

function showVillage(p, key, d) {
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
    const age = i === 15 ? ">75" : i * 5 + "–" + (i * 5 + 4);
    for (const [j, v] of [male, age, female].entries()) {
      const cell = document.createElement("span");
      cell.textContent = j === 1 ? v : fmt(v);
      if (j !== 1) cell.style.setProperty("--bar", (100 * v) / peak + "%");
      row.append(cell);
    }
    chart.prepend(row);
  });
  dialog.showModal();
  dialog.scrollTop = 0;
}
