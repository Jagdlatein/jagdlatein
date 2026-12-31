const { crc32, deflateRawSync } = require('node:zlib');
const wgs = 'GEOGCS["GCS_WGS_1984",DATUM["D_WGS_1984",SPHEROID["WGS_1984",6378137.0,298.257223563]],PRIMEM["Greenwich",0.0],UNIT["Degree",0.0174532925199433]]';
const square = (x = 8.2, y = 48.1, s = 0.1) => [[x,y], [x,y+s], [x+s,y+s], [x+s,y], [x,y]];

function file(rings = [square()]) {
  const points = rings.flat();
  const out = Buffer.alloc(152 + 4 * rings.length + 16 * points.length);
  out.writeInt32BE(9994, 0);
  out.writeInt32BE(out.length / 2, 24);
  out.writeInt32LE(1000, 28);
  out.writeInt32LE(5, 32);
  out.writeInt32BE(1, 100);
  out.writeInt32BE((out.length - 108) / 2, 104);
  out.writeInt32LE(5, 108);
  out.writeInt32LE(rings.length, 144);
  out.writeInt32LE(points.length, 148);
  for (const [i, fn] of [Math.min, Math.min, Math.max, Math.max].entries()) {
    const value = fn(...points.map(p => p[i % 2]));
    for (const base of [36, 112]) out.writeDoubleLE(value, base + 8 * i);
  }
  let pos = 0;
  for (const [i, ring] of rings.entries()) {
    out.writeInt32LE(pos, 152 + 4 * i);
    for (const [x, y] of ring) {
      const offset = 152 + 4 * rings.length + 16 * pos++;
      out.writeDoubleLE(x, offset);
      out.writeDoubleLE(y, offset + 8);
    }
  }
  return out;
}


// Generate all records locally. The reader is responsible for the ZIP,
// not for parsing the synthetic SHP and PRJ payloads in these fixtures.
function zip(files, comment = '') {
  const locals = [], directory = [];
  let cursor = 0;
  for (const { name, content = '', stored = false, descriptor, extra = Buffer.alloc(0),
    compressed, check, flags = 0, size, attrs = 0, version = 20 } of files) {
    const raw = Buffer.from(name), data = Buffer.from(content);
    const body = compressed ?? (stored ? data : deflateRawSync(data));
    const values = Buffer.alloc(12);
    values.writeUInt32LE(check ?? crc32(data), 0);
    values.writeUInt32LE(body.length, 4);
    values.writeUInt32LE(size ?? data.length, 8);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50);
    local.writeUInt16LE(version, 4);
    local.writeUInt16LE(0x800 | flags | (descriptor ? 8 : 0), 6);
    local.writeUInt16LE(stored ? 0 : 8, 8);
    if (!descriptor) values.copy(local, 14);
    local.writeUInt16LE(raw.length, 26);
    local.writeUInt16LE(extra.length, 28);
    const header = Buffer.alloc(46);
    header.writeUInt32LE(0x02014b50);
    local.copy(header, 6, 4);
    values.copy(header, 16);
    header.writeUInt32LE(attrs, 38);
    header.writeUInt32LE(cursor, 42);
    directory.unshift(header, raw, extra);
    const tail = descriptor === 'signed' ? Buffer.concat([Buffer.from('504b0708','hex'), values]) :
      descriptor ? values : Buffer.alloc(0);
    locals.push(local, raw, extra, body, tail);
    cursor += local.length + raw.length + extra.length + body.length + tail.length;
  }
  const index = Buffer.concat(directory), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(index.length, 12);
  end.writeUInt32LE(cursor, 16);
  end.writeUInt16LE(Buffer.byteLength(comment), 20);
  return Buffer.concat([...locals, index, end, Buffer.from(comment)]);
}

module.exports = { zip, file, square, wgs };
