// Set to the HTTPS collector URL when hosting on GitHub Pages.
const collector =
  "https://script.google.com/macros/s/AKfycbzQA1gpcN3VDNVi7IaHxN_ScgT9UZcYFsGkIViLkVO27e6tf5KJoxZQU5cuvFHM-u30Ig/exec";
const local = ["localhost", "127.0.0.1"].includes(location.hostname);
const previewOnline =
  new URLSearchParams(location.search).get("stats") === "online";
const statsURL = local && !previewOnline ? "/events" : collector;
try {
  document.getElementById("optout").checked =
    localStorage.getItem("jati.off") === "1";
} catch {}
document.getElementById("optout").onchange = (e) => {
  try {
    localStorage.setItem("jati.off", e.target.checked ? "1" : "0");
    if (e.target.checked) localStorage.removeItem("jati.day");
  } catch {}
};
function track(event) {
  if (
    !statsURL ||
    document.getElementById("optout").checked ||
    navigator.globalPrivacyControl
  )
    return;
  try {
    if (localStorage.getItem("jati.off") === "1") return;
    const today = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
    let [date, id] = (localStorage.getItem("jati.day") || "").split("/");
    if (date !== today || !id) {
      id = crypto.randomUUID();
      localStorage.setItem("jati.day", today + "/" + id);
    }
    fetch(statsURL, {
      method: "POST",
      mode: statsURL.startsWith("https://script.google.com/")
        ? "no-cors"
        : "cors",
      body: JSON.stringify({ event, id }),
      credentials: "omit",
      referrerPolicy: "no-referrer",
      keepalive: true,
    }).catch(() => {});
  } catch {}
}
track("view");
