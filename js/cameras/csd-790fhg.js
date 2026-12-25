// One file per camera model: what is where inside its __SYSTEM.CFG.
// Visible text lives in js/lang/; the Japanese here is what the camera itself shows.
// Kept as plain JSON so tools/build.py can read it too.
CAMERAS.push({
"header": "CSD-790FHG",
"firmware": "0.4.4",
"features": ["viewer", "settings"],
"summary": {
  "en": "A Cellstar dash cam with a front camera and a separate rear camera, sold in Japan. Its menu is in Japanese only. Here you can read and change its settings in English, and play its recordings with speed, map and G-sensor data.",
  "ru": "Видеорегистратор Cellstar с передней и отдельной задней камерой, продаётся в Японии. Меню есть только на японском. Здесь можно прочитать и изменить его настройки на русском и смотреть записи вместе со скоростью, картой и данными G-сенсора."
},
"preview": {"screen": "0x29", "rear": "0x26", "brightness": "0x27", "icons": "0x2a"},
"groups": [
  {"key": "recording", "ja": "録画", "settings": [
    {"offset": "0x15", "key": "cameraMode", "ja": "カメラ設定", "options": "cameraMode", "factory": 3,
     "jaOptions": ["ノーマル", "HDR", "ナイトビジョン", "HDR+ナイトビジョン 1", "HDR+ナイトビジョン 2", "HDR+ナイトビジョン 3"]},
    {"offset": "0x1e", "key": "recordingMode", "ja": "録画モード", "options": "recordingMode", "factory": 1,
     "jaOptions": ["常時", "常時＋イベント"]},
    {"offset": "0x18", "key": "gSensor", "ja": "3Gセンサー感度", "options": "sens", "factory": 4},
    {"offset": "0x17", "key": "audio", "ja": "音声録音", "options": "onoff", "factory": 0},
    {"offset": "0x1d", "key": "overlay", "ja": "インポーズ記録", "options": "onoff", "factory": 0},
    {"offset": "0x21", "key": "gps", "ja": "位置情報取得", "options": "onoff", "factory": 0}
  ]},
  {"key": "screen", "ja": "画面と音", "settings": [
    {"offset": "0x29", "key": "screen", "ja": "画面表示", "options": "screen", "factory": 0,
     "jaOptions": ["オン", "オン 時計", "オン 速度", "オフ", "オールオフ"]},
    {"offset": "0x2a", "key": "icons", "ja": "アイコン表示", "options": "onoff", "factory": 0},
    {"offset": "0x26", "key": "rearDisplay", "ja": "別体カメラ表示", "options": "rearDisplay", "factory": 0,
     "jaOptions": ["オン", "オン 優先", "オフ", "メイン"]},
    {"offset": "0x27", "key": "brightness", "ja": "画面明るさ", "options": "brightness", "factory": 0},
    {"offset": "0x28", "key": "dimmer", "ja": "ディマー", "options": "onoff", "factory": 0},
    {"offset": "0x1c", "key": "voice", "ja": "ボイス", "options": "onoff", "factory": 0},
    {"offset": "0x16", "key": "volume", "ja": "音量調整", "options": "volume", "factory": 1},
    {"offset": "0x2c", "key": "videoOut", "ja": "V-OUT", "options": "onoff", "factory": 1}
  ]},
  {"key": "gps", "ja": "GPSおしらせ機能", "note": true, "settings": [
    {"offset": "0x34", "key": "speedCameras", "ja": "取締機", "options": "onoff", "factory": 0},
    {"offset": "0x2e", "key": "wrongWay", "ja": "高速道逆走注意エリア", "options": "onoff", "factory": 0},
    {"offset": "0x2f", "key": "zone30", "ja": "ゾーン30", "options": "onoff", "factory": 0},
    {"offset": "0x30", "key": "accidentAreas", "ja": "事故多発エリア", "options": "onoff", "factory": 0},
    {"offset": "0x31", "key": "accidentRoads", "ja": "事故多発路線", "options": "onoff", "factory": 0},
    {"offset": "0x32", "key": "elementary", "ja": "小学校", "options": "onoff", "factory": 1},
    {"offset": "0x33", "key": "juniorHigh", "ja": "中学校", "options": "onoff", "factory": 1}
  ]},
  {"key": "assist", "ja": "安全運転支援機能", "note": true, "settings": [
    {"offset": "0x22", "key": "departure", "ja": "前車発車警告", "options": "onoff", "factory": 1},
    {"offset": "0x23", "key": "following", "ja": "車間距離保持警告", "options": "speed", "factory": 7},
    {"offset": "0x24", "key": "lane", "ja": "車線逸脱警告", "options": "speed", "factory": 7},
    {"offset": "0x25", "key": "warningSound", "ja": "警告音", "options": "onoff", "factory": 0}
  ]},
  {"key": "parking", "ja": "パーキングモード", "settings": [
    {"offset": "0x1f", "key": "parkingMode", "ja": "パーキングモード", "options": "parkingMode", "factory": 2,
     "jaOptions": ["オン 常時", "オン モーション", "オン 常時＋イベント", "オン モーション＋イベント", "オフ"]},
    {"offset": "0x20", "key": "parkingSensor", "ja": "パーキングモード感度", "options": "sens", "factory": 4}
  ]},
  {"key": "image", "ja": "画像モード", "settings": [
    {"offset": "0x10", "key": "imageMode", "ja": "画像モード設定", "options": "imageMode", "factory": 0, "readOnly": true,
     "jaOptions": ["高画質", "標準", "長時間", "カスタム"]}
  ]}
]
});
