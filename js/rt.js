"use strict";
// The public deployment address is not an access credential.
const localRT =
  ["localhost", "127.0.0.1"].includes(location.hostname) &&
  new URLSearchParams(location.search).get("rt") === "local";
const rtEndpoint = localRT
  ? "/rt"
  : "https://script.google.com/macros/s/AKfycbyrVspLj7D3yK00RVkiwv_rLGYYwktjGT_j1GfKFeKoCY9s6sQFGOZVoKv4Ldc7v4iI/exec";
const rtPins = L.layerGroup().addTo(map);
let token = "",
  expiryTimer,
  admin = false,
  chosen = null,
  choice = 0,
  loginVersion = 0,
  previewVersion = 0;
const rtStatus = (msg, bad = false) => status("rtStatus", msg, bad);
async function api(action, payload = {}) {
  const session = loginVersion;
  let response, body;
  try {
    // A simple POST avoids a CORS preflight on the Apps Script redirect.
    response = await fetch(rtEndpoint, {
      method: "POST",
      credentials: "omit",
      referrerPolicy: "no-referrer",
      cache: "no-store",
      headers: localRT
        ? {
            "Content-Type": "application/json",
            Authorization: "Bearer " + token,
          }
        : { "Content-Type": "text/plain;charset=UTF-8" },
      body: JSON.stringify(
        localRT ? { action, ...payload } : { action, token, ...payload },
      ),
      signal: AbortSignal.timeout(35000),
    });
    body = await response.json();
  } catch {
    throw Error(
      "Tidak ada konfirmasi dari layanan RT. Periksa koneksi. Jika sudah mengirim, cek dengan admin sebelum mencoba lagi.",
    );
  }
  requireValue(session === loginVersion, "Sesi berubah.");
  const code = localRT ? response.status : body.status;
  if (code === 401) {
    logout();
    throw Error(
      action === "login"
        ? "Kode akses tidak valid."
        : "Sesi berakhir. Silakan masuk lagi.",
    );
  }
  const messages = {
    400: "Periksa isian, izin dan titik Sub-SLS.",
    403: "Akses ini khusus admin.",
    409: "Status sudah berubah. Muat ulang daftar.",
    429: "Banyak percobaan masuk. Tunggu satu menit sebelum mencoba lagi.",
    503: "Layanan RT belum siap. Coba lagi sebentar.",
  };
  requireValue(
    response.ok && (code === 200 || code === 201),
    messages[code] || "Layanan lokasi belum tersedia.",
  );
  return body;
}
function tabReview(on) {
  $("proposal").hidden = on;
  $("approval").hidden = !on;
  $("submitTab").ariaPressed = String(!on);
  $("queueTab").ariaPressed = String(on);
  overlays.rt.clearLayers();
  rtStatus("");
  if (on) reviewTags().catch((e) => rtStatus(e.message, true));
  else if (chosen) previewPoint(chosen);
}
function logout() {
  clearTimeout(expiryTimer);
  loginVersion++;
  choice++;
  previewVersion++;
  token = "";
  admin = false;
  chosen = null;
  rtPins.clearLayers();
  overlays.rt.clearLayers();
  map.closePopup();
  $("login").hidden = false;
  $("access").value = "";
  $("private").hidden = true;
  $("pending").replaceChildren();
  $("proposal").reset();
  $("location").textContent = "Belum ada titik.";
  $("markers").checked = false;
  rtStatus("");
  try {
    sessionStorage.removeItem("jati.rtSession");
  } catch {}
}
async function signIn(key) {
  if (!rtEndpoint) return;
  token = key;
  const result = await api("login");
  if (!localRT) {
    requireValue(
      typeof result.session === "string" && result.session.length > 0,
      "Sesi tidak tersedia.",
    );
    token = result.session;
    expiryTimer = setTimeout(
      () => {
        logout();
        rtStatus("Sesi berakhir. Silakan masuk lagi.", true);
      },
      4 * 60 * 60 * 1000,
    );
  }
  admin = result.admin;
  $("access").value = "";
  $("login").hidden = true;
  $("private").hidden = false;
  $("role").textContent = admin ? "Administrator" : "Petugas";
  $("queueTab").hidden = !admin;
  tabReview(false);
  try {
    // Avoid persisting credentials on the shared GitHub Pages origin.
    if (rtEndpoint === "/rt") sessionStorage.setItem("jati.rtSession", token);
    $("markers").checked = localStorage.getItem("jati.rtDisplay") === "1";
  } catch {}
  await refreshMarkers();
}
$("login").onsubmit = async (e) => {
  e.preventDefault();
  const button = e.target.querySelector("button");
  button.disabled = true;
  button.textContent = "Memeriksa…";
  rtStatus("");
  try {
    await signIn($("access").value.trim());
  } catch (e) {
    if ($("private").hidden) {
      token = "";
      $("access").value = "";
    }
    rtStatus(e.message, true);
  } finally {
    button.disabled = false;
    button.textContent = "Masuk";
  }
};
$("logout").onclick = () => {
  if (!localRT && token) api("logout").catch(() => {});
  logout();
};
$("submitTab").onclick = () => tabReview(false);
$("queueTab").onclick = () => tabReview(true);
function previewPoint(pos) {
  overlays.rt.clearLayers();
  L.marker([pos.lat, pos.lng], { title: "Titik yang ditinjau" }).addTo(
    overlays.rt,
  );
  if (page !== "rt") return;
  follow(false);
  map.setView([pos.lat, pos.lng], 17, { animate: false });
}
async function selectRT(pos, accuracy) {
  const request = ++choice;
  chosen = null;
  $("location").textContent = "Memeriksa lokasi…";
  try {
    await boundaries();
    if (request !== choice || !token) return;
    const lat = +pos.lat.toFixed(7),
      lng = +pos.lng.toFixed(7);
    const found = checkPoint(lat, lng);
    requireValue(
      found.p,
      (found.warning || "Lokasi tidak valid") + ". Pilih titik lain.",
    );
    const p = found.p;
    chosen = { lat, lng, sls: p.idsubsls };
    previewPoint(chosen);
    $("location").textContent = [
      p.nmsls,
      title(p.nmdesa),
      title(p.nmkec),
      lat + ", " + lng,
      accuracy != null ? "Akurasi ±" + Math.round(accuracy) + " m" : "",
    ]
      .filter(Boolean)
      .join(" · ");
    rtStatus("");
  } catch (e) {
    overlays.rt.clearLayers();
    $("location").textContent = e.message;
  }
}
$("choose").onclick = () => beginDraw("tag");
$("tagGPS").onclick = () => {
  if (!navigator.geolocation) return rtStatus("GPS tidak tersedia.", true);
  const request = ++choice;
  chosen = null;
  overlays.rt.clearLayers();
  $("location").textContent = "Mencari posisi…";
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => {
      if (choice === request)
        selectRT(
          { lat: coords.latitude, lng: coords.longitude },
          coords.accuracy,
        );
    },
    () => {
      if (choice === request)
        $("location").textContent =
          "Lokasi gagal diperoleh. Coba pilih di peta.";
    },
    { enableHighAccuracy: true, timeout: 15000 },
  );
};
$("proposal").onsubmit = async (e) => {
  e.preventDefault();
  if (!chosen) return rtStatus("Tentukan posisi rumah terlebih dahulu.", true);
  $("send").disabled = true;
  $("send").textContent = "Mengirim…";
  try {
    await api("submit", {
      ...chosen,
      chief: $("chief").value,
      partner: $("partner").value,
      activity: $("activity").value,
      consent: $("consent").checked,
    });
    track("geotag");
    chosen = null;
    overlays.rt.clearLayers();
    $("proposal").reset();
    $("location").textContent = "Belum ada titik.";
    rtStatus("Terkirim. Titik menunggu persetujuan admin.");
  } catch (e) {
    rtStatus(e.message, true);
  } finally {
    $("send").disabled = false;
    $("send").textContent = "Kirim untuk persetujuan";
    $("rtStatus").scrollIntoView({ block: "nearest" });
  }
};
async function refreshMarkers() {
  const current = ++previewVersion;
  rtPins.clearLayers();
  if (!$("markers").checked || !token) return;
  const { rows } = await api("markers");
  if (current !== previewVersion || !token) return;
  for (const r of rows) {
    const info = document.createElement("div");
    info.textContent = "Ketua RT · " + r.chief + " · " + r.sls;
    L.marker([r.lat, r.lng], {
      title: "Ketua RT",
      icon: L.divIcon({ className: "rtPin", html: "RT", iconSize: [32, 32] }),
    })
      .bindPopup(info)
      .addTo(rtPins);
  }
  if (page === "rt") rtStatus(rows.length + " titik disetujui ditampilkan.");
}
$("markers").onchange = () => {
  try {
    localStorage.setItem("jati.rtDisplay", $("markers").checked ? "1" : "0");
  } catch {}
  rtStatus("");
  refreshMarkers().catch((e) => rtStatus(e.message, true));
};
async function reviewTags() {
  $("pending").textContent = "Memuat pengajuan…";
  const { rows } = await api("list");
  $("pending").replaceChildren();
  if (!rows.length) $("pending").textContent = "Belum ada pengajuan aktif.";
  for (const r of rows) {
    const card = document.createElement("div");
    card.className = "reviewCard";
    const pending = r.state === "pending";
    const text = document.createElement("b");
    text.textContent = (pending ? "Menunggu" : "Disetujui") + " · " + r.chief;
    card.append(
      text,
      "\nMitra " +
        r.partner +
        "\n" +
        r.activity +
        "\n" +
        r.sls +
        "\n" +
        r.lat +
        ", " +
        r.lng,
    );
    const inspect = document.createElement("button");
    inspect.className = "reviewBtn";
    inspect.textContent = "Tinjau di peta";
    inspect.onclick = () => {
      previewPoint(r);
      collapse();
    };
    card.append(inspect);
    const buttons = document.createElement("div");
    buttons.className = "pair";
    function decision(state, label) {
      const btn = document.createElement("button");
      btn.textContent = label;
      if (state === "approved") btn.className = "primary";
      btn.onclick = async () => {
        if (!confirm(label + " pengajuan untuk " + r.chief + "?")) return;
        btn.disabled = true;
        try {
          if (state === "approved") {
            await boundaries();
            const hit = checkPoint(r.lat, r.lng);
            requireValue(
              hit.p?.idsubsls === r.sls,
              "Titik tidak cocok dengan Sub-SLS. Periksa kembali pengajuan.",
            );
          }
          await api("decide", { id: r.id, state });
          overlays.rt.clearLayers();
          await reviewTags();
          await refreshMarkers();
          rtStatus("Status diperbarui.");
        } catch (e) {
          rtStatus(e.message, true);
        } finally {
          btn.disabled = false;
        }
      };
      buttons.append(btn);
    }
    if (pending) decision("approved", "Setujui");
    decision("rejected", pending ? "Tolak" : "Cabut persetujuan");
    card.append(buttons);
    $("pending").append(card);
  }
}
action("refresh", "rtStatus", reviewTags);
try {
  const existing = sessionStorage.getItem("jati.rtSession");
  if (rtEndpoint === "/rt" && existing)
    signIn(existing).catch((e) => rtStatus(e.message, true));
} catch {}
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    previewVersion++;
    rtPins.clearLayers();
  } else if (token && $("markers").checked)
    refreshMarkers().catch((e) => rtStatus(e.message, true));
});
if (localRT)
  $("rtMode").textContent =
    "Mode uji lokal · Data tersimpan di perangkat server ini.";
