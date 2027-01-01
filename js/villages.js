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

function showVillage(p, key) {
  const d = villageData[p.iddesa],
    dialog = $("villageInfo");
  $("villageName").textContent = title(p.nmdesa);
  $("villageDistrict").textContent =
    "Kec. " + title(p.nmkec) + " · " + p.iddesa;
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
