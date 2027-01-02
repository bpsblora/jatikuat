"use strict";
(() => {
  const input = $("placeQuery"),
    box = $("placeResults"),
    message = $("placeStatus");
  const norm = (s) =>
    s
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, " ")
      .replace(/\b(rt|rw)\s*0*(\d+)/g, "$1 $2")
      .trim();
  let db, fetching;
  async function build() {
    const response = await fetch("js/search.json", { cache: "no-cache" });
    if (!response.ok) throw Error("Data belum tersedia");
    const { regions, places } = await response.json();
    const context = (id) =>
      id
        ? title(regions[id.slice(0, 10)]) +
          " · Kec. " +
          title(regions[id.slice(0, 7)])
        : "Periksa batas pada peta";
    const rows = [];
    for (const [id, n] of Object.entries(regions)) {
      const level = id.length === 7 ? 0 : id.length === 10 ? 1 : 2;
      const name = level === 2 ? n : title(n);
      const area =
        level === 0
          ? "Kecamatan"
          : level === 1
            ? "Desa/Kel. · Kec. " + title(regions[id.slice(0, 7)])
            : context(id);
      const main = norm(name);
      rows.push({
        name,
        area,
        id,
        level,
        main,
        terms:
          main +
          " " +
          norm(area) +
          " " +
          ["kec kecamatan", "desa kelurahan", "sls"][level] +
          " " +
          id,
      });
    }
    // A split SLS must be selectable as one area as well as by its individual Sub-SLS codes.
    const groups = new Map();
    for (const r of rows) {
      if (r.level !== 2) continue;
      const id = r.id.slice(0, 14);
      if (!groups.has(id)) groups.set(id, { ...r, id, count: 0 });
      groups.get(id).count++;
    }
    for (const r of groups.values()) if (r.count > 1) rows.push(r);
    for (const [name, lat, lng, id, source, details] of places) {
      const area = context(id),
        main = norm(name);
      const alias = /^(sd|smp|sma|smk|mi|mts|tk|paud)n?\b/.test(main)
        ? "sekolah"
        : main.includes("bps")
          ? "badan pusat statistik"
          : main.startsWith("rsud")
            ? "rumah sakit"
            : "";
      rows.push({
        name,
        area,
        id,
        level: 3,
        main,
        lat,
        lng,
        details,
        source: source
          ? "Patokan Wilkerstat BPS · Periksa posisi titik"
          : "Data tempat mandiri",
        sls: regions[id],
        alias,
        terms: main + " " + norm(area) + " " + alias,
      });
    }
    return rows;
  }
  function coordinates(raw) {
    const m = raw
      .replace(/−/g, "-")
      .match(
        /^\(?\s*([+-]?\d{1,3}(?:\.\d+)?)\s*(?:[,;]|\s)\s*([+-]?\d{1,3}(?:\.\d+)?)\s*\)?$/,
      );
    if (!m) return;
    let y = Number(m[1]),
      x = Number(m[2]);
    if (Math.abs(y) > 90 && Math.abs(y) <= 180 && Math.abs(x) <= 90)
      [y, x] = [x, y];
    return Math.abs(y) <= 90 && Math.abs(x) <= 180 ? [y, x] : null;
  }
  async function select(r) {
    input.blur();
    if (r.point) return pinpoint(r.point);
    if (r.level === 3) return pinpoint([r.lat, r.lng], r);
    clearMap();
    const current = version;
    notice("Menyiapkan batas wilayah…", 0);
    try {
      const layers = await Promise.all(
        keys.slice(0, r.level + 1).map((_, i) => load(i)),
      );
      if (current !== version || page !== "home") return;
      const chain = layers.map((features, i) =>
        features.find((f) =>
          i === 2 && r.count
            ? f.properties.idsls === r.id
            : r.id.startsWith(f.properties[keys[i]]),
        ),
      );
      if (chain.some((f) => !f)) throw Error("Kode tidak cocok dengan peta.");
      selected.forEach((m) => m.clear());
      chain.forEach((f, i) => selected[i].set(f.properties[keys[i]], f));
      if (r.count)
        for (const f of layers[2]) {
          if (f.properties.idsls === r.id)
            selected[2].set(f.properties.idsubsls, f);
        }
      update();
      notice("");
      collapse();
      show([...selected[r.level].values()], r.level);
      track(["district", "village", "sls"][r.level]);
    } catch (e) {
      if (version === current) notice(e.message);
    }
  }
  function result(r) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.innerHTML = icon(r.level === 3 ? "pin" : "map");
    const div = document.createElement("div"),
      heading = document.createElement("strong"),
      detail = document.createElement("span");
    heading.textContent = r.name;
    detail.textContent = r.area;
    div.append(heading, detail);
    if (!r.point) {
      const tag = document.createElement("span");
      tag.textContent =
        r.level < 3
          ? (r.count ? "SLS " : r.level === 2 ? "Sub-SLS " : "Kode ") +
            r.id +
            (r.count ? " · " + r.count + " Sub-SLS" : "")
          : (r.sls ? "SLS · " + r.sls : "Cek SLS") +
            " · " +
            (r.source.startsWith("Patokan") ? "Patokan" : "Tempat");
      div.append(tag);
    }
    btn.append(div);
    btn.onclick = () => {
      box.querySelector("[aria-pressed]")?.removeAttribute("aria-pressed");
      btn.ariaPressed = "true";
      select(r);
    };
    box.append(btn);
  }
  let seq = 0;
  async function search(submit = false) {
    const task = ++seq,
      raw = input.value.trim(),
      query = norm(raw);
    box.replaceChildren();
    message.textContent = "";
    if (!raw) return;
    const point = coordinates(raw);
    if (point) {
      const r = {
        point,
        level: 3,
        name: "Koordinat · " + point.join(", "),
        area: "Tampilkan titik dan identifikasi Sub-SLS",
      };
      result(r);
      if (submit) select(r);
      return;
    }
    if (point === null || /^[+-]?[\d.\s]+[,;][\s\d.,;+-]*$/.test(raw)) {
      message.textContent = "Periksa koordinat. Contoh -6.9697, 111.4189";
      return;
    }
    if (query.length < 2) {
      message.textContent = "Ketik minimal dua karakter.";
      return;
    }
    if (!db) {
      message.textContent = "Memuat daftar wilayah dan tempat…";
      try {
        db = await (fetching ??= build());
      } catch {
        fetching = null;
        if (task === seq)
          message.textContent =
            "Daftar gagal dimuat. Tekan Cari untuk mencoba lagi.";
        return;
      }
      if (task !== seq) return;
    }
    const words = query.split(" "),
      hits = [];
    const isCode = /^3316\d*$/.test(query);
    const prefix = query.match(
      /^(kec(?:amatan)?|desa|kel(?:urahan)?|sls) (.+)$/,
    );
    const preferred = prefix
      ? prefix[1].startsWith("kec")
        ? 0
        : prefix[1] === "sls"
          ? 2
          : 1
      : -1;
    const rt = /\b(?:rt|rw) \d+/.test(query);
    const exact = rt
      ? new RegExp(
          "\\b" + query.match(/(?:rt|rw) \d+/g).join("\\b.*\\b") + "\\b",
        )
      : null;
    for (const row of db) {
      if (isCode) {
        if (row.level === 3 || !row.id.startsWith(query)) continue;
      } else {
        if (exact && (row.level !== 2 || !exact.test(row.main))) continue;
        if (
          !words.every((w) => row.terms.includes(w)) ||
          (!words.some((w) => row.main.includes(w) || row.alias?.includes(w)) &&
            !query.startsWith("kec") &&
            !query.startsWith("desa") &&
            preferred < 0)
        )
          continue;
      }
      const rank =
        row.level === preferred && row.main.includes(prefix[2])
          ? -1
          : (row.level !== 3 && row.id === query) || row.main === query
            ? 0
            : row.main.startsWith(query)
              ? 1
              : row.main.includes(query)
                ? 2
                : words.every((w) => row.main.includes(w))
                  ? 3
                  : 4;
      hits.push({ row, rank });
    }
    hits.sort(
      (a, b) =>
        a.rank - b.rank ||
        a.row.level - b.row.level ||
        (b.row.count || 0) - (a.row.count || 0) ||
        (a.row.level === 2 && b.row.level === 2
          ? a.row.id.localeCompare(b.row.id)
          : 0),
    );
    if (!hits.length) {
      message.textContent =
        "Tidak ditemukan. Coba nama lain atau cek koordinat.";
      return;
    }
    if (submit) {
      select(hits[0].row);
      return;
    }
    function more(start) {
      for (const h of hits.slice(start, start + 12)) result(h.row);
      if (start + 12 < hits.length) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.textContent = "Tampilkan hasil berikutnya";
        btn.onclick = () => {
          btn.remove();
          more(start + 12);
          box.children[start + 12].focus();
        };
        box.append(btn);
      }
    }
    message.textContent =
      fmt(hits.length) + " hasil · Pilih untuk melihat peta";
    more(0);
  }
  input.oninput = () => search();
  $("placeForm").onreset = () => {
    seq++;
    message.textContent = "";
    box.replaceChildren();
  };
  $("placeForm").onsubmit = (e) => {
    e.preventDefault();
    if (box.firstElementChild) box.firstElementChild.click();
    else search(true);
  };
  $("placeForm").onkeydown = (e) => {
    if (e.key === "Escape" && input.value) {
      e.stopPropagation();
      e.preventDefault();
      $("placeForm").reset();
      input.focus();
      return;
    }
    if (!["ArrowDown", "ArrowUp"].includes(e.key)) return;
    e.preventDefault();
    const buttons = [input, ...box.children],
      i = buttons.indexOf(e.target);
    buttons[i + (e.key === "ArrowDown" ? 1 : -1)]?.focus();
  };
})();
