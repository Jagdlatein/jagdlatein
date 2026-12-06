'use strict';
// Run from the project's scripts directory with its assigned dependency tree.
// Ordinary require resolution supports a reviewed dependency junction; no SDK doubles.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// A missed provider/network path must fail rather than reach an actual socket.
const denied = () => { throw new Error('Offline dependency regression forbids network access'); };
const net = require('node:net');
const tls = require('node:tls');
const dgram = require('node:dgram');
net.connect = net.createConnection = net.Socket.prototype.connect = denied;
net.Server.prototype.listen = denied;
tls.connect = denied;
dgram.Socket.prototype.send = denied;
globalThis.fetch = denied;
process.env.NEXT_TELEMETRY_DISABLED = '1';

function ownResolved(name) {
  const filename = fs.realpathSync(require.resolve(name));
  const runtime = path.resolve(__dirname, '..');
  const assignedModules = fs.realpathSync(path.join(runtime, 'node_modules'));
  const relative = path.relative(assignedModules, filename);
  assert(relative && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative), 'Dependency must resolve in this runtime: ' + name);
  return filename;
}
const Driver = require(ownResolved('websocket-driver'));
function capture(driver) {
  const events = { messages: [], errors: [], closes: [], output: [], opens: 0 };
  driver.on('message', event => events.messages.push(event.data));
  driver.on('error', error => events.errors.push(error));
  driver.on('close', event => events.closes.push(event));
  driver.on('open', () => events.opens++);
  driver.io.on('data', bytes => events.output.push(Buffer.from(bytes)));
  return events;
}
function handshake(extra = []) {
  return Buffer.from([
    'GET /offline-only HTTP/1.1', 'Host: isolated.invalid',
    'Connection: Upgrade', 'Upgrade: websocket',
    'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==', 'Sec-WebSocket-Version: 13', ...extra, '', ''
  ].join('\r\n'));
}
function maskedFrame(payload, opcode = 1, declaredLength = payload.length) {
  assert(Buffer.isBuffer(payload) && payload.length <= 64);
  assert(Number.isSafeInteger(declaredLength) && declaredLength >= payload.length && declaredLength <= 125);
  const mask = Buffer.from([0x11, 0x22, 0x33, 0x44]);
  const output = Buffer.alloc(6 + payload.length);
  output[0] = 0x80 | opcode;
  output[1] = 0x80 | declaredLength;
  mask.copy(output, 2);
  for (let i = 0; i < payload.length; i++) output[6 + i] = payload[i] ^ mask[i % 4];
  return output;
}
function server(maxLength = 64) {
  const driver = Driver.server({ maxLength });
  const events = capture(driver);
  driver.on('connect', () => driver.start());
  return { driver, events };
}

test('RFC6455 roundtrip supports UTF8, binary and a complete close handshake without sockets', () => {
  const client = Driver.client('ws://isolated.invalid/offline-only', { maxLength: 64 });
  const endpoint = server(64);
  const clientEvents = capture(client);
  const wire = [];
  client.io.on('data', bytes => wire.push([endpoint.driver, Buffer.from(bytes)]));
  endpoint.driver.io.on('data', bytes => wire.push([client, Buffer.from(bytes)]));
  const drain = () => {
    let steps = 0;
    while (wire.length) {
      assert(++steps <= 16, 'Finite in-memory exchange');
      const [recipient, bytes] = wire.shift();
      assert(bytes.length <= 512);
      recipient.parse(bytes);
    }
  };
  assert.equal(client.start(), true);
  drain();
  assert.equal(clientEvents.opens, 1);
  assert.equal(endpoint.events.opens, 1);
  assert.equal(client.text('Grüße'), true);
  assert.equal(client.binary(Buffer.from([0, 1, 255])), true);
  drain();
  assert.equal(endpoint.events.messages[0], 'Grüße');
  assert.deepEqual(endpoint.events.messages[1], Buffer.from([0, 1, 255]));
  assert.equal(endpoint.driver.text('verstanden'), true);
  drain();
  assert.deepEqual(clientEvents.messages, ['verstanden']);
  assert.equal(client.close('fertig', 1000), true);
  drain();
  assert.equal(clientEvents.closes.length, 1);
  assert.equal(endpoint.events.closes.length, 1);
  assert.equal(clientEvents.closes[0].code, 1000);
  assert.equal(endpoint.events.closes[0].code, 1000);
  assert.deepEqual(clientEvents.errors, []);
  assert.deepEqual(endpoint.events.errors, []);
});

test('RFC6455 accepts HTTP upgrade headers and the first small frame in one input buffer', () => {
  const endpoint = server(64);
  const input = Buffer.concat([handshake(), maskedFrame(Buffer.from('first'))]);
  assert(input.length < 256);
  assert.doesNotThrow(() => endpoint.driver.parse(input));
  assert.equal(endpoint.events.opens, 1);
  assert.deepEqual(endpoint.events.messages, ['first']);
  assert.deepEqual(endpoint.events.errors, []);
  endpoint.driver.close();
});

test('RFC6455 enforces maxLength after its local close without allocating the advertised payload', () => {
  const endpoint = server(32);
  endpoint.driver.parse(handshake());
  assert.equal(endpoint.events.opens, 1);
  assert.equal(endpoint.driver.close('done', 1000), true);
  // Only seven actual bytes, declaring a 33-byte frame against a 32-byte limit.
  // No flood, huge allocation, socket, timer or process-memory assertion.
  const smallInput = maskedFrame(Buffer.from([0]), 2, 33);
  assert.equal(smallInput.length, 7);
  assert.doesNotThrow(() => endpoint.driver.parse(smallInput));
  assert.equal(endpoint.events.errors.length, 1);
  assert.match(endpoint.events.errors[0].message, /length too large/i);
  assert.equal(endpoint.events.closes.length, 1);
  assert.equal(endpoint.events.closes[0].code, 1009);
  assert.deepEqual(endpoint.events.messages, []);
});

for (const draft of [75, 76]) {
  test('Legacy draft' + draft + ' remains rejected by default', () => {
    const endpoint = server(64);
    const fields = ['GET /offline-only HTTP/1.1', 'Host: isolated.invalid', 'Connection: Upgrade', 'Upgrade: WebSocket'];
    if (draft === 76) fields.push('Sec-WebSocket-Key1: 12 34', 'Sec-WebSocket-Key2: 56 78');
    const headers = Buffer.from([...fields, '', ''].join('\r\n'));
    const body = draft === 76 ? Buffer.from('12345678') : Buffer.alloc(0);
    assert.doesNotThrow(() => endpoint.driver.parse(Buffer.concat([headers, body])));
    assert.equal(endpoint.events.opens, 0);
    assert.equal(endpoint.events.closes.length, 1);
    assert.equal(endpoint.events.errors.length, 1);
    assert.match(Buffer.concat(endpoint.events.output).toString('utf8'), /^HTTP\/1\.1 400 /);
    assert.deepEqual(endpoint.events.messages, []);
  });
}

test('Runtime imports preserve Firebase messaging and Vercel exports without initialization or provider calls', () => {
  const app = require(ownResolved('firebase-admin/app'));
  const messaging = require(ownResolved('firebase-admin/messaging'));
  const functions = require(ownResolved('@vercel/functions'));
  assert.deepEqual(app.getApps(), []);
  assert.equal(typeof app.initializeApp, 'function');
  assert.equal(typeof messaging.getMessaging, 'function');
  assert.equal(typeof functions.waitUntil, 'function');
  assert.equal(typeof functions.getDeadline, 'function');
  assert.deepEqual(app.getApps(), []);
});

test('Runtime cross-spawn runs one fixed local Node executable with separate arguments', () => {
  const crossSpawn = require(ownResolved('cross-spawn'));
  const result = crossSpawn.sync(process.execPath, ['-e', 'process.stdout.write("dependency-child-ok\\n")'], {
    shell: false, windowsHide: true, timeout: 3000, maxBuffer: 1024, encoding: 'utf8',
    env: {
      SystemRoot: 'C:/Windows', WINDIR: 'C:/Windows', SystemDrive: 'C:',
      COMSPEC: 'C:/Windows/System32/cmd.exe',
      PATH: [path.dirname(process.execPath), 'C:/Windows/System32', 'C:/Windows'].join(path.delimiter),
      NODE_ENV: 'test', TZ: 'UTC'
    }
  });
  assert.equal(result.error, null);
  assert.equal(result.status, 0);
  assert.equal(result.signal, null);
  assert.equal(result.stdout, 'dependency-child-ok\n');
  assert.equal(result.stderr, '');
});

test('Runtime Next entry and platform SWC perform an in-memory TypeScript transform', () => {
  const next = ownResolved('next/package.json');
  assert.equal(JSON.parse(fs.readFileSync(next)).name, 'next');
  assert(fs.statSync(ownResolved('next/dist/bin/next')).isFile());
  const swc = require(ownResolved('next/dist/build/swc'));
  const transformed = swc.transformSync('const value: number = 3; export default value;', {
    filename: 'offline-smoke.ts', jsc: { parser: { syntax: 'typescript' }, target: 'es2022' }, module: { type: 'commonjs' }
  });
  assert.equal(typeof transformed.code, 'string');
  assert.match(transformed.code, /value/);
  assert.doesNotMatch(transformed.code, /: number/);
});

test('Runtime Sharp native binding encodes and decodes a two-pixel in-memory PNG', async () => {
  const sharp = require(ownResolved('sharp'));
  const png = await sharp(Buffer.from([255, 0, 0, 0, 255, 0]), { raw: { width: 2, height: 1, channels: 3 } }).png().toBuffer();
  assert(png.length > 8 && png.length < 1024);
  assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  const decoded = await sharp(png).raw().toBuffer({ resolveWithObject: true });
  assert.equal(decoded.info.width, 2);
  assert.equal(decoded.info.height, 1);
  assert.equal(decoded.info.channels, 3);
  assert.deepEqual(decoded.data, Buffer.from([255, 0, 0, 0, 255, 0]));
});
