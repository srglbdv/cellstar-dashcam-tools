"use strict";
/* ---------- controls ---------- */
function toggle() {
  if (!master) return;
  const v = master.video;
  if (v.paused) {
    if (v.ended) v.currentTime = 0;
    v.play().catch(() => {});
    // phones only let sound start from the tap itself
    if (data.sound) { moveTo(audio, v.currentTime, 0.1); audio.play().catch(() => {}); }
  } else v.pause();
}
const seekTo = t => { if (master) master.video.currentTime = Math.max(0, Math.min(master.duration, t)); };
const step = n => { if (!master) return; master.video.pause(); seekTo((Math.floor(master.video.currentTime*master.fps + .01) + n + .5) / master.fps); };
const applyRate = () => { if (master) { master.video.playbackRate = +$("rate").value; sync(); } };

/* ---------- saving the picture on screen ---------- */
// Side by side saves both cameras next to each other, otherwise the large one, at the recording's own size.
const pictured = () => views.length > 1 && $("layout").value === "side" ? [...views].sort((a, b) => a.box.style.order - b.box.style.order)
  : [views[views.length > 1 && swapped ? 1 : 0]];
function pictureName(clip, shown, t) {
  const side = shown.length === 1 && views.length > 1 ? "_" + (shown[0].side.key === "cam.other" ? shown[0].side.n : shown[0].side.key.slice(4)) : "";
  return `${clip.file.name.replace(/\.\w+$/, "").replace(views.length > 1 ? /_[12]$/ : /$^/, "")}${side}_${t.toFixed(2)}s.jpg`;
}
async function savePicture() {
  const shown = views.length ? pictured() : [];
  if (!shown.length || shown.some(v => v.video.readyState < 2)) return;
  const name = pictureName(clips[current], shown, master.video.currentTime), sheet = document.createElement("canvas");
  sheet.width = shown.reduce((sum, v) => sum + v.video.videoWidth, 0);
  sheet.height = Math.max(...shown.map(v => v.video.videoHeight));
  let x = 0;
  for (const { video } of shown) { sheet.getContext("2d").drawImage(video, x, 0); x += video.videoWidth; }
  const blob = await new Promise(done => sheet.toBlob(done, "image/jpeg", .95));
  if (!blob) { notice($("viewError"), () => tr("err.picture")); return; }
  // On iPhone and iPad only the share sheet can put a picture into Photos.
  const file = new File([blob], name, { type: "image/jpeg" });
  if (APPLE_TOUCH && navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === "AbortError") return; }
  }
  const url = URL.createObjectURL(blob), link = document.createElement("a");
  link.href = url; link.download = name; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/* ---------- full screen ---------- */
// The whole player fills the screen, so its controls stay at hand. iPhone has no full screen for
// parts of a page: there, the player fills the browser's window.
const isFull = () => $("player").classList.contains("full");
function labelFull() {
  const text = tr(isFull() ? "player.exitFull" : "player.full");
  $("full").setAttribute("aria-label", text); $("full").title = text;
}
function fill(on) {
  $("player").classList.toggle("full", on); document.documentElement.classList.toggle("filled", on);
  labelFull(); drawCharts();
}
function setFull(on) {
  if (on === isFull()) return;
  fill(on);
  if (on && $("player").requestFullscreen) $("player").requestFullscreen().catch(() => {});
  if (!on && document.fullscreenElement) document.exitFullscreen().catch(() => {});
}
document.addEventListener("fullscreenchange", () => { if (!document.fullscreenElement && isFull()) fill(false); });
// after a mouse click or tap, leave the Space key to play and pause
const thenBlur = action => e => { action(); if (e.detail) e.currentTarget.blur(); };
$("shot").onclick = thenBlur(savePicture);
$("full").onclick = thenBlur(() => setFull(!isFull()));

$("play").onclick = toggle;
$("back").onclick = () => step(-1);
$("fwd").onclick = () => step(1);
// The list is newest first, so the previous recording is further down.
const DEVICE = Intl.DateTimeFormat().resolvedOptions().timeZone;
const cityOf = name => name.split("/").pop().replace(/_/g, " ");
function fillZones() {
  $("zone").textContent = "";
  const add = (value, text) => $("zone").add(new Option(text, value));
  if (DEVICE && DEVICE !== JAPAN) add(DEVICE, tr("zone.device", { city: cityOf(DEVICE) }));
  add(JAPAN, tr("zone.japan"));
  add("UTC", "UTC");
  $("zone").value = zone;
}
fillZones();
function zoneLabel() {
  $("clockLabel").textContent = tr("zone.recorded", { city: zone === JAPAN ? tr("zone.japanName") : cityOf(zone) });
}
zoneLabel();
function setZone(value) {
  zone = value; formatter = null; $("zone").value = value;
  zoneLabel();
  clips.forEach(showDates);
  if (clips.length) { keepDay(); applyFilter(); }
  if (current >= 0) $("currentName").textContent = labelOf(clips[current]);
  if (master) { showNote(clips[current]); update(); }
}
$("zone").onchange = e => { remember("zone", e.target.value); setZone(e.target.value); };
$("listToggle").onclick = () => openList(!$("side").classList.contains("expanded"));
$("prev").onclick = () => stepClip(1);
$("next").onclick = () => stepClip(-1);
$("type").onchange = applyFilter;
$("day").onclick = openCalendar;
$("calAll").onclick = () => pickDay("");
$("calClose").onclick = () => $("calDialog").close();
$("calPrev").onclick = () => stepMonth(-1);
$("calNext").onclick = () => stepMonth(1);
$("calDialog").onclick = e => { if (e.target === e.currentTarget) e.currentTarget.close(); };
$("seek").oninput = e => seekTo(+e.target.value);

/* ---------- viewing choices (saved by core.js) ---------- */
const defaultZone = () => $("zone").options[0].value; // this device, or Japan
function setMap(on) {
  mapOn = on; mapFailed = false; failed.clear(); $("mapOn").checked = mapOn;
  trackNote(); $("showMap").hidden = mapOn; drawCharts();
}
function labelMute() {
  $("mute").setAttribute("aria-label", tr("player.mute"));
  $("mute").title = tr(audio.muted ? "player.muted" : "player.mute");
}
function setMuted(on) {
  audio.muted = on; $("mute").setAttribute("aria-pressed", on); labelMute();
}
// Anything missing or unrecognised falls back to the default.
function applySettings() {
  const pick = (id, value, fallback) => { $(id).value = [...$(id).options].some(o => o.value === value) ? value : fallback; };
  pick("rate", prefs.rate, "1"); pick("layout", prefs.layout, "pip"); pick("shape", prefs.shape, "circle");
  $("headingUp").checked = prefs.headingUp !== false;
  swapped = prefs.swapped === true; setMuted(prefs.muted === true);
  setZone([...$("zone").options].some(o => o.value === prefs.zone) ? prefs.zone : defaultZone());
  applyRate(); arrange(); setMap(prefs.map !== false);
}

$("rate").onchange = e => { remember("rate", e.target.value); applyRate(); };
$("layout").onchange = e => { remember("layout", e.target.value); arrange(); drawCharts(); };
$("swap").onclick = () => { swapped = !swapped; remember("swapped", swapped); arrange(); };
$("mute").onclick = () => { setMuted(!audio.muted); remember("muted", audio.muted); };
$("mapOn").onchange = e => { remember("map", e.target.checked); setMap(e.target.checked); };
$("showMap").onclick = () => { remember("map", true); setMap(true); $("zoomMap").focus(); };
$("shape").onchange = e => { remember("shape", e.target.value); drawCharts(); };
$("headingUp").onchange = e => { remember("headingUp", e.target.checked); drawCharts(); };
$("resetView").onclick = () => {
  prefs = { lang: prefs.lang };
  savePrefs();
  applySettings();
};
applySettings();

/* ---------- viewing choices, opened from the header ---------- */
$("prefsOpen").onclick = () => $("prefsDialog").showModal();
$("prefsClose").onclick = () => $("prefsDialog").close();
$("prefsDialog").onclick = e => { if (e.target === e.currentTarget) e.currentTarget.close(); }; // the backdrop

/* ---------- enlarged map ---------- */
let openedByKey = false;
function labelMap(big) {
  const text = tr(big ? "map.shrink" : "map.enlarge");
  $("zoomMap").setAttribute("aria-label", text); $("zoomMap").title = text;
}
$("zoomMap").onclick = e => {
  const dialog = $("mapDialog");
  if (dialog.open) { dialog.close(); return; }
  openedByKey = e.detail === 0;
  dialog.prepend($("mini")); labelMap(true);
  $("showMap").hidden = mapOn;
  dialog.showModal(); drawCharts();
};
$("mapDialog").onclick = e => { if (e.target === e.currentTarget) e.currentTarget.close(); };
$("mapDialog").addEventListener("close", () => {
  $("frame").insertBefore($("mini"), $("loader")); labelMap(false);
  // after a mouse click or tap, leave the Space key to play and pause
  if (openedByKey) $("zoomMap").focus(); else if (document.activeElement) document.activeElement.blur();
  drawCharts();
});

// Words this view writes itself, redone when the language changes.
languageHooks.push(() => {
  fillZones(); zoneLabel(); labelMute(); labelFull(); labelMap($("mapDialog").open); trackNote();
  setPlaying(!!master && !master.video.paused);
  clips.forEach(showDates);
  if (clips.length) { keepDay(); applyFilter(); }
  if (master) update();
});
labelMap(false); labelMute(); labelFull(); setPlaying(false);

$("gsensor").onclick = e => seekTo(e.offsetX / e.target.clientWidth * (master ? master.duration : 0));
addEventListener("resize", drawCharts);
addEventListener("keydown", e => {
  if (document.body.dataset.view !== "recordings" || $("prefsDialog").open || $("calDialog").open) return;
  if (e.key === "Escape" && isFull() && !$("mapDialog").open) { setFull(false); return; }
  // unlike the keys below, F means nothing to a focused button; a list would use it to search
  if (e.code === "KeyF" && master && !e.metaKey && !e.ctrlKey && !e.altKey && !$("mapDialog").open && e.target.tagName !== "SELECT") {
    if (!e.repeat) setFull(!isFull());
    return;
  }
  if (!master || e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|SELECT|BUTTON)$/.test(e.target.tagName)) return;
  if (e.code === "Space") toggle();
  else if (e.key === "ArrowLeft") e.shiftKey ? step(-1) : seekTo(master.video.currentTime - 5);
  else if (e.key === "ArrowRight") e.shiftKey ? step(1) : seekTo(master.video.currentTime + 5);
  else return;
  e.preventDefault();
});
