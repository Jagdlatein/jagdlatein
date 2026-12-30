import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { RevierError } from './revier-server';
import index from './revier-regional-index.json';
import outlines from './revier-outline-index.json';

const limit = 2 * 1024 * 1024;
const unavailable = () => new RevierError('REVIER_REGION_UNAVAILABLE', 503, 'Der geprüfte Kartenstand ist derzeit nicht verfügbar.');
const invalid = () => new RevierError('REVIER_REGION_INVALID', 400, 'Diese Kartenseite ist nicht verfügbar.');

// Derive every path from the bundled index. Never use a request parameter as a filename.
const pages = new Map();
function registerPages(index, directory) {
  for (const [source, data] of Object.entries(index)) {
    if (!/^[a-z0-9-]+$/.test(source) || !Array.isArray(data?.pages)) continue;
    pages.set(source, data.pages.map((pin, ordinal) => Object.freeze({
      filename: path.join(process.cwd(), directory, source, ordinal + '.json'),
      bytes: pin?.bytes, sha256: pin?.sha256,
    })));
  }
}
registerPages(index, 'data/geodata/regional-v1');
registerPages(outlines, 'data/geodata/outlines-v1');

export function selectRegionalPage(params) {
  if (!(params instanceof URLSearchParams) || params.size !== 2 || !params.has('source') || !params.has('page')) throw invalid();
  const source = params.get('source');
  const raw = params.get('page');
  if (!/^(0|[1-9][0-9]*)$/.test(raw) || !Number.isSafeInteger(Number(raw))) throw invalid();
  const ordinal = Number(raw);
  if (!pages.get(source)?.[ordinal]) throw invalid();
  return { source, ordinal };
}

export async function readRegionalPage({ source, ordinal }, assertActive) {
  if (!Number.isSafeInteger(ordinal) || ordinal < 0) throw invalid();
  const pin = pages.get(source)?.[ordinal];
  if (!pin) throw invalid();
  if (!Number.isSafeInteger(pin.bytes) || pin.bytes < 1 || pin.bytes > limit ||
      typeof pin.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(pin.sha256)) throw unavailable();
  assertActive();
  const file = await fs.open(pin.filename, 'r');
  try {
    assertActive();
    const stat = await file.stat();
    assertActive();
    if (!stat.isFile() || stat.size !== pin.bytes) throw unavailable();

    // One extra byte detects growth since stat. Hash and return precisely the same bytes.
    const buffer = Buffer.alloc(pin.bytes + 1);
    let position = 0;
    while (position < buffer.length) {
      const remaining = buffer.length - position;
      const { bytesRead } = await file.read(buffer, position, remaining, position);
      assertActive();
      if (!Number.isSafeInteger(bytesRead) || bytesRead < 0 || bytesRead > remaining) throw unavailable();
      if (bytesRead === 0) break;
      position += bytesRead;
    }
    const body = buffer.subarray(0, position);
    if (position !== pin.bytes || createHash('sha256').update(body).digest('hex') !== pin.sha256) throw unavailable();
    return body;
  } finally {
    await file.close();
  }
}
