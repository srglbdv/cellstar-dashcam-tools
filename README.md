# Cellstar dash cam tools

Watch the recordings of a Cellstar dash cam and change its settings in English or Russian. The camera's menu is in Japanese; this app does both jobs in your browser. It supports the **CSD-790FHG**, the **TZ-D205W** (the Toyota-dealer version of the same camera) and [35 more models](#compatibility).

**Open the app: [English](https://srglbdv.github.io/cellstar-dashcam-tools/) · [Русский](https://srglbdv.github.io/cellstar-dashcam-tools/ru/)**

Your files stay in your browser and are not uploaded. Nothing is written to your card.

## How to use

1. Turn the camera off and take out the SD card.
2. Copy `__SYSTEM.CFG` from the card's top folder to your computer, as a backup.
3. Open the app and select **Choose card folder**, then pick the top folder of the card. This opens both the recordings and the settings.

You can also open single video files, or only `__SYSTEM.CFG`. On iPhone and iPad the app asks for files instead of the folder, because iOS copies everything you pick before a page can read it, and a whole card is too much.

### Recordings

- Front and rear video, side by side or picture in picture
- Live minimap (click to enlarge), speed and G-sensor graph
- Search by date and type, frame stepping, playback speed
- Times in your device's time zone, Japan time or UTC

### Camera settings

1. Change what you need and select **Download file**.
2. Copy the downloaded file to the card's top folder, replacing the old one. The name must be exactly `__SYSTEM.CFG`.
3. Eject the card, put it back in the camera and power on.

On macOS, `cp -X` copies the file without adding extra metadata to the card.

**Do not** format the card, or move, rename or delete anything in its recording folders.

## What you can change

- **Recording:** front camera mode, recording mode, G-sensor sensitivity, audio, date and speed overlay, GPS
- **Screen and sound:** screen, icons, rear camera display, brightness, night dimmer, voice, volume, video output
- **GPS alerts:** speed cameras, wrong-way zones, 30 km/h zones, accident areas and roads, schools (Japan only)
- **Driver assist:** departure, following distance and lane warnings
- **Parking mode:** recording mode and sensitivity

Image quality mode is shown but cannot be changed here, because changing it formats the card. Change it on the camera.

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
| Every known setting: position, Japanese name, choices | `src/cameras/settings.json` |
| Camera models: which settings they have and the factory values | `src/cameras/`, one file per model |

A push to `main` runs the tests and publishes the site if they pass (`.github/workflows/site.yml`).

**Adding a camera:** add its file in `src/cameras/`, listing its settings by their names in `settings.json`. Where models differ, a name has a variant after `@`, such as `irLed@0x38`. If a setting or variant is new, add it to `settings.json` and its text to both language files. The model's pages and its entry in the camera list follow from that file. Add a model only after confirming its settings positions.

## Compatibility

The CSD-790FHG (firmware V0.4.4) and the TZ-D205W (firmware V0.3.5) are supported. The two are the same Cellstar hardware; the TZ-D205W is sold through Toyota dealers with a TZ start-up logo and a dealer parking cord. They share the recording format and the `__SYSTEM.CFG` layout — the settings file differs only in the model name it begins with and its factory defaults (the TZ ships with the GPS alerts off). The TZ-D205W has no driver-assist menu, so that section is not shown for it.

### Other models

If a setting does not match your camera's menu, please [open an issue](https://github.com/srglbdv/cellstar-dashcam-tools/issues).

- **Settings and recordings:** GL-03AP, TR-790
- **Settings only:** AG423-DRC, CD-20, CD-30, CS-31F, CS-32FH, CS-33FH, CS-360FH, CS-361FHT, CS-41FH, CS-51FR, CS-52FRW, CS-61FH, CS-71FW, CS-72FH, CS-91FH, CS-92WQH, DCW365RM, DCW795RM, DR-C2-VW, DR2CH-LS, GL-05AP, TR-31, TR-33, TR-361, TR-36W, TR-41, TR-61, TR-72, TZ-D201, TZ-D202, TZ-D215W, TZ-D305W, TZ-DR301

The app does not change settings that it does not show.

## File format

`__SYSTEM.CFG` is 64 bytes. Bytes `0x00`–`0x0F` hold the model name, padded with zeros. Each setting is one byte, and there is no checksum. The app leaves bytes it does not list unchanged. This table is for the CSD-790FHG; most other models use the same positions, with different factory values and some different choices.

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

Positions that other models use differently or in addition:

| Offset | Setting | Camera menu | Values | Models |
|---|---|---|---|---|
| 0x26 | Cameras on the display | カメラ表示 | 0 Front, 1 Rear, 2 Front + rear; nine combinations on three-camera models | CD-20, CD-30, CS-32FH, CS-33FH, CS-361FHT, CS-92WQH, TR-33, TR-361, TZ-DR301 |
| 0x26 | Cabin camera display | 車内カメラ表示 | 0 On, 1 Cabin large, 2 Off, 3 Cabin only | CS-360FH, CS-61FH, TR-36W, TR-61 |
| 0x2c | Camera mode (rear) | 別体カメラ設定 | as 0x15 | CS-51FR, CS-52FRW, CS-71FW, TZ-D201 |
| 0x2d | LED lamp | LED表示 | 0 On, 1 Off, 2 All off | CS-51FR, CS-52FRW, CS-71FW, TZ-D201 |
| 0x35 | Camera mode (rear) | 別体カメラ設定 | as 0x15 | CD-20, CD-30, CS-32FH, CS-33FH, CS-361FHT, CS-91FH, CS-92WQH, DR-C2-VW, GL-05AP, TR-33, TR-361, TZ-D305W, TZ-DR301 |
| 0x35 | Camera mode (cabin) | 車内カメラ設定 | as 0x15 | CS-360FH, CS-61FH, TR-36W, TR-61 |
| 0x36 | Quick-record button | クイック録画ボタン表示 | 0 On, 1 Off | CS-91FH, DR-C2-VW, GL-05AP, TZ-D305W |
| 0x36 | Rear mirror image | 正像鏡像 | 0 As seen, 1 Mirrored | AG423-DRC, CS-41FH, TR-41 |
| 0x37 | Quick-record button | クイック録画ボタン表示 | 0 On, 1 Off | AG423-DRC, CS-41FH, TR-41 |
| 0x38 | Infrared light | 赤外線LED | 0 Timer, 1 Always, 2 Off | AG423-DRC, CS-41FH, TR-41 |
| 0x38 | Rear approach warning | 後車接近警告 | as 0x23 | CS-51FR, CS-52FRW, CS-71FW, TZ-D201 |
| 0x39 | Rear approach distance | 判定距離 | 0 5 m, 1 10 m | CS-51FR, CS-52FRW, CS-71FW, TZ-D201 |
| 0x3a | Infrared light | 赤外線LED | 0 Timer, 1 Always, 2 Off | CD-30, CS-360FH, CS-361FHT, CS-61FH, DCW365RM, TR-361, TR-36W, TR-61, TZ-DR301 |
| 0x3b | Rear approach warning | 後車接近警告 | as 0x23 | CS-33FH, CS-91FH, DR-C2-VW, GL-05AP, TR-33, TZ-D305W |
| 0x3c | Rear approach distance | 判定距離 | 0 5 m, 1 10 m | CD-20, CS-33FH, CS-91FH, CS-92WQH, DR-C2-VW, GL-05AP, TR-33, TZ-D305W |
| 0x3e | Rear mirror image | 正像鏡像 | 0 As seen, 1 Mirrored | CD-20, CS-32FH, CS-33FH, CS-92WQH, TR-33 |

## Disclaimer

This is an unofficial project, not made or endorsed by Cellstar. No Cellstar software or manuals are included. Product names belong to their owners. Use at your own risk.

Map data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors.

## License

[MIT](LICENSE)
