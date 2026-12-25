"use strict";
/* ---------- list ---------- */
let reader = null, clips = [], current = -1, views = [], master = null, urls = [], data = null, loadId = 0, swapped = false;
const audio = $("audio");

// The camera reuses files and can give an old recording a new name, so the date
// written inside the file wins over the date in the name.
// The camera takes its clock from GPS and always writes Japan time (UTC+9, no summer time).
const JAPAN = "Asia/Tokyo";
let zone = JAPAN, formatter = null;
const fromJapan = (y, mo, d, h, mi, sec) => Date.UTC(y, mo - 1, d, h - 9, mi, sec);
function inZone(time) {
  formatter = formatter || new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23",
    year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
  return Object.fromEntries(formatter.formatToParts(time).map(p => [p.type, p.value]));
}
const short = k => {
  const n = k.match(/\d\d/g).map(Number), p = inZone(fromJapan(2000 + n[0], n[1], n[2], n[3], n[4], n[5]));
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}:${p.second}`;
};
const longTime = text => {
  const p = inZone(fromJapan(...text.match(/\d+/g).map(Number)));
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}:${p.second}`;
};
const labelOf = c => c.date ? short(c.date) : c.file.name;
const noteOf = c => c.moved ? tr("list.named", { date: short(c.named) }) : c.fromName ? tr("list.fromName") : "";
const seconds = k => Date.UTC(2000 + +k.slice(0,2), k.slice(2,4) - 1, +k.slice(4,6), +k.slice(6,8), +k.slice(8,10), +k.slice(10,12)) / 1000;

async function recordedDate(file) {
  try {
    const head = new TextDecoder("latin1").decode(await file.slice(0, 4096).arrayBuffer());
    const m = head.match(/IDIT[\s\S]{4}20(\d\d)-(\d\d)-(\d\d) (\d\d):(\d\d):(\d\d)/);
    const a = head.indexOf("avih");
    const width = a < 0 ? 0 : [3,2,1,0].reduce((n, i) => n * 256 + head.charCodeAt(a + 40 + i), 0);
    return { date: m ? m.slice(1).join("") : null, width };
  } catch { return { date: null, width: 0 }; }
}

async function describe(file) {
  const m = file.name.match(/^([A-Z]{3})_(\d{6})-(\d{6})/i);
  const path = file.webkitRelativePath || "";
  const named = m ? m[2] + m[3] : null;
  const { date: inside, width } = await recordedDate(file), key = inside || named;
  const group = /(^|\/)EVENT\//i.test(path) || /^.E/i.test(file.name) ? "Event" : width && width <= 720 ? "Parking" : "Continuous";
  const moved = !!(inside && named && Math.abs(seconds(inside) - seconds(named)) > 60);
  return { file, group, date: key, named, moved, fromName: !inside && !!named, key: key || file.name, prefix: m ? m[1].toUpperCase() : "" };
}

let listId = 0;
const dayOf = c => c.date ? short(c.date).slice(0, 10) : "";
// Only days that have recordings are offered, in the chosen time zone.
function fillDays() {
  const chosen = $("day").value, days = [...new Set(clips.map(dayOf).filter(Boolean))].sort().reverse();
  $("day").textContent = "";
  $("day").add(new Option(tr("rec.allDates"), "all"));
  for (const d of days) $("day").add(new Option(`${d}  (${clips.filter(c => dayOf(c) === d).length})`, d));
  $("day").value = days.includes(chosen) ? chosen : "all";
}
function applyFilter() {
  const day = $("day").value, type = document.querySelector("#type :checked").value, shown = new Map();
  for (const c of clips) {
    c.li.hidden = !((day === "all" || dayOf(c) === day) && (type === "all" || c.group === type));
    shown.set(c.group, (shown.get(c.group) || 0) + (c.li.hidden ? 0 : 1));
  }
  for (const c of clips) {
    const n = shown.get(c.group);
    c.heading.hidden = c.ul.hidden = !n;
    c.heading.textContent = `${tr("group." + c.group)} (${n})`;
  }
  $("none").hidden = clips.some(c => !c.li.hidden);
}
// Previous and next move through the recordings that the filters leave visible.
function stepClip(direction) {
  let i = current < 0 ? (direction > 0 ? -1 : clips.length) : current;
  do i += direction; while (clips[i] && clips[i].li.hidden);
  if (clips[i]) load(i);
}
function showDates(c) { c.labelNode.textContent = labelOf(c); c.noteNode.textContent = noteOf(c); c.noteNode.hidden = !noteOf(c); }
function openList(open) { $("side").classList.toggle("expanded", open); $("listToggle").setAttribute("aria-expanded", open); }
async function addFiles(list) {
  const found = [...list]; // the callers pick out the recordings
  if (!found.length) { notice($("viewError"), () => tr("rec.noVideo")); return; }
  notice($("viewError"), null);
  const id = ++listId;
  const described = await Promise.all(found.map(describe));
  if (id !== listId) return;
  unload();
  clips = described.sort((a,b) => b.key.localeCompare(a.key));
  current = -1;
  $("viewStart").hidden = true; $("app").hidden = false;
  const nav = $("list"); nav.textContent = "";
  notice($("currentName"), () => tr("rec.choose"));
  for (const group of ["Event", "Continuous", "Parking"]) {
    const items = clips.filter(c => c.group === group);
    if (!items.length) continue;
    const h = document.createElement("h3");
    const ul = document.createElement("ul");
    for (const c of items) {
      const b = document.createElement("button");
      const a = document.createElement("span"), z = document.createElement("span");
      c.labelNode = document.createElement("span"); c.noteNode = document.createElement("small");
      a.append(c.labelNode, c.noteNode); z.textContent = c.prefix; z.className = "tag";
      showDates(c);
      b.append(a, z); b.onclick = () => load(clips.indexOf(c));
      c.button = b;
      const li = document.createElement("li"); li.append(b); ul.append(li);
      c.li = li; c.heading = h; c.ul = ul;
    }
    nav.append(h, ul);
  }
  document.querySelector('#type [value="all"]').checked = true; fillDays(); applyFilter();
  openList(window.matchMedia("(max-width:860px)").matches);
}

// Forgets the current card.
function clearRecordings() {
  listId++; unload(); clips = []; current = -1;
  $("list").textContent = ""; notice($("title"), () => tr("player.none"));
  $("app").hidden = true; $("viewStart").hidden = false; notice($("viewError"), null);
}

/* ---------- loading placeholder ---------- */
// Shows the placeholder over the video space. Without "busy" it is a plain message.
function placeholder(text, busy, done) { // text is a key, or a browser's own message
  $("frame").classList.add("wait"); $("loader").hidden = false;
  if ($("stageText").textContent !== tr(text)) notice($("stageText"), () => tr(text));
  const bar = $("progress"), known = done !== undefined, percent = known ? Math.round(done * 100) : 0;
  bar.hidden = !busy;
  bar.classList.toggle("waiting", !known);
  bar.querySelector("i").style.width = known ? `${percent}%` : "";
  bar.querySelector("span").textContent = known ? `${percent}%` : "";
  if (known) bar.setAttribute("aria-valuenow", percent); else bar.removeAttribute("aria-valuenow");
}
function reveal() { $("frame").classList.remove("wait"); $("frame").style.height = ""; $("loader").hidden = true; }

const readFile = (file, onProgress) => new Promise((resolve, reject) => {
  reader = new FileReader();
  reader.onprogress = e => { if (e.lengthComputable) onProgress(e.loaded / e.total); };
  reader.onload = () => resolve(reader.result);
  reader.onerror = () => reject(new Error("err.cardRead"));
  reader.onabort = () => reject(new Error("err.cancelled"));
  reader.readAsArrayBuffer(file);
});
// Lets the page redraw before a long calculation blocks it.
const painted = () => new Promise(done => { requestAnimationFrame(() => setTimeout(done)); setTimeout(done, 100); });
const firstPicture = video => new Promise(done => {
  if (video.readyState >= 2) return done();
  video.addEventListener("loadeddata", done, { once: true });
  video.addEventListener("error", done, { once: true });
  setTimeout(done, 8000);
});

/* ---------- playback ---------- */
function unload() {
  loadId++;
  if (reader && reader.readyState === 1) reader.abort();
  for (const v of views) { v.video.pause(); v.video.removeAttribute("src"); v.video.load(); notice(v.tag, null); }
  audio.pause(); audio.removeAttribute("src"); audio.load();
  urls.forEach(URL.revokeObjectURL); urls = [];
  views = []; master = null; data = null;
  $("stage").textContent = ""; $("charts").hidden = true; $("mini").hidden = true; $("mapDialog").close(); $("frame").style.height = "";
  placeholder("player.chooseDot");
  $("play").disabled = true; setPlaying(false); $("seek").disabled = true; $("seek").value = 0;
  for (const id of ["clock","speed","accel"]) $(id).textContent = "–";
  notice($("note"), null); $("time").textContent = $("total").textContent = "0:00";
}

function showNote(clip) { notice($("note"), () => notesFor(clip)); }
function notesFor(clip) {
  const notes = [];
  if (views.length > 1 && Math.abs(views[0].duration - views[1].duration) > 2) notes.push(tr("note.lengths"));
  if (!data.gps.some(Boolean)) notes.push(tr("note.noGps"));
  if (clip.moved) notes.push(tr("note.moved", { date: labelOf(clip), named: short(clip.named) }));
  else if (clip.fromName) notes.push(tr("note.fromName"));
  return notes.length ? notes.join(". ") + "." : "";
}
function setPlaying(on) { $("play").classList.toggle("playing", on); $("play").setAttribute("aria-label", tr(on ? "player.pause" : "player.play")); }
const blobURL = (parts, type) => { const url = URL.createObjectURL(new Blob(parts, { type })); urls.push(url); return url; };
const mmss = s => `${Math.floor(s/60)}:${String(Math.floor(s%60)).padStart(2,"0")}`;

async function load(i, autoplay) {
  if (i < 0 || i >= clips.length) return;
  // Keep the video space the same size while the next clip loads.
  const height = $("frame").classList.contains("wait") ? 0 : $("frame").offsetHeight;
  unload();
  if (height) $("frame").style.height = `${height}px`;
  const id = loadId, clip = clips[i];
  current = i;
  clips.forEach(c => c.button.setAttribute("aria-current", c === clip));
  notice($("currentName"), () => labelOf(clip));
  openList(false);
  // Scroll only the list, never the page.
  const list = $("list"), row = clip.button.getBoundingClientRect(), box = list.getBoundingClientRect();
  if (row.top < box.top) list.scrollTop -= box.top - row.top; else if (row.bottom > box.bottom) list.scrollTop += row.bottom - box.bottom;
  notice($("title"), () => clip.file.name);
  notice($("viewError"), null);
  placeholder("player.reading", true, 0);
  try {
    const buffer = await readFile(clip.file, done => { if (id === loadId) placeholder("player.reading", true, done); });
    if (id !== loadId) return;
    placeholder("player.preparing", true);
    await painted();
    if (id !== loadId) return;
    const u = new Uint8Array(buffer);
    const avi = parseAVI(u);
    const videos = avi.streams.filter(s => s.type === "vids" && s.chunks.length);
    const sides = videos.length > 1 ? ["cam.front", "cam.rear"] : ["cam.front"];
    videos.forEach((s, n) => {
      const mp4 = toMP4(u, s);
      if (!mp4) return;
      const video = document.createElement("video");
      video.muted = true; video.playsInline = true; video.preload = "auto";
      video.src = blobURL(mp4.parts, "video/mp4");
      video.onerror = () => { if (id === loadId) notice($("viewError"), () => tr("err.play")); };
      const box = document.createElement("div"); box.className = "cam";
      const tag = document.createElement("b"); const tagName = () => sides[n] ? tr(sides[n]) : tr("cam.other", { n: n+1 });
      notice(tag, tagName);
      box.append(video, tag); $("stage").append(box);
      views.push({ video, box, duration: mp4.duration, fps: mp4.fps, size: `${s.width}×${s.height}`, tag });
    });
    if (!views.length) throw new Error("err.noPicture");
    const wav = toWAV(u, avi.streams.find(s => s.type === "auds"));
    if (wav) audio.src = blobURL(wav.parts, "audio/wav");
    await Promise.all(views.map(v => firstPicture(v.video)));
    if (id !== loadId) return;
    data = { gps: avi.gps, gsen: avi.gsen, sound: !!wav };
    master = views.reduce((a,b) => b.duration > a.duration ? b : a);
    master.video.ontimeupdate = () => { sync(); update(); };
    master.video.onplay = () => { setPlaying(true); tickLoop(); sync(true); };
    master.video.onpause = () => { setPlaying(false); sync(); };
    master.video.onseeked = () => { sync(true); update(); };

    reveal(); $("play").disabled = false; $("seek").disabled = false; $("seek").max = master.duration;
    showNote(clip);
    arrange(); applyRate();
    $("swap").disabled = views.length < 2; $("mute").disabled = !wav;
    $("charts").hidden = !(data.gsen.length || data.gps.some(Boolean));
    drawCharts(); update();
    if (autoplay) toggle();
  } catch (e) {
    if (id !== loadId) return;
    unload();
    console.error(e); // keeps the file and line for debugging
    const key = e.message || "err.read";
    notice($("title"), () => `${tr("group." + clip.group)}: ${clip.file.name}`);
    notice($("viewError"), () => tr(key));
    placeholder(key);
  }
}

function arrange() {
  $("stage").className = views.length > 1 ? $("layout").value : "";
  views.forEach((v, n) => {
    const small = views.length > 1 && (swapped ? n === 0 : n === 1);
    v.box.classList.toggle("small", small);
    v.box.style.order = small ? 2 : 1;
  });
}

// The sound is the clock. Jumping it to catch up is heard as a gap, so while playing it is
// left alone and the silent pictures run slightly faster or slower to stay with it.
function steer(video, target, rate) {
  const off = target - video.currentTime;
  const next = Math.abs(off) < 0.06 ? rate : rate * (1 + Math.max(-0.25, Math.min(0.25, off / 2)));
  if (Math.abs(video.playbackRate - next) > 0.005) video.playbackRate = next;
}
const moveTo = (element, t, slack) => { if (Math.abs(element.currentTime - t) > slack) element.currentTime = t; };

// "jumped" is set when playback starts or the user moves, the only times the sound is repositioned.
function sync(jumped) {
  if (!master) return;
  const main = master.video, t = main.currentTime, playing = !main.paused && !main.ended, rate = +$("rate").value;
  let clock = t;
  if (data && data.sound && audio.readyState) {
    const length = audio.duration || 0;
    if (audio.playbackRate !== rate) audio.playbackRate = rate;
    if (playing && t < length - 0.05) {
      // a gap this wide is not drift: the page was in the background or the sound stalled
      if (jumped || audio.paused || Math.abs(audio.currentTime - t) > 1.5) moveTo(audio, t, 0.1);
      if (audio.paused) audio.play().catch(() => {});
      else if (!audio.seeking) clock = audio.currentTime;
    } else {
      if (!audio.paused) audio.pause();
      if (!playing) moveTo(audio, Math.min(t, length), 0.02);
    }
  }
  if (playing) steer(main, clock, rate); else main.playbackRate = rate;
  for (const v of views) {
    v.box.classList.toggle("ended", t > v.duration + 0.2);
    if (v === master) continue;
    const video = v.video, at = Math.min(clock, v.duration);
    if (playing && t < v.duration - 0.05) {
      if (video.paused) { moveTo(video, at, 0.1); video.play().catch(() => {}); }
      else if (Math.abs(video.currentTime - at) > 1) video.currentTime = at;
      else steer(video, at, rate);
    } else {
      if (!video.paused) video.pause();
      moveTo(video, at, 0.02);
    }
  }
}

function update() {
  if (!master) return;
  const t = master.video.currentTime;
  $("seek").value = t;
  $("seek").setAttribute("aria-valuetext", mmss(t));
  $("time").textContent = mmss(t); $("total").textContent = mmss(master.duration);
  const g = data.gsen[Math.min(Math.floor(t*10), data.gsen.length-1)];
  const fix = data.gps[Math.min(Math.floor(t), data.gps.length-1)];
  $("clock").textContent = g ? longTime(g.time) : "–";
  $("speed").textContent = fix ? `${fix.kmh} ${tr("unit.kmh")}` : "–";
  $("accel").textContent = g ? `${Math.hypot(g.x, g.y, g.z).toFixed(2)} g` : "–";
  drawCharts();
}

function tickLoop() { if (master && !master.video.paused) { update(); requestAnimationFrame(tickLoop); } }

function canvas(el) {
  const r = window.devicePixelRatio || 1, w = el.clientWidth, h = el.clientHeight;
  if (el.width !== Math.round(w*r)) el.width = Math.round(w*r);
  if (el.height !== Math.round(h*r)) el.height = Math.round(h*r);
  const c = el.getContext("2d"); c.setTransform(r,0,0,r,0,0); c.clearRect(0,0,w,h);
  return { c, w, h, ink: getComputedStyle(el).color };
}

function drawCharts() {
  if (!master) return;
  const t = master.video.currentTime;
  drawMini(t);
  if ($("charts").hidden) return;
  {
    const { c, w, h, ink } = canvas($("gsensor"));
    const series = [["#d1495b", g => g.x], ["#2e86ab", g => g.y - 1], ["#e09f3e", g => g.z]];
    let max = 0.25;
    for (const g of data.gsen) for (const [, f] of series) max = Math.max(max, Math.abs(f(g)));
    const x = s => s / master.duration * w, y = v => h/2 - v/max * (h/2 - 10);
    c.strokeStyle = ink; c.globalAlpha = .25; c.beginPath(); c.moveTo(0, h/2); c.lineTo(w, h/2); c.stroke(); c.globalAlpha = 1;
    for (const [color, f] of series) {
      c.strokeStyle = color; c.lineWidth = 1.5; c.beginPath();
      data.gsen.forEach((g, i) => i ? c.lineTo(x(i/10), y(f(g))) : c.moveTo(x(0), y(f(g))));
      c.stroke();
    }
    c.fillStyle = ink; c.font = "11px system-ui"; c.fillText(`±${max.toFixed(2)} g`, 6, 14);
    c.fillRect(x(t) - 1, 0, 2, h);
  }
}
