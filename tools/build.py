#!/usr/bin/env python3
"""Builds the whole site from src/ into dist/: the app pages and one page per camera.

    python3 tools/build.py           build
    python3 tools/build.py --serve   build, then show it at http://127.0.0.1:8780/
"""
import functools
import hashlib
import html
import http.server
import json
import re
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC, DIST = ROOT / "src", ROOT / "dist"
SITE = "https://srglbdv.github.io/cellstar-dashcam-tools/"
LANGUAGES = {"en": "", "ru": "ru/"}  # language -> folder it is published in


def no_repeats(pairs):
    """json.loads keeps only the last of two equal keys; here that is a mistake to report."""
    keys = [key for key, _ in pairs]
    repeated = {key for key in keys if keys.count(key) > 1} if len(set(keys)) < len(keys) else None
    if repeated:
        raise SystemExit(f"repeated keys: {sorted(repeated)}")
    return dict(pairs)


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"), object_pairs_hook=no_repeats)


# Screen lists that differ from the five-choice one: what each choice shows, in that list's numbering.
SCREEN_STATES = {"screenClock": [0, 3, 1, 4], "screenClockLast": [0, 3, 4, 1], "screenClockLastUnproven": [0, 3, 4, 1],
                 "screenOffSecond": [0, 3, 1, 2, 4],
                 "screenThree": [0, 3, 1], "onoff": [0, 3]}


def preview_of(groups):
    """Which bytes the drawing of the camera's screen follows, or None when it cannot show this camera."""
    found = {s["key"]: s for g in groups for s in g["settings"]}
    screen = found.get("screen") or found.get("screenPlain")
    icons = next((found[k] for k in ("icons", "iconsPlain", "iconSize") if k in found), None)
    if not (screen and icons and "brightness" in found) or screen["options"] == "screenRadar":
        return None
    if found.get("cameraView", {}).get("options") in ("cameraViewThree", "cameraViewRca"):
        return None
    view = {"screen": screen["offset"], "brightness": found["brightness"]["offset"], "icons": icons["offset"]}
    if screen["options"] in SCREEN_STATES:
        view["screenStates"] = SCREEN_STATES[screen["options"]]
    if icons["options"] == "iconSize":
        view["iconsOff"] = 2  # small, large, off
    for key in ("rearDisplay", "vinDisplay", "cabinDisplay", "cameraView"):
        if key in found:
            view["rear"] = found[key]["offset"]
    if "cameraView" in found:
        view["rearStates"] = [2, 3, 0]
    if "cabinDisplay" in found:
        view["second"] = "cabin"
    return view


def expand(camera, catalogue):
    """A camera file only names its settings and their factory values (null: not known); settings.json says the rest."""
    known = {key for group in catalogue["groups"] for key in group["settings"]}
    if camera["settings"].keys() - known:
        raise SystemExit(f'{camera["header"]}: not in settings.json: {sorted(camera["settings"].keys() - known)}')
    groups = []
    for group in catalogue["groups"]:
        settings = []
        for name, setting in group["settings"].items():
            if name not in camera["settings"]:
                continue
            entry = {"key": name.split("@")[0], **setting, "factory": camera["settings"][name]}
            if "menu" in entry:
                entry["jaOptions"] = catalogue["menus"][entry.pop("menu")]
            settings.append(entry)
        if settings:
            groups.append({**group, "settings": settings})
    return {**camera, "groups": groups, "preview": preview_of(groups)}


def check(camera, words):
    """Stops the build when a profile cannot be right."""
    name, taken = camera["header"], {}
    if not re.fullmatch(r"[A-Za-z0-9-]{1,16}", name):
        raise SystemExit(f"{name}: not a model name")
    for setting in (s for g in camera["groups"] for s in g["settings"]):
        key, offset, choices = setting["key"], int(setting["offset"], 16), words["opt." + setting["options"]]
        if not 0x10 <= offset < 0x40:
            raise SystemExit(f"{name}: {key} is outside the settings part of the file")
        if offset in taken:
            raise SystemExit(f"{name}: {key} and {taken[offset]} share byte {offset:#x}")
        taken[offset] = key
        if setting["factory"] is not None and not 0 <= setting["factory"] < len(choices):
            raise SystemExit(f"{name}: {key} has no choice number {setting['factory']}")
        if len(setting.get("jaOptions", choices)) != len(choices):
            raise SystemExit(f"{name}: {key} has a different number of Japanese and translated choices")


def load():
    """Everything the site is made from: the words in each language and the cameras."""
    text = {code: read_json(SRC / f"lang/{code}.json") for code in LANGUAGES}
    for code in LANGUAGES:
        differ = text["en"].keys() ^ text[code].keys()
        if differ:
            raise SystemExit(f"{code}: keys differ from English: {sorted(differ)}")
        for key, value in text["en"].items():
            if isinstance(value, list) and len(value) != len(text[code][key]):
                raise SystemExit(f"{code}: {key} has a different number of choices from English")
    catalogue = read_json(SRC / "cameras/settings.json")
    cameras = []
    for path in sorted((SRC / "cameras").glob("*.json")):
        if path.name == "settings.json":
            continue
        camera = expand(read_json(path), catalogue)
        if path.stem != camera["header"].lower():
            raise SystemExit(f'{path.name}: should be named after {camera["header"]}')
        check(camera, text["en"])
        cameras.append(camera)
    return text, cameras


def esc(value):
    return html.escape(value, quote=False)


def fill(template, values, words):
    def one(match):
        key = match.group(1)
        if key in values:
            return values[key]
        # keys ending in .html are our own markup; everything else is escaped
        return words[key] if key.endswith(".html") else html.escape(words[key])
    return re.sub(r"\{\{([\w.]+)\}\}", one, template)


def settings_table(camera, code, text):
    words = text[code]
    groups = []
    for group in camera["groups"]:
        rows = []
        for setting in group["settings"]:
            key, choices = setting["key"], words["opt." + setting["options"]]
            english = "" if code == "en" else f'<small lang="en">{esc(text["en"][f"set.{key}.name"])}</small>'
            readonly = f'<small>{esc(words["model.readOnly"])}</small>' if setting.get("readOnly") else ""
            factory = words["model.factoryUnknown"] if setting["factory"] is None else choices[setting["factory"]]
            rows.append(
                f'          <tr><td><b>{esc(words[f"set.{key}.name"])}</b><small lang="ja">{esc(setting["ja"])}</small>{english}'
                f'{esc(words[f"set.{key}.help"])}{readonly}</td>'
                f'<td data-label="{html.escape(words["model.choices"])}">{esc(" · ".join(choices))}</td>'
                f'<td data-label="{html.escape(words["model.factory"])}">{esc(factory)}</td></tr>')
        note = words.get(f'section.{group["key"]}.note') if group.get("note") else None
        groups.append(
            f'      <h3>{esc(words["section." + group["key"]])}<span lang="ja">{esc(group["ja"])}</span></h3>\n'
            + (f"      <p>{esc(note)}</p>\n" if note else "")
            + f'      <table>\n        <thead><tr><th>{esc(words["model.setting"])}</th><th>{esc(words["model.choices"])}</th>'
            f'<th>{esc(words["model.factory"])}</th></tr></thead>\n        <tbody>\n' + "\n".join(rows)
            + "\n        </tbody>\n      </table>")
    return f'    <section>\n      <h2>{esc(words["model.list"])}</h2>\n' + "\n".join(groups) + "\n    </section>"


def how_to(words):
    steps = "".join(f"\n        <li><b>{esc(words[f'cfg.step{n}'])}.</b> {words.get(f'cfg.step{n}text.html') or esc(words[f'cfg.step{n}text'])}</li>"
                    for n in (1, 2, 3))
    after = (f"\n        <li>{words['cfg.put1.html']}</li>"
             f"\n        <li>{esc(words['cfg.put2'])}</li>\n        <li>{esc(words['cfg.put3'])}</li>")
    return (f'    <section>\n      <h2>{esc(words["model.how"])}</h2>\n      <ol>{steps}{after}\n      </ol>\n'
            f'      <p><b>{esc(words["cfg.warning"])}</b></p>\n    </section>')


def model_page(camera, code, text, template):
    slug, folder = camera["header"].lower(), LANGUAGES[code]
    base = "../../" if folder else "../"
    values = {"model": camera["header"], "firmware": camera.get("firmware", "")}
    words = {key: re.sub(r"\{(model|firmware)\}", lambda m: values[m.group(1)], value) if isinstance(value, str) else value
             for key, value in text[code].items()}
    can_edit = "settings" in camera["features"]
    if "viewer" not in camera["features"]:  # do not promise recordings on this page
        words["model.title"], words["model.description"] = words["model.titleSettings"], words["model.descriptionSettings"]
    special = {
        "lang": code, "base": base, "url": f"{SITE}{folder}{slug}/", "summary": esc(camera["summary"][code]),
        "features": "\n".join(f"        <li>{esc(words['feature.' + f])}</li>" for f in camera["features"]),
        "status": f'      <p class="muted">{esc(words["model.firmware"])}</p>' if "firmware" in camera else "",
        "howto": how_to(words) if can_edit else "",
        "settings": settings_table(camera, code, text) if can_edit else "",
        "faq": "\n".join(f"      <h3>{esc(words[f'model.q{n}'])}</h3>\n      <p>{esc(words[f'model.a{n}'])}</p>" for n in range(1, 5)),
    }
    for other, other_folder in LANGUAGES.items():
        special["url." + other] = f"{SITE}{other_folder}{slug}/"
        special["href." + other] = f"{base}{other_folder}{slug}/"
        special["current." + other] = " aria-current" if other == code else ""
    return fill(template, special, words)


def stamp(match):
    """Adds the file's hash to its address, so browsers never pair a new page with an old script."""
    digest = hashlib.sha256((DIST / match.group(2)).read_bytes()).hexdigest()[:8]
    return f'{match.group(1)}{match.group(2)}?v={digest}"'


def script(name, content):
    path = DIST / "js" / name
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text('"use strict";\n' + content + "\n", encoding="utf-8")


def compact(data):
    return json.dumps(data, ensure_ascii=False, separators=(",", ":"))


def write(path, content):
    path.parent.mkdir(parents=True, exist_ok=True)
    content = re.sub(r'((?:src|href)="(?:\.\./)*)((?:css|js|icons)/[\w./-]+\.(?:css|js|ico|svg|png))"', stamp, content)
    path.write_text(content, encoding="utf-8")


def models_table(cameras, words):
    """The home page's list of cameras: a row for each, a column for each thing the app can do with it."""
    def label(key, css=""):
        return f'<span{css} data-i18n="{key}">{esc(words[key])}</span>'
    features, hidden = ("viewer", "settings"), ' class="visually-hidden"'
    head = "".join(f'<th scope="col">{label("feature." + f)}</th>' for f in features)
    rows = []
    for c in cameras:
        cells = "".join(
            f'<td><span class="tick" aria-hidden="true"></span>{label("about.yes", hidden)}</td>' if f in c["features"] else
            f'<td><span class="none" aria-hidden="true"></span>{label("about.no", hidden)}</td>' for f in features)
        rows.append(f'            <tr><th scope="row"><a href="{c["header"].lower()}/" translate="no">Cellstar <span>{c["header"]}</span></a></th>{cells}</tr>')
    return "\n".join([f'        <table class="models">', f'          <thead><tr><th scope="col">{label("about.camera")}</th>{head}</tr></thead>',
                      "          <tbody>", *rows, "          </tbody>", "        </table>"])


def main():
    text, cameras = load()
    template = (SRC / "templates/app.template").read_text(encoding="utf-8")
    model_template = (SRC / "templates/camera.template").read_text(encoding="utf-8")

    shutil.rmtree(DIST, ignore_errors=True)
    for folder in ("css", "js", "icons"):
        shutil.copytree(SRC / folder, DIST / folder)
    for code in LANGUAGES:
        script(f"lang/{code}.js", f"I18N.{code} = {compact(text[code])};")
    # one file for all cameras, holding only what the editor uses
    script("cameras.js", "CAMERAS.push(\n" + ",\n".join(
        compact({key: c[key] for key in ("header", "preview", "groups", "views") if key in c}) for c in cameras) + "\n);")

    for code, folder in LANGUAGES.items():
        words = text[code]
        base = "../" if folder else ""
        # relative to the language's own folder, so they stay right when the app switches language in place
        special = {
            "lang": code, "base": base, "root": base or "./", "site": SITE, "url": SITE + folder,
            "href.en": base or "./", "href.ru": "./" if folder else "ru/", "about.models": models_table(cameras, words),
        }
        write(DIST / folder / "index.html", fill(template, special, words))
        for camera in cameras:
            write(DIST / folder / camera["header"].lower() / "index.html", model_page(camera, code, text, model_template))

    print(f"Built {(1 + len(cameras)) * len(LANGUAGES)} pages in dist/")


def serve():
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(DIST))
    print("http://127.0.0.1:8780/  (Control-C stops it)")
    try:
        http.server.ThreadingHTTPServer(("127.0.0.1", 8780), handler).serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
    if "--serve" in sys.argv[1:]:
        serve()
