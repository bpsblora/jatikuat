// Salinan proyek mandiri Jatikuat. Isi BOOK di editor Apps Script privat.
const BOOK = "ID_SPREADSHEET";
const EVENTS = [
  "view",
  "district",
  "village",
  "sls",
  "coordinate",
  "gps",
  "match",
  "layer",
  "route",
  "maps",
  "theme",
  "batch",
  "measure",
  "geotag",
];
function harian_() {
  const sheet = SpreadsheetApp.openById(BOOK).getSheetByName("Harian");
  if (!sheet || sheet.getRange("A1").getValue() !== "Tanggal WIB")
    throw Error("Periksa tab Harian");
  return sheet;
}
function doGet() {
  harian_();
  return ContentService.createTextOutput("Jatikuat OK");
}
function doPost(e) {
  const reply = (s) => ContentService.createTextOutput(s);
  if (!e || !e.postData || e.postData.contents.length > 256)
    return reply("invalid");
  let data;
  try {
    data = JSON.parse(e.postData.contents);
  } catch (err) {
    return reply("invalid");
  }
  if (
    !data ||
    Object.keys(data).length !== 2 ||
    !EVENTS.includes(data.event) ||
    typeof data.id !== "string" ||
    !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(
      data.id,
    )
  )
    return reply("invalid");
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return reply("busy");
  try {
    const sheet = harian_();
    const day = Utilities.formatDate(new Date(), "Asia/Jakarta", "yyyy-MM-dd");
    const store = PropertiesService.getScriptProperties();
    if (store.getProperty("day") !== day) {
      for (const key of store.getKeys())
        if (key.startsWith("seen_")) store.deleteProperty(key);
      store.setProperty("day", day);
    }
    const key = "seen_" + data.id.slice(0, 2);
    const seen = store.getProperty(key) || "";
    const fresh = !seen.includes(data.id);
    const last = sheet.getLastRow();
    const same = sheet.getRange(last, 1).getDisplayValue() === day;
    const width = EVENTS.length + 1;
    const counts = same
      ? sheet
          .getRange(last, 2, 1, width)
          .getValues()[0]
          .map((v) => (v === "" ? 0 : v))
      : Array(width).fill(0);
    if (!counts.every(Number.isFinite)) return reply("invalid row");
    if (fresh) counts[0]++;
    counts[EVENTS.indexOf(data.event) + 1]++;
    if (same) sheet.getRange(last, 2, 1, width).setValues([counts]);
    else sheet.appendRow([day, ...counts]);
    SpreadsheetApp.flush();
    if (fresh) store.setProperty(key, seen + data.id + ",");
    return reply("ok");
  } finally {
    lock.releaseLock();
  }
}
