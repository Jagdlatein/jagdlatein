const test = require('node:test');
const assert = require('node:assert/strict');
const { zip } = require('./helpers/revier-shape-fixture.cjs');
const { createLoader } = require('./helpers/project-module.cjs');
const { readShapeZip } = createLoader()('lib/revier-shape-zip.js');

const shp = { name: 'Süd/Revier.shp', content: Buffer.from([0, 255, 128, 27]) };
const prj = { name: 'Süd/Revier.PRJ', content: '\ufeffGEOGCS["WGS 84"]\r\n' };

test('stored and raw Deflate, either descriptor, folders and comments, without inflating unrelated content', async () => {
  const files = [{ name:'Süd/', stored:true, attrs:16 }, shp, prj,
    { name:'Süd/Revier.dbf', compressed:Buffer.from([255]), size:2000000 }];
  for (const descriptor of [null, 'signed', 'unsigned']) {
    for (const stored of [false, true]) {
      const raw = zip(files.map(f => f === shp || f === prj ? { ...f, stored, descriptor } : f), 'Hinweis');
      const buffer = stored ? raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length) : raw;
      const result = await readShapeZip(buffer);
      assert.deepEqual(result, { shp: new Uint8Array(shp.content), prj: prj.content.trim() });
    }
  }
});

test('reject unsafe paths, aliases, symlinks and missing or ambiguous pairs', async () => {
  for (const name of ['../bad','./bad','/bad','a//b','C:/bad','a\\b','a\0b','a./x','a /x']) {
    await assert.rejects(readShapeZip(zip([shp, prj, { name }])), /Dateipfad/);
  }
  for (const files of [[shp], [prj], [shp, prj, shp], [shp, prj, { ...prj, name:'z.prj' }],
    [shp, prj, { ...shp, name:'other/foo.shp' }], [shp, { ...prj, name:'Nord/Revier.prj' }],
    [shp, { ...prj, name:'Süd/Andere.prj' }], [shp, prj, { name:'a', attrs:0xa0000000 }]]) {
    await assert.rejects(readShapeZip(zip(files)), /ZIP/);
  }
});

test('check declared limits before inflation and stop on actual output beyond the declared length', async () => {
  const exact = zip([{ ...shp, content:Buffer.alloc(256 * 1024) }, { ...prj, content:'A'.repeat(8192) }]);
  const result = await readShapeZip(exact);
  assert.equal(result.shp.length, 256 * 1024);
  assert.equal(result.prj.length, 8192);
  await assert.rejects(readShapeZip(new ArrayBuffer(1024 * 1024 + 1)), /1 MiB/);
  await assert.rejects(readShapeZip(zip([{ ...shp, size:262145 }, prj])), /256 KiB/);
  await assert.rejects(readShapeZip(zip([shp, { ...prj, size:8193 }])), /8 KiB/);
  await assert.rejects(readShapeZip(zip([{ ...shp, content:Buffer.alloc(2 * 1024 * 1024), size:8 }, prj])), /beschädigt/);
  await assert.rejects(readShapeZip(zip([{ ...shp, size:99 }, prj])), /beschädigt/);
});

test('reject encrypted, ZIP64, corrupted members and unreadable projection text', async () => {
  for (const [change, reason] of [[{ flags:1 }, /unverschlüsselt/], [{ version:45 }, /ZIP64/],
    [{ extra:Buffer.from('01000000','hex') }, /ZIP64/], [{ size:0xffffffff }, /ZIP64/],
    [{ extra:Buffer.from('0100','hex') }, /beschädigt/], [{ check:123 }, /Prüfsumme/],
    [{ stored:true, check:123 }, /Prüfsumme/], [{ compressed:Buffer.from([255]) }, /beschädigt/]]) {
    await assert.rejects(readShapeZip(zip([{ ...shp, ...change }, prj])), reason);
  }
  await assert.rejects(readShapeZip(zip([shp, { ...prj, check:123 }])), /Prüfsumme/);
  await assert.rejects(readShapeZip(zip([shp, { ...prj, content:'A\0B' }])), /PRJ/);
  await assert.rejects(readShapeZip(zip([shp, { ...prj, content:Buffer.from([255]) }])), /UTF-8/);
});

test('central and local records must agree and physical records cannot overlap or leave gaps', async () => {
  const raw = zip([{ ...shp, descriptor:'signed' }, prj]);
  const index = raw.readUInt32LE(raw.length - 6), descriptor = raw.indexOf(Buffer.from('504b0708','hex'));
  for (const offset of [0, 6, 8, 14, 26, 28, 30, descriptor, descriptor + 9, index, index + 42, raw.length - 6]) {
    const bad = Buffer.from(raw);
    bad[offset] ^= 1;
    await assert.rejects(readShapeZip(bad), /ZIP/);
  }
  for (const bad of [Buffer.alloc(0), raw.subarray(0, -1), Buffer.concat([raw, Buffer.of(0)])]) {
    await assert.rejects(readShapeZip(bad), /ZIP/);
  }
});

test('a stale import cannot return data after a stream read, and the caller cannot mutate a pending archive', async () => {
  const raw = zip([shp, prj]);
  let live = true;
  const pending = readShapeZip(raw, () => live);
  live = false;
  await assert.rejects(pending, /aktuell/);
  await assert.rejects(readShapeZip(raw, () => false), /aktuell/);
  const snapshot = readShapeZip(raw);
  raw.fill(0);
  assert.deepEqual((await snapshot).shp, new Uint8Array(shp.content));
});
