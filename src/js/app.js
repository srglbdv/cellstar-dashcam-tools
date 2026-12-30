"use strict";
/* ---------- views ---------- */
const VIEWS = ["home", "recordings", "settings"];
function show() {
  const name = location.hash.slice(1) || "home";
  if (!VIEWS.includes(name)) return; // an anchor inside the current view
  if (name !== "recordings") { $("mapDialog").close(); setFull(false); if (master) master.video.pause(); }
  document.body.dataset.view = name;
  for (const view of VIEWS) $("view-" + view).hidden = view !== name;
  for (const link of document.querySelectorAll(".views a"))
    link.toggleAttribute("aria-current", link.dataset.to === name);
  scrollTo(0, 0);
  if (name === "recordings") drawCharts(); // sizes are only known while visible
  if (name === "home") status();
}
addEventListener("hashchange", show);

/* ---------- language ---------- */
// English lives at the site's root and Russian in ru/. Switching keeps the opened card:
// the words change in place and only the address moves.
const ROOT = new URL(document.documentElement.dataset.root, location.href);
const addressOf = code => new URL(code === "en" ? "" : code + "/", ROOT).href;
function languageLinks() {
  for (const link of document.querySelectorAll("[data-lang]")) {
    link.href = addressOf(link.dataset.lang) + location.hash;
    link.toggleAttribute("aria-current", link.dataset.lang === lang);
  }
}
function useLanguage(code) {
  setLanguage(code);
  for (const icon of document.querySelectorAll('link[rel$="icon"]')) icon.href = icon.href; // keep the full address when the folder changes
  history.replaceState(null, "", addressOf(code) + location.hash);
  languageLinks();
}
for (const link of document.querySelectorAll("[data-lang]"))
  link.onclick = e => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return; // opening in a new tab
    e.preventDefault();
    remember("lang", link.dataset.lang);
    useLanguage(link.dataset.lang);
  };
languageHooks.push(status);
addEventListener("hashchange", languageLinks);

/* ---------- opening files ---------- */
const isVideo = f => /\.(avi|mp4)$/i.test(f.name) && !f.name.startsWith(".");
const depth = f => (f.webkitRelativePath || f.name).split("/").length;
// The card keeps __SYSTEM.CFG in its top folder, so the least deeply nested one wins.
const findSettings = files => files.filter(f => f.name.toUpperCase() === "__SYSTEM.CFG").sort((a, b) => depth(a) - depth(b))[0];

let cardName = "", version = null;
// VERSION.TXT on the card starts with the model and firmware, then the GPS alert database,
// e.g. "CSD-790FHG V0.4.4" and "GpsDB 2019010102" (a YYYYMMDD stamp with a daily suffix).
async function readVersion(files) {
  const file = files.filter(f => f.name.toUpperCase() === "VERSION.TXT").sort((a, b) => depth(a) - depth(b))[0];
  if (!file) return null;
  const text = await file.slice(0, 128).text().catch(() => "");
  const found = /^(\S+) V([\d.]+)/.exec(text);
  if (!found) return null;
  const db = /GpsDB\s+(\d{4})(\d{2})/.exec(text);
  return { model: found[1], firmware: found[2], gps: db && `${db[1]}-${db[2]}` };
}
// The card's GPS alert database (GPSおしらせ). Cellstar refreshes it monthly, so flag an old one.
function showGps() {
  const gps = version && version.gps;
  $("gpsNote").hidden = !gps;
  if (!gps) return;
  const [y, m] = gps.split("-").map(Number), now = new Date();
  const stale = (now.getFullYear() - y) * 12 + (now.getMonth() + 1 - m) > 12;
  $("gpsNote").textContent = tr(stale ? "home.gpsStale" : "home.gps", { date: gps });
  $("gpsNote").classList.toggle("stale", stale);
}
// Says which camera the settings file belongs to.
function showCamera() {
  const model = CameraSettings.model();
  $("camera").hidden = !model;
  if (!model) return;
  const firmware = version && version.model === model ? ", " + tr("home.firmware", { version: version.firmware }) : "";
  $("cameraName").textContent = "Cellstar " + model + firmware;
  $("cameraPage").href = model.toLowerCase() + "/";
}
// A tile is a link only when there is something behind it.
function setTile(id, ready, href) {
  if (ready) $(id).setAttribute("href", href); else $(id).removeAttribute("href");
  $(id).querySelector("em").hidden = !ready;
}
function status() {
  const count = clips.length, config = CameraSettings.isOpen(), open = !!count || config;
  $("homeStart").hidden = $("homeLead").hidden = open;
  $("homeOpen").hidden = !open;
  $("homeTitle").textContent = tr(open ? "home.titleOpen" : "home.title");
  $("cardName").textContent = cardName || tr("home.yourFiles");

  const days = clips.map(dayOf).filter(Boolean).sort(), first = days[0], last = days[days.length - 1];
  const range = !first ? "" : first === last ? `, ${first}` : `, ${tr("home.range", { first, last })}`;
  $("recStatus").textContent = count ? tr("home.count", { n: count }) + range : tr("home.noneOpened");
  $("cfgStatus").textContent = tr(!config ? "home.noCfg" : CameraSettings.unsaved() ? "home.unsaved" : "home.cfgReady");
  setTile("recTile", count, "#recordings");
  setTile("cfgTile", config, "#settings");

  showCamera();
  showGps();
  $("recBadge").hidden = !count; $("recBadge").textContent = count;
  $("cfgBadge").hidden = !config;
}

// Opening something new makes earlier errors, on any view, out of date.
const clearErrors = () => { for (const id of ["homeError", "viewError", "cfgError"]) notice($(id), null); };

// A whole card: it replaces whatever was open before.
async function openCard(list) {
  const files = [...list];
  if (!files.length) return;
  clearErrors();
  const videos = files.filter(isVideo), config = findSettings(files);
  const problem = videos.length || config ? null : () => tr("home.nothing");
  notice($("homeError"), problem);
  if (problem) return;
  if (!CameraSettings.close()) return;
  version = await readVersion(files);
  // A settings file that is refused says why here too, naming the camera it came from.
  if (config && !await CameraSettings.load(config)) notice($("homeError"), messages.get($("cfgError")));
  if (videos.length) await addFiles(videos); else clearRecordings();
  cardName = (files[0].webkitRelativePath || "").split("/")[0];
  status();
  if (document.body.dataset.view === "home") $("homeTitle").focus();
}

// A recording starts "RIFF....AVI " or, on models that write MP4, "....ftyp". Phones do not always hand a file over under its own name.
async function isRecording(file) {
  try {
    const head = String.fromCharCode(...new Uint8Array(await file.slice(0, 12).arrayBuffer()));
    return head.startsWith("RIFF") && head.endsWith("AVI ") || head.slice(4, 8) === "ftyp";
  } catch { return false; }
}

// Loose files: each kind goes to its own view and leaves the other alone. Recordings join those already open.
async function openFiles(list) {
  const files = [...list];
  if (!files.length) return;
  clearErrors();
  // by name first, then by contents: a settings file is exactly 64 bytes
  const config = findSettings(files) || files.find(f => /\.cfg$/i.test(f.name)) || files.find(f => f.size === 64);
  // .TMP is room the camera keeps for later. It can still hold old footage, possibly someone else's.
  const others = files.filter(f => f !== config && !f.name.startsWith(".") && !/\.tmp$/i.test(f.name));
  const playable = await Promise.all(others.map(async f => isVideo(f) || await isRecording(f)));
  const videos = others.filter((f, i) => playable[i]);
  if (config) await CameraSettings.load(config);
  if (videos.length) await addFiles(videos, true);
  if (!config && !videos.length) {
    const view = document.body.dataset.view;
    // say what arrived: on a phone that is often not what was tapped
    const names = files.slice(0, 3).map(f => `${f.name || "?"} (${f.size})`).join(", ");
    const empty = files.every(f => /\.tmp$/i.test(f.name));
    notice($(view === "settings" ? "cfgError" : view === "recordings" ? "viewError" : "homeError"), () => tr(empty ? "home.emptySlot" : "home.wrongFiles", { names }));
    return;
  }
  notice($("homeError"), null);
  status();
  if (document.body.dataset.view === "home") location.hash = videos.length ? "recordings" : "settings";
}

const picked = handler => e => { handler(e.target.files); e.target.value = ""; };
$("closeCard").onclick = () => {
  if (!CameraSettings.close()) return;
  clearRecordings();
  cardName = ""; version = null; notice($("homeError"), null);
  status();
  $("card").focus();
};
for (const id of ["card", "card2", "folder", "folder2"]) $(id).onchange = picked(openCard);
for (const id of ["files", "files2", "cfgFile"]) $(id).onchange = picked(openFiles);

// iPhone and iPad copy everything that is picked before the page receives it. A whole card is
// gigabytes, so the picker seems to hang there. Offer single files instead of the folder.
const APPLE_TOUCH = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
if (APPLE_TOUCH) {
  const reword = (element, key) => { element.dataset.i18n = key; element.textContent = tr(key); };
  for (const [id, key] of [["card", "home.chooseFiles"], ["card2", "home.moreFiles"]]) {
    $(id).removeAttribute("webkitdirectory"); // no "accept": iOS would grey out __SYSTEM.CFG
    $(id).onchange = picked(openFiles);
    reword(document.querySelector(`label[for="${id}"]`), key);
  }
  reword($("openHint"), "home.filesHint");
  $("files2").removeAttribute("accept");
  // the recordings view already has its own "choose video files" buttons
  for (const id of ["folder", "folder2"]) { $(id).disabled = true; document.querySelector(`label[for="${id}"]`).hidden = true; }
}

addEventListener("dragover", e => { e.preventDefault(); document.body.classList.add("over"); });
addEventListener("dragleave", e => { if (!e.relatedTarget) document.body.classList.remove("over"); });
addEventListener("drop", e => {
  e.preventDefault(); // never let a dropped file replace the page
  document.body.classList.remove("over");
  openFiles(e.dataTransfer.files);
});

document.querySelector(".skip").onclick = e => { e.preventDefault(); $("main").focus(); };

notice($("title"), () => tr("player.none"));
notice($("currentName"), () => tr("rec.choose"));
placeholder("player.chooseDot");
// The root page follows the language picked earlier; /ru/ is always Russian.
if (lang === "en" && prefs.lang === "ru") useLanguage("ru"); else languageLinks();
show();
