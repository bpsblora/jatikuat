"use strict";
const $ = (id) => document.getElementById(id);
const paths = {
  moon: "M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8Z",
  sun: "M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5",
  home: "M3 10l9-8 9 8v11h-6v-7H9v7H3z",
  theme: "M3 4h18v16H3zM3 13l6-3 4 4 8-6M9 10V4m4 10v6",
  table: "M3 4h18v16H3zM3 9h18M3 14h18M10 9v11",
  ruler: "M2 16 16 2l6 6-14 14zM6 12l3 3m1-7 3 3m1-7 3 3",
  help: "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M9 9a3 3 0 1 1 4 3l-1 1v1m0 3h.01",
  gps: "M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0M12 1v4m0 14v4M1 12h4m14 0h4M14 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0",
  reset: "M3 11a9 9 0 1 1 2 7M3 4v7h7",
  down: "m6 9 6 6 6-6",
  map: "m2 5 7-3 6 3 7-3v17l-7 3-6-3-7 3zM9 2v17m6-14v17",
  pin: "M20 10q0 5-8 12-8-7-8-12a8 8 0 1 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6",
  layers: "m2 7 10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5",
  fit: "M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6",
  plus: "M4 12h16M12 4v16",
  minus: "M4 12h16",
  close: "M5 5l14 14M5 19 19 5",
};
function icon(name) {
  return (
    '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="' +
    paths[name] +
    '"/></svg>'
  );
}
document.querySelectorAll("[data-icon]").forEach((el) => {
  el.insertAdjacentHTML("afterbegin", icon(el.dataset.icon));
  if (el.ariaLabel) el.title = el.ariaLabel;
});
const appearance = $("appearance");
function setAppearance(dark) {
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  appearance.innerHTML = icon(dark ? "sun" : "moon");
  appearance.title = appearance.ariaLabel = dark
    ? "Aktifkan tema terang"
    : "Aktifkan tema gelap";
}
let preferred;
try {
  preferred = localStorage.getItem("jati.theme");
} catch {}
setAppearance(
  preferred
    ? preferred === "dark"
    : matchMedia("(prefers-color-scheme: dark)").matches,
);
appearance.onclick = () => {
  setAppearance(document.documentElement.dataset.theme !== "dark");
  try {
    localStorage.setItem("jati.theme", document.documentElement.dataset.theme);
  } catch {}
};
const mobile = matchMedia("(max-width:760px)");
const map = L.map("map", {
  zoomControl: false,
  zoomSnap: 0.1,
  minZoom: 3,
  maxZoom: 20,
  zoomAnimation: false,
}).setView([-7, 111.4], 10);
const tiles = {
  Jalan: "m",
  Satelit: "s",
  Hibrid: "s,h",
  Topografi: "p",
  "Citra Esri": null,
};
let base, timer;
function notice(message, ms = 4000) {
  clearTimeout(timer);
  $("notice").textContent = message;
  $("notice").hidden = !message;
  if (ms) timer = setTimeout(() => ($("notice").hidden = true), ms);
}
for (const [name, code] of Object.entries(tiles)) {
  const btn = document.createElement("button");
  btn.textContent = name;
  $("styles").append(btn);
  btn.onclick = () => {
    if (base) {
      if (btn.ariaPressed === "true") {
        toggleStyles(false);
        return;
      }
      base.remove();
      track("layer");
    }
    document.documentElement.dataset.base = name;
    base = L.tileLayer(
      code
        ? "https://{s}.google.com/vt/lyrs=" + code + "&x={x}&y={y}&z={z}"
        : "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
      {
        subdomains: ["mt0", "mt1", "mt2", "mt3"],
        maxZoom: 20,
        attribution: code
          ? "© Google"
          : "© Esri · Maxar · Earthstar Geographics",
      },
    );
    let failures = 0;
    base
      .on("tileerror", () => {
        if (++failures === 4 && $("notice").hidden)
          notice("Peta dasar gagal dimuat. Coba jenis peta lain.");
      })
      .addTo(map);
    for (const item of $("styles").children)
      item.ariaPressed = String(item === btn);
    toggleStyles(false);
  };
}
function toggleStyles(open) {
  $("mapOptions").hidden = !open;
  $("layerButton").ariaExpanded = String(open);
}
$("styles").firstChild.click();
$("layerButton").onclick = () => toggleStyles($("mapOptions").hidden);
$("plus").onclick = () => map.zoomIn();
$("minus").onclick = () => map.zoomOut();
$("help").onclick = () => $("guide").showModal();
$("dismiss").onclick = () => $("guide").close();
$("openPanel").onclick = () => {
  $("panel").classList.add("open");
  $("panel").scrollTop = 0;
  $("closePanel").focus();
};
function collapse() {
  $("panel").classList.remove("open");
  if (mobile.matches) $("openPanel").focus();
}
$("closePanel").onclick = collapse;
document.addEventListener("click", (e) => {
  if (!e.target.closest("#layers")) toggleStyles(false);
  document.querySelectorAll("#fields details[open]").forEach((d) => {
    if (!d.contains(e.target)) d.open = false;
  });
  if (e.target.closest("section") && !e.target.closest("#openPanel"))
    $("panel").classList.remove("open");
});
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape" || $("guide").open) return;
  const d = document.querySelector("#fields details[open]");
  if (d) {
    d.open = false;
    d.firstChild.focus();
  } else if (!$("mapOptions").hidden) toggleStyles(false);
  else collapse();
});
const names = ["Kecamatan", "Desa / kelurahan", "SLS / Sub-SLS"];
const keys = ["idkec", "iddesa", "idsubsls"];
const colors = ["#00594f", "#a94900", "#b01840"];
const selected = names.map(() => new Map());
const requests = [];
function load(i) {
  if (requests[i]) return requests[i];
  const key = ["kec", "desa", "sls"][i];
  const src = "js/peta/FINAL_" + key.toUpperCase() + "_202513316.js";
  requests[i] = new Promise((resolve, reject) => {
    // Share both attempts across tools loading the same boundary file.
    function attempt(retry) {
      const script = document.createElement("script");
      const url = new URL(src, document.baseURI);
      if (key === "sls") url.searchParams.set("v", "rekon1");
      if (retry) url.searchParams.set("retry", "1");
      script.src = url.href;
      function failed() {
        script.remove();
        if (!retry && navigator.onLine) {
          setTimeout(() => attempt(true), 900);
          return;
        }
        requests[i] = null;
        reject(Error("Data gagal dimuat. Periksa koneksi dan coba lagi."));
      }
      script.onload = () => {
        const features = window["batas_" + key]?.features;
        if (Array.isArray(features) && features.length) resolve(features);
        else failed();
      };
      script.onerror = failed;
      document.head.append(script);
    }
    attempt(false);
  });
  return requests[i];
}
function title(s) {
  return s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}
function label(p, i) {
  if (!i) return p.kdkec + " · " + title(p.nmkec);
  if (i === 1)
    return p.kddesa + " · " + title(p.nmdesa) + " (" + title(p.nmkec) + ")";
  return p.kdsls + p.kdsubsls + " · " + p.nmsls + " · " + title(p.nmdesa);
}
const fields = names.map((name, i) => {
  const field = document.createElement("div");
  field.className = "field";
  field.innerHTML =
    '<div class="caption">' +
    name +
    (i ? "<span>Opsional</span>" : "") +
    "</div><details><summary><span></span>" +
    icon("down") +
    '</summary><div class="options"><input type="search" placeholder="Cari nama atau kode" aria-label="Cari ' +
    name +
    '"><div class="list"></div><button type="button">Selesai</button></div></details>';
  $("fields").append(field);
  const details = field.querySelector("details"),
    summary = details.firstChild;
  const input = field.querySelector("input"),
    list = field.querySelector(".list");
  field.querySelector("button").onclick = () => {
    details.open = false;
    summary.focus();
  };
  summary.onclick = (e) => {
    if (summary.ariaDisabled === "true") e.preventDefault();
  };
  details.ontoggle = async () => {
    if (!details.open) return;
    input.onkeydown = (e) => {
      if (e.key === "Enter") e.preventDefault();
    };
    input.oninput = null;
    input.value = "";
    if (!mobile.matches) input.focus();
    list.textContent = "Memuat data…";
    try {
      const features = (await load(i))
        .filter((f) => !i || selected[i - 1].has(f.properties[keys[i - 1]]))
        .sort((a, b) =>
          a.properties[keys[i]].localeCompare(b.properties[keys[i]]),
        );
      if (!details.open) return;
      // Group once. Selecting a row only updates its own group.
      const groups = new Map();
      for (const f of features) {
        const p = f.properties;
        const groupId =
          i === 2 ? p.iddesa : i === 1 && selected[0].size > 1 ? p.idkec : "";
        if (!groups.has(groupId)) groups.set(groupId, []);
        groups.get(groupId).push(f);
      }
      function render() {
        list.replaceChildren();
        list.scrollTop = 0;
        const query = input.value.trim().toLowerCase();
        for (const [groupId, group] of groups) {
          const items = group.filter(({ properties: p }) =>
            [label(p, i), p[keys[i]], p.nmkec, p.nmdesa]
              .join(" ")
              .toLowerCase()
              .includes(query),
          );
          if (!items.length) continue;
          const block = document.createElement("div");
          const p = items[0].properties;
          const heading =
            title(p.nmkec) + (i === 2 ? " / " + title(p.nmdesa) : "");
          if (groupId) {
            const caption = document.createElement("div");
            caption.className = "group-title";
            const name = document.createElement("span");
            name.textContent = heading + " · " + items.length;
            caption.append(name);
            block.setAttribute("role", "group");
            block.ariaLabel = heading;
            block.append(caption);
          }
          const rows = [];
          function option(text, targets, bulk = false) {
            const row = document.createElement("label");
            row.className = bulk ? "option bulk" : "option";
            const box = document.createElement("input");
            box.type = "checkbox";
            box.onchange = () => {
              for (const f of targets) {
                const id = f.properties[keys[i]];
                if (box.checked) selected[i].set(id, f);
                else selected[i].delete(id);
              }
              for (let j = i + 1; j < 3; j++)
                for (const [id, f] of selected[j]) {
                  if (!selected[j - 1].has(f.properties[keys[j - 1]]))
                    selected[j].delete(id);
                }
              update();
              sync();
            };
            rows.push({ box, targets });
            row.append(box, text);
            block.append(row);
          }
          function sync() {
            for (const { box, targets } of rows) {
              const count = targets.filter((f) =>
                selected[i].has(f.properties[keys[i]]),
              ).length;
              box.checked = count === targets.length;
              box.indeterminate = count > 0 && !box.checked;
            }
          }
          if (i === 2)
            option(
              query
                ? "Pilih semua hasil di desa ini"
                : "Pilih semua SLS di desa ini",
              items,
              true,
            );
          for (const f of items) {
            const p = f.properties;
            option(
              i === 2
                ? p.kdsls + p.kdsubsls + " · " + p.nmsls
                : groupId
                  ? p.kddesa + " · " + title(p.nmdesa)
                  : label(p, i),
              [f],
            );
          }
          sync();
          list.append(block);
        }
        // Jump over even the largest village without scrolling through its rows.
        if (list.children.length > 1 && i > 0) {
          for (const block of list.children) {
            for (const [target, up] of [
              [block.previousElementSibling, true],
              [block.nextElementSibling, false],
            ]) {
              if (!target) continue;
              const jump = document.createElement("button");
              jump.type = "button";
              jump.innerHTML = icon("down");
              jump.title = jump.ariaLabel = "Lompat ke " + target.ariaLabel;
              if (up) jump.className = "prev";
              jump.onclick = () => {
                list.scrollTop +=
                  target.getBoundingClientRect().top -
                  list.getBoundingClientRect().top;
                target.querySelector("input").focus({ preventScroll: true });
              };
              block.firstChild.append(jump);
            }
          }
        }
        if (!list.children.length)
          list.textContent = "Tidak ada wilayah yang cocok.";
      }
      input.oninput = render;
      render();
      field.querySelector(".options").scrollIntoView({ block: "nearest" });
    } catch (e) {
      list.textContent = e.message;
    }
  };
  return summary;
});
function update() {
  fields.forEach((el, i) => {
    const items = selected[i],
      disabled = i > 0 && !selected[i - 1].size;
    el.ariaDisabled = String(disabled);
    el.classList.toggle("chosen", !!items.size);
    const value =
      items.size > 1
        ? items.size + " dipilih"
        : items.size
          ? label(items.values().next().value.properties, i)
          : disabled
            ? i === 1
              ? "Pilih kecamatan dahulu"
              : "Pilih desa dahulu"
            : ["Pilih kecamatan", "Pilih desa / kelurahan", "Pilih SLS"][i];
    el.firstChild.textContent = value;
    el.ariaLabel = names[i] + ", " + value;
  });
  $("apply").disabled = !selected[0].size;
}
update();

const results = L.featureGroup().addTo(map);
const labels = L.layerGroup().addTo(map);
let route,
  version = 0;
function clearMap() {
  follow(false);
  version++;
  map.closePopup();
  if (route) {
    route.remove();
    route = null;
  }
  results.clearLayers();
  labels.clearLayers();
  notice("");
}
function fit() {
  const bounds = results.getBounds();
  if (!bounds.isValid()) return;
  map.fitBounds(bounds, {
    paddingTopLeft: [25, 60],
    paddingBottomRight: mobile.matches ? [28, 100] : [46, 55],
    maxZoom: 17,
    animate: false,
  });
}
$("fit").onclick = () => {
  follow(false);
  fit();
};
new ResizeObserver(() => {
  map.invalidateSize();
  if (!$("home").hidden && labels.getLayers().length && !following) fit();
}).observe($("map"));
function info(p, point, extra = "", codes = false) {
  const el = document.createElement("div");
  const heading = document.createElement("b");
  heading.textContent = p
    ? p.nmsls || title(p.nmdesa || p.nmkec)
    : "Di luar cakupan SLS";
  el.append(heading);
  if (p) {
    el.append(
      [
        p.nmsls && title(p.nmdesa),
        p.nmdesa && "Kec. " + title(p.nmkec),
        codes ? "" : p.idsubsls || p.iddesa || p.idkec,
      ]
        .filter(Boolean)
        .join(" · "),
    );
  }
  if (codes && p)
    el.append(
      document.createElement("br"),
      "SLS " + p.idsls,
      document.createElement("br"),
      "Sub-SLS " + p.idsubsls,
    );
  if (extra) el.append(document.createElement("br"), extra);
  if (point) {
    const btn = document.createElement("button");
    btn.className = "primary";
    btn.textContent = "Dapatkan rute";
    btn.onclick = () => locate(point);
    const link = document.createElement("a");
    link.href =
      "https://www.google.com/maps/dir/?api=1&destination=" + point.join(",");
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.className = "link";
    link.textContent = "Buka Google Maps ↗";
    link.onclick = () => track("maps");
    el.append(btn, link);
  }
  return el;
}
const popup = {
  maxWidth: 225,
  autoPanPaddingBottomRight: L.point(12, 85),
  autoPanPaddingTopLeft: L.point(12, 65),
};
// One canvas pass keeps the white casing and boundary aligned even at fractional zoom.
const looks = {
  home: { width: 100, fill: 23 },
  theme: { width: 100, fill: 88 },
};
let currentLook = "home";
const BoundaryCanvas = L.Canvas.extend({
  _fillStroke(ctx, layer) {
    const opt = layer.options;
    const kind = this.options.kind;
    const settings = looks[kind];
    const zoom = this._map.getZoom();
    const theme = kind === "theme";
    const detailed = opt.level >= 2;
    const dense = detailed && zoom < 12;
    const selected = layer.isPopupOpen();
    const weight = theme
      ? dense
        ? 0.82
        : detailed && zoom < 14
          ? 1.25
          : 1.7
      : dense
        ? 1.5
        : detailed && zoom < 14
          ? 2.2
          : 3;
    opt.weight = (weight * settings.width) / 100 + (selected ? 1.7 : 0);
    opt.fillOpacity = Math.min(
      1,
      (settings.fill / 100) * (opt.missing ? 0.5 : 1) + (selected ? 0.12 : 0),
    );
    if (!dense || selected) {
      ctx.save();
      ctx.lineJoin = "round";
      ctx.lineWidth = opt.weight + (theme ? 1.45 : 2.75);
      ctx.globalAlpha = theme ? 0.9 : 1;
      ctx.strokeStyle = "#fff";
      ctx.stroke();
      ctx.restore();
    }
    L.Canvas.prototype._fillStroke.call(this, ctx, layer);
  },
  repaint() {
    if (this._map) {
      this._redrawBounds = null;
      this._requestRedraw({});
    }
  },
});
const homeCanvas = new BoundaryCanvas({ kind: "home", padding: 0.25 });
const themeCanvas = new BoundaryCanvas({ kind: "theme", padding: 0.25 });
function updateLook(mode) {
  currentLook = mode;
  $("look").hidden = !Object.hasOwn(looks, mode);
  if ($("look").hidden) return;
  const setting = looks[mode];
  $("lineScale").value = setting.width;
  $("fillScale").value = setting.fill;
  $("lineValue").textContent = setting.width + "%";
  $("fillValue").textContent = setting.fill + "%";
  (mode === "home" ? homeCanvas : themeCanvas).repaint();
}
for (const mode of Object.keys(looks)) {
  try {
    const saved = JSON.parse(localStorage.getItem("jati.look." + mode));
    if (
      saved &&
      Number.isInteger(saved.width) &&
      saved.width >= 50 &&
      saved.width <= 200 &&
      Number.isInteger(saved.fill) &&
      saved.fill >= 0 &&
      saved.fill <= 100
    )
      looks[mode] = saved;
  } catch {}
}
function editLook(reset = false) {
  if (!Object.hasOwn(looks, currentLook)) return;
  const entry = looks[currentLook];
  entry.width = reset ? 100 : +$("lineScale").value;
  entry.fill = reset
    ? currentLook === "home"
      ? 23
      : 88
    : +$("fillScale").value;
  updateLook(currentLook);
  try {
    localStorage.setItem("jati.look." + currentLook, JSON.stringify(entry));
  } catch {}
}
$("lineScale").oninput = $("fillScale").oninput = () => editLook();
$("defaultLook").onclick = () => editLook(true);
map.on("popupopen popupclose", () => {
  homeCanvas.repaint();
  themeCanvas.repaint();
});
function show(features, i) {
  $("legend").hidden = false;
  $("legend").lastElementChild.textContent =
    "Batas " + ["kecamatan", "desa", "Sub-SLS"][i];
  $("legend").firstElementChild.style.cssText =
    "border-color:" + colors[i] + ";background:" + colors[i] + "22";
  L.geoJSON(features, {
    renderer: homeCanvas,
    style: {
      renderer: homeCanvas,
      level: i,
      color: colors[i],
      fillColor: ["#008773", "#ef820c", "#fa375d"][i],
      weight: 3,
      opacity: 1,
    },
    onEachFeature(f, layer) {
      layer.bindPopup(
        () =>
          info(
            f.properties,
            i === 2
              ? geo.pointOnFeature(f).geometry.coordinates.slice().reverse()
              : null,
          ),
        popup,
      );
      if (!i) {
        const text = title(f.properties.nmkec);
        layer.once("add", () =>
          L.marker(layer.getCenter(), {
            interactive: false,
            keyboard: false,
            icon: L.divIcon({
              className: "district",
              html: text,
              iconSize: [120, 18],
            }),
          }).addTo(labels),
        );
      }
    },
  }).addTo(results);
  if (!following && !$("home").hidden) fit();
}
async function reset() {
  clearMap();
  const current = version;
  selected.forEach((items) => items.clear());
  update();
  $("placeForm").reset();
  $("placeResults").replaceChildren();
  $("placeStatus").textContent = "";
  notice("Memuat peta Blora…", 0);
  try {
    const features = await load(0);
    if (current === version) {
      notice("");
      show(features, 0);
    }
  } catch (e) {
    if (current === version) notice(e.message + " Tekan Reset.", 0);
  }
}
$("reset").onclick = reset;
$("region").onsubmit = (e) => {
  e.preventDefault();
  if (!selected[0].size) return;
  const i = selected[2].size ? 2 : selected[1].size ? 1 : 0;
  clearMap();
  collapse();
  show([...selected[i].values()], i);
  track(["district", "village", "sls"][i]);
};
function landmarkHeader(place, p) {
  const [type, address, phone, site, id, sls, village, district] = place.details || [];
  const header = document.createElement("div");
  header.className = "landmarkHeader";
  function add(tag, text, className = "") {
    const item = document.createElement(tag);
    item.textContent = text;
    item.className = className;
    header.append(item);
    return item;
  }
  add("b", place.name);
  add("span", [type, place.source].filter(Boolean).join(" · "), "placeSource");
  if (address) add("div", address);
  if (phone) {
    const number = phone.replace(/[() .-]/g, "");
    if (/^\+?\d{5,16}$/.test(number)) add("a", "Tel. " + phone).href = "tel:" + number;
    else add("div", "Tel. " + phone);
  }
  if (site && /^https?:\/\//i.test(site) && URL.canParse(site)) {
    const url = new URL(site);
    if (!url.username && !url.password) {
      const link = add("a", url.hostname + " ↗");
      link.href = url.href;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
    }
  }
  if (id) {
    const original = add("details", "");
    const label = document.createElement("summary");
    label.textContent = id === p?.idsls ? "Wilayah Excel" : "SLS Excel berbeda";
    original.append(label, [sls, village, district, id].filter(Boolean).join(" · "));
    original.open = id !== p?.idsls;
  }
  add("span", "SLS menurut koordinat · Blora, Jawa Tengah", "placeSource");
  return header;
}
async function pinpoint(point, place = null) {
  clearMap();
  const current = version;
  collapse();
  $("legend").hidden = true;
  map.setView(point, 16, { animate: false });
  const marker = L.marker(point).addTo(results);
  const detail = point.map((n) => n.toFixed(6)).join(", ");
  marker.bindPopup(detail, place ? {
    ...popup, maxWidth: Math.min(310, map.getSize().x - 72), className: "landmarkPopup"
  } : popup).openPopup();
  if (!place) track("coordinate");
  notice("Mencari batas Sub-SLS…", 0);
  try {
    const index = await boundaries();
    if (current !== version) return;
    const matches = index.lookup(...point);
    const f = matches[0];
    notice("");
    if (f) show(matches, 2);
    const content = info(f?.properties, point, detail, Boolean(place));
    if (place) {
      content.prepend(landmarkHeader(place, f?.properties));
    }
    if (matches.length > 1) {
      const warning = document.createElement("div");
      warning.textContent =
        "Titik juga masuk " +
        matches
          .slice(1)
          .map(({ properties: p }) => p.nmsls + " · " + p.idsubsls)
          .join(", ");
      content.insertBefore(warning, content.querySelector("button"));
    }
    marker.setPopupContent(content).openPopup();
    if (f) track("match");
  } catch (e) {
    if (current === version)
      notice("Titik ditemukan. Data SLS gagal dimuat. Silakan coba lagi.");
  }
}
// Independent from search results and route layers, so filtering never loses the GPS fix.
let watchId = null,
  following = false,
  dot,
  accuracyRing,
  liveArea,
  liveFeature,
  liveData;
let watchVersion = 0,
  matched = false;
const live = L.layerGroup().addTo(map);
function follow(active) {
  following = active && watchId !== null;
  $("follow").ariaPressed = String(following);
  if (following && dot)
    map.setView(dot.getLatLng(), Math.max(16, map.getZoom()), {
      animate: false,
    });
}
map.on("dragstart", () => follow(false));
$("follow").onclick = () => {
  map.closePopup();
  follow(true);
};
function stopGPS() {
  ++watchVersion;
  if (watchId !== null) navigator.geolocation.clearWatch(watchId);
  watchId = null;
  follow(false);
  live.clearLayers();
  dot = accuracyRing = liveFeature = liveArea = null;
  matched = false;
  $("gps").ariaPressed = "false";
  $("gps").querySelector("span").textContent = "Lokasi saya";
  $("follow").hidden = true;
}
function liveDetails() {
  const { lat, lng } = dot.getLatLng();
  const accuracy = Math.round(accuracyRing.getRadius());
  const state = dot.getElement().classList.contains("stale")
    ? "Posisi terakhir"
    : "Lokasi saya";
  const detail =
    state +
    " · ±" +
    accuracy +
    " m · " +
    lat.toFixed(6) +
    ", " +
    lng.toFixed(6);
  if (!liveData) return detail;
  return info(liveFeature?.properties, null, detail);
}
function refreshSLS() {
  if (!dot || !liveData) return;
  const { lat, lng } = dot.getLatLng();
  if (!liveFeature || !geo.inside([lng, lat], liveFeature)) {
    const next = liveData.find((item) => geo.inside([lng, lat], item));
    if (next !== liveFeature) {
      if (liveArea) live.removeLayer(liveArea);
      liveFeature = next;
      liveArea = null;
      if (next) {
        liveArea = L.geoJSON(next, {
          interactive: false,
          style: {
            color: "#186bcd",
            dashArray: "5 5",
            weight: 2,
            fillOpacity: 0.035,
          },
        }).addTo(live);
        if (!matched) {
          track("match");
          matched = true;
        }
      }
    }
  }
  if (dot.isPopupOpen()) dot.setPopupContent(liveDetails());
}
function startGPS() {
  if (!navigator.geolocation)
    return notice("Akses lokasi memerlukan HTTPS dan dukungan GPS.");
  collapse();
  map.closePopup();
  const session = ++watchVersion;
  $("gps").ariaPressed = "true";
  $("gps").querySelector("span").textContent = "Stop GPS";
  notice("Menunggu lokasi perangkat…", 0);
  following = true;
  watchId = navigator.geolocation.watchPosition(
    ({ coords }) => {
      if (session !== watchVersion) return;
      const point = [coords.latitude, coords.longitude];
      const first = !dot;
      if (first) {
        accuracyRing = L.circle(point, {
          radius: coords.accuracy,
          interactive: false,
          color: "#2278f2",
          weight: 1,
          fillOpacity: 0.13,
        }).addTo(live);
        dot = L.marker(point, {
          icon: L.divIcon({
            className: "live-dot",
            html: "<span></span>",
            iconSize: [22, 22],
          }),
          title: "Lokasi saya",
          zIndexOffset: 1200,
        })
          .addTo(live)
          .bindPopup(liveDetails, popup);
        $("follow").hidden = false;
        $("follow").ariaPressed = String(following);
        notice("GPS aktif · Ketuk titik biru untuk melihat detail.", 2600);
        track("gps");
        if (!liveData)
          load(2)
            .then((data) => {
              if (session === watchVersion) {
                liveData = data;
                refreshSLS();
              }
            })
            .catch(() => {
              if (session === watchVersion)
                notice("GPS aktif. Data SLS gagal dimuat.");
            });
      }
      dot.setLatLng(point);
      accuracyRing.setLatLng(point).setRadius(coords.accuracy);
      if (dot.getElement().classList.contains("stale"))
        notice("GPS kembali aktif.", 1500);
      dot.getElement().classList.remove("stale");
      const arrow = dot.getElement().firstElementChild;
      arrow.hidden = !Number.isFinite(coords.heading);
      if (!arrow.hidden)
        arrow.style.transform = "rotate(" + coords.heading + "deg)";
      if (following)
        map.setView(
          point,
          first ? Math.max(16, map.getZoom()) : map.getZoom(),
          { animate: false },
        );
      refreshSLS();
    },
    (err) => {
      if (session !== watchVersion) return;
      if (err.code === 1 || !dot) {
        stopGPS();
        notice(
          err.code === 1
            ? "Akses lokasi ditolak. Izinkan lokasi di browser atau gunakan koordinat."
            : "Posisi belum ditemukan. Periksa GPS dan coba lagi.",
          6000,
        );
      } else {
        dot.getElement().classList.add("stale");
        if (dot.isPopupOpen()) dot.setPopupContent(liveDetails());
        notice("Sinyal GPS hilang. Titik abu-abu menunjukkan posisi terakhir.");
      }
    },
    { enableHighAccuracy: true, timeout: 20000, maximumAge: 3000 },
  );
}
$("gps").onclick = () => {
  if (watchId === null) startGPS();
  else {
    stopGPS();
    notice("GPS dihentikan.");
  }
};
window.addEventListener("pagehide", stopGPS);

function locate(destination) {
  if (!navigator.geolocation)
    return notice("Akses lokasi memerlukan HTTPS dan dukungan GPS.");
  const current = ++version;
  collapse();
  notice("Menunggu lokasi perangkat…", 0);
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => {
      if (current !== version) return;
      const point = [coords.latitude, coords.longitude];
      follow(false);
      map.closePopup();
      if (route) route.remove();
      notice("Menghitung rute…", 0);
      route = L.Routing.control({
        waypoints: [L.latLng(point), L.latLng(destination)],
        router: L.Routing.osrmv1({
          serviceUrl: "https://router.project-osrm.org/route/v1",
          timeout: 16000,
        }),
        createMarker(i, waypoint) {
          if (i === 0 && dot) return null;
          return L.marker(waypoint.latLng, {
            title: i ? "Tujuan" : "Awal rute",
          });
        },
        fitSelectedRoutes: false,
        routeWhileDragging: false,
        showAlternatives: true,
        collapsible: true,
        show: false,
        lineOptions: {
          styles: [
            { color: "white", weight: 8 },
            { color: "#215fda", weight: 5 },
          ],
        },
      })
        .on("routesfound", (e) => {
          if (current !== version) return;
          map.fitBounds(L.latLngBounds(e.routes[0].coordinates), {
            paddingTopLeft: [42, 104],
            paddingBottomRight: mobile.matches ? [50, 125] : [66, 68],
            maxZoom: 17,
            animate: false,
          });
          notice(
            "Jarak rute " +
              (e.routes[0].summary.totalDistance / 1000).toFixed(2) +
              " km",
          );
          track("route");
        })
        .on("routingerror", () => {
          if (current === version)
            notice("Rute tidak tersedia. Coba buka Google Maps.");
        })
        .addTo(map);
      const toggle = route
        .getContainer()
        .querySelector(".leaflet-routing-collapse-btn");
      if (toggle) {
        toggle.tabIndex = 0;
        toggle.setAttribute("role", "button");
        toggle.ariaLabel = "Tampilkan atau sembunyikan petunjuk rute";
        toggle.onkeydown = (e) => {
          if (["Enter", " "].includes(e.key)) {
            e.preventDefault();
            toggle.click();
          }
        };
      }
    },
    (e) => {
      if (current === version)
        notice(
          e.code === 1
            ? "Akses lokasi ditolak. Izinkan lokasi di browser atau gunakan koordinat."
            : "Lokasi belum ditemukan. Periksa GPS dan coba lagi.",
          6000,
        );
    },
    { timeout: 12000, enableHighAccuracy: true },
  );
}
reset();
