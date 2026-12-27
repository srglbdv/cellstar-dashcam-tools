"use strict";
// The recording reader, on a tiny made-up recording.
const test = require("node:test"), assert = require("node:assert/strict");
const { parseAVI, parseGPS, parseGsen, toMP4, toWAV } = require("./scripts")(["src/js/avi.js"], "parseAVI, parseGPS, parseGsen, toMP4, toWAV");

const le = (n, size) => Array.from({ length: size }, (_, i) => n / 256 ** i & 255);
const text = s => [...s].map(c => c.charCodeAt(0));
const chunk = (id, data) => [...text(id), ...le(data.length, 4), ...data, ...(data.length % 2 ? [0] : [])];
const list = (type, ...parts) => chunk("LIST", [...text(type), ...parts.flat()]);
const strh = (type, scale, rate) => chunk("strh", [...text(type), ...Array(16).fill(0), ...le(scale, 4), ...le(rate, 4), ...Array(28).fill(0)]);
const nal = (...bytes) => [0, 0, 0, 1, ...bytes];

const KEY = [...nal(0x67, 0x64, 0, 0x1f, 1), ...nal(0x68, 0xee, 2), ...nal(0x65, 1, 2, 3)], NEXT = nal(0x41, 4, 5);

function gps(lat, lon, kmh) {
  const b = new Uint8Array(32), v = new DataView(b.buffer);
  v.setFloat64(0, lat, true); v.setFloat64(8, lon, true); v.setUint16(20, kmh, true);
  b.set([24, 1, 2, 3, 4, 5], 22);
  return [...b];
}
// the force without gravity, then with it
function gsen(...axes) {
  const b = new Uint8Array(14), v = new DataView(b.buffer);
  axes.forEach((n, i) => v.setInt8(i, n));
  v.setUint16(6, 2024, true); b.set([1, 2, 3, 4, 5], 8);
  return [...b];
}
function recording({ tail = [], frames = [KEY, NEXT, []] } = {}) {
  const video = [...le(40, 4), ...le(1920, 4), ...le(1080, 4), ...Array(28).fill(0)];
  const sound = [...le(0x11, 2), ...le(1, 2), ...le(8000, 4), ...le(4055, 4), ...le(36, 2), ...le(4, 2), 0, 0];
  const body = [...text("AVI "),
    ...list("hdrl", list("strl", strh("vids", 1, 30), chunk("strf", video)), list("strl", strh("auds", 1, 8000), chunk("strf", sound))),
    ...chunk("JUNK", Array(400).fill(0)),
    ...list("movi", ...frames.map(f => chunk("00dc", f)), chunk("01wb", [100, 0, 0, 0, ...Array(32).fill(0)])), ...tail];
  return Uint8Array.from([...text("RIFF"), ...le(body.length, 4), ...body]);
}

test("reads streams, size and frames", () => {
  const { streams: [video, sound] } = parseAVI(recording());
  assert.deepEqual([video.type, video.width, video.height, video.rate / video.scale, video.chunks.length], ["vids", 1920, 1080, 30, 3]);
  assert.deepEqual([sound.tag, sound.channels, sound.sampleRate, sound.chunks.length], [0x11, 1, 8000, 1]);
});

test("reads GPS and G-sensor blocks after the video", () => {
  const { gps: route, gsen: force } = parseAVI(recording({ tail: [...chunk("idx1", []), ...chunk("gps0", gps(3530, 13945, 48)), ...chunk("gsen", gsen(9, 9, 9, 64, -32, 16))] }));
  assert.deepEqual(route, [{ lat: 35.5, lon: 139.75, kmh: 48, time: Date.UTC(2024, 0, 2, 3, 4, 5) / 1000 }]);
  assert.deepEqual(force, [{ x: -.5, y: 1, z: .25, time: "2024-01-02 03:04:05" }]);
});

test("skips missing GPS and G-sensor records", () => {
  assert.deepEqual(parseGPS(new Uint8Array(32).fill(255)), [null]);
  assert.deepEqual(parseGsen(new Uint8Array(14).fill(255)), []);
  assert.deepEqual([parseGPS(), parseGsen()], [[], []]);
});

test("ignores old data beyond an unknown block", () => {
  assert.deepEqual(parseAVI(recording({ tail: [...chunk("old!", [1, 2]), ...chunk("gps0", gps(3530, 13945, 48))] })).gps, []);
});

test("an unfinished recording keeps the frames it has", () => {
  const whole = recording(), cut = whole.slice(0, whole.length - 20); // inside the sound chunk
  assert.deepEqual(parseAVI(cut).streams.map(s => s.chunks.length), [3, 0]);
});

test("refuses other files", () => {
  assert.throws(() => parseAVI(new Uint8Array(600)), /err\.notAvi/);
  assert.throws(() => parseAVI(recording().slice(0, 100)), /err\.notAvi/);
});

test("repackages video as MP4, holding a frame for an empty chunk", () => {
  const u = recording(), { parts, duration, fps } = toMP4(u, parseAVI(u).streams[0]);
  assert.equal(fps, 30);
  assert.ok(Math.abs(duration - 3 / 30) < 1e-9);
  const out = Buffer.concat(parts.map(p => Buffer.from(p)));
  const boxes = [];
  for (let p = 0; p < out.length; p += out.readUInt32BE(p)) boxes.push(out.toString("latin1", p + 4, p + 8));
  assert.deepEqual(boxes, ["ftyp", "moov", "mdat"]);
  const first = out.readUInt32BE(out.indexOf("stco") + 12); // where the first frame starts
  assert.deepEqual([...out.subarray(first, first + 8)], [0, 0, 0, 4, 0x65, 1, 2, 3]);
  assert.equal(toMP4(u, { ...parseAVI(u).streams[0], chunks: [] }), null);
});

test("unpacks sound to WAV", () => {
  const u = recording(), { parts, duration } = toWAV(u, parseAVI(u).streams[1]);
  assert.equal(parts[1].length, 65);
  assert.ok(Math.abs(duration - 65 / 8000) < 1e-9);
  assert.ok(parts[1].every(v => v === 100));
  assert.equal(toWAV(u, undefined), null);
});

test("G-sensor records from before the picture began are left out", () => {
  const record = (second, x) => { const b = new Uint8Array(14); if (second !== null) b.set([0, x, 0, 0, x, 0, 0xEA, 7, 12, 27, 22, 46, second]); return [...b]; };
  const read = (...runs) => parseGsen(new Uint8Array(runs.flatMap(([second, n]) => Array.from({ length: n }, (_, i) => record(second, i)).flat())));
  const late = read([null, 12], [4, 23], [5, 10]);
  assert.equal(late.length, 20);
  assert.deepEqual([late[0].x * 64, late[0].time], [13, "2026-12-27 22:46:04"]);
  assert.equal(read([4, 7], [5, 11], [6, 10]).length, 28); // an ordinary start, and a later second with 11
  assert.equal(read([4, 30]).length, 30); // a clock that stands still says nothing
});
