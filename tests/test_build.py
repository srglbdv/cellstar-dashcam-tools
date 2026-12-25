"""Checks the camera data and the built site. Run: python3 -m unittest discover tests"""
import contextlib
import copy
import io
import re
import sys
import unittest
from pathlib import Path
from urllib.parse import urljoin

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))
import build  # noqa: E402

TEXT, CAMERAS = build.load()  # runs every check in build.py on every camera
NAMED = {c["header"]: c for c in CAMERAS}


def settings(camera):
    return [s for g in camera["groups"] for s in g["settings"]]


class CameraData(unittest.TestCase):
    def refuses(self, change, message):
        camera = copy.deepcopy(NAMED["CSD-790FHG"])
        change({s["key"]: s for s in settings(camera)})
        with self.assertRaisesRegex(SystemExit, message):
            build.check(camera, TEXT["en"])

    def test_two_settings_on_one_byte_are_refused(self):
        self.refuses(lambda s: s["gSensor"].update(offset="0x20"), "share byte 0x20")

    def test_unknown_factory_choice_is_refused(self):
        self.refuses(lambda s: s["audio"].update(factory=2), "no choice number 2")

    def test_offset_in_the_model_name_is_refused(self):
        self.refuses(lambda s: s["audio"].update(offset="0x0f"), "outside the settings part")

    def test_unequal_choice_lists_are_refused(self):
        self.refuses(lambda s: s["screen"].update(jaOptions=["オン"]), "different number")

    def test_every_setting_in_the_catalogue_is_used(self):
        catalogue = build.read_json(build.SRC / "cameras/settings.json")
        known = {name for g in catalogue["groups"] for name in g["settings"]}
        used = {name for p in (build.SRC / "cameras").glob("*.json") if p.name != "settings.json"
                for name in build.read_json(p)["settings"]}
        self.assertEqual(known, used)

    def test_readme_table_matches_the_profile(self):
        rows = re.findall(r"^\| (0x[0-9a-f]{2}) \|[^|]*\| ([^|]+) \|[^|]*\| (\d+) \|$", (ROOT / "README.md").read_text("utf-8"), re.M)
        self.assertEqual(sorted((o, ja, int(f)) for o, ja, f in rows),
                         sorted((s["offset"], s["ja"], s["factory"]) for s in settings(NAMED["CSD-790FHG"])))


class Site(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with contextlib.redirect_stdout(io.StringIO()):
            build.main()
        cls.pages = {p.relative_to(build.DIST).as_posix(): p.read_text("utf-8") for p in build.DIST.rglob("*.html")}

    def test_public_addresses(self):
        folders = ["", "ru/"] + [f"{lang}{name.lower()}/" for lang in ("", "ru/") for name in NAMED]
        self.assertEqual(sorted(self.pages), sorted(f + "index.html" for f in folders))
        for page, text in self.pages.items():
            self.assertIn(f'<link rel="canonical" href="{build.SITE}{page[:-len("index.html")]}">', text)

    def test_links_and_files_exist(self):
        for page, text in self.pages.items():
            for link in re.findall(r'(?:href|src)="([^"#]+)"', text):
                target = urljoin(build.SITE + page, link).split("?")[0]
                if not target.startswith(build.SITE):
                    continue
                path = target[len(build.SITE):]
                if not path or path.endswith("/"):
                    path += "index.html"
                self.assertTrue((build.DIST / path).is_file(), f"{page} -> {link}")

    def test_nothing_left_unfilled(self):
        for page, text in self.pages.items():
            self.assertNotIn("{{", text, page)


if __name__ == "__main__":
    unittest.main()
