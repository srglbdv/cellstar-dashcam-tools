"use strict";
// Loads the site's own scripts, which share one global scope, without a page.
const fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const ROOT = path.join(__dirname, "..");
module.exports = (names, wanted, before = "") => vm.runInThisContext(
  `(() => {${before}\n${names.map(n => fs.readFileSync(path.join(ROOT, n), "utf8")).join("\n")}\nreturn {${wanted}};})()`);
