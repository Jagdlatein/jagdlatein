// The existing StrictMode fixture isolates all HTTP, weather, storage and GPS.
// Load only its helpers so the original test cases are not registered twice.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');
const file = path.join(__dirname, 'test-revier-map-layer.cjs');
const source = fs.readFileSync(file, 'utf8'), end = source.indexOf('\ntest(');
assert.ok(end > 0);
const { fixture, territory, nativeProps } = new Function('require', 'module', '__dirname',
  source.slice(0, end) + '\nreturn { fixture, territory, nativeProps };'
)(createRequire(file), { exports: {} }, __dirname);

const panel = h => h.container.querySelector('aside[aria-label="Kartenwerkzeuge"]');
const row = (h, kind) => panel(h).querySelector('label[data-revier-layer="' + kind + '"]');
const input = (h, kind) => row(h, kind).querySelector(':scope > input[type="checkbox"]');
const count = (h, kind) => row(h, kind).querySelector('[data-revier-layer-count]').textContent.trim();

async function open(t, options = {}) {
  const h = await fixture(t, options);
  if (!options.selectionPreview) await h.reply(h.pending());
  await h.click('Nur Grenzen anzeigen');
  h.button('Kartenwerkzeuge').focus();
  await h.click('Kartenwerkzeuge');
  assert.ok(panel(h));
  return h;
}

test('A click anywhere on the layer label toggles the layer without changing its record count or the active territory', async t => {
  const observations = [{ id: 'far', species: 'Reh', count: 6, position: [8.3, 47.02], observedAt: '2026-11-29T07:00:00.000Z', note: '' }];
  const h = await open(t, { territory: territory({ observations }) });
  const before = structuredClone(h.props.territory), requests = h.requests.length;
  assert.equal(panel(h).querySelectorAll('label[data-revier-layer]').length, 4);
  for (const kind of ['others', 'official', 'facilities', 'observations']) {
    assert.ok(input(h, kind).checked);
    assert.ok(row(h, kind).querySelector('span[data-revier-layer-label]').textContent.trim());
  }
  assert.equal(count(h, 'others'), '2', 'Both neighbours count, including the off-screen one');
  assert.equal(count(h, 'facilities'), '1', 'Do not count facilities in neighbouring territories');
  assert.equal(count(h, 'observations'), '1', 'Count records, including off-screen ones, rather than animals');
  assert.ok(h.findPath('EIGENES-NACHBARREVIER'));
  await h.act(() => row(h, 'others').click());
  assert.equal(h.findPath('EIGENES-NACHBARREVIER'), undefined);
  assert.ok(h.findPath('MULTI-ORIGINAL'));
  await h.act(() => row(h, 'facilities').querySelector('[data-revier-layer-count]').click());
  assert.equal(h.container.querySelectorAll('button.marker').length, 0);
  await h.click('Kartenwerkzeuge schliessen');
  assert.equal(h.window.document.activeElement, h.button('Kartenwerkzeuge'));
  await h.click('Kartenwerkzeuge');
  for (const kind of ['others', 'facilities']) assert.equal(input(h, kind).checked, false);
  assert.equal(count(h, 'others'), '2');
  assert.equal(count(h, 'facilities'), '1');
  assert.equal(input(h, 'observations').checked, true);
  await h.act(() => row(h, 'facilities').querySelector('[data-revier-layer-label]').click());
  assert.equal(h.container.querySelectorAll('button.marker').length, 1);
  assert.equal(h.requests.length, requests);
  assert.deepEqual(h.props.territory, before);
  assert.equal(h.selected.length + h.created.length, 0);
});

test('Opening map tools focuses the close button and Escape from a checkbox returns focus to the trigger', async t => {
  const h = await open(t), trigger = h.button('Kartenwerkzeuge');
  assert.equal(h.window.document.activeElement, h.button('Kartenwerkzeuge schliessen'));
  assert.equal(trigger.getAttribute('aria-expanded'), 'true');
  const box = input(h, 'official');
  box.focus();
  const escape = new h.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
  await h.act(() => box.dispatchEvent(escape));
  assert.equal(escape.defaultPrevented, true);
  assert.equal(panel(h), null);
  assert.equal(trigger.getAttribute('aria-expanded'), 'false');
  assert.equal(h.window.document.activeElement, trigger);
});

test('A regional preview offers the official layer only and no private layer counts', async t => {
  const h = await open(t, { selectionPreview: true });
  assert.ok(input(h, 'official'));
  for (const kind of ['others', 'facilities', 'observations']) assert.equal(row(h, kind), null);
  assert.equal(panel(h).querySelectorAll('input[type="checkbox"]').length, 1);
  assert.equal(h.requests.length, 0);
});

for (const situation of ['close and reopen', 'raw URL change', 'unmount']) {
  test('Retained checkbox, close and Escape handlers are inert after ' + situation, async t => {
    const h = await open(t);
    const change = nativeProps(input(h, 'official')).onChange;
    const close = nativeProps(h.button('Kartenwerkzeuge schliessen')).onClick;
    const escape = nativeProps(panel(h)).onKeyDown;
    if (situation === 'close and reopen') {
      await h.click('Kartenwerkzeuge schliessen');
      await h.click('Kartenwerkzeuge');
    } else if (situation === 'raw URL change') h.setPath(h.props.routePath + '#changed');
    else await h.unmount();
    const current = panel(h), focused = h.window.document.activeElement, requests = h.requests.length;
    let touched = 0;
    await h.act(() => {
      change({ get target() { touched++; return { checked: false }; } });
      escape({ key: 'Escape', preventDefault() { touched++; }, stopPropagation() { touched++; } });
      close();
    });
    assert.equal(touched, 0);
    assert.equal(panel(h), current);
    if (current) assert.equal(input(h, 'official').checked, true);
    assert.equal(h.window.document.activeElement, focused);
    assert.equal(h.requests.length, requests);
    assert.equal(h.selected.length + h.created.length, 0);
  });
}
