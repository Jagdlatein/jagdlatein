// StrictMode ReactDOM with synthetic map callbacks and keyboard events only.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');

// Reuse the isolated map harness without registering its own test cases.
const file = path.join(__dirname, 'test-revier-map-territory-choice.cjs');
const source = fs.readFileSync(file, 'utf8');
const end = source.indexOf('\ntest(');
assert.ok(end > 0);
const { fixture, catalogue, exact, selection } = new Function('require', '__dirname',
  source.slice(0, end) + '\nreturn { fixture, catalogue, exact, selection };'
)(createRequire(file), __dirname);

async function type(h, field, value) {
  const w = h.dom.window;
  await h.act(() => {
    Object.getOwnPropertyDescriptor(w.HTMLInputElement.prototype, 'value').set.call(field, value);
    field.dispatchEvent(new w.Event('input', { bubbles: true }));
  });
  assert.equal(field.value, value);
}

function moveCamera(map, callback) {
  const view = { ...map.view, center: [map.view.center[0] + .001, map.view.center[1]] };
  if (callback === 'onViewChange') map.onViewChange(view);
  else map.onOrientationChange({ heading: 12, supported: true, known: true, view });
}

async function editBoundaryName(t) {
  const name = 'Synthetic long original name '.repeat(4).trim();
  const body = catalogue({ rows: [{ id: '1', name, kind: 'territory', status: 'ready' }] });
  const h = await fixture(t, { body, zhRecords: [['1', name, 1]] });
  await h.tap();
  const before = h.google;
  await h.click('Dieses Revier öffnen');
  const field = selection(h).querySelector('form input');
  assert.ok(field);
  await type(h, field, 'Testrevier');
  return { h, name, field, before };
}

for (const callback of ['onViewChange', 'onOrientationChange']) {
  test('A camera update during boundary name input preserves the draft and focus (' + callback + ')', async t => {
    const { h, name, field, before } = await editBoundaryName(t);
    const calls = h.calls.length;
    for (const map of [before, h.google]) {
      await h.act(() => moveCamera(map, callback));
      assert.ok(selection(h)?.querySelector('form input') === field, 'The same editor must remain mounted');
      assert.equal(h.dom.window.document.activeElement, field);
      assert.equal(field.value, 'Testrevier');
    }
    assert.equal(h.choices.length + h.navigations.length, 0);
    assert.equal(h.calls.length, calls);
    await type(h, field, 'Testrevier Süd');
    await h.click('Revier öffnen');
    assert.equal(h.choices.length, 1);
    assert.equal(h.choices[0].name, 'Testrevier Süd');
    assert.equal(h.choices[0].entry.name, name);
  });
}

for (const reason of ['cancel', 'external panel']) {
  test('Leaving the editor restores map movement without adopting a draft (' + reason + ')', async t => {
    const { h, field, before } = await editBoundaryName(t);
    if (reason === 'cancel') {
      await h.click('Zur Reviergrenze');
      await h.click('Reviergrenze schliessen');
    } else {
      await h.render({ externalPanelOpen: true });
      await h.render({ externalPanelOpen: false });
    }
    assert.equal(field.isConnected, false);
    assert.equal(selection(h), null);
    assert.equal(h.google.session, before.session);
    assert.equal(h.google.disabled, false);
    const lon = h.google.view.center[0];
    await h.act(() => moveCamera(h.google, 'onViewChange'));
    assert.ok(Math.abs(h.google.view.center[0] - lon - .001) < 1e-8);
    assert.equal(h.choices.length + h.navigations.length, 0);
  });
}

for (const reason of ['composing', 'already handled']) {
  test('Place search ignores ' + reason + ' Escape and still closes on plain Escape', async t => {
    const h = await fixture(t);
    await h.click('Ort suchen');
    const field = h.container.querySelector('#revier-place-query');
    assert.ok(field);
    const calls = h.calls.length;
    await type(h, field, 'Testort');
    const escape = isComposing => new h.dom.window.KeyboardEvent('keydown',
      { key: 'Escape', bubbles: true, cancelable: true, isComposing });
    const ignored = escape(reason === 'composing');
    if (reason === 'already handled') ignored.preventDefault();
    await h.act(() => field.dispatchEvent(ignored));
    assert.ok(h.container.querySelector('#revier-place-query') === field, 'Search must remain open');
    assert.equal(h.dom.window.document.activeElement, field);
    assert.equal(field.value, 'Testort');
    assert.equal(ignored.defaultPrevented, reason === 'already handled');
    const close = escape(false);
    await h.act(() => field.dispatchEvent(close));
    assert.equal(close.defaultPrevented, true);
    assert.equal(h.container.querySelector('#revier-place-query'), null);
    assert.equal(h.dom.window.document.activeElement, exact(h.container, 'Ort suchen'));
    assert.equal(h.choices.length + h.navigations.length, 0);
    assert.equal(h.calls.length, calls);
  });
}
