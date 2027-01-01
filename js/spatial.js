"use strict";
function indexBoundaries(data, codeFields) {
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
  return {
    byCode,
    lookup: (lat, lng) =>
      (cells.get(tile(lng, lat)) || []).filter((f) =>
        geo.inside([lng, lat], f),
      ),
  };
}
