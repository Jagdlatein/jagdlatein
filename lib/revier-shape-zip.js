// Local ZIP32 reader. Inspect every header, but inflate only the selected pair.
const MAX_ZIP = 1024 * 1024, MAX_SHP = 256 * 1024, MAX_PRJ = 8 * 1024;
const PAIR = 'Bitte genau eine SHP-Datei und eine gleichnamige PRJ-Datei im selben ZIP-Ordner auswählen.';
const INVALID = 'Das Shape-ZIP ist beschädigt oder nicht eindeutig. Bitte die Dateien erneut als ZIP exportieren.';
const ZIP64 = 'ZIP64 wird nicht unterstützt. Bitte ein einfaches ZIP bis 1 MiB verwenden.';

function check(valid, message = INVALID) {
  if (!valid) throw new Error(message);
}

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function decode(bytes, message) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { throw new Error(message); }
}

function fileName(raw, flags) {
  // Old ZIPs can use local code pages. Keep non-UTF8 path bytes distinct.
  const name = flags & 0x800 ? decode(raw, INVALID) : new TextDecoder('windows-1252').decode(raw);
  const path = name.endsWith('/') ? name.slice(0, -1) : name;
  check(!/[\x00-\x1f\x7f\\:*?"<>|\u202a-\u202e\u2066-\u2069]/.test(path) &&
    path.split('/').every(part => part && !/[. ]$/.test(part)), 'Das ZIP enthält einen unzulässigen Dateipfad.');
  return path.normalize('NFC');
}

function readDirectory(bytes) {
  const view = new DataView(bytes.buffer);
  const u16 = at => view.getUint16(at, true);
  const u32 = at => view.getUint32(at, true);
  let end = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 65535); i--) {
    if (u32(i) !== 0x06054b50 || i + 22 + u16(i + 20) !== bytes.length) continue;
    check(end < 0);
    end = i;
  }
  check(end >= 0);
  const total = u16(end + 10), size = u32(end + 12), start = u32(end + 16);
  check(total !== 65535 && start !== 0xffffffff && size !== 0xffffffff &&
    (end < 20 || u32(end - 20) !== 0x07064b50), ZIP64);
  check(!u16(end + 4) && !u16(end + 6) && u16(end + 8) === total && start + size === end);

  function extras(at, limit, raw, path) {
    while (at < limit) {
      check(at + 4 <= limit);
      const tag = u16(at), length = u16(at + 2);
      at += 4;
      check(at + length <= limit);
      check(tag !== 1, ZIP64);
      check(tag !== 0x9901 && tag !== 0x0017, 'Bitte ein unverschlüsseltes ZIP verwenden.');
      // A second Unicode name must not identify a different path.
      if (tag === 0x7075) {
        check(length >= 6 && bytes[at] === 1 && u32(at + 1) === crc32(raw) &&
          fileName(bytes.subarray(at + 5, at + length), 0x800) === path);
      }
      at += length;
    }
  }

  const entries = [], seen = new Set(), pair = {};
  let at = start;
  for (let i = 0; i < total; i++) {
    check(at + 46 <= end && u32(at) === 0x02014b50);
    const flags = u16(at + 8), method = u16(at + 10), crc = u32(at + 16);
    const packed = u32(at + 20), length = u32(at + 24), local = u32(at + 42);
    const nameEnd = at + 46 + u16(at + 28), extraEnd = nameEnd + u16(at + 30);
    const next = extraEnd + u16(at + 32);
    check(next <= end && u16(at + 34) === 0);
    check(!((flags & 0x2041) || method === 99), 'Bitte ein unverschlüsseltes ZIP verwenden.');
    check(![packed, length, local].includes(0xffffffff) && u16(at + 6) < 45, ZIP64);
    check((method === 0 || method === 8) && !(flags & ~(method === 8 ? 0x80e : 0x808)),
      'Bitte das ZIP ohne Komprimierung oder mit Deflate erstellen.');
    check((method !== 0 || packed === length) && local + 30 + packed <= start);
    const raw = bytes.subarray(at + 46, nameEnd), path = fileName(raw, flags);
    const directory = raw.at(-1) === 47, attrs = u32(at + 38), kind = (attrs >>> 16) & 0xf000;
    check(!kind || kind === (directory ? 0x4000 : 0x8000));
    check(directory ? !length : !(attrs & 16));
    extras(nameEnd, extraEnd, raw, path);
    const key = path.toLowerCase();
    check(!seen.has(key), PAIR);
    seen.add(key);
    const entry = { raw, path, flags, method, crc, packed, length, local };
    entries.push(entry);
    if (!directory && /\.(shp|prj)$/.test(key)) {
      const ext = key.slice(-3);
      check(!pair[ext] && path.slice(0, -4).split('/').at(-1), PAIR);
      check(length > 0 && packed > 0, 'Die SHP- oder PRJ-Datei ist leer.');
      check(length <= (ext === 'shp' ? MAX_SHP : MAX_PRJ), 'Die SHP-Datei darf höchstens 256 KiB und die PRJ-Datei höchstens 8 KiB gross sein.');
      pair[ext] = entry;
    }
    at = next;
  }
  check(at === end);
  check(pair.shp && pair.prj && pair.shp.path.slice(0, -4) === pair.prj.path.slice(0, -4), PAIR);

  // Physical ordering can differ from central directory ordering. Require an
  // exact partition so hidden local records and overlapping members fail.
  entries.sort((a, b) => a.local - b.local);
  check(entries[0].local === 0);
  for (const [index, entry] of entries.entries()) {
    const { raw, path, flags, method, crc, packed, length, local } = entry;
    const limit = entries[index + 1]?.local ?? start;
    check(local + 30 <= limit && u32(local) === 0x04034b50);
    check(u16(local + 4) < 45, ZIP64);
    check(u16(local + 6) === flags && u16(local + 8) === method && u16(local + 26) === raw.length);
    const nameEnd = local + 30 + raw.length;
    entry.offset = nameEnd + u16(local + 28);
    const after = entry.offset + packed;
    check(after <= limit && raw.every((byte, i) => byte === bytes[local + 30 + i]));
    extras(nameEnd, entry.offset, raw, path);
    const descriptor = flags & 8;
    const matches = (offset, placeholders) => [crc, packed, length].every((n, i) => {
      const value = u32(offset + 4 * i);
      return value === n || (placeholders && value === 0);
    });
    check(matches(local + 14, descriptor));
    if (descriptor) {
      check(limit - after === 12 || (limit - after === 16 && u32(after) === 0x08074b50));
      check(matches(limit - 12, false));
    } else check(after === limit);
  }
  return pair;
}

async function inflate(input, length, guard) {
  let stream;
  try { stream = new DecompressionStream('deflate-raw'); }
  catch { throw new Error('Dieser Browser kann das ZIP nicht entpacken. Bitte ein ZIP ohne Komprimierung verwenden.'); }
  let offset = 0;
  // Bound even one native decompression step if the declared size is false.
  const source = new ReadableStream({
    pull(controller) {
      guard();
      if (offset === input.length) return controller.close();
      const chunk = input.subarray(offset, offset + 256);
      offset += chunk.length;
      controller.enqueue(chunk);
    }
  });
  const reader = source.pipeThrough(stream).getReader(), output = new Uint8Array(length);
  let written = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      guard();
      if (done) break;
      check(written + value.length <= length);
      output.set(value, written);
      written += value.length;
    }
    check(written === length);
    return output;
  } catch {
    await reader.cancel().catch(() => {});
    guard();
    throw new Error(INVALID);
  } finally { reader.releaseLock(); }
}

export async function readShapeZip(buffer, current = () => true) {
  const guard = () => check(current(), 'Der Import ist nicht mehr aktuell. Bitte das ZIP erneut auswählen.');
  guard();
  check(buffer instanceof ArrayBuffer || ArrayBuffer.isView(buffer));
  check(buffer.byteLength <= MAX_ZIP, 'Bitte ein Shape-ZIP bis 1 MiB auswählen.');
  const bytes = (ArrayBuffer.isView(buffer) ? new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength) : new Uint8Array(buffer)).slice();
  const pair = readDirectory(bytes);
  async function extract({ offset, packed, length, method, crc }) {
    guard();
    const input = bytes.subarray(offset, offset + packed);
    const data = method === 0 ? input.slice() : await inflate(input, length, guard);
    guard();
    check(crc32(data) === crc, 'Die ZIP-Prüfsumme stimmt nicht. Bitte die Datei neu exportieren.');
    return data;
  }
  const prj = decode(await extract(pair.prj), 'Bitte eine PRJ-Datei als UTF-8-Text verwenden.').trim();
  check(prj && !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(prj), 'Die PRJ-Datei enthält keinen lesbaren Text.');
  const shp = await extract(pair.shp);
  guard();
  return { shp, prj };
}
