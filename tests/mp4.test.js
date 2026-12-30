"use strict";
// The MP4 reader, on made-up recordings, and how files are put together into recordings.
const test = require("node:test"), assert = require("node:assert/strict");
const { readMP4 } = require("./scripts")(["src/js/avi.js", "src/js/mp4.js"], "readMP4");

const be = (n, size) => Array.from({ length: size }, (_, i) => Math.floor(n / 256 ** (size - 1 - i)) & 255);
const text = s => [...s].map(c => c.charCodeAt(0));
const box = (type, ...parts) => { const body = parts.flat(); return [...be(body.length + 8, 4), ...text(type), ...body]; };
const zeros = n => Array(n).fill(0);

function place(lat, lon, kmh) {
  const b = new Uint8Array(32), v = new DataView(b.buffer);
  v.setFloat64(0, lat, true); v.setFloat64(8, lon, true); v.setUint16(20, kmh, true);
  b.set([124, 0, 2, 3, 4, 5, 0, 1], 22); // 2 January 2024
  return [...b];
}
function force(...axes) {
  const b = new Uint8Array(14), v = new DataView(b.buffer);
  axes.forEach((n, i) => v.setInt8(i, n));
  v.setUint16(6, 2024, true); b.set([1, 2, 3, 4, 5], 8);
  return [...b];
}
function both(gps, gsen) {
  const b = new Uint8Array(64), v = new DataView(b.buffer);
  v.setFloat64(8, gps[0], true); v.setFloat64(16, gps[1], true); v.setUint16(32, gps[2], true);
  b.set([24, 1, 2, 3, 4, 5], 34); b.set(gsen, 48);
  return [...b];
}
// Each track is { kind, entry, samples, perChunk }; the samples are written before the table of contents.
function file(tracks, { large = false } = {}) {
  const data = [], start = 16 + (large ? 16 : 8);
  const traks = tracks.map(({ kind, entry, samples, perChunk = 1 }) => {
    const chunks = [];
    samples.forEach((s, i) => { if (i % perChunk === 0) { data.push(...zeros(5)); chunks.push(start + data.length); } data.push(...s); });
    return box("trak", box("mdia",
      box("mdhd", zeros(12), be(1000, 4), be(samples.length * 100, 4), zeros(4)),
      box("hdlr", zeros(8), text(kind), zeros(12)),
      box("minf", box("stbl",
        box("stsd", zeros(4), be(1, 4), box(entry, zeros(24), be(1920, 2), be(1080, 2), zeros(50))),
        box("stsz", zeros(8), be(samples.length, 4), samples.flatMap(s => be(s.length, 4))),
        box("stsc", zeros(4), be(1, 4), be(1, 4), be(perChunk, 4), be(1, 4)),
        box("stco", zeros(4), be(chunks.length, 4), chunks.flatMap(c => be(c, 4)))))));
  });
  const mdat = large ? [...be(1, 4), ...text("mdat"), ...be(data.length + 16, 8), ...data] : box("mdat", data);
  return Uint8Array.from([...box("ftyp", text("isom"), zeros(4)), ...mdat, ...box("moov", box("mvhd", zeros(20)), ...traks)]);
}
const open = u => readMP4(async (from, to) => u.slice(from, to), u.length);
const VIDEO = { kind: "vide", entry: "avc1", samples: Array(30).fill([1, 2, 3]) }, SOUND = { kind: "soun", entry: "mp4a", samples: [[1]] };
const GPS = { kind: "meta", entry: "ssmd", samples: [place(3530, 13945, 48), zeros(32)] }, FORCE = { kind: "meta", entry: "ssmd", samples: Array(3).fill(force(9, 9, 9, 64, -32, 16)) };
const WHERE = { lat: 35.5, lon: 139.75, kmh: 48, time: Date.UTC(2024, 0, 2, 3, 4, 5) / 1000 }, FELT = { x: -.5, y: 1, z: .25, time: "2024-01-02 03:04:05" };

test("reads the picture, GPS and G-sensor tracks, in any order", async () => {
  for (const tracks of [[VIDEO, SOUND, GPS, FORCE], [FORCE, GPS, SOUND, VIDEO]]) for (const large of [false, true]) {
    const { video, sound, gps, gsen } = await open(file(tracks, { large }));
    assert.deepEqual(video, { duration: 3, fps: 10, width: 1920, height: 1080 });
    assert.equal(sound, true);
    assert.deepEqual(gps, [WHERE, null]);
    assert.deepEqual(gsen, [FELT, FELT, FELT]);
  }
});

test("finds samples that share a chunk", async () => {
  assert.deepEqual((await open(file([VIDEO, { ...FORCE, perChunk: 2 }]))).gsen, [FELT, FELT, FELT]);
});

test("reads the track that holds both kinds of record", async () => {
  const samples = Array.from({ length: 11 }, () => both([3530, 13945, 48], force(9, 9, 9, 64, -32, 16)));
  const { gps, gsen } = await open(file([VIDEO, { kind: "meta", entry: "gpmd", samples }]));
  assert.deepEqual([gps, gsen.length, gsen[0]], [[WHERE, WHERE], 11, FELT]);
});

test("plays without sensor tracks and refuses files without a picture", async () => {
  const { gps, gsen, sound } = await open(file([VIDEO]));
  assert.deepEqual([gps, gsen, sound], [[], [], false]);
  await assert.rejects(open(file([SOUND])), /err\.noPicture/);
  await assert.rejects(open(new Uint8Array(600)), /err\.noData/);
});

const page = `const $ = () => ({}); const tr = k => k, notice = () => {}; let model = null; const CAMERAS = [{ header: "A" }, { header: "M", views: ["rear", "front"] }, { header: "C", views: [] }], CameraSettings = { model: () => model };`;
const { pairFiles, merge, describe, sideNames, as } = require("./scripts")(["src/js/player.js"], "pairFiles, merge, describe, sideNames, as: m => { model = m; }", page);
const named = (path, head = "") => ({ name: path.split("/").pop(), webkitRelativePath: path, slice: () => new Blob([head]) });

test("puts the two files of one recording together", () => {
  const names = ["INFINITE/NNF_210101-101010-000001_1.MP4", "INFINITE/NNF_210101-101010-000001_2.MP4", "INFINITE/NNF_210101-101110-000002_2.AVI", "EVENT/NEF_210101-101010.avi"];
  assert.deepEqual(pairFiles(names.map(n => named(n))).map(p => [p.first?.webkitRelativePath, p.second?.webkitRelativePath]),
    [[names[0], names[1]], [undefined, names[2]], [names[3], undefined]]);
});

test("adds recordings to an open list without repeating them", async () => {
  const read = names => Promise.all(pairFiles(names.map(n => named(n))).map(describe));
  const names = list => list.map(c => [c.file.name, c.second && c.second.name || null]);
  const open = await read(["INFINITE/NNF_210101-101010.avi", "INFINITE/NNF_210101-101110_2.MP4"]);
  let { list, added } = merge(open, await read(["NNF_210101-101010.avi"]));
  assert.equal(list.length, 2); assert.equal(added[0], open[0]);
  ({ list, added } = merge(open, await read(["NNF_210101-101210.avi"])));
  assert.equal(list.length, 3); assert.equal(added[0], list[2]);
  assert.equal(open.length, 2);
  // the front camera's file arrives after the rear one's
  ({ list, added } = merge(open, await read(["NNF_210101-101110_1.MP4"])));
  assert.deepEqual(names(list), [["NNF_210101-101010.avi", null], ["NNF_210101-101110_1.MP4", "NNF_210101-101110_2.MP4"]]);
  assert.equal(added[0].onlySecond, false);
  // and picking either half again changes nothing
  assert.equal(merge(list, await read(["NNF_210101-101110_2.MP4"])).list.length, 2);
});

test("tells the kinds of recording apart by name and folder", async () => {
  for (const [path, group] of [["INFINITE/NNF_210101-101010.avi", "Continuous"], ["NT3_210101-101010.avi", "Continuous"], ["PM1_210101-101010.avi", "Parking"], ["PNF_210101-101010_1.MP4", "Parking"],
    ["NE3_210101-101010.avi", "Event"], ["PEF_210101-101010.MP4", "Event"], ["N_EVENT/x.avi", "Event"], ["holiday.mp4", "Continuous"]])
    assert.equal((await describe({ first: named(path) })).group, group, path);
  const { mp4, date } = await describe({ second: named("NN3_210101-101010_2.MP4", "\0\0\0\x18ftypisom") });
  assert.deepEqual([mp4, date], [true, "210101101010"]);
});

test("names the pictures only when the order is known", () => {
  const keys = (count, second) => sideNames(count, second).map(s => `${s.key.slice(4)} ${s.n}`);
  assert.deepEqual([keys(2), keys(1, true), keys(3)], [["front 1", "rear 2"], ["rear 2"], ["other 1", "other 2", "other 3"]]);
  as("M"); assert.deepEqual(keys(2), ["rear 1", "front 2"]);
  as("C"); assert.deepEqual(keys(2), ["other 1", "other 2"]);
  as("A"); assert.deepEqual(keys(2), ["front 1", "rear 2"]);
});
