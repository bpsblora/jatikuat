// Jalankan siapkan dari editor privat. Jangan publikasikan kode akses.
function siapkan() {
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty("MITRA"))
    props.setProperty("MITRA", "ISI_KODE_PETUGAS");
  if (!props.getProperty("ADMIN"))
    props.setProperty("ADMIN", Utilities.getUuid());
  if (!props.getProperty("BUKU")) {
    const book = SpreadsheetApp.create("Jatikuat - Pengajuan RT (Privat)");
    const sh = book.getSheets()[0].setName("Pengajuan");
    sh.appendRow([
      "ID",
      "Diajukan (WIB)",
      "Ketua RT",
      "Mitra",
      "Kegiatan",
      "Sub-SLS",
      "Lintang",
      "Bujur",
      "Status",
      "Keputusan (WIB)",
      "Izin",
    ]);
    sh.setFrozenRows(1);
    sh.getRange("A1:K1").setFontWeight("bold").setBackground("#e8eef0");
    sh.setColumnWidths(1, 11, 185);
    sh.setColumnWidth(1, 300);
    sh.setColumnWidth(5, 260);
    sh.getRange("A:F").setNumberFormat("@");
    sh.getRange("G:H").setNumberFormat("0.0000000");
    props.setProperty("BUKU", book.getId());
  }
}
function doGet() {
  return ContentService.createTextOutput("Jatikuat RT");
}
function doPost(e) {
  const send = (status, obj = {}) =>
    ContentService.createTextOutput(
      JSON.stringify({ status, ...obj }),
    ).setMimeType(ContentService.MimeType.JSON);
  const raw = e && e.postData && e.postData.contents;
  if (!raw || raw.length > 2500) return send(400);
  let d;
  try {
    d = JSON.parse(raw);
  } catch (err) {
    return send(400);
  }
  if (!d || typeof d.token !== "string" || !d.token || d.token.length > 128)
    return send(401);
  const props = PropertiesService.getScriptProperties();
  const cache = CacheService.getScriptCache();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(8000)) return send(503);
  try {
    if (d.action === "login") {
      const fails = Number(cache.get("fails") || 0);
      if (fails >= 12) return send(429);
      const admin = d.token === props.getProperty("ADMIN");
      const mitra = props.getProperty("MITRA");
      if (
        !admin &&
        (!mitra || mitra === "ISI_KODE_PETUGAS" || d.token !== mitra)
      ) {
        cache.put("fails", String(fails + 1), 60);
        return send(401);
      }
      if (!props.getProperty("BUKU")) return send(503);
      const session = Utilities.getUuid();
      cache.put("rt:" + session, admin ? "admin" : "mitra", 14400);
      return send(200, { admin, session });
    }
    const role = cache.get("rt:" + d.token);
    if (!role) return send(401);
    if (d.action === "logout") {
      cache.remove("rt:" + d.token);
      return send(200);
    }
    if (!["submit", "markers"].includes(d.action) && role !== "admin")
      return send(403);
    const sh = SpreadsheetApp.openById(
      props.getProperty("BUKU"),
    ).getSheetByName("Pengajuan");
    if (!sh || sh.getRange("A1").getValue() !== "ID") return send(503);
    const now = Utilities.formatDate(
      new Date(),
      "Asia/Jakarta",
      "yyyy-MM-dd HH:mm:ss",
    );
    const last = sh.getLastRow();
    if (d.action === "submit") {
      const { chief, partner, activity, lat, lng, sls } = d;
      if (
        d.consent !== true ||
        ![chief, partner, activity].every(
          (v, i) =>
            typeof v === "string" &&
            v.trim() &&
            v.length <= (i === 2 ? 140 : 100) &&
            !/^[=+@-]/.test(v.trim()),
        ) ||
        typeof sls !== "string" ||
        !/^3316[0-9]{12}$/.test(sls) ||
        !Number.isFinite(lat) ||
        !Number.isFinite(lng) ||
        lat < -7.6 ||
        lat > -6.6 ||
        lng < 110.8 ||
        lng > 111.9
      )
        return send(400);
      const id = Utilities.getUuid();
      sh.getRange(last + 1, 1, 1, 11).setValues([
        [
          id,
          now,
          chief.trim(),
          partner.trim(),
          activity.trim(),
          sls,
          lat,
          lng,
          "pending",
          "",
          "Ya",
        ],
      ]);
      SpreadsheetApp.flush();
      return send(201, { id });
    }
    const rows = last < 2 ? [] : sh.getRange(2, 1, last - 1, 11).getValues();
    if (d.action === "decide" && ["approved", "rejected"].includes(d.state)) {
      const i = rows.findIndex((r) => r[0] === d.id);
      if (
        i < 0 ||
        !(
          rows[i][8] === "pending" ||
          (rows[i][8] === "approved" && d.state === "rejected")
        )
      )
        return send(409);
      sh.getRange(i + 2, 9, 1, 2).setValues([[d.state, now]]);
      SpreadsheetApp.flush();
      return send(200);
    }
    if (d.action === "markers" || d.action === "list") {
      const list = d.action === "list";
      const output = [];
      for (const [
        id,
        created,
        chief,
        partner,
        activity,
        sls,
        lat,
        lng,
        state,
        decided,
        consent,
      ] of rows) {
        if (
          consent !== "Ya" ||
          (state !== "approved" && !(list && state === "pending"))
        )
          continue;
        const item = { id, chief, sls: String(sls), lat, lng };
        if (list) Object.assign(item, { created, partner, activity, state });
        output.push(item);
      }
      return send(200, { rows: output.reverse() });
    }
    return send(400);
  } catch (err) {
    return send(503);
  } finally {
    lock.releaseLock();
  }
}
