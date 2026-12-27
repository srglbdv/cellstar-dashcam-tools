"use strict";
/* ---------- reading the camera's AVI ---------- */
const cc = (u, p) => String.fromCharCode(u[p], u[p+1], u[p+2], u[p+3]);
const u16 = (u, p) => u[p] | u[p+1] << 8;
const u32 = (u, p) => (u[p] | u[p+1] << 8 | u[p+2] << 16 | u[p+3] << 24) >>> 0;

function parseAVI(u) {
  if (u.length < 512 || cc(u,0) !== "RIFF" || cc(u,8) !== "AVI ") throw new Error("err.notAvi");
  const streams = [];
  let moviStart = 0, moviSize = 0;
  (function walk(p, end) {
    while (p + 8 <= end) {
      const id = cc(u,p), n = u32(u,p+4);
      if (id === "LIST") {
        const type = cc(u,p+8);
        if (type === "movi") { moviStart = p + 12; moviSize = n; return true; }
        if (walk(p+12, Math.min(p+8+n, end))) return true;
      } else if (id === "strh") {
        const s = p + 8;
        streams.push({ type: cc(u,s), scale: u32(u,s+20), rate: u32(u,s+24), chunks: [] });
      } else if (id === "strf" && streams.length) {
        const s = streams[streams.length-1], f = p + 8;
        if (s.type === "vids") { s.width = u32(u,f+4); s.height = u32(u,f+8); }
        if (s.type === "auds") { s.tag = u16(u,f); s.channels = u16(u,f+2); s.sampleRate = u32(u,f+4); s.blockAlign = u16(u,f+12); }
      }
      p += 8 + n + (n & 1);
    }
  })(12, u.length);
  if (!moviStart) throw new Error("err.noData");

  // Walk the data itself rather than the index: unfinished clips have no usable index.
  let p = moviStart;
  while (p + 8 <= u.length) {
    const id = cc(u,p), n = u32(u,p+4);
    if (!/^0\d(dc|wb)$|^JUNK$/.test(id) || p + 8 + n > u.length) break;
    if (id !== "JUNK") { const s = streams[+id[1]]; if (s) s.chunks.push([p+8, n]); }
    p += 8 + n + (n & 1);
  }

  // Index, then GPS and G-sensor blocks. Only follow chunks in sequence: the unused
  // rest of the file can still hold data left over from older recordings.
  const extra = {};
  if (moviSize > 4) {
    let q = moviStart - 4 + moviSize;
    for (let i = 0; i < 8 && q + 8 <= u.length; i++) {
      const id = cc(u,q), n = u32(u,q+4);
      if (!["idx1","IDIT","gpsa","gps0","gsea","gsen"].includes(id) || q + 8 + n > u.length) break;
      extra[id] = u.subarray(q+8, q+8+n);
      q += 8 + n + (n & 1);
    }
  }
  return { streams, gps: parseGPS(extra.gps0), gsen: parseGsen(extra.gsen) };
}

// 32 bytes a second: latitude and longitude as ddmm.mmmm doubles, speed in km/h at 20,
// then year-2000, month, day, hour, minute, second in UTC at 22. All 0xFF means no record.
// "time" is in seconds, or null when the record has no proper date.
function parseGPS(b, dateOf = p => [2000 + b[p+22], b[p+23], ...b.subarray(p+24, p+28)]) {
  if (!b) return [];
  const out = [], v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  for (let p = 0; p + 32 <= b.length; p += 32) out.push(position(v, p, p + 20, dateOf(p)));
  return out;
}
function position(v, p, speed, [year, month, day, hour, minute, second]) {
  const deg = x => Math.sign(x) * (Math.floor(Math.abs(x)/100) + (Math.abs(x) % 100)/60);
  const lat = v.getFloat64(p, true), lon = v.getFloat64(p+8, true);
  const ok = Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 9000 && Math.abs(lon) <= 18000 && (lat || lon);
  const dated = year < 2100 && month >= 1 && month <= 12 && day >= 1 && day <= 31 && hour < 24 && minute < 60 && second < 61;
  return ok ? { lat: deg(lat), lon: deg(lon), kmh: v.getUint16(speed, true), time: dated ? Date.UTC(year, month - 1, day, hour, minute, second) / 1000 : null } : null;
}

// 14 bytes, ten a second, then date and time in Japan time from byte 6. The force is one signed
// byte an axis (64 = 1 g): 0-2 without gravity, 3-5 the same axes with it. The second set is used.
function parseGsen(b) {
  if (!b) return [];
  const out = [], v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const two = n => String(n).padStart(2,"0");
  for (let p = 0; p + 14 <= b.length; p += 14) {
    const year = v.getUint16(p+6, true);
    if (year === 0xFFFF || (!year && !out.length)) continue;
    out.push({ x: v.getInt8(p+4)/64, y: v.getInt8(p+3)/64, z: v.getInt8(p+5)/64,
      time: `${v.getUint16(p+6,true)}-${two(b[p+8])}-${two(b[p+9])} ${two(b[p+10])}:${two(b[p+11])}:${two(b[p+12])}` });
  }
  // After a change of mode the camera first writes what had piled up before the picture began: blank
  // records, skipped above, and more than a second's worth under the first time. Only ten of those belong.
  const same = out.findIndex(r => r.time !== out[0].time);
  return same > 10 ? out.slice(same - 10) : out;
}

/* ---------- repackaging H.264 as MP4, without re-encoding ---------- */
function nals(u, start, len) {
  const out = [], end = start + len;
  let from = -1;
  for (let i = start + 2; i < end; i++) {
    if (u[i] > 1) { i += 2; continue; }
    if (u[i] === 1 && u[i-1] === 0 && u[i-2] === 0) {
      if (from >= 0) { let e = i - 2; while (e > from && u[e-1] === 0) e--; out.push(u.subarray(from, e)); }
      from = i + 1;
    }
  }
  if (from >= 0 && from < end) out.push(u.subarray(from, end));
  return out;
}

const be32 = n => [n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255];
const be16 = n => [n >>> 8 & 255, n & 255];
const str = s => [...s].map(c => c.charCodeAt(0));
function box(type, ...parts) {
  const size = 8 + parts.reduce((a,p) => a + p.length, 0);
  const out = new Uint8Array(size);
  out.set(be32(size)); out.set(str(type), 4);
  let o = 8; for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
const full = (type, ...parts) => box(type, [0,0,0,0], ...parts);
function table(values) {
  const a = new Uint8Array(values.length * 4), v = new DataView(a.buffer);
  values.forEach((x,i) => v.setUint32(i*4, x));
  return a;
}

function toMP4(u, stream) {
  const fps = stream.rate / stream.scale || 29;
  const scale = Math.round(fps * 1000), tick = 1000;
  let sps, pps;
  const data = [], sizes = [], durations = [], keys = [];
  for (const [p, n] of stream.chunks) {
    const units = [];
    let key = false;
    for (const nal of nals(u, p, n)) {
      const t = nal[0] & 31;
      if (t === 7) sps = sps || nal;
      else if (t === 8) pps = pps || nal;
      else if (t === 1 || t === 5) { units.push(nal); key = key || t === 5; }
    }
    // An empty chunk holds the previous picture for one more frame.
    if (!units.length || (!sizes.length && !key)) { if (durations.length) durations[durations.length-1] += tick; continue; }
    let size = 0;
    for (const nal of units) { data.push(new Uint8Array(be32(nal.length)), nal); size += 4 + nal.length; }
    sizes.push(size); durations.push(tick); if (key) keys.push(sizes.length);
  }
  if (!sizes.length || !sps || !pps) return null;

  const total = sizes.reduce((a,b) => a+b, 0), duration = durations.reduce((a,b) => a+b, 0);
  const runs = [];
  for (const d of durations) { if (runs.length && runs[runs.length-1] === d) runs[runs.length-2]++; else runs.push(1, d); }
  const matrix = [...be32(65536),...be32(0),...be32(0),...be32(0),...be32(65536),...be32(0),...be32(0),...be32(0),...be32(0x40000000)];
  const { width: w, height: h } = stream;

  const avcC = box("avcC", [1, sps[1], sps[2], sps[3], 0xFF, 0xE1], be16(sps.length), sps, [1], be16(pps.length), pps);
  const avc1 = box("avc1", [0,0,0,0,0,0,0,1], new Uint8Array(16), be16(w), be16(h),
    be32(0x00480000), be32(0x00480000), be32(0), be16(1), new Uint8Array(32), be16(24), be16(0xFFFF), avcC);
  const ftyp = box("ftyp", str("isom"), be32(512), str("isomiso2avc1mp41"));
  const moov = offset => box("moov",
    full("mvhd", be32(0), be32(0), be32(scale), be32(duration), be32(65536), be16(256), new Uint8Array(10), matrix, new Uint8Array(24), be32(2)),
    box("trak",
      box("tkhd", [0,0,0,3], be32(0), be32(0), be32(1), be32(0), be32(duration), new Uint8Array(16), matrix, be32(w*65536), be32(h*65536)),
      box("mdia",
        full("mdhd", be32(0), be32(0), be32(scale), be32(duration), [0x55,0xC4,0,0]),
        full("hdlr", be32(0), str("vide"), new Uint8Array(12), [0]),
        box("minf",
          box("vmhd", [0,0,0,1,0,0,0,0,0,0,0,0]),
          box("dinf", full("dref", be32(1), box("url ", [0,0,0,1]))),
          box("stbl",
            full("stsd", be32(1), avc1),
            full("stts", be32(runs.length/2), table(runs)),
            full("stss", be32(keys.length), table(keys)),
            full("stsc", be32(1), table([1, sizes.length, 1])),
            full("stsz", be32(0), be32(sizes.length), table(sizes)),
            full("stco", be32(1), be32(offset)))))));
  const head = moov(ftyp.length + moov(0).length + 8);
  return { parts: [ftyp, head, new Uint8Array([...be32(total + 8), ...str("mdat")]), ...data], duration: duration/scale, fps };
}

/* ---------- sound: IMA ADPCM to WAV ---------- */
const STEP = [7,8,9,10,11,12,13,14,16,17,19,21,23,25,28,31,34,37,41,45,50,55,60,66,73,80,88,97,107,118,130,143,157,173,190,209,230,253,279,307,337,371,408,449,494,544,598,658,724,796,876,963,1060,1166,1282,1411,1552,1707,1878,2066,2272,2499,2749,3024,3327,3660,4026,4428,4871,5358,5894,6484,7132,7845,8630,9493,10442,11487,12635,13899,15289,16818,18500,20350,22385,24623,27086,29794,32767];
const INDEX = [-1,-1,-1,-1,2,4,6,8];

function toWAV(u, s) {
  if (!s || s.tag !== 0x11 || !s.chunks.length) return null;
  const ch = s.channels, per = (s.blockAlign - 4*ch) * 2 / ch + 1;
  const blocks = [];
  for (const [p, n] of s.chunks) for (let o = 0; o + s.blockAlign <= n; o += s.blockAlign) blocks.push(p + o);
  const pcm = new Int16Array(blocks.length * per * ch);
  blocks.forEach((b, bi) => {
    for (let c = 0; c < ch; c++) {
      let pred = u16(u, b+4*c) << 16 >> 16, index = Math.min(u[b+4*c+2], 88), out = bi*per*ch + c;
      pcm[out] = pred;
      for (let group = b + 4*ch + 4*c; group < b + s.blockAlign; group += 4*ch) {
        for (let i = 0; i < 8; i++) {
          const nib = u[group + (i >> 1)] >> (i & 1 ? 4 : 0) & 15, step = STEP[index];
          let diff = step >> 3;
          if (nib & 4) diff += step;
          if (nib & 2) diff += step >> 1;
          if (nib & 1) diff += step >> 2;
          pred = Math.max(-32768, Math.min(32767, pred + (nib & 8 ? -diff : diff)));
          index = Math.max(0, Math.min(88, index + INDEX[nib & 7]));
          out += ch;
          pcm[out] = pred;
        }
      }
    }
  });
  const head = new Uint8Array(44), v = new DataView(head.buffer), bytes = pcm.length * 2;
  head.set(str("RIFF")); v.setUint32(4, 36 + bytes, true); head.set(str("WAVEfmt "), 8);
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true);
  v.setUint32(24, s.sampleRate, true); v.setUint32(28, s.sampleRate*ch*2, true);
  v.setUint16(32, ch*2, true); v.setUint16(34, 16, true); head.set(str("data"), 36); v.setUint32(40, bytes, true);
  return { parts: [head, pcm], duration: pcm.length / ch / s.sampleRate };
}
