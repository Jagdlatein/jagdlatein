const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

// Synthetic JPEG headers and recording doubles only. No image files, storage
// or network are available to the module in this context.
const source = fs.readFileSync(path.join(__dirname, "../lib/revier-photo-storage.js"), "utf8");
function jpeg(width, height, exif = false) {
  const bytes = [255, 216];
  if (exif) bytes.push(255, 225, 0, 8, 69, 120, 105, 102, 0, 0);
  bytes.push(255, 192, 0, 11, 8, height >> 8, height & 255, width >> 8, width & 255, 1, 1, 17, 0, 255, 217);
  return new Blob([Uint8Array.from(bytes)], { type: "image/jpeg" });
}

function setup(width = 4000, height = 3000, oversizedAttempts = 0) {
  const calls = { inputs: [], released: [], draws: [], encodings: [] };
  const URL = {
    createObjectURL(file) { calls.inputs.push(file); return "blob:synthetic"; },
    revokeObjectURL(url) { calls.released.push(url); },
  };
  class Image {
    constructor() { this.naturalWidth = width; this.naturalHeight = height; calls.image = this; }
    set src(value) { this.url = value; if (value) queueMicrotask(() => this.onload()); }
  }
  const document = { createElement(tag) {
    assert.equal(tag, "canvas");
    const canvas = {
      getContext(type, options) {
        assert.equal(type, "2d");
        assert.equal(options.alpha, false);
        assert.equal(options.colorSpace, "srgb");
        return {
          fillRect() {},
          drawImage(image, ...args) { assert.equal(image, calls.image); calls.draws.push(args); },
        };
      },
      toBlob(callback, type, quality) {
        assert.equal(type, "image/jpeg");
        calls.encodings.push(quality);
        callback(calls.encodings.length <= oversizedAttempts
          ? new Blob([new Uint8Array(3 * 1024 * 1024 + 1)], { type })
          : jpeg(canvas.width, canvas.height));
      },
    };
    calls.canvas = canvas;
    return canvas;
  } };
  const api = vm.runInNewContext(source.replace(/export /g, "") +
    "\n({getRevierPhotoCrop, prepareRevierPhoto, inspectRevierPhotoBytes})",
    { Blob, Uint8Array, Image, document, URL, clearTimeout, setTimeout });
  return { ...api, calls };
}

test("Full frame, centred and edge crops return the same bounded pixel rectangles for preview and export", () => {
  const { getRevierPhotoCrop: crop } = setup();
  assert.deepEqual({ ...crop(1200, 900) }, { x: 0, y: 0, width: 1200, height: 900 });
  assert.deepEqual({ ...crop(1200, 900, null) }, { x: 0, y: 0, width: 1200, height: 900 });
  assert.deepEqual({ ...crop(1200, 900, { x: 0.5, y: 0.5, zoom: 2 }) }, { x: 300, y: 225, width: 600, height: 450 });
  assert.deepEqual({ ...crop(1200, 900, { x: 0, y: 1, zoom: 3 }) }, { x: 0, y: 600, width: 400, height: 300 });
  assert.deepEqual({ ...crop(1200, 900, { x: 0.99, y: 0.01, zoom: 3 }) }, { x: 800, y: 0, width: 400, height: 300 });
  for (const [width, height] of [[1, 1], [1, 23], [1001, 761], [3001, 4001], [10000, 5000]]) {
    for (const zoom of [2, 3]) for (const x of [0, 0.36, 0.9, 1]) for (const y of [0, 0.84, 1]) {
      const box = crop(width, height, { x, y, zoom });
      assert.ok(Object.values(box).every(Number.isInteger));
      assert.ok(box.x >= 0 && box.width >= 1 && box.x + box.width <= width);
      assert.ok(box.y >= 0 && box.height >= 1 && box.y + box.height <= height);
      assert.ok(box.x <= x * width && box.x + box.width >= x * width);
      assert.ok(box.y <= y * height && box.y + box.height >= y * height);
    }
  }
});

test("Invalid focus never decodes, draws or substitutes the full photograph", async () => {
  const { prepareRevierPhoto, getRevierPhotoCrop, calls } = setup();
  const file = jpeg(4000, 3000), valid = { x: 0.5, y: 0.5, zoom: 2 };
  for (const focus of [false, 0, [], {}, "centre", { x: 0.5, y: 0.5 },
    ...[-0.1, 1.01, "0", NaN, Infinity, null, undefined].flatMap(value => [{ ...valid, x: value }, { ...valid, y: value }]),
    ...[0, 1, 2.5, 4, "2", NaN].map(zoom => ({ ...valid, zoom }))]) {
    assert.throws(() => getRevierPhotoCrop(4000, 3000, focus), { code: "INVALID_CROP" });
    await assert.rejects(prepareRevierPhoto(file, { focus }), { code: "INVALID_CROP" });
  }
  assert.equal(calls.inputs.length, 0);
  assert.equal(calls.draws.length, 0);
});

test("No focus preserves the original full-frame draw and output sizing", async () => {
  for (const options of [undefined, {}, { focus: null }]) {
    const { prepareRevierPhoto, calls } = setup();
    const out = await prepareRevierPhoto(jpeg(4000, 3000), options);
    assert.deepEqual(calls.draws, [[0, 0, 1600, 1200]]);
    assert.equal(out.width, 1600);
    assert.equal(out.height, 1200);
  }
});

test("Focus uses the original decoded orientation before resizing, even if the selection changes while decoding", async () => {
  const { prepareRevierPhoto, inspectRevierPhotoBytes, calls } = setup(3000, 4000);
  const original = jpeg(4000, 3000, true);
  const focus = { x: 1, y: 0, zoom: 2 };
  const pending = prepareRevierPhoto(original, { focus });
  focus.x = 0;
  focus.zoom = 3;
  const result = await pending;
  assert.deepEqual(calls.inputs, [original]);
  assert.deepEqual(calls.draws, [[1500, 0, 1500, 2000, 0, 0, 1200, 1600]]);
  assert.deepEqual([result.width, result.height], [1200, 1600]);
  assert.notEqual(result.blob, original);
  assert.equal(inspectRevierPhotoBytes(await result.blob.arrayBuffer()).hasMetadata, false);
  assert.equal(inspectRevierPhotoBytes(await original.arrayBuffer()).hasMetadata, true);
  assert.deepEqual(calls.released, ["blob:synthetic"]);
  assert.equal(calls.image.url, "");
  assert.deepEqual([calls.canvas.width, calls.canvas.height], [1, 1]);
});

test("A small 3x crop is never enlarged and the existing size fallback stays bounded", async () => {
  const focus = { x: 0.5, y: 0.5, zoom: 3 };
  for (const oversized of [0, 1, 2]) {
    const { prepareRevierPhoto, calls } = setup(900, 600, oversized);
    const task = prepareRevierPhoto(jpeg(900, 600), { focus });
    if (oversized === 2) await assert.rejects(task, { code: "IMAGE_PREPARATION_FAILED" });
    else assert.equal((await task).width, 300);
    assert.deepEqual(calls.draws, [[300, 200, 300, 200, 0, 0, 300, 200]]);
    assert.deepEqual(calls.encodings, oversized ? [0.86, 0.72] : [0.86]);
    assert.equal(calls.image.url, "");
    assert.deepEqual([calls.canvas.width, calls.canvas.height], [1, 1]);
  }
});

test("Cropping cannot bypass image validation or the full decoded pixel limit", async () => {
  const { getRevierPhotoCrop, prepareRevierPhoto, calls } = setup(10000, 5001);
  const focus = { x: 1, y: 0, zoom: 3 };
  assert.throws(() => getRevierPhotoCrop(0, 10, focus), { code: "INVALID_FILE" });
  assert.throws(() => getRevierPhotoCrop(10000, 5001, focus), { code: "IMAGE_TOO_LARGE" });
  await assert.rejects(prepareRevierPhoto(new Blob(["invalid"]), { focus }), { code: "INVALID_FILE" });
  await assert.rejects(prepareRevierPhoto(jpeg(10000, 5001), { focus }), { code: "IMAGE_TOO_LARGE" });
  assert.equal(calls.inputs.length, 0);
  await assert.rejects(prepareRevierPhoto(jpeg(4000, 3000), { focus }), { code: "IMAGE_TOO_LARGE" });
  assert.equal(calls.draws.length, 0);
  assert.equal(calls.image.url, "");
  assert.deepEqual(calls.released, ["blob:synthetic"]);
});
