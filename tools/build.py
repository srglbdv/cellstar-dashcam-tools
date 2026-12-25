#!/usr/bin/env python3
"""Writes the app pages, one page per camera and sitemap.xml, from src/ and the data files.

Run it after changing a template, a language file or a camera profile:
    python3 tools/build.py
"""
import html
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE = "https://srglbdv.github.io/cellstar-dashcam-tools/"
LANGUAGES = {"en": "", "ru": "ru/"}  # language -> folder it is published in


def read_json(path, start, end):
    """The data between `start` and `end` in a script that is otherwise plain JSON."""
    text = path.read_text(encoding="utf-8")
    return json.loads(text[text.index(start) + len(start):text.rindex(end)])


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
            rows.append(
                f'          <tr><td><b>{esc(words[f"set.{key}.name"])}</b><small lang="ja">{esc(setting["ja"])}</small>{english}'
                f'{esc(words[f"set.{key}.help"])}{readonly}</td>'
                f'<td data-label="{html.escape(words["model.choices"])}">{esc(" · ".join(choices))}</td>'
                f'<td data-label="{html.escape(words["model.factory"])}">{esc(choices[setting["factory"]])}</td></tr>')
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
    values = {"model": camera["header"], "firmware": camera["firmware"]}
    words = {key: re.sub(r"\{(model|firmware)\}", lambda m: values[m.group(1)], value) if isinstance(value, str) else value
             for key, value in text[code].items()}
    can_edit = "settings" in camera["features"]
    special = {
        "lang": code, "base": base, "url": f"{SITE}{folder}{slug}/", "summary": esc(camera["summary"][code]),
        "features": "\n".join(f"        <li>{esc(words['feature.' + f])}</li>" for f in camera["features"]),
        "howto": how_to(words) if can_edit else "",
        "settings": settings_table(camera, code, text) if can_edit else "",
        "faq": "\n".join(f"      <h3>{esc(words[f'model.q{n}'])}</h3>\n      <p>{esc(words[f'model.a{n}'])}</p>" for n in range(1, 5)),
    }
    for other, other_folder in LANGUAGES.items():
        special["url." + other] = f"{SITE}{other_folder}{slug}/"
        special["href." + other] = f"{base}{other_folder}{slug}/"
        special["current." + other] = " aria-current" if other == code else ""
    return fill(template, special, words)


def write(path, content):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(content, encoding="utf-8")


def main():
    text = {code: read_json(ROOT / f"js/lang/{code}.js", f"I18N.{code} = ", ";") for code in LANGUAGES}
    files = sorted((ROOT / "js/cameras").glob("*.js"))
    cameras = [read_json(p, "CAMERAS.push(", ");") for p in files]
    template = (ROOT / "src/app.template").read_text(encoding="utf-8")
    model_template = (ROOT / "src/camera.template").read_text(encoding="utf-8")

    for code in LANGUAGES:
        missing = text["en"].keys() ^ text[code].keys()
        if missing:
            raise SystemExit(f"{code}: keys differ from English: {sorted(missing)}")

    pages = [""] + [camera["header"].lower() + "/" for camera in cameras]
    for code, folder in LANGUAGES.items():
        words = text[code]
        base = "../" if folder else ""
        # relative to the language's own folder, so they stay right when the app switches language in place
        models = "\n".join(
            f'          <li><a href="{c["header"].lower()}/" data-page translate="no">Cellstar {c["header"]}</a> '
            + " · ".join(f'<span data-i18n="feature.{f}">{esc(words["feature." + f])}</span>' for f in c["features"])
            + "</li>" for c in cameras)
        special = {
            "lang": code, "base": base, "root": base or "./", "site": SITE, "url": SITE + folder,
            "href.en": base or "./", "href.ru": "./" if folder else "ru/", "about.models": models,
            "camera.scripts": "\n".join(f'<script src="{base}js/cameras/{p.name}"></script>' for p in files),
        }
        write(ROOT / folder / "index.html", fill(template, special, words))
        for camera in cameras:
            write(ROOT / folder / camera["header"].lower() / "index.html", model_page(camera, code, text, model_template))

    urls = ""
    for page in pages:
        alternates = "".join(
            f'\n    <xhtml:link rel="alternate" hreflang="{code}" href="{SITE}{folder}{page}"/>'
            for code, folder in LANGUAGES.items())
        urls += "".join(f"\n  <url>\n    <loc>{SITE}{folder}{page}</loc>{alternates}\n  </url>"
                        for folder in LANGUAGES.values())
    write(ROOT / "sitemap.xml",
          '<?xml version="1.0" encoding="UTF-8"?>\n'
          '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">'
          f"{urls}\n</urlset>\n")
    print(f"Built {len(pages) * len(LANGUAGES)} pages and sitemap.xml")


if __name__ == "__main__":
    main()
