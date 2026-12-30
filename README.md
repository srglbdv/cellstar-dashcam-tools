# Cellstar dash cam tools

Watch the recordings of a Cellstar dash cam and change its settings in English or Russian. The camera's menu is in Japanese; this app does both jobs in your browser. It supports the **CSD-790FHG**, the **TZ-D205W** (the Toyota-dealer version of the same camera) and [91 more models](#compatibility).

**Open the app: [English](https://srglbdv.github.io/cellstar-dashcam-tools/) · [Русский](https://srglbdv.github.io/cellstar-dashcam-tools/ru/)**

Your files stay in your browser and are not uploaded. Nothing is written to your card.

## How to use

1. Turn the camera off and take out the SD card.
2. Copy `__SYSTEM.CFG` from the card's top folder to your computer, as a backup.
3. Open the app and select **Choose card folder**, then pick the top folder of the card. This opens both the recordings and the settings.

You can also open single video files, or only `__SYSTEM.CFG`. On iPhone and iPad the app asks for files instead of the folder, because iOS copies everything you pick before a page can read it, and a whole card is too much.

### Recordings

- Video from all the cameras, side by side or picture in picture; AVI and MP4
- Live minimap (click to enlarge), speed and G-sensor graph
- Search by date and type, frame stepping, playback speed
- Save the picture on screen, and watch in full screen
- **Add** puts more files in the list without leaving the recordings
- Times in your device's time zone, Japan time or UTC

### Camera settings

1. Change what you need and select **Download file**.
2. Copy the downloaded file to the card's top folder, replacing the old one. The name must be exactly `__SYSTEM.CFG`.
3. Eject the card, put it back in the camera and power on.

On macOS, `cp -X` copies the file without adding extra metadata to the card.

**Do not** format the card, or move, rename or delete anything in its recording folders.

## What you can change

- **Recording:** front camera mode, recording mode, G-sensor sensitivity, audio, date and speed overlay, GPS
- **Screen and sound:** screen, icons, rear or cabin camera display, brightness, night dimmer, voice, volume, video output
- **GPS alerts:** speed cameras, wrong-way zones, 30 km/h zones, accident areas and roads, schools (Japan only)
- **Disaster alerts:** which classes of official warnings are shown (Japan only)
- **Driver assist:** departure, following distance, lane and rear approach warnings
- **Parking mode:** recording mode, sensitivity and timer

Each model shows only the settings it has. Image quality, and on some models the parking recording area and parking picture quality, are shown but cannot be changed here, because changing them formats the card. Change them on the camera.

## Privacy

- The street map is on by default. While it is on, openstreetmap.org can see the area of a recording's route. Turn it off under **Settings** in the Recordings view.
- The published site counts visits with Cloudflare Web Analytics, which uses no cookies. Your files are not sent.
- Your viewing preferences are saved in your browser's local storage.

## Changing the app

The site is plain HTML, CSS and JavaScript with no dependencies. It is built from `src/` into `dist/`, which is not committed. You need Python 3.9 or newer, and Node.js for the tests.

```sh
python3 tools/build.py --serve       # build, then preview at http://127.0.0.1:8780/
python3 -m unittest discover tests   # camera data and pages
node --test tests/*.test.js          # settings file and recordings
```

| What | Where |
|---|---|
| Page layouts | `src/templates/` |
| Visible text | `src/lang/en.json`, `src/lang/ru.json` |
| Scripts and styles | `src/js/`, `src/css/` |
| Site icon: `icon.svg` is the original, the others are made from it | `src/icons/` |
| Every known setting: position, Japanese name, choices | `src/cameras/settings.json` |
| Camera models: which settings they have and the factory values | `src/cameras/`, one file per model |

A push to `main` runs the tests and publishes the site if they pass (`.github/workflows/site.yml`).

**Adding a camera:** add its file in `src/cameras/`, listing its settings by their names in `settings.json`. Where models differ, a name has a variant after `@`, such as `irLed@0x38`. A factory value that is not known is `null`. If a setting or variant is new, add it to `settings.json` and its text to both language files. The model's pages and its entry in the camera list follow from that file. Add a model only after confirming its settings positions.

## Compatibility

The CSD-790FHG (firmware V0.4.4) and the TZ-D205W (firmware V0.3.5) are supported. The two are the same Cellstar hardware; the TZ-D205W is sold through Toyota dealers with a TZ start-up logo and a dealer parking cord. They share the recording format and the `__SYSTEM.CFG` layout — the settings file differs only in the model name it begins with and its factory defaults (the TZ ships with the GPS alerts off). The TZ-D205W has no driver-assist menu, so that section is not shown for it.

### Other models

If a setting does not match your camera's menu, please [open an issue](https://github.com/srglbdv/cellstar-dashcam-tools/issues).

- **Settings and recordings (81):** AG423-DRC, CA-D01D, CD-20, CD-30, CD-50, CLS-361FHT, CLS-361FHTR, CS-1000SM, CS-2000SM, CS-21FH, CS-23FH, CS-24FB, CS-31F, CS-32FH, CS-33FH, CS-360FH, CS-361FHT, CS-363FH, CS-364FH, CS-41FH, CS-51FR, CS-52FRW, CS-53FH, CS-54FH, CS-61FH, CS-691FH, CS-71FW, CS-72FH, CS-81WQH, CS-91FH, CS-92WQH, CS-93FH, CS-N210, CS-P220, CSD-600FHR, CSD-670FH, CSD-690FHR, CSD-750FHG, DCW-670, DCW-690, DCW215RM, DCW335RM, DCW365RM, DCW795RM, DM-10, DR-C1-VW, DR-C2-VW, DR2CH-LS, GL-03AP, GL-05AP, RD-40, RD-60, TR-21, TR-220, TR-23, TR-31, TR-33, TR-361, TR-36W, TR-41, TR-54, TR-61, TR-670, TR-690, TR-72, TR-750, TR-790, TZ-D101, TZ-D102, TZ-D201, TZ-D202, TZ-D203M, TZ-D203MW, TZ-D204, TZ-D206, TZ-D215W, TZ-D305W, TZ-DR225, TZ-DR301, TZ-DR600, YCD-18FHR
- **Settings only (10):** CS-E100, CS-E200, CSD-570FH, CSD-610FHR, CSD-630FH, CSD-690FHRa, DCW-670a, GAL-01SP, GR-001, TR-610

The CSD-690FHRa and DCW-670a are listed separately from the models without the “a”, because their settings files carry that name.

For a few settings the manual gives no factory value; the app says so and leaves them alone when you restore factory values. It does not change settings that it does not show.

## File format

`__SYSTEM.CFG` is 64 bytes. Bytes `0x00`–`0x0F` hold the model name, padded with zeros. Each setting is one byte, and there is no checksum. The app leaves bytes it does not list unchanged. This table is for the CSD-790FHG.

| Offset | Setting | Camera menu | Values | Factory |
|---|---|---|---|---|
| 0x10 | Image mode | 画像モード設定 | 0 High quality, 1 Standard, 2 Long recording, 3 Custom | 0 |
| 0x15 | Camera mode (front) | カメラ設定 | 0 Normal, 1 HDR, 2 Night Vision, 3 HDR + NV 1, 4 HDR + NV 2, 5 HDR + NV 3 | 3 |
| 0x16 | Volume | 音量調整 | 0 = 3 (loud), 1 = 2, 2 = 1 (quiet), 3 = mute | 1 |
| 0x17 | Audio recording | 音声録音 | 0 On, 1 Off | 0 |
| 0x18 | G-sensor sensitivity | 3Gセンサー感度 | 0–9 = levels 10 down to 1, 10 Custom | 4 |
| 0x1c | Voice guidance | ボイス | 0 On, 1 Off | 0 |
| 0x1d | Date / speed overlay | インポーズ記録 | 0 On, 1 Off | 0 |
| 0x1e | Recording mode | 録画モード | 0 Continuous, 1 Continuous + Event | 1 |
| 0x1f | Parking mode | パーキングモード | 0 Continuous, 1 Motion, 2 Continuous + Event, 3 Motion + Event, 4 Off | 2 |
| 0x20 | Parking sensitivity | パーキングモード感度 | 0–9 = levels 10 down to 1 | 4 |
| 0x21 | GPS positioning | 位置情報取得 | 0 On, 1 Off | 0 |
| 0x22 | Front car departure warning | 前車発車警告 | 0 On, 1 Off | 1 |
| 0x23 | Following distance warning | 車間距離保持警告 | 0–6 = 40 to 100 km/h, 7 Off | 7 |
| 0x24 | Lane departure warning | 車線逸脱警告 | 0–6 = 40 to 100 km/h, 7 Off | 7 |
| 0x25 | Warning sound | 警告音 | 0 On, 1 Off | 0 |
| 0x26 | Rear camera display | 別体カメラ表示 | 0 On, 1 Rear large, 2 Off, 3 Rear main | 0 |
| 0x27 | Screen brightness | 画面明るさ | 0–3 = levels 4 down to 1 | 0 |
| 0x28 | Night dimmer | ディマー | 0 On, 1 Off | 0 |
| 0x29 | Screen | 画面表示 | 0 Camera, 1 Clock, 2 Speed, 3 Off, 4 All off | 0 |
| 0x2a | On-screen icons | アイコン表示 | 0 On, 1 Off | 0 |
| 0x2c | Video output | V-OUT | 0 On, 1 Off | 1 |
| 0x2e | Wrong-way zone alerts | 高速道逆走注意エリア | 0 On, 1 Off | 0 |
| 0x2f | 30 km/h zone alerts | ゾーン30 | 0 On, 1 Off | 0 |
| 0x30 | Accident area alerts | 事故多発エリア | 0 On, 1 Off | 0 |
| 0x31 | Accident road alerts | 事故多発路線 | 0 On, 1 Off | 0 |
| 0x32 | Elementary school alerts | 小学校 | 0 On, 1 Off | 1 |
| 0x33 | Junior high school alerts | 中学校 | 0 On, 1 Off | 1 |
| 0x34 | Speed camera alerts | 取締機 | 0 On, 1 Off | 0 |

`0x11`–`0x14` hold the custom image settings and `0x19`–`0x1B` the custom G-sensor values.

On cameras with 夜間補正 (night correction), camera mode is 0 Normal, 1 HDR, 2 Night correction, 3 HDR + night correction.

Other models start from the same layout, with different factory values and some different choices, and use further positions for what they have in addition. Two groups differ more:

- **CD-50, CS-93FH, RD-40, RD-60, TZ-DR600:** the GPS alerts are one byte earlier, at `0x2d`–`0x33`.
- **Smaller models such as the CS-21FH, CS-23FH, CSD-670FH and TZ-D204**, the CS-E100 and CS-E200, and the CSD-570FH, CSD-610FHR, CSD-630FH, TR-610 and GAL-01SP have orders of their own.

Do not assume a position from a similar model. [`src/cameras/settings.json`](src/cameras/settings.json) has the position and the Japanese choices of every setting, and each model’s file beside it names the ones it uses.

### Recordings

Both formats hold H.264 video. Positions are doubles in `ddmm.mmmm` form, and values are little-endian.

- **AVI:** after the index come `gps0`, one 32-byte record a second (latitude at 0, longitude at 8, speed in km/h at 20, then year − 2000, month, day, hour, minute and second in UTC), and `gsen`, ten 14-byte records a second (six signed bytes, 64 = 1 g: three axes without gravity, then the same axes with it; then the date and time in Japan time). The sound is IMA ADPCM.
- **MP4:** the same records, one to a sample, in tracks of their own. In the GPS record the year counts from 1900 and the month from 0. A `gpmd` track instead holds both in 64-byte records.

Some models save each camera as its own file, ending in `_1` and `_2`. A camera's `views` in `src/cameras/` says which is which when it is not front, then rear; it is empty when that is not known.

## Disclaimer

This is an unofficial project, not made or endorsed by Cellstar. No Cellstar software or manuals are included. Product names belong to their owners. Use at your own risk.

Map data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors.

## License

[MIT](LICENSE)
