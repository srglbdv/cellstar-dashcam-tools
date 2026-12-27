"use strict";
/* ---------- reading the recordings of models that write MP4 ---------- */
// The browser plays the picture and sound itself. GPS and G-sensor records are in tracks of
// their own, so only the table of contents and those records are read, not the whole file.
const b32 = (u, p) => (u[p] << 24 | u[p+1] << 16 | u[p+2] << 8 | u[p+3]) >>> 0;
const b64 = (u, p) => b32(u, p) * 2**32 + b32(u, p+4);

function childBoxes(u, start, end) {
  const out = {};
  for (let p = start; p + 8 <= end;) {
    const n = b32(u, p), type = cc(u, p+4);
    if (n < 8 || p + n > end) break;
    (out[type] = out[type] || []).push([p + 8, p + n]);
    p += n;
  }
  return out;
}
const inside = (u, box, ...path) => path.reduce((b, type) => b && (childBoxes(u, ...b)[type] || [])[0], box);

// Where each sample of a track starts in the file.
function sampleOffsets(u, stbl) {
  const stsz = inside(u, stbl, "stsz"), stsc = inside(u, stbl, "stsc"), stco = inside(u, stbl, "stco"), co64 = inside(u, stbl, "co64"), at = stco || co64;
  if (!stsz || !stsc || !at) return [];
  const same = b32(u, stsz[0]+4), count = b32(u, stsz[0]+8), chunks = b32(u, at[0]+4), runs = b32(u, stsc[0]+4), out = [];
  for (let chunk = 0, run = 0; chunk < chunks && out.length < count; chunk++) {
    while (run + 1 < runs && b32(u, stsc[0] + 8 + 12*(run+1)) <= chunk + 1) run++;
    let p = stco ? b32(u, stco[0] + 8 + 4*chunk) : b64(u, co64[0] + 8 + 8*chunk);
    for (let k = b32(u, stsc[0] + 12 + 12*run); k > 0 && out.length < count; k--) {
      out.push(p);
      p += same || b32(u, stsz[0] + 12 + 4*(out.length-1));
    }
  }
  return out;
}

const isDay = (month, day) => month >= 1 && month <= 12 && day >= 1 && day <= 31;
const isForce = r => { const year = u16(r, 6); return year >= 2000 && year <= 2100 && isDay(r[8], r[9]); };
// the same record as in an AVI, except that the date counts years from 1900 and months from 0
const isPlace = r => r[22] >= 100 && r[22] < 200 && isDay(r[23] + 1, r[24]) && r[25] < 24;
function join(records, size) {
  const out = new Uint8Array(records.length * size);
  records.forEach((r, i) => out.set(r.subarray(0, size), i * size));
  return out;
}

// "read" returns the bytes between two positions of the file.
async function readMP4(read, size) {
  let moov = null;
  for (let p = 0; p + 8 <= size && !moov;) {
    const head = await read(p, Math.min(p + 16, size)), type = cc(head, 4);
    const n = b32(head, 0) === 1 ? b64(head, 8) : b32(head, 0) || size - p;
    if (n < 8) break;
    if (type === "moov") moov = await read(p + 8, Math.min(p + n, size));
    p += n;
  }
  if (!moov) throw new Error("err.noData");

  let video = null, sound = false, gps = [], gsen = [];
  for (const trak of childBoxes(moov, 0, moov.length).trak || []) {
    const mdia = inside(moov, trak, "mdia"), hdlr = inside(moov, mdia, "hdlr"), mdhd = inside(moov, mdia, "mdhd"), stbl = inside(moov, mdia, "minf", "stbl");
    if (!hdlr || !mdhd || !stbl) continue;
    const kind = cc(moov, hdlr[0] + 8), offsets = sampleOffsets(moov, stbl);
    if (!offsets.length) continue;
    if (kind === "soun") { sound = true; continue; }
    if (kind === "vide") {
      const long = moov[mdhd[0]] === 1, scale = b32(moov, mdhd[0] + (long ? 20 : 12));
      const duration = (long ? b64(moov, mdhd[0] + 24) : b32(moov, mdhd[0] + 16)) / scale, stsd = inside(moov, stbl, "stsd");
      video = video || { duration, fps: offsets.length / duration, width: moov[stsd[0]+40] << 8 | moov[stsd[0]+41], height: moov[stsd[0]+42] << 8 | moov[stsd[0]+43] };
      continue;
    }
    // Models differ in the order and names of these tracks, so the records say what they are.
    const stsd = inside(moov, stbl, "stsd"), both = stsd && cc(moov, stsd[0] + 12) === "gpmd", length = both ? 64 : 32;
    const records = await Promise.all(offsets.map(async p => { const r = new Uint8Array(length); r.set(await read(p, Math.min(p + length, size))); return r; }));
    if (both) {
      gsen = parseGsen(join(records.map(r => r.subarray(48)), 14));
      // ten records a second repeat one position
      gps = records.filter((r, i) => i % 10 === 0).map(r => position(new DataView(r.buffer), 8, 32, [2000 + r[34], ...r.subarray(35, 40)]));
    } else if (records.filter(isForce).length * 2 > records.length) gsen = parseGsen(join(records, 14));
    else if (records.some(isPlace)) {
      const all = join(records, 32);
      gps = parseGPS(all, p => [1900 + all[p+22], all[p+23] + 1, ...all.subarray(p+24, p+28)]);
    }
  }
  if (!video) throw new Error("err.noPicture");
  return { video, sound, gps, gsen };
}
