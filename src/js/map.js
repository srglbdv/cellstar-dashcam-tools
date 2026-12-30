"use strict";
/* ---------- route and street map ---------- */
const TILES = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const tiles = new Map();
// The map is drawn many times a second, so a tile that failed waits before it is asked for again.
const RETRY = 30000, failed = new Map(); // milliseconds; address and time of the failure
let mapOn = false, mapFailed = false;

function tile(z, x, y) {
  const url = TILES.replace("{z}", z).replace("{x}", x).replace("{y}", y);
  let img = tiles.get(url);
  if (!img) {
    if (Date.now() - failed.get(url) < RETRY) return null;
    img = new Image();
    img.referrerPolicy = "strict-origin-when-cross-origin";
    img.onload = () => { failed.delete(url); mapFailed = false; trackNote(); drawCharts(); };
    img.onerror = () => { mapFailed = true; tiles.delete(url); failed.set(url, Date.now()); trackNote(); };
    tiles.set(url, img);
    img.src = url;
  }
  return img.complete && img.naturalWidth ? img : null;
}

function trackNote() {
  $("trackNote").textContent = tr(mapOn && mapFailed ? "map.failed" : mapOn ? "map.on" : "map.off");
  $("credit").hidden = !mapOn;
}

// Web Mercator, with the whole world as 0..1.
const project = p => [(p.lon + 180) / 360, .5 - Math.asinh(Math.tan(p.lat * Math.PI/180)) / (2 * Math.PI)];
const ZOOM = 17, WORLD = 256 * 2 ** ZOOM;

// The camera writes about one GPS record a second, but it skips some and writes others twice. So a record
// is placed by the time inside it, not by counting: counting made the car stop, then jump to catch up.
const LONGEST_GLIDE = 10; // seconds without a fix that are bridged by a straight line
function buildRoute(gps) {
  // How far the records' clock is ahead of their count. Most records agree; the first such value wins a tie.
  const votes = new Map();
  gps.forEach((p, i) => { if (p && p.time !== null) votes.set(p.time - i, (votes.get(p.time - i) || 0) + 1); });
  const start = [...votes].reduce((best, vote) => vote[1] > best[1] ? vote : best, [0, 0])[0];
  const route = [];
  gps.forEach((p, i) => {
    if (!p) return;
    // a clock that is far off was being set at that moment
    const own = p.time === null ? i : p.time - start, t = Math.abs(own - i) > 3 ? i : own, last = route[route.length-1];
    if (!last || t > last.t) route.push({ t, lat: p.lat, lon: p.lon, kmh: p.kmh, course: null });
  });
  // The picture runs up to a second past the last record: carry on at the same speed.
  const [a, b] = route.slice(-2);
  if (b && b.t - a.t <= 2 && b.kmh >= 3) {
    const k = 1 / (b.t - a.t);
    route.push({ ...b, t: b.t + 1, lat: b.lat + (b.lat - a.lat)*k, lon: b.lon + (b.lon - a.lon)*k });
  }
  // Direction of travel. A standing car keeps its last direction: its position only wanders.
  let last = null;
  route.forEach((p, i) => {
    const q = route[i+1];
    if (q && Math.max(p.kmh, q.kmh) >= 3) {
      const [ax, ay] = project(p), [bx, by] = project(q), dx = bx - ax, dy = by - ay;
      if (Math.hypot(dx, dy) * 40075016.686 * Math.cos(p.lat * Math.PI/180) > 2.5) last = Math.atan2(dx, -dy);
    }
    p.course = last;
  });
  const first = (route.find(p => p.course !== null) || { course: 0 }).course;
  for (const p of route) if (p.course === null) p.course = first;
  return route;
}

// Where the car is at a moment of the video, gliding between records. "fix" is false while the camera had no GPS.
function positionAt(route, t) {
  let i = route.length - 1;
  while (i > 0 && route[i].t > t) i--;
  const p = route[i], q = route[i+1], gap = q ? q.t - p.t : Infinity, glide = gap <= LONGEST_GLIDE;
  const f = glide ? Math.max(0, Math.min(1, (t - p.t) / gap)) : 0, next = glide ? q : p;
  const turn = Math.atan2(Math.sin(next.course - p.course), Math.cos(next.course - p.course));
  return { lat: p.lat + (next.lat - p.lat)*f, lon: p.lon + (next.lon - p.lon)*f, course: p.course + turn*f, kmh: p.kmh,
    fix: t > p.t - 1.5 && (glide || t < p.t + 1.5) };
}

function drawMini(t) {
  const shape = $("shape").value;
  const show = shape !== "off" && data.route.length > 0;
  $("mini").hidden = !show;
  if (!show && $("mapDialog").open) $("mapDialog").close();
  if (!show) return;
  $("mini").classList.toggle("rect", shape === "rect");
  const { c, w, h } = canvas($("track"));
  const now = positionAt(data.route, t), [nx, ny] = project(now), cx = nx*WORLD, cy = ny*WORLD;
  const up = $("headingUp").checked, angle = up ? -now.course : 0;
  const reach = Math.hypot(w, h) / 2;
  c.save();
  c.translate(w/2, h/2);
  c.rotate(angle);
  if (mapOn) {
    const n = 2 ** ZOOM;
    for (let tx = Math.floor((cx - reach)/256); tx*256 < cx + reach; tx++)
      for (let ty = Math.floor((cy - reach)/256); ty*256 < cy + reach; ty++) {
        const img = ty >= 0 && ty < n && tile(ZOOM, (tx % n + n) % n, ty);
        if (img) c.drawImage(img, tx*256 - cx, ty*256 - cy, 257, 257);
      }
  }
  const at = p => { const [x, y] = project(p); return [x*WORLD - cx, y*WORLD - cy]; };
  const line = () => {
    c.beginPath(); let before = null;
    for (const p of data.route) { if (before && p.t - before.t <= LONGEST_GLIDE) c.lineTo(...at(p)); else c.moveTo(...at(p)); before = p; }
    c.stroke();
  };
  c.lineJoin = c.lineCap = "round";
  const thin = Math.max(.55, Math.min(1, w / 100));
  c.strokeStyle = mapOn ? "#fff" : "#ffffff55"; c.lineWidth = 9*thin; line();
  c.strokeStyle = mapOn ? "#1565c0" : "#4FD1A5"; c.lineWidth = 5*thin; line();
  c.restore();

  // the car, pale while its place is not known
  c.save();
  if (!now.fix) c.globalAlpha = .45;
  c.translate(w/2, h/2);
  c.rotate(up ? 0 : now.course);
  const size = Math.max(.55, Math.min(1, w / 190)); c.scale(size, size);
  c.beginPath(); c.moveTo(0, -12); c.lineTo(9, 10); c.lineTo(0, 5); c.lineTo(-9, 10); c.closePath();
  c.fillStyle = "#d1495b"; c.strokeStyle = "#fff"; c.lineWidth = 2; c.stroke(); c.fill();
  c.restore();

  // north marker on the rim
  const rim = Math.min(w, h)/2 - 10;
  c.font = "bold 9px system-ui"; c.textAlign = "center"; c.textBaseline = "middle";
  const px = w/2 + Math.sin(angle)*rim, py = h/2 - Math.cos(angle)*rim;
  c.fillStyle = "#000b"; c.beginPath(); c.arc(px, py, 6.5, 0, 7); c.fill();
  c.fillStyle = "#fff"; c.fillText(tr("map.north"), px, py + .5);

  c.textAlign = "start"; c.textBaseline = "alphabetic";
}
