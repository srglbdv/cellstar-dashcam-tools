"use strict";
// Shared by every script on the page: elements, saved choices and languages.
const $ = id => document.getElementById(id);
const CAMERAS = []; // filled by js/cameras.js
const I18N = {};    // filled by js/lang/

/* ---------- choices kept in this browser ---------- */
const STORE = "dashcam-tools";
let prefs = {};
try { prefs = JSON.parse(localStorage.getItem(STORE)) || {}; } catch {}
function savePrefs() { try { localStorage.setItem(STORE, JSON.stringify(prefs)); } catch {} }
function remember(key, value) { prefs[key] = value; savePrefs(); }

/* ---------- text ---------- */
let lang = document.documentElement.lang;
// Unknown keys come back unchanged, so a browser's own error message passes through.
function tr(key, vars) {
  let text = I18N[lang][key] ?? I18N.en[key] ?? key;
  if (Array.isArray(text)) return text;
  if (typeof text === "object") text = text[new Intl.PluralRules(lang).select(vars.n)] ?? text.other;
  return text.replace(/\{(\w+)\}/g, (all, name) => vars && name in vars ? vars[name] : all);
}

// A message that stays on screen is kept as a function, so it can be written again in another language.
const messages = new Map();
function notice(element, message) {
  if (message) {
    messages.set(element, message); element.textContent = message();
    // errors sit at the top of their view, which may be scrolled away
    if (element.classList.contains("alert")) element.scrollIntoView({ block: "nearest" });
  }
  else { messages.delete(element); element.textContent = ""; }
}

const languageHooks = []; // each part redraws its own words
function applyText() {
  for (const e of document.querySelectorAll("[data-i18n]")) e.textContent = tr(e.dataset.i18n);
  // only keys ending in .html, all of them our own
  for (const e of document.querySelectorAll("[data-i18n-html]")) e.innerHTML = tr(e.dataset.i18nHtml);
  for (const e of document.querySelectorAll("[data-i18n-label]")) e.setAttribute("aria-label", tr(e.dataset.i18nLabel));
  document.title = tr("meta.title");
  document.querySelector('meta[name="description"]').content = tr("meta.description");
}
function setLanguage(next) {
  lang = next;
  document.documentElement.lang = next;
  applyText();
  messages.forEach((message, element) => element.textContent = message());
  languageHooks.forEach(hook => hook());
}
