"use strict";
// The camera settings editor. Only what app.js needs leaves this function.
const CameraSettings = (() => {
// The camera is recognised by the name at the start of the file, and its profile says the rest.
let camera = null, original = null, edited = null, saved = null, beforeReset = null;

const rows = () => Config.settings(camera);
const nameOf = setting => tr(`set.${setting.key}.name`);
const optionsOf = setting => tr(`opt.${setting.options}`);
const valueLabel = (setting, value) => optionsOf(setting)[value] ?? tr("cfg.unknown", { value });

function el(tag, props, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}
const ja = text => el("span", {lang: "ja", textContent: text});
const same = (a, b) => a.every((v, i) => v === b[i]);
const say = message => notice($("status"), message);

// Returns a message to show, or null when the file can be edited.
function validate(bytes) {
  if (bytes.length !== Config.SIZE) return () => tr("cfg.badSize");
  return Config.cameraFor(bytes) ? null
    : () => tr("cfg.badModel", {
        found: Config.header(bytes).replace(/[^\x20-\x7e]/g, "") || "?",
      });
}

function set(off, value) {
  edited = Config.with(edited, off, value);
  beforeReset = null;
  update();
  say(summary);
}

function control(setting) {
  const off = setting.off, options = optionsOf(setting), name = nameOf(setting);
  if (setting.options === "onoff") {
    const set_ = el("fieldset", {id: "s" + off}, el("legend", {className: "visually-hidden", textContent: name}));
    ["オン", "オフ"].forEach((japanese, value) => {
      const radio = el("input", {type: "radio", name: "o" + off, value, onchange: () => set(off, value)});
      set_.append(el("label", {}, radio, options[value], el("small", {lang: "ja", textContent: japanese})));
    });
    return set_;
  }
  const select = el("select", {id: "s" + off, name: "o" + off, autocomplete: "off", disabled: !!setting.readOnly});
  select.setAttribute("aria-label", name);
  options.forEach((text, value) => {
    select.append(el("option", {value, textContent: text}));
  });
  // Keep a value we don't recognise (e.g. a custom G-sensor setting) selectable.
  if (original[off] >= options.length)
    select.append(el("option", {value: original[off], textContent: valueLabel(setting, original[off])}));
  select.onchange = () => set(off, Number(select.value));
  return select;
}

function render() {
  const root = $("groupList"), index = document.querySelector("#groups ul");
  root.replaceChildren(); index.replaceChildren();
  camera.groups.forEach((group, i) => {
    const id = "g" + i, title = tr(`section.${group.key}`);
    index.append(el("li", {}, el("a", {href: "#" + id}, title.replace(/ \(.*/, ""), el("b", {id: "n" + i}))));
    const section = el("section", {id}, el("div", {className: "sign"}, ja(group.ja), el("h2", {textContent: title})));
    if (group.note) section.append(el("p", {textContent: tr(`section.${group.key}.note`)}));
    for (const entry of group.settings) {
      const setting = { ...entry, off: Number(entry.offset) }, off = setting.off;
      const reset = el("button", {type: "button", className: "link", id: "d" + off, textContent: tr("cfg.factoryOne")});
      reset.setAttribute("aria-label", tr("cfg.factoryFor", { name: nameOf(setting) }));
      reset.onclick = () => { set(off, setting.factory); $("s" + off).closest(".row").querySelector("select,input:checked").focus(); };
      section.append(el("div", {className: "row", id: "r" + off},
        el("h3", {className: "name"}, nameOf(setting), ja(setting.ja)),
        el("p", {className: "help", textContent: tr(`set.${setting.key}.help`)}),
        el("div", {className: "meta"}, el("small", {textContent: setting.factory === null ? tr("cfg.factoryUnknown") : tr("cfg.factory", { value: optionsOf(setting)[setting.factory] })}),
          el("small", {id: "w" + off}), ...(setting.readOnly || setting.factory === null ? [] : [reset])),
        el("div", {className: "control"}, control(setting),
          ...(setting.jaOptions ? [el("small", {id: "j" + off, className: "shown", lang: "ja"})] : []))));
    }
    root.append(section);
  });
  update();
}

// The preview thinks in the CSD-790FHG's values; a profile whose lists differ maps its own onto them.
function preview() {
  const view = camera.preview;
  $("unit").hidden = $("caption").hidden = $("screenBar").hidden = !view;
  if (!view) return;
  const at = name => edited[Number(view[name])];
  const screen = view.screenStates ? view.screenStates[at("screen")] : at("screen");
  const rear = !view.rear ? 2 : view.rearStates ? view.rearStates[at("rear")] : at("rear"), live = screen === 0;
  $("rear").querySelector("text").textContent = tr(view.second === "cabin" ? "cam.cabin" : "cam.rear");
  $("front").style.display = live && rear !== 3 ? "" : "none";
  $("rear").style.display = live && rear !== 2 ? "" : "none";
  $("front").setAttribute("class", rear === 1 ? "inset" : "");
  $("rear").setAttribute("class", rear === 1 || rear === 3 ? "" : "inset");
  const words = [null, ["12:34", tr("screen.clock")], ["48", tr("unit.kmh")], ["", tr("screen.notShown")], ["", tr("screen.allOff")]][screen];
  $("big").replaceChildren(...(words ? [words[0], el("small", {textContent: words[1]})] : []));
  $("icons").style.display = screen < 3 && at("icons") < (view.iconsOff ?? 1) ? "" : "none";
  $("screen").style.filter = `brightness(${[1, .9, .8, .7][at("brightness")] ?? 1})`;
  const text = tr("screen.caption", { what: tr("screen.states")[screen] ?? tr("screen.unknown") });
  $("caption").textContent = text;
  $("screen").setAttribute("aria-label", text);
}

const changedCount = () => rows().filter(({ off }) => edited[off] !== original[off]).length;
const summary = () => {
  const n = changedCount();
  return n ? tr("cfg.changes", { n }) : tr("cfg.noChanges");
};

function update() {
  camera.groups.forEach((group, i) => {
    const n = group.settings.filter(({ offset }) => edited[Number(offset)] !== original[Number(offset)]).length;
    $("n" + i).textContent = n || "";
    $("n" + i).hidden = !n;
  });
  let offFactory = 0;
  for (const setting of rows()) {
    const off = setting.off, value = edited[off], changed = value !== original[off];
    $("r" + off).classList.toggle("changed", changed);
    $("w" + off).textContent = changed ? tr("cfg.was", { value: valueLabel(setting, original[off]) }) : "";
    if (setting.options === "onoff")
      for (const radio of $("s" + off).querySelectorAll("input")) radio.checked = Number(radio.value) === value;
    else $("s" + off).value = value;
    if (setting.jaOptions) $("j" + off).textContent = setting.jaOptions[value] ? "カメラ表示: " + setting.jaOptions[value] : "";
    const differs = setting.factory !== null && value !== setting.factory && !setting.readOnly;
    if ($("d" + off)) $("d" + off).hidden = !differs;
    offFactory += differs;
  }
  $("download").disabled = $("revert").disabled = !changedCount();
  $("factory").disabled = !offFactory;
  $("unreset").hidden = !beforeReset;
  preview();
}

async function load(file) {
  if (!file) return false;
  if (file.size !== Config.SIZE) { notice($("cfgError"), validate({length: file.size})); return false; }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const problem = validate(bytes);
  notice($("cfgError"), problem);
  if (problem) return false;           // keep whatever was already open
  if (edited && !same(edited, saved) && !confirm(tr("cfg.discardOpen"))) return false;
  camera = Config.cameraFor(bytes);
  original = bytes;
  edited = bytes.slice();              // bytes we don't map are carried over untouched
  saved = bytes.slice();
  beforeReset = null;
  $("cfgStart").hidden = true;
  $("editor").hidden = false;
  render();
  say(() => tr("cfg.opened", { summary: summary() }));
  return true;
}

$("another").onclick = () => $("cfgFile").click();
addEventListener("beforeunload", event => { if (edited && !same(edited, saved)) event.preventDefault(); });

$("revert").onclick = () => { edited = original.slice(); beforeReset = null; update(); say(() => tr("cfg.undone")); };
$("factory").onclick = () => {
  const before = edited;
  edited = Config.withFactory(edited, camera);
  beforeReset = before;
  update();
  say(() => tr("cfg.allFactory", { summary: summary() }));
};
$("unreset").onclick = () => { edited = beforeReset; beforeReset = null; update(); say(() => tr("cfg.restored", { summary: summary() })); $("factory").focus(); };
$("download").onclick = () => {
  const url = URL.createObjectURL(new Blob([edited], {type: "application/octet-stream"}));
  el("a", {href: url, download: "__SYSTEM.CFG"}).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  saved = edited.slice();
  say(() => tr("cfg.downloaded"));
};

// Forgets the open file. Returns false when the user wants to keep unsaved changes.
function close() {
  if (edited && !same(edited, saved) && !confirm(tr("cfg.discard"))) return false;
  original = edited = saved = beforeReset = null;
  $("editor").hidden = true; $("cfgStart").hidden = false; notice($("cfgError"), null); say(null);
  return true;
}
languageHooks.push(() => { if (edited) render(); });
return { load, close, model: () => edited ? camera.header : null, isOpen: () => !!edited, unsaved: () => !!edited && !same(edited, saved) };
})();
