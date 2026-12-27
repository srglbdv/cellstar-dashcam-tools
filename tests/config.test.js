"use strict";
// The settings file. Needs a build first: python3 tools/build.py
const test = require("node:test"), assert = require("node:assert/strict");
const { Config, CAMERAS } = require("./scripts")(["dist/js/cameras.js", "src/js/config.js"], "Config, CAMERAS", "const CAMERAS = [];");

// A made-up file: every byte the app does not know holds something it could notice losing.
function fileOf(camera) {
  const bytes = Uint8Array.from({ length: 64 }, (_, i) => i < 16 ? 0 : 200 + i % 50);
  [...camera.header].forEach((c, i) => bytes[i] = c.charCodeAt(0));
  return Config.withFactory(bytes, camera);
}
const differing = (a, b) => [...a.keys()].filter(i => a[i] !== b[i]);

test("every camera is recognised by its name", () => {
  assert.ok(CAMERAS.length > 1);
  for (const camera of CAMERAS) assert.equal(Config.cameraFor(fileOf(camera)), camera);
});

test("other files are refused", () => {
  const bytes = fileOf(CAMERAS[0]);
  assert.equal(Config.cameraFor(bytes.slice(0, 63)), undefined);
  assert.equal(Config.cameraFor(new Uint8Array(64)), undefined);
  bytes[CAMERAS[0].header.length] = 65; // a longer name that only starts the same
  assert.equal(Config.cameraFor(bytes), undefined);
});

for (const camera of CAMERAS) test(`${camera.header}: a choice changes its own byte only`, () => {
  const before = fileOf(camera), kept = before.slice();
  for (const { off, key } of Config.settings(camera)) for (let value = 0; value < 11; value++) {
    const after = Config.with(before, off, value);
    assert.equal(after.length, 64);
    assert.equal(after[off], value, key);
    assert.deepEqual(differing(before, after), before[off] === value ? [] : [off], key);
  }
  assert.deepEqual(before, kept);
});

for (const camera of CAMERAS) test(`${camera.header}: factory values leave the rest alone`, () => {
  const before = new Uint8Array(64).fill(77), after = Config.withFactory(before, camera);
  const editable = Config.settings(camera).filter(s => !s.readOnly && s.factory !== null);
  assert.deepEqual(differing(before, after), editable.map(s => s.off).sort((a, b) => a - b));
  for (const s of editable) assert.equal(after[s.off], s.factory, s.key);
});
