"use strict";
// Shared by the app and the camera pages.
// Count visits on the published site only, never for a local preview.
if (location.hostname.endsWith(".github.io")) {
  const beacon = document.createElement("script");
  beacon.type = "module";
  beacon.src = "https://static.cloudflareinsights.com/beacon.min.js";
  beacon.dataset.cfBeacon = '{"token": "a2d38689579f4d07aeaeddd9f152b3a1"}';
  document.body.append(beacon);
  document.getElementById("counted").hidden = false;
}
