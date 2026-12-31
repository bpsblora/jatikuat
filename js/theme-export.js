"use strict";

// Render the selected regions directly. The base tiles, GPS and private RT
// markers never become part of the exported image.
function bindThemeDownload(model) {
  const panel = $("saveMap");
  const button = panel.cloneNode(true);
  button.removeAttribute("id");
  $("key").append(button);
  const buttons = [panel, button];
  for (const b of buttons) {
    b.disabled = false;
    b.textContent = "Unduh peta PNG";
    b.hidden = false;
    b.onclick = async () => {
      const current = themeVersion;
      for (const el of buttons) {
        el.disabled = true;
        el.textContent = "Menyiapkan PNG…";
      }
      try {
        await document.fonts.ready;
        await pause();
        if (current !== themeVersion) return;
        const blob = await themeImage(model);
        if (current !== themeVersion) return;
        if (!blob) throw Error("PNG");
        const link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.download =
          ["Jatikuat", model.name, model.unit, model.regionName]
            .map((s) =>
              s
                .trim()
                .replace(/[^\p{L}\p{N}]+/gu, "-")
                .slice(0, 55),
            )
            .join("_") + ".png";
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(link.href), 60000);
      } catch {
        const msg = "Gagal membuat PNG. Coba lagi atau perkecil cakupan peta.";
        notice(msg);
        status("themeStatus", msg, true);
      } finally {
        if (current === themeVersion)
          for (const el of buttons) {
            el.disabled = false;
            el.textContent = "Unduh peta PNG";
          }
      }
    };
  }
}

// Find a broad interior strip for each name. Test a few rows above and
// below the text too, so a label won't straddle a hole or a narrow border.
function labelAnchor(shape, xOf, yOf, used, width) {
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
          let y = Math.ceil(Math.min(y1, y2) / 3) * 3;
          y < Math.max(y1, y2);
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
      const x = (xs[j] + xs[j - 1]) / 2;
      if (
        used.some(
          (b) => Math.abs(b.x - x) < width + b.w && Math.abs(b.y - y) < 19,
        )
      )
        continue;
      let room = xs[j] - x;
      for (const dy of [-15, -9, -3, 3, 9, 15]) {
        const strip = rows.get(y + dy) || [];
        const k = strip.findIndex((end) => end > x);
        const margin =
          k > 0 && k % 2 ? Math.min(strip[k] - x, x - strip[k - 1]) : 0;
        room = Math.min(room, margin + Math.abs(dy) * 1.6);
      }
      if (room > score) {
        score = room;
        best = { x, y, w: width };
      }
    }
  return best;
}

// Local equirectangular projection with the parallel of true scale through
// the middle of the selected area. Coordinates on the canvas are in CSS px.
function plotTheme(ctx, model, bottom) {
  const { regions, level } = model;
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
    760 / ((east - west) * stretch),
    (bottom - 245) / (north - south),
  );
  const xOf = (x) => 435 + (x - cx) * factor * stretch;
  const yOf = (y) => (bottom + 135) / 2 - (y - cy) * factor;
  const labels = [];
  ctx.lineJoin = "round";
  ctx.lineWidth =
    regions.length > 1000 ? 0.37 : regions.length > 100 ? 0.78 : 1.25;
  ctx.strokeStyle = regions.length > 1000 ? "#57392b9c" : "#473c37";
  for (const { shapes, color } of regions) {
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
      ctx.stroke();
    }
    if (level < 2 && regions.length <= 32) {
      const f = shapes[0],
        p = f.properties;
      labels.push({ name: title(p.nmdesa || p.nmkec), shape: f });
    }
  }
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "700 " + (level === 0 ? 14 : 12) + "px Jakarta, sans-serif";
  ctx.strokeStyle = "#ffffffed";
  ctx.lineWidth = 3.5;
  ctx.fillStyle = "#202c34";
  const used = [];
  for (const { name, shape } of labels) {
    const w = ctx.measureText(name).width / 2 + 5;
    const anchor = labelAnchor(shape, xOf, yOf, used, w);
    if (!anchor) continue;
    const { x, y } = anchor;
    ctx.strokeText(name, x, y);
    ctx.fillText(name, x, y);
    used.push({ x, y, w });
  }
  ctx.restore();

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

function themeImage(model) {
  const {
    name,
    classes,
    scale,
    unit,
    indicator,
    custom,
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
  const levelName = model.level < 2 ? unit.toLowerCase() : unit;
  text(indicator + " per " + levelName, 45, 106, 34, 800);
  text(
    regionName + (custom ? "" : "  ·  Semester 1 2025"),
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
  if (!custom) {
    text("Jumlah", x, y + 73, 14, 600, muted);
    text(total, right, y + 73, 21, 800, teal, "right");
    if (coverage) text(coverage, x, y + 105, 14, 600, muted, "left", 272);
  }
  rectangle(46, bottom, 1108, 1, line);
  text(
    custom
      ? "Sumber indikator · Berkas pengguna"
      : "Sumber · Hasil rekonsiliasi Sub-SLS, semester 1 tahun 2025",
    46,
    bottom + 39,
    14,
    600,
    muted,
  );
  text("BPS Kabupaten Blora", 1152, bottom + 39, 14, 700, teal, "right");
  return new Promise((resolve) => sheet.toBlob(resolve, "image/png"));
}
