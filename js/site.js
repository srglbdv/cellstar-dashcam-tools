"use strict";
// Shared by the app and the camera pages.
// Opened from disk, a folder address does not show its index.html by itself.
if (location.protocol === "file:")
  for (const link of document.querySelectorAll("a[data-page]")) link.href = link.getAttribute("href") + "index.html";

// Count visits on the published site only, never for local or downloaded copies.
if (location.hostname.endsWith(".github.io")) {
  const beacon = document.createElement("script");
  beacon.type = "module";
  beacon.src = "https://static.cloudflareinsights.com/beacon.min.js";
  beacon.dataset.cfBeacon = '{"token": "a2d38689579f4d07aeaeddd9f152b3a1"}';
  document.body.append(beacon);
  document.getElementById("counted").hidden = false;
}
