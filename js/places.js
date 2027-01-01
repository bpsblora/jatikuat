"use strict";
(() => {
  const input = $("placeQuery"),
    resultsBox = $("placeResults"),
    statusBox = $("placeStatus");
  const norm = (s) =>
    s
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  const list = [];
  const osm = typeof places_osm === "undefined" ? [] : places_osm;
  const bps = typeof places_bps === "undefined" ? [] : places_bps;
  for (const [rows, source] of [
    [osm, "© OpenStreetMap contributors"],
    [bps, "Patokan Wilkerstat BPS · Periksa posisi titik"],
  ]) {
    for (const [name, lat, lng, type, alias = ""] of rows) {
      const n = norm(name);
      if (
        list.some(
          (r) => r.n === n && Math.hypot(r.lat - lat, r.lng - lng) < 0.00045,
        )
      )
        continue;
      const extra = /^(sd|smp|sma|smk|mi|mts|tk|paud)n?\b/.test(n)
        ? "sekolah"
        : n.includes("bps")
          ? "badan pusat statistik"
          : n.startsWith("rsud")
            ? "rumah sakit"
            : "";
      list.push({
        name,
        n,
        lat,
        lng,
        type,
        source,
        terms: n + " " + norm(type + " " + alias + " " + extra),
      });
    }
  }
  let ready = false,
    loading = false,
    failed = false;
  async function prepare() {
    if (ready || loading) return;
    loading = true;
    failed = false;
    try {
      const index = await boundaries();
      for (const [i, row] of list.entries()) {
        const found = index.lookup(row.lat, row.lng);
        const p = found[0]?.properties;
        row.area = p
          ? title(p.nmdesa) + " · Kec. " + title(p.nmkec)
          : "Di luar cakupan SLS";
        row.sls = found.length > 1 ? "Di batas beberapa SLS" : p?.nmsls;
        row.search = row.terms + " " + norm(row.area);
        if (i % 100 === 99) await pause();
      }
      ready = true;
    } catch {
      failed = true;
    } finally {
      loading = false;
      render();
    }
  }
  function render(limit = 12) {
    if (!list.length) {
      statusBox.textContent = "Data tempat gagal dimuat. Muat ulang halaman.";
      return;
    }
    resultsBox.replaceChildren();
    const query = norm(input.value),
      words = query.split(" ");
    const note = failed
      ? " Batas SLS gagal dimuat. Pilih tempat untuk mencoba lagi."
      : ready
        ? ""
        : " Memuat informasi SLS…";
    if (query.length < 2) {
      statusBox.textContent =
        "Ketik minimal 2 karakter atau pilih kategori." + note;
      return;
    }
    const hits = list.filter(
      (r) =>
        words.every((w) => (r.search || r.terms).includes(w)) &&
        words.some((w) => r.terms.includes(w)),
    );
    const rank = (r) =>
      r.n === query
        ? 0
        : r.n.startsWith(query)
          ? 1
          : r.n.includes(query)
            ? 2
            : words.every((w) => r.terms.includes(w))
              ? 3
              : 4;
    hits.sort(
      (a, b) =>
        rank(a) - rank(b) ||
        a.name.localeCompare(b.name, "id", { numeric: true }),
    );
    statusBox.textContent =
      (!osm.length || !bps.length ? "Sebagian data gagal dimuat. " : "") +
      (hits.length
        ? (hits.length > limit ? limit + " dari " : "") +
          fmt(hits.length) +
          " hasil · Pilih untuk melihat peta."
        : "Belum ditemukan. Coba nama lain atau gunakan tab Koordinat.") +
      note;
    for (const row of hits.slice(0, limit)) {
      const btn = document.createElement("button"),
        heading = document.createElement("strong"),
        detail = document.createElement("span"),
        sls = document.createElement("span");
      btn.type = "button";
      heading.textContent = row.name;
      detail.textContent = [row.type, row.area].filter(Boolean).join(" · ");
      sls.textContent = row.sls ? "SLS · " + row.sls : "";
      btn.append(heading, detail, sls);
      btn.onclick = () => {
        input.blur();
        for (const item of resultsBox.children)
          item.removeAttribute("aria-pressed");
        btn.ariaPressed = "true";
        pinpoint([row.lat, row.lng], row);
      };
      resultsBox.append(btn);
    }
    if (hits.length > limit) {
      const more = document.createElement("button");
      more.type = "button";
      more.textContent = "Tampilkan hasil berikutnya";
      more.onclick = () => {
        render(limit + 12);
        resultsBox.children[limit]?.focus();
      };
      resultsBox.append(more);
    }
  }
  $("places").onclick = () => {
    mode("places");
    input.focus();
    prepare();
    render();
  };
  input.oninput = () => render();
  $("placeForm").onsubmit = (e) => {
    e.preventDefault();
    resultsBox.firstElementChild?.click();
  };
  $("placeExamples").onclick = (e) => {
    if (e.target.tagName !== "BUTTON") return;
    input.value = e.target.textContent;
    input.blur();
    render();
  };
  $("placeForm").onkeydown = (e) => {
    if (!["ArrowDown", "ArrowUp"].includes(e.key)) return;
    e.preventDefault();
    const buttons = [input, ...resultsBox.children],
      i = buttons.indexOf(e.target);
    buttons[i + (e.key === "ArrowDown" ? 1 : -1)]?.focus();
  };
})();
