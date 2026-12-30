"use strict";
// The car on the map must move as the car did, whatever the camera did with its GPS records.
const test = require("node:test"), assert = require("node:assert/strict");
const { buildRoute, positionAt } = require("./scripts")(["src/js/map.js"], "buildRoute, positionAt");

// A car going north at a steady 36 km/h, 10 m a second. "seconds" are the times in the records, null is no fix.
const STEP = 10 / 111195, NOON = Date.UTC(2024, 0, 2, 12) / 1000;
const record = (s, more) => s === null ? null : { lat: 35 + s * STEP, lon: 139, kmh: 36, time: NOON + s, ...more };
const drive = seconds => buildRoute(seconds.map(s => record(s)));
const metres = (route, t) => (positionAt(route, t).lat - 35) / STEP * 10;
function steady(route, from, to) {
  for (let t = from; t <= to; t += .1) assert.ok(Math.abs(metres(route, t) - t * 10) < .01, `${metres(route, t).toFixed(1)} m at ${t.toFixed(1)} s`);
}

test("glides through ordinary records, to the end of the picture", () => steady(drive([0,1,2,3,4,5]), 0, 6));
test("a record written twice does not stop the car", () => steady(drive([0,1,2,2,4,5,6]), 0, 7));
test("a skipped second does not shift the rest", () => steady(drive([0,1,2,4,5,6]), 0, 7));
test("seconds without a fix are bridged", () => {
  const route = drive([0,1,2,null,null,null,6,7]);
  steady(route, 0, 8);
  assert.equal(positionAt(route, 4).fix, true);
});

test("a long loss of GPS is shown as such", () => {
  const route = drive([0,1,2,...Array(20).fill(null),23,24]);
  assert.deepEqual([1, 3, 10, 23].map(t => positionAt(route, t).fix), [true, true, false, true]);
  assert.ok(Math.abs(metres(route, 10) - 20) < .01);
});

test("a clock being set, or no clock, falls back to counting", () => {
  steady(buildRoute([0,1,2,3,4,5,6].map(s => record(s, s < 2 ? { time: 5 + s } : {}))), 0, 7);
  steady(buildRoute([0,1,2,3].map(s => record(s, { time: null }))), 0, 4);
});

test("a standing car does not turn or run on", () => {
  const wander = [0, 4, -3, 5, -4].map((m, i) => ({ lat: 35 + 5*STEP, lon: 139 + m * STEP / 10, kmh: 0, time: NOON + 6 + i }));
  const route = buildRoute([0,1,2,3,4,5].map(s => record(s)).concat(wander));
  for (let t = 6; t < 12; t += .25) assert.ok(Math.abs(positionAt(route, t).course) < .01);
  assert.equal(positionAt(route, 12).lon, wander[4].lon);
});

test("copes with one record and with none", () => {
  assert.deepEqual(buildRoute([null, null]), []);
  assert.equal(positionAt(drive([3]), 0).kmh, 36);
});

test("a tile that failed is not asked for again on every redraw", t => {
  t.mock.timers.enable({ apis: ["Date"], now: 1e12 });
  const { tile, asked } = require("./scripts")(["src/js/map.js"], "tile, asked",
    "const asked = [], $ = () => ({}), tr = key => key, drawCharts = () => {}; class Image { constructor() { asked.push(this); } }");
  const redraw = () => { for (let i = 0; i < 100; i++) tile(17, 1, 1); };
  redraw(); assert.equal(asked.length, 1);
  asked[0].onerror();
  redraw(); assert.equal(asked.length, 1);
  tile(17, 1, 2); assert.equal(asked.length, 2); // its neighbours are not held back
  t.mock.timers.tick(30000);
  redraw(); assert.equal(asked.length, 3);
  Object.assign(asked[2], { complete: true, naturalWidth: 256 }).onload();
  redraw(); assert.equal(asked.length, 3); assert.equal(tile(17, 1, 1), asked[2]);
});
