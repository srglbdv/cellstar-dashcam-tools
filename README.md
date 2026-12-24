# Cellstar CSD-790FHG settings editor

Change the settings of the Cellstar CSD-790FHG dash cam in English. The camera's menu is in Japanese; this page lets you edit the same settings in your browser.

**Open the editor: https://srglbdv.github.io/csd-790fhg-settings/**

Your file stays in your browser and is not uploaded. You can also download `index.html` and use it offline.

The hosted page counts visits with Cloudflare Web Analytics, which uses no cookies.

## How to use

1. Turn the camera off and take out the SD card.
2. Copy `__SYSTEM.CFG` from the card's top folder to your computer, twice. Keep one copy unchanged as a backup.
3. Open the other copy in the editor, change what you need, and select **Download file**.
4. Copy the downloaded file back to the card's top folder, replacing the old one. The name must be exactly `__SYSTEM.CFG`.
5. Eject the card, put it back in the camera and power on.

On macOS, `cp -X` copies the file without adding extra metadata to the card.

**Do not** format the card, or move, rename or delete anything in its recording folders.

## What you can change

- **Recording:** front camera mode, recording mode, G-sensor sensitivity, audio, date and speed overlay, GPS
- **Screen and sound:** screen, icons, rear camera display, brightness, night dimmer, voice, volume, video output
- **GPS alerts:** speed cameras, wrong-way zones, 30 km/h zones, accident areas and roads, schools (Japan only)
- **Driver assist:** departure, following distance and lane warnings
- **Parking mode:** recording mode and sensitivity

Image quality mode is shown but cannot be changed here, because changing it formats the card. Change it on the camera.

## Compatibility

Only the CSD-790FHG is supported. The settings layout was mapped for firmware V0.4.4.

## File format

`__SYSTEM.CFG` is 64 bytes. Bytes `0x00`–`0x0F` hold the model name, padded with zeros. Each setting is one byte, and there is no checksum. The editor leaves bytes it does not list unchanged.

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

## Disclaimer

This is an unofficial project, not made or endorsed by Cellstar. No Cellstar software or manuals are included. Product names belong to their owners. Use at your own risk.

## License

[MIT](LICENSE)
