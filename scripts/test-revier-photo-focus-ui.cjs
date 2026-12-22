// Exercise the actual helper and recognition component together. Images,
// browser storage and every HTTP request here are isolated test doubles.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { createLoader, local } = require('./helpers/project-module.cjs');
const { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM || path.join(process.env.TEMP, 'jagdlatein-page-menu-dom/node_modules/jsdom'));
const React = local('react');
const { getRevierPhotoCrop } = createLoader()('lib/revier-photo-storage.js');
const blob = name => new Blob([name], { type: 'image/jpeg' });
const reply = value => ({ status: 200, ok: true, json: async () => value });
const success = title => reply({ ok: true, result: { status: 'suggestion', title, answer: 'Lerntext', notice: 'Hinweis' } });
function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}

async function run(check) {
  const dom = new JSDOM('<div id="host"></div>', { url: 'https://jagdlatein.invalid/fotohelfer' });
  const { window } = dom, { document } = window;
  const host = document.getElementById('host');
  const preparations = [], saves = [], requests = [], urls = new Set();
  let nextURL = 0;
  class LocalURL extends URL {
    static createObjectURL() {
      const url = 'blob:synthetic-' + (++nextURL);
      urls.add(url);
      return url;
    }
    static revokeObjectURL(url) { urls.delete(url); }
  }
  const backend = {
    crop: async job => job.result,
    recognition: async () => success('Ergebnis nur für diese Auswahl'),
  };
  const fetch = async (url, init = {}) => {
    requests.push({ url, ...init });
    return init.method === 'POST' ? backend.recognition() : reply({ available: true, configured: true, dailyLimit: 5 });
  };
  const storage = {
    getRevierPhotoCrop,
    async prepareRevierPhoto(file, options) {
      const result = { blob: blob('prepared-' + preparations.length), width: 1200, height: 800 };
      const job = { file, focus: options?.focus ? { ...options.focus } : null, result };
      preparations.push(job);
      return job.focus ? backend.crop(job) : result;
    },
    async saveRevierObservation(record) { saves.push(record); },
    async listRevierObservations() { return []; },
    getRevierPhotoErrorMessage: () => 'Ausschnitt fehlgeschlagen',
  };
  const originals = new Map();
  window.fetch = fetch;
  window.URL = LocalURL;
  for (const [key, value] of Object.entries({ window, document, navigator: window.navigator, URL: LocalURL,
    fetch, IS_REACT_ACT_ENVIRONMENT: true })) {
    originals.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  }
  const one = selector => {
    const element = host.querySelector(selector);
    assert.ok(element, selector);
    return element;
  };
  const button = label => [...host.querySelectorAll('button')].find(b => b.textContent.trim() === label);
  const recognize = () => button('Foto mit OpenAI erkennen');
  const click = async element => {
    assert.ok(element && !element.disabled, 'Expected an available control');
    await React.act(async () => element.click());
  };
  const h = {
    window, host, backend, preparations, saves, one, button, click, recognize,
    posts: () => requests.filter(request => request.method === 'POST'),
    async select(file) {
      const input = one('input[type=file]:not([capture])');
      assert.equal(input.disabled, false);
      Object.defineProperty(input, 'files', { configurable: true, value: [file] });
      await React.act(async () => input.dispatchEvent(new window.Event('change', { bubbles: true })));
    },
    zoom: n => click(one('[data-photo-zoom="' + n + '"]')),
    // A separate act boundary lets the focus effect install its debounce first.
    settleCrop: () => React.act(async () => { await new Promise(resolve => setTimeout(resolve, 235)); }),
    async note(value) {
      const field = one('#photo-observed-note');
      const details = field.closest('details');
      if (details && !details.open) await click(details.querySelector('summary'));
      Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set.call(field, value);
      await React.act(async () => field.dispatchEvent(new window.Event('input', { bubbles: true })));
    },
  };
  let root;
  try {
    const Helper = createLoader({
      '../lib/revier-photo-storage': storage,
      'next/link': ({ href, children }) => React.createElement('a', { href }, children),
      './LearningToolLayout': ({ children }) => React.createElement('main', null, children),
    })('components/RevierPhotoHelper.js').default;
    root = local('react-dom/client').createRoot(host);
    await React.act(async () => root.render(React.createElement(Helper)));
    await check(h);
    for (const request of requests) {
      assert.equal(request.url, '/api/fotohelfer/recognize');
      if (request.method === 'POST') {
        assert.equal(request.headers['X-Jagdlatein-Photo-Consent'], 'openai-v1');
        assert.ok(preparations.some(job => job.result.blob === request.body));
      } else assert.equal(request.body, undefined, 'Readiness checks have no image');
    }
  } finally {
    if (root) await React.act(async () => root.unmount());
    dom.window.close();
    for (const [key, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
  assert.equal(urls.size, 0, 'All local previews are released');
}

test('Tapping the image selects a 2x detail from the original. Only explicit recognition sends the cropped copy', () => run(async h => {
  const original = blob('tap');
  await h.select(original);
  assert.deepEqual([...h.host.querySelectorAll('button[data-photo-zoom]')].map(b => b.dataset.photoZoom), ['1', '2', '3']);
  const frame = h.one('button[data-photo-focus]'), image = frame.querySelector('img');
  assert.equal(h.one('[data-photo-zoom][aria-pressed=true]').dataset.photoZoom, '1');
  const fullPreview = image.src;
  frame.getBoundingClientRect = image.getBoundingClientRect = () => new h.window.DOMRect(10, 20, 300, 200);
  await React.act(async () => image.dispatchEvent(new h.window.MouseEvent('click', {
    bubbles: true, detail: 1, clientX: 85, clientY: 170,
  })));
  assert.equal(h.one('[data-photo-zoom][aria-pressed=true]').dataset.photoZoom, '2');
  const marker = frame.querySelector('span[aria-hidden=true]').style;
  assert.deepEqual([marker.left, marker.top, marker.width, marker.height], ['0%', '50%', '50%', '50%']);
  assert.ok(!h.recognize() || h.recognize().disabled, 'Full frame must not remain armed during cropping');
  await h.settleCrop();
  assert.equal(h.preparations.length, 2);
  const crop = h.preparations[1];
  assert.equal(h.one('[data-photo-focus] img').src, fullPreview);
  assert.equal(crop.file, original);
  assert.match(h.host.textContent, /nur den markierten Ausschnitt/);
  assert.notEqual(h.one('img[alt="Gewählter Ausschnitt für die Bilderkennung"]').src, fullPreview);
  assert.deepEqual(crop.focus, { x: 0.25, y: 0.75, zoom: 2 });
  assert.equal(h.posts().length, 0);
  await h.click(h.recognize());
  assert.equal(h.posts().length, 1);
  assert.equal(h.posts()[0].body, crop.result.blob);
  assert.match(h.host.textContent, /Ergebnis nur für diese Auswahl/);
  await h.zoom(1);
  assert.equal(h.one('[data-photo-zoom][aria-pressed=true]').dataset.photoZoom, '1');
  assert.equal(frame.querySelector('span[aria-hidden=true]'), null);
  assert.equal(h.host.querySelector('img[alt="Gewählter Ausschnitt für die Bilderkennung"]'), null);
  assert.doesNotMatch(h.host.textContent, /nur den markierten Ausschnitt/);
  assert.doesNotMatch(h.host.textContent, /Ergebnis nur für diese Auswahl/);
  assert.equal(h.preparations.length, 2);
  assert.equal(h.posts().length, 1);
  await h.click(h.recognize());
  assert.equal(h.posts()[1].body, h.preparations[0].result.blob);
}));

test('Arrow keys move the 3x focus, rapid changes coalesce, and the journal keeps the full copy and private note', () => run(async h => {
  await h.select(blob('keyboard'));
  await h.note('Nur im Tagebuch');
  await h.zoom(2);
  await h.zoom(3);
  const frame = h.one('button[data-photo-focus]');
  for (const key of ['ArrowRight', 'ArrowUp']) {
    await React.act(async () => frame.dispatchEvent(new h.window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })));
  }
  await h.settleCrop();
  assert.equal(h.preparations.length, 2);
  const { focus } = h.preparations[1];
  assert.equal(focus.zoom, 3);
  assert.ok(focus.x > 0.5 && focus.y < 0.5);
  assert.equal(h.one('#photo-observed-note').value, 'Nur im Tagebuch');
  assert.equal(h.saves.length, 0);
  await h.click(h.one('button[type=submit]'));
  assert.equal(h.saves.length, 1);
  assert.equal(h.saves[0].photo, h.preparations[0].result.blob);
  assert.equal(h.saves[0].note, 'Nur im Tagebuch');
  assert.equal(h.posts().length, 0);
}));

test('A late crop belonging to a replaced photo cannot become the next recognition input', () => run(async h => {
  const late = deferred();
  h.backend.crop = async job => { await late.promise; return job.result; };
  await h.select(blob('first'));
  await h.zoom(3);
  await h.settleCrop();
  assert.equal(h.preparations[1].focus.zoom, 3);
  const next = blob('replacement');
  await h.select(next);
  await React.act(async () => late.resolve());
  assert.equal(h.preparations[2].file, next);
  assert.equal(h.preparations[2].focus, null);
  assert.equal(h.posts().length, 0);
  await h.click(h.recognize());
  assert.equal(h.posts()[0].body, h.preparations[2].result.blob);
}));

test('A failed crop never silently switches to sending the full photo', () => run(async h => {
  h.backend.crop = async () => { throw Error('private-error'); };
  await h.select(blob('failure'));
  await h.zoom(2);
  await h.settleCrop();
  assert.ok(h.one('[role=alert]').textContent);
  assert.doesNotMatch(h.host.textContent, /private-error/);
  assert.ok(!h.recognize() || h.recognize().disabled);
  assert.equal(h.posts().length, 0);
  await h.zoom(1);
  assert.equal(h.posts().length, 0);
  await h.click(h.recognize());
  assert.equal(h.posts()[0].body, h.preparations[0].result.blob);
}));

test('Changing focus aborts the previous explicit recognition and ignores its late success', () => run(async h => {
  const late = deferred();
  h.backend.recognition = () => late.promise;
  await h.select(blob('pending'));
  try {
    await h.click(h.recognize());
    assert.equal(h.posts().length, 1);
    await h.zoom(2);
    assert.equal(h.posts()[0].signal.aborted, true);
  } finally {
    await React.act(async () => late.resolve(success('Überholter Treffer')));
  }
  await h.settleCrop();
  assert.doesNotMatch(h.host.textContent, /Überholter Treffer/);
  assert.equal(h.posts().length, 1);
  assert.ok(h.recognize());
}));

test('Out-of-order completion of two crops keeps only the last requested detail', () => run(async h => {
  const slow = deferred();
  h.backend.crop = async job => {
    if (job.focus.zoom === 2) await slow.promise;
    return job.result;
  };
  await h.select(blob('one photo, two crops'));
  await h.zoom(2);
  await h.settleCrop();
  await h.zoom(3);
  await h.settleCrop();
  assert.deepEqual(h.preparations.map(p => p.focus?.zoom), [undefined, 2, 3]);
  await React.act(async () => slow.resolve());
  assert.equal(h.posts().length, 0);
  await h.click(h.recognize());
  assert.equal(h.posts()[0].body, h.preparations[2].result.blob);
}));
