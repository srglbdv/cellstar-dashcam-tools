"use strict";
/* ---------- route and street map ---------- */
const TILES = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const tiles = new Map();
let mapOn = false, mapFailed = false;
const fromFile = location.protocol === "file:";

function tile(z, x, y) {
  const url = TILES.replace("{z}", z).replace("{x}", x).replace("{y}", y);
  let img = tiles.get(url);
  if (!img) {
    img = new Image();
    img.referrerPolicy = "strict-origin-when-cross-origin";
    img.onload = () => { mapFailed = false; trackNote(); drawCharts(); };
    img.onerror = () => { mapFailed = true; tiles.delete(url); trackNote(); };
    tiles.set(url, img);
    img.src = url;
  }
  return img.complete && img.naturalWidth ? img : null;
}

function trackNote() {
  $("trackNote").textContent = tr(fromFile ? "map.fromFile" : mapOn && mapFailed ? "map.failed" : mapOn ? "map.on" : "map.off");
  $("credit").hidden = !mapOn;
}

// Web Mercator, with the whole world as 0..1.
const project = p => [(p.lon + 180) / 360, .5 - Math.asinh(Math.tan(p.lat * Math.PI/180)) / (2 * Math.PI)];
const ZOOM = 17, WORLD = 256 * 2 ** ZOOM;

// Direction of travel for every second. A standing car keeps its last direction.
let courses = [], coursesFor = null;
function courseList(gps) {
  if (coursesFor === gps) return courses;
  const raw = gps.map((p, i) => {
    const q = gps[i+1];
    if (!p || !q) return null;
    const [ax, ay] = project(p), [bx, by] = project(q), dx = bx - ax, dy = by - ay;
    const metres = Math.hypot(dx, dy) * 40075016.686 * Math.cos(p.lat * Math.PI/180);
    return metres > 2.5 ? Math.atan2(dx, -dy) : null;
  });
  let last = raw.find(a => a !== null) || 0;
  courses = raw.map(a => a === null ? last : (last = a));
  coursesFor = gps;
  return courses;
}

// Position between two GPS records, so the map glides instead of jumping once a second.
function positionAt(t) {
  const gps = data.gps;
  let i = Math.min(Math.floor(t), gps.length - 1);
  while (i > 0 && !gps[i]) i--;
  const p = gps[i] || gps.find(Boolean), q = gps[i+1] || p, f = Math.max(0, Math.min(1, t - i));
  const list = courseList(gps), a = list[i] || 0, b = list[i+1] === undefined ? a : list[i+1];
  const turn = Math.atan2(Math.sin(b - a), Math.cos(b - a));
  return { lat: p.lat + (q.lat - p.lat)*f, lon: p.lon + (q.lon - p.lon)*f, course: a + turn*f, kmh: p.kmh };
}

function drawMini(t) {
  const shape = $("shape").value;
  const show = shape !== "off" && data.gps.some(Boolean);
  $("mini").hidden = !show;
  if (!show && $("mapDialog").open) $("mapDialog").close();
  if (!show) return;
  $("mini").classList.toggle("rect", shape === "rect");
  const { c, w, h } = canvas($("track"));
  const now = positionAt(t), [nx, ny] = project(now), cx = nx*WORLD, cy = ny*WORLD;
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
    c.beginPath(); let pen = false;
    for (const p of data.gps) { if (!p) { pen = false; continue; } pen ? c.lineTo(...at(p)) : c.moveTo(...at(p)); pen = true; }
    c.stroke();
  };
  c.lineJoin = c.lineCap = "round";
  const thin = Math.max(.55, Math.min(1, w / 100));
  c.strokeStyle = mapOn ? "#fff" : "#ffffff55"; c.lineWidth = 9*thin; line();
  c.strokeStyle = mapOn ? "#1565c0" : "#4FD1A5"; c.lineWidth = 5*thin; line();
  c.restore();

  // the car
  c.save();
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
