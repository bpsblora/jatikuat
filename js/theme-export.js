"use strict";

let activeTheme = null;
const labelScreen = document.createElement("canvas");
labelScreen.className = "themeLabels";
labelScreen.setAttribute("aria-hidden", "true");
map.createPane("themeText").append(labelScreen);
map.getPane("themeText").style.zIndex = "450";
map.getPane("themeText").style.pointerEvents = "none";
labelScreen.hidden = true;
map.on("movestart zoomstart", () => (labelScreen.hidden = true));
map.on("moveend resize", updateThemeLabels);

function updateThemeLabels() {
  labelScreen.hidden = true;
  const m = activeTheme;
  if (!m || page !== "theme" || !(m.names || m.values)) return;
  const { x: w, y: h } = map.getSize(),
    ratio = Math.min(2, window.devicePixelRatio || 1);
  labelScreen.width = w * ratio;
  labelScreen.height = h * ratio;
  labelScreen.style.width = w + "px";
  labelScreen.style.height = h + "px";
  L.DomUtil.setPosition(labelScreen, map.containerPointToLayerPoint([0, 0]));
  const ctx = labelScreen.getContext("2d");
  ctx.scale(ratio, ratio);
  const view = map.getBounds();
  const xOf = (x) =>
    (w * (x - view.getWest())) / (view.getEast() - view.getWest());
  const mercator = (y) => Math.asinh(Math.tan((y * Math.PI) / 180));
  const top = mercator(view.getNorth()),
    scale = h / (top - mercator(view.getSouth()));
  const yOf = (y) => (top - mercator(y)) * scale;
  drawRegionLabels(ctx, m, xOf, yOf, w, h, view);
  labelScreen.hidden = false;
}

function resetThemeExport() {
  activeTheme = null;
  labelScreen.hidden = true;
  $("printPreview").replaceChildren();
}
function bindThemeDownload(model) {
  model.names = model.level < 2 && model.regions.length <= 32;
  model.values = false;
  model.defaultTitle =
    model.indicator +
    " per " +
    (model.level < 2 ? model.unit.toLowerCase() : model.unit);
  model.heading = model.defaultTitle;
  activeTheme = model;
  const panel = $("saveMap"),
    button = panel.cloneNode(true);
  button.removeAttribute("id");
  $("key").append(button);
  panel.hidden = button.hidden = false;
  panel.onclick = button.onclick = () => {
    $("mapTitle").value = model.heading;
    $("mapTitle").placeholder = model.defaultTitle;
    $("showNames").checked = model.names;
    $("showValues").checked = model.values;
    $("exportMsg").textContent = "";
    $("mapExport").showModal();
    renderPreview();
  };
  updateThemeLabels();
}
let previewTimer;
function renderPreview() {
  clearTimeout(previewTimer);
  const m = activeTheme;
  if (!m || !$("mapExport").open) return;
  m.heading = $("mapTitle").value.trim().replace(/\s+/g, " ") || m.defaultTitle;
  $("printPreview").replaceChildren(themeImage(m));
}
$("mapTitle").oninput = () => {
  clearTimeout(previewTimer);
  previewTimer = setTimeout(renderPreview, 250);
};
$("resetTitle").onclick = () => {
  $("mapTitle").value = activeTheme.defaultTitle;
  renderPreview();
};
$("showNames").onchange = $("showValues").onchange = () => {
  activeTheme.names = $("showNames").checked;
  activeTheme.values = $("showValues").checked;
  renderPreview();
  updateThemeLabels();
};
$("exportClose").onclick = () => $("mapExport").close();
$("mapExport").onclose = () => {
  if (activeTheme)
    activeTheme.heading =
      $("mapTitle").value.trim().replace(/\s+/g, " ") ||
      activeTheme.defaultTitle;
  clearTimeout(previewTimer);
  $("printPreview").replaceChildren();
};
async function downloadCanvas(canvas, pdf, filename) {
  let blob = await new Promise((done) =>
    canvas.toBlob(done, pdf ? "image/jpeg" : "image/png", 0.97),
  );
  if (pdf) blob = mapPDF(blob, canvas.width, canvas.height);
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}
async function saveTheme(format) {
  const m = activeTheme;
  $("savePdf").disabled = $("savePng").disabled = true;
  $("exportMsg").textContent = "Menyiapkan " + format.toUpperCase() + "…";
  try {
    await document.fonts.ready;
    if (m !== activeTheme || !$("mapExport").open) return;
    renderPreview();
    const canvas = $("printPreview").firstChild;
    const pdf = format === "pdf";
    await downloadCanvas(
      canvas,
      pdf,
      [
        "Jatikuat",
        m.heading,
        ...(m.heading.includes(m.regionName) ? [] : [m.regionName]),
      ]
        .map((s) => s.replace(/[^\p{L}\p{N}]+/gu, "-").slice(0, 60))
        .join("_") +
        "." +
        format,
    );
    $("exportMsg").textContent = "";
  } catch {
    $("exportMsg").textContent =
      "Unduhan gagal. Coba lagi atau perkecil cakupan.";
  } finally {
    $("savePdf").disabled = $("savePng").disabled = false;
  }
}
$("savePng").onclick = () => saveTheme("png");
$("savePdf").onclick = () => saveTheme("pdf");

// One A4 page. Only the rendered image is embedded, with no user-supplied PDF syntax.
function mapPDF(jpeg, width, height) {
  const [w, h] = width >= height ? [842, 595] : [595, 842];
  const k = Math.min(w / width, h / height),
    a = width * k,
    b = height * k;
  const draw =
    "q\n" +
    [a, 0, 0, b, (w - a) / 2, (h - b) / 2].join(" ") +
    " cm\n/Map Do\nQ\n";
  const parts = [],
    offsets = [];
  let size = 0;
  function append(chunk) {
    parts.push(chunk);
    size += typeof chunk === "string" ? chunk.length : chunk.size;
  }
  function obj(body) {
    offsets.push(size);
    append(offsets.length + " 0 obj\n" + body + "\n");
  }
  append("%PDF-1.4\n");
  obj("<< /Type /Catalog /Pages 2 0 R >>\nendobj");
  obj("<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj");
  obj(
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " +
      w +
      " " +
      h +
      "] /Resources << /XObject << /Map 4 0 R >> >> /Contents 5 0 R >>\nendobj",
  );
  obj(
    "<< /Type /XObject /Subtype /Image /Width " +
      width +
      " /Height " +
      height +
      " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length " +
      jpeg.size +
      " >>\nstream",
  );
  append(jpeg);
  append("\nendstream\nendobj\n");
  obj(
    "<< /Length " + draw.length + " >>\nstream\n" + draw + "endstream\nendobj",
  );
  const start = size;
  append("xref\n0 6\n0000000000 65535 f \n");
  for (const off of offsets)
    append(String(off).padStart(10, "0") + " 00000 n \n");
  append(
    "trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n" + start + "\n%%EOF\n",
  );
  return new Blob(parts, { type: "application/pdf" });
}

// Find a broad interior strip for each name. Test a few rows above and
// below the text too, so a label won't straddle a hole or a narrow border.
function labelAnchor(shape, xOf, yOf, used, width, gap, w, h) {
  const rows = new Map();
  const { type, coordinates } = shape.geometry;
  for (const polygon of type === "Polygon" ? [coordinates] : coordinates)
    for (const ring of polygon) {
      for (let j = 1; j < ring.length; j++) {
        const a = ring[j - 1],
          b = ring[j],
          y1 = yOf(a[1]),
          y2 = yOf(b[1]);
        for (
          let y = Math.max(0, Math.ceil(Math.min(y1, y2) / 3) * 3);
          y < Math.min(h, Math.max(y1, y2));
          y += 3
        ) {
          const x = xOf(a[0] + ((b[0] - a[0]) * (y - y1)) / (y2 - y1));
          if (!rows.has(y)) rows.set(y, []);
          rows.get(y).push(x);
        }
      }
    }
  for (const xs of rows.values()) xs.sort((a, b) => a - b);
  let best = null,
    score = 0;
  for (const [y, xs] of rows)
    for (let j = 1; j < xs.length; j += 2) {
      const x = (Math.min(w, xs[j]) + Math.max(0, xs[j - 1])) / 2;
      if (x < width || x > w - width || y < gap / 2 || y > h - gap / 2)
        continue;
      if (
        used.some(
          (b) => Math.abs(b.x - x) < width + b.w && Math.abs(b.y - y) < gap,
        )
      )
        continue;
      let room = Math.min(xs[j] - x, x - xs[j - 1]);
      for (const dy of [-15, -9, -3, 3, 9, 15]) {
        const strip = rows.get(y + dy) || [];
        const k = strip.findIndex((end) => end > x);
        const margin =
          k > 0 && k % 2 ? Math.min(strip[k] - x, x - strip[k - 1]) : 0;
        room = Math.min(room, margin + Math.abs(dy) * 1.6);
      }
      if (room > score) {
        score = room;
        best = { x, y, w: width, room };
      }
    }
  return best;
}

// Local equirectangular projection with the parallel of true scale through
// the middle of the selected area. Coordinates on the canvas are in CSS px.
function drawBoundaries(ctx, regions, cxPixel, cyPixel, width, height) {
  let west = Infinity,
    east = -Infinity,
    south = Infinity,
    north = -Infinity;
  function polygons(shape) {
    const { type, coordinates } = shape.geometry;
    return type === "Polygon" ? [coordinates] : coordinates;
  }
  for (const { shapes } of regions)
    for (const shape of shapes)
      for (const poly of polygons(shape))
        for (const [x, y] of poly[0]) {
          west = Math.min(west, x);
          east = Math.max(east, x);
          south = Math.min(south, y);
          north = Math.max(north, y);
        }
  const cx = (west + east) / 2,
    cy = (north + south) / 2;
  const stretch = Math.cos((cy * Math.PI) / 180);
  const factor = Math.min(
    width / ((east - west) * stretch),
    height / (north - south),
  );
  const xOf = (x) => cxPixel + (x - cx) * factor * stretch;
  const yOf = (y) => cyPixel - (y - cy) * factor;

  ctx.lineJoin = "round";
  for (const { shapes, color, outline } of regions) {
    ctx.fillStyle = color;
    for (const shape of shapes) {
      ctx.beginPath();
      for (const poly of polygons(shape))
        for (const ring of poly) {
          ctx.moveTo(xOf(ring[0][0]), yOf(ring[0][1]));
          for (let j = 1; j < ring.length; j++)
            ctx.lineTo(xOf(ring[j][0]), yOf(ring[j][1]));
          ctx.closePath();
        }
      ctx.fill("evenodd");
      if (outline) ctx.strokeStyle = outline;
      ctx.stroke();
    }
  }
  return { xOf, yOf, factor };
}
function plotTheme(ctx, model, bottom) {
  const { regions } = model;
  ctx.lineJoin = "round";
  ctx.lineWidth =
    regions.length > 1000 ? 0.37 : regions.length > 100 ? 0.78 : 1.25;
  ctx.strokeStyle = regions.length > 1000 ? "#57392b9c" : "#473c37";
  const { xOf, yOf, factor } = drawBoundaries(
    ctx,
    regions,
    435,
    (bottom + 135) / 2,
    760,
    bottom - 245,
  );
  drawRegionLabels(ctx, model, xOf, yOf, 840, bottom);

  // Ground distance per degree at the scale of this export, independent of zoom.
  const meters = 111195 / factor;
  const base = 10 ** Math.floor(Math.log10(140 * meters));
  const scale = [5, 2, 1].map((k) => k * base).find((d) => d <= 140 * meters);
  const len = scale / meters;
  ctx.fillStyle = "#19333a";
  ctx.fillRect(55, bottom - 27, len, 2);
  for (const offset of [0, len / 2, len])
    ctx.fillRect(55 + offset, bottom - 34, 1.7, 9);
  ctx.font = "600 12px Jakarta, sans-serif";
  ctx.fillText("0", 52, bottom - 40);
  ctx.fillText(
    scale >= 1000 ? fmt(scale / 1000) + " km" : fmt(scale) + " m",
    52 + len,
    bottom - 40,
  );
  ctx.textAlign = "center";
  ctx.font = "800 15px Jakarta, sans-serif";
  ctx.fillText("U", 68, 197);
  ctx.fill(new Path2D("M68 203L80 240L68 232L56 240Z"));
  ctx.textAlign = "left";
}

function drawRegionLabels(ctx, m, xOf, yOf, w, h, view) {
  if (!m.names && !m.values) return;
  const used = [];
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const size = m.level === 0 ? 14 : 12;
  ctx.font = "700 " + size + "px Jakarta, sans-serif";
  ctx.strokeStyle = "#fffffff5";
  ctx.lineJoin = "round";
  ctx.lineWidth = 3.5;
  for (const r of m.regions) {
    if (view && !view.intersects(r.bounds)) continue;
    const f = r.shapes[0],
      p = f.properties;
    const lines = [];
    if (m.names) lines.push(p.nmsls || title(p.nmdesa || p.nmkec));
    if (m.values)
      lines.push(
        !r.value
          ? "Tanpa data"
          : m.scale === "ratio"
            ? fmt(decimal(r.value))
            : r.value,
      );
    const width =
      Math.min(180, Math.max(...lines.map((s) => ctx.measureText(s).width))) /
        2 +
      5;
    const gap = lines.length === 2 ? 36 : 19;
    const anchor = labelAnchor(f, xOf, yOf, used, width, gap, w, h);
    // Avoid placing a label over several tiny neighbouring regions.
    if (
      !anchor ||
      (m.regions.length > 100 && anchor.room < Math.min(width * 0.45, 14))
    )
      continue;
    used.push(anchor);
    lines.forEach((s, i) => {
      const y = anchor.y + (i - (lines.length - 1) / 2) * (size + 2);
      ctx.fillStyle = i ? "#731616" : "#142a32";
      ctx.strokeText(s, anchor.x, y, 180);
      ctx.fillText(s, anchor.x, y, 180);
    });
  }
  ctx.restore();
}

function themeImage(model) {
  const {
    name,
    classes,
    scale,
    source,
    coverage,
    total,
    covered,
    regions,
    regionName,
  } = model;
  const sheet = document.createElement("canvas");
  const ctx = sheet.getContext("2d");
  const ink = "#15343a",
    teal = "#006f60",
    muted = "#506974",
    line = "#ccdbd9";
  const font = (size, weight) => {
    ctx.font = weight + " " + size + "px Jakarta, sans-serif";
  };
  const text = (
    s,
    x,
    y,
    size,
    weight = 500,
    fill = ink,
    align = "left",
    width = 1100,
  ) => {
    font(size, weight);
    ctx.textAlign = align;
    ctx.fillStyle = fill;
    ctx.fillText(s, x, y, width);
  };
  function rectangle(x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }
  function wrap(value) {
    font(15, 600);
    const lines = [];
    let row = "";
    for (const word of value.split(/\s+/)) {
      const next = row ? row + " " + word : word;
      if (row && ctx.measureText(next).width > 177) {
        lines.push(row);
        row = word;
      } else row = next;
    }
    lines.push(row);
    return lines;
  }
  const entries = classes.map((item) => ({ ...item, lines: wrap(item.label) }));
  const legendHeight = entries.reduce(
    (sum, e) => sum + 44 + (e.lines.length - 1) * 21,
    0,
  );
  const height = Math.max(800, Math.min(1680, 480 + legendHeight));
  const bottom = height - 64;
  sheet.width = 2400;
  sheet.height = height * 2;
  ctx.scale(2, 2);
  rectangle(0, 0, 1200, height, "#fff");
  rectangle(0, 0, 1200, 8, teal);
  const logo = document.querySelector("img.brand");
  if (logo.naturalWidth) ctx.drawImage(logo, 44, 33, 34, 34);
  text("Jatikuat", 85, 58, 20, 800, teal);
  text("PETA TEMATIK", 1152, 57, 14, 800, teal, "right");
  font(34, 800);
  const heading = model.heading;
  if (ctx.measureText(heading).width <= 1100) text(heading, 45, 106, 34, 800);
  else {
    const mid = Math.ceil(heading.length / 2);
    const split = heading.lastIndexOf(" ", mid);
    const cut = split > mid / 2 ? split : mid;
    text(heading.slice(0, cut), 45, 88, 23, 800);
    text(heading.slice(cut).trim(), 45, 114, 23, 800);
  }
  text(
    regionName + (source === "Dukcapil 2025" ? "  ·  2025" : ""),
    47,
    139,
    18,
    500,
    muted,
  );
  rectangle(46, 161, 1108, 1, line);
  rectangle(846, 185, 1, bottom - 208, line);
  plotTheme(ctx, model, bottom);

  const x = 880,
    right = 1152;
  text("Legenda", x, 210, 23, 800);
  const kind = {
    ratio: "Kuantil",
    ordinal: "Urutan kategori",
    nominal: "Kategori",
  }[scale];
  text(kind + " · " + name, x, 240, 14, 600, muted, "left", 270);
  text("Wilayah", right, 270, 12, 700, muted, "right");
  const step = Math.min(1, (bottom - 400) / legendHeight);
  let y = 282;
  for (const e of entries) {
    const rowHeight = (44 + (e.lines.length - 1) * 21) * step;
    const mid = y + rowHeight / 2;
    rectangle(x, mid - 11, 32, 22, e.color);
    e.lines.forEach((s, i) =>
      text(
        s,
        x + 44,
        mid + 5 + (i - (e.lines.length - 1) / 2) * 21 * step,
        Math.min(15, step * 19),
        600,
        ink,
        "left",
        177,
      ),
    );
    text(fmt(e.count), right, mid + 5, 15, 700, ink, "right");
    y += rowHeight;
  }
  rectangle(x, y + 10, 272, 1, line);
  text("Wilayah berdata", x, y + 40, 14, 600, muted);
  text(
    fmt(covered) + " / " + fmt(regions.length),
    right,
    y + 40,
    15,
    800,
    ink,
    "right",
  );
  if (total) {
    text("Jumlah", x, y + 73, 14, 600, muted);
    text(total, right, y + 73, 21, 800, teal, "right");
    if (coverage) text(coverage, x, y + 105, 14, 600, muted, "left", 272);
  }
  rectangle(46, bottom, 1108, 1, line);
  text("Sumber · " + source, 46, bottom + 39, 14, 600, muted);
  text("BPS Kabupaten Blora", 1152, bottom + 39, 14, 700, teal, "right");
  return sheet;
}
