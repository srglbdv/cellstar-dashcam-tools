"use strict";
// The 64 bytes of __SYSTEM.CFG, without any page around them: name at 0x00-0x0F, then one byte per setting.
const Config = {
  SIZE: 64,
  header: bytes => String.fromCharCode(...bytes.slice(0, 16)).replace(/\0+$/, ""),
  cameraFor: bytes => bytes.length === Config.SIZE ? CAMERAS.find(c => c.header === Config.header(bytes)) : undefined,
  settings: camera => camera.groups.flatMap(group => group.settings)
    .map(setting => ({ ...setting, off: Number(setting.offset) })),
  // Both return a changed copy. Bytes we don't map are carried over untouched.
  with(bytes, off, value) { const copy = bytes.slice(); copy[off] = value; return copy; },
  // A factory value of null is not known, so that byte stays as it is.
  withFactory(bytes, camera) {
    const copy = bytes.slice();
    for (const { off, readOnly, factory } of Config.settings(camera)) if (!readOnly && factory !== null) copy[off] = factory;
    return copy;
  },
};
