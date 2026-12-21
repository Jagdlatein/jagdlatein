// Independent real Main/Canvas ReactDOM regressions with synthetic records,
// account responses and callbacks only. No provider, SDK, GPS or real user data.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { createRequire } = require('node:module');
function fixtureOnly(name, stop, exported) { const file = path.join(__dirname, name), source = fs.readFileSync(file, 'utf8'), end = source.indexOf(stop), module = { exports: {} }; assert.ok(end > 0, 'Fixture-only prefix: ' + name); new Function('require', 'module', 'exports', '__dirname', source.slice(0, end) + '\nmodule.exports={' + exported + '};')(createRequire(file), module, module.exports, path.dirname(file)); return module.exports; }
const { fixture: mainFixture, dto, settings, A, B } = fixtureOnly('test-revier-ui-dom.cjs', '\ntest(', 'fixture,dto,settings,A,B');
const { fixture: mapFixture } = fixtureOnly('test-revier-map-cleanup.cjs', '\ntest(', 'fixture');
const nativeProps = node => node?.[Object.keys(node).find(key => key.startsWith('__reactProps$'))];
const deferred = () => { let resolve, reject; const promise = new Promise((a,b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };
const boundary = () => ({ type: 'Polygon', coordinates: [[[8,47],[8.01,47],[8.01,47.01],[8,47.01],[8,47]]] });
const facility = (extra = {}) => ({ id: 'shared', name: 'Synthetic seat', type: 'hochsitz', position: [8.005,47.005], note: 'Original facility note', ...extra });
const observation = () => ({ id: 'shared', species: 'Synthetic roe', count: 2, observedAt: '2026-11-28T12:00:00.000Z', position: [8.005,47.005], note: 'Keep independent sighting' });
function sampleSettings() { const value = settings(); value.territories = value.territories.map(item => ({ ...item, region: 'BE', boundary: boundary() })); value.territories[0].facilities = [facility(), facility({ id: 'other', name: 'Other seat', position: [8.008,47.008], note: 'Keep other facility' })]; value.territories[0].observations = [observation()]; value.territories[1].facilities = [facility({ name: 'Same ID in other territory' })]; return value; }
const puts = h => h.calls.filter(call => call.options.method === 'PUT');
const exactButton = (root, label) => { const found = [...root.querySelectorAll('button')].filter(node => node.getAttribute('aria-label') === label || node.textContent.trim() === label); assert.equal(found.length, 1, label); return found[0]; };
const click = (h, label, scope = h.container) => h.act(() => exactButton(scope, label).dispatchEvent(new (h.dom?.window || h.window).MouseEvent('click', { bubbles: true, cancelable: true })));
const selected = h => h.container.querySelector('aside[aria-label="Ausgewählte Karteneinträge"]');
const editor = h => h.container.querySelector('[data-map-entry-panel]');
const entryArticle = (h, name = 'Synthetic seat') => { const found = [...selected(h).querySelectorAll('article')].filter(node => node.querySelector('strong')?.textContent === name); assert.equal(found.length, 1, name); return found[0]; };
const findField = (root, label) => { const found = [...root.querySelectorAll('label')].filter(node => node.textContent.trim().startsWith(label)); assert.equal(found.length, 1, label); const input = found[0].querySelector('input,select,textarea'); assert.ok(input); return input; };
const fill = (h, label, value, scope = h.container) => h.act(() => nativeProps(findField(scope, label)).onChange({ target: { value } }));
const submit = (h, scope = editor(h)) => h.act(() => nativeProps(scope.querySelector('form')).onSubmit({ preventDefault() {} }));
async function readyMain(t, query = { revier: 'wald' }, value = sampleSettings()) { const h = await mainFixture(t, { query }); await h.ready(value); await h.sources(); return h; }
async function openCluster(h) { await click(h, '2 Einträge an diesem Ort anzeigen'); assert.ok(selected(h)); assert.equal(selected(h).querySelectorAll('article').length, 2); return entryArticle(h); }
async function explicitSave(h) { const save = exactButton(h.container, 'Im Konto speichern'); await h.act(() => nativeProps(save).onClick()); assert.equal(puts(h).length, 1); const request = puts(h)[0]; assert.equal(request.options.headers['X-Jagdlatein-Revier-Account'], A); assert.equal(request.options.headers['X-Jagdlatein-Revier-Revision'], '3'); const sent = JSON.parse(request.options.body); assert.ok(h.core.normalizeRevierSettings(sent)); await h.respond(request, dto(sent, A, 4)); return sent; }
async function readyMap(t, options = {}) { const edits = [], removals = [], area = { id: 'synthetic', name: 'Synthetic action forest', country: 'CH', region: 'BE', boundary: boundary(), facilities: [facility()], observations: [] }; const h = await mapFixture(t, { initial: { territory: area, onEditFacility: record => { edits.push(record); return true; }, onRemoveFacility: record => { removals.push(record); return true; }, ...options } }); return { ...h, edits, removals }; }

test('Tapping a real clustered marker exposes typed facility and sighting actions in the same panel', async t => {
  const original = sampleSettings(), initial = JSON.stringify(original), h = await readyMain(t, { revier: 'wald' }, original), address = h.dom.window.location.href, article = await openCluster(h);
  assert.ok(exactButton(article, 'Einrichtung Synthetic seat verschieben')); assert.ok(exactButton(article, 'Einrichtung Synthetic seat bearbeiten')); assert.ok(exactButton(article, 'Einrichtung Synthetic seat entfernen')); assert.ok(exactButton(selected(h), 'Einrichtung hinzufügen'));
  const sighting = [...selected(h).querySelectorAll('article')].find(node => node.querySelector('small')?.textContent === 'Eigene Sichtung'); assert.ok(sighting); assert.equal(sighting.querySelectorAll('button[aria-label="Sichtung Synthetic roe bearbeiten"], button[aria-label="Sichtung Synthetic roe entfernen"]').length, 2); assert.ok(exactButton(sighting, 'Koordinaten kopieren')); assert.ok(exactButton(sighting, 'Sichtung Synthetic roe verschieben')); assert.equal(sighting.querySelectorAll('button').length, 4); assert.ok(exactButton(sighting, 'Sichtung Synthetic roe bearbeiten')); assert.ok(exactButton(sighting, 'Sichtung Synthetic roe entfernen')); assert.equal(Boolean(editor(h)), false); assert.equal(puts(h).length, 0); assert.equal(h.navigations.length, 0); assert.equal(h.dom.window.location.href, address); assert.equal(JSON.stringify(original), initial);
});

test('Map Bearbeiten opens the existing editor with that facility only, and applying then explicitly saving retains the sighting and other territory', async t => {
  const original = sampleSettings(), before = JSON.stringify(original), h = await readyMain(t, { revier: 'wald' }, original); await openCluster(h); await click(h, 'Einrichtung Synthetic seat bearbeiten');
  assert.ok(editor(h)); assert.match(editor(h).querySelector('h2').textContent, /Eintrag bearbeiten/); assert.equal(Boolean(selected(h)), false); assert.equal(findField(editor(h), 'Bezeichnung').value, 'Synthetic seat'); assert.equal(findField(editor(h), 'Kommentar').value, 'Original facility note'); assert.doesNotMatch(editor(h).textContent, /Breitengrad|Längengrad|Koordinaten/); assert.equal(findField(editor(h), 'Eintrag').value, 'facility'); assert.equal(findField(editor(h), 'Eintrag').disabled, true); assert.equal(puts(h).length, 0);
  await fill(h, 'Bezeichnung', 'Edited seat', editor(h)); await fill(h, 'Kommentar', 'Changed only this facility', editor(h)); await submit(h); assert.equal(Boolean(editor(h)), false); assert.equal(puts(h).length, 0);
  const sent = await explicitSave(h); assert.deepEqual(sent.territories[0].facilities.find(item => item.id === 'shared').position, [8.005,47.005]); assert.equal(sent.territories[0].facilities.find(item => item.id === 'shared').name, 'Edited seat'); assert.equal(sent.territories[0].facilities.find(item => item.id === 'shared').note, 'Changed only this facility'); assert.deepEqual(sent.territories[0].observations, original.territories[0].observations); assert.deepEqual(sent.territories[1].facilities, original.territories[1].facilities); assert.equal(JSON.stringify(original), before); assert.equal(h.navigations.length, 0);
});

test('Map removal is an inline reversible choice until confirmed and removes exactly the facility from the draft before explicit save', async t => {
  const original = sampleSettings(), h = await readyMain(t, { revier: 'wald' }, original); let article = await openCluster(h); await click(h, 'Einrichtung Synthetic seat entfernen', article); article = entryArticle(h); assert.match(article.textContent, /Diese Einrichtung entfernen\?/); assert.equal(puts(h).length, 0);
  await click(h, 'Behalten', article); assert.doesNotMatch(entryArticle(h).textContent, /Diese Einrichtung entfernen\?/); await click(h, 'Einrichtung Synthetic seat entfernen'); await click(h, 'Entfernen bestätigen', entryArticle(h)); assert.equal(puts(h).length, 0);
  const sent = await explicitSave(h); assert.equal(sent.territories[0].facilities.some(item => item.id === 'shared'), false); assert.deepEqual(sent.territories[0].facilities, [original.territories[0].facilities[1]]); assert.deepEqual(sent.territories[0].observations, original.territories[0].observations); assert.deepEqual(sent.territories[1].facilities, original.territories[1].facilities); assert.equal(h.navigations.length, 0);
});

test('Einrichtung hinzufügen enters explicit placement, then only a chosen point opens a new-facility form with the default symbol name', async t => {
  const h = await readyMain(t), address = h.dom.window.location.href; await openCluster(h); await click(h, 'Einrichtung hinzufügen', selected(h)); assert.equal(Boolean(selected(h)), false); assert.equal(Boolean(editor(h)), false); assert.match(h.container.querySelector('.placingHint').textContent, /Ort auf der Karte wählen/); assert.equal(puts(h).length, 0);
  await click(h, 'Abbrechen', h.container.querySelector('.placingHint')); assert.equal(Boolean(editor(h)), false); await openCluster(h); await click(h, 'Einrichtung hinzufügen', selected(h)); await click(h, 'Mittelpunkt wählen'); assert.ok(editor(h)); assert.equal(findField(editor(h), 'Eintrag').value, 'facility'); assert.equal(findField(editor(h), 'Bezeichnung').value, 'Hochsitz'); assert.equal(findField(editor(h), 'Kommentar').value, ''); assert.doesNotMatch(editor(h).textContent, /Breitengrad|Längengrad|Koordinaten/); assert.equal(puts(h).length, 0);
  await fill(h, 'Bezeichnung', 'New deliberately placed seat', editor(h)); await submit(h); assert.equal(Boolean(editor(h)), false); const sent = await explicitSave(h); assert.equal(sent.territories[0].facilities.length, 3); const added = sent.territories[0].facilities.find(item => item.name === 'New deliberately placed seat'); assert.ok(added); assert.equal(added.position.length, 2); assert.ok(added.position.every(Number.isFinite)); assert.notEqual(added.id, 'shared'); assert.notEqual(added.id, 'other'); assert.equal(sent.territories[0].observations[0].id, 'shared'); assert.equal(h.dom.window.location.href, address); assert.equal(h.navigations.length, 0);
});

test('Standalone map actions are rendered only when their explicit callback is available', async t => {
  const h = await readyMap(t, { onEditFacility: undefined, onRemoveFacility: undefined, onCreateAt: undefined }); await h.click('Synthetic seat anzeigen'); const article = entryArticle(h); assert.equal(article.querySelectorAll('button[aria-label="Einrichtung Synthetic seat bearbeiten"], button[aria-label="Einrichtung Synthetic seat entfernen"]').length, 0); assert.ok(exactButton(article, 'Koordinaten kopieren')); assert.equal(article.querySelectorAll('button').length, 1); assert.equal([...selected(h).querySelectorAll('button')].some(node => node.textContent.trim() === 'Einrichtung hinzufügen'), false); assert.equal(h.edits.length + h.removals.length + h.created.length, 0);
});

test('A current standalone Edit delegates the exact facility object once and never substitutes a same-ID observation', async t => {
  const record = facility(), area = { id: 'synthetic', name: 'Synthetic action forest', country: 'CH', region: 'BE', boundary: boundary(), facilities: [record], observations: [observation()] }; const h = await readyMap(t, { territory: area }); await h.click('2 Einträge an diesem Ort anzeigen'); const article = entryArticle(h); await click(h, 'Einrichtung Synthetic seat bearbeiten', article); assert.equal(h.edits.length, 1); assert.ok(h.edits[0] === record); assert.equal(h.removals.length, 0); assert.equal(h.created.length, 0);
});

for (const action of ['edit','remove','add']) test(`A retained ${action} action cannot survive closing and reopening the same selected facility`, async t => {
  const h = await readyMap(t); await h.click('Synthetic seat anzeigen'); const label = action === 'edit' ? 'Einrichtung Synthetic seat bearbeiten' : action === 'remove' ? 'Einrichtung Synthetic seat entfernen' : 'Einrichtung hinzufügen', held = nativeProps(exactButton(action === 'add' ? selected(h) : entryArticle(h), label)).onClick;
  await h.click('Karteneinträge schliessen'); await h.click('Synthetic seat anzeigen'); await h.act(() => held()); assert.equal(h.edits.length + h.removals.length + h.created.length, 0); assert.ok(selected(h)); assert.equal(Boolean(h.container.querySelector('.placingHint')), false); assert.doesNotMatch(entryArticle(h).textContent, /Diese Einrichtung entfernen\?/);
});

for (const action of ['edit','remove','add']) test(`Replacing a facility with the same ID but new name and note blocks the old ${action} handler`, async t => {
  const h = await readyMap(t); await h.click('Synthetic seat anzeigen'); const label = action === 'edit' ? 'Einrichtung Synthetic seat bearbeiten' : action === 'remove' ? 'Einrichtung Synthetic seat entfernen' : 'Einrichtung hinzufügen', held = nativeProps(exactButton(action === 'add' ? selected(h) : entryArticle(h), label)).onClick;
  const replacement = facility({ name: 'Replacement seat', note: 'Replacement record is current' }); await h.render({ territory: { ...h.props.territory, facilities: [replacement] } }, () => held()); await h.act(() => held()); assert.equal(h.edits.length + h.removals.length + h.created.length, 0); assert.equal(Boolean(h.container.querySelector('.placingHint')), false); assert.match(h.container.textContent, /Replacement seat/);
});

for (const transition of ['raw-url','account','logout','unmount','disabled']) test(`Retained selected facility actions are inert after ${transition}`, async t => {
  const h = await readyMap(t); await h.click('Synthetic seat anzeigen'); const article = entryArticle(h), edit = nativeProps(exactButton(article, 'Einrichtung Synthetic seat bearbeiten')).onClick, remove = nativeProps(exactButton(article, 'Einrichtung Synthetic seat entfernen')).onClick, add = nativeProps(exactButton(selected(h), 'Einrichtung hinzufügen')).onClick;
  const retained = () => { edit(); remove(); add(); };
  if (transition === 'raw-url') h.window.history.replaceState({}, '', h.window.location.pathname + h.window.location.search + '#different');
  if (transition === 'account') await h.render({ accountKey: B }, retained);
  if (transition === 'logout') await h.act(() => { h.window.dispatchEvent(new h.window.Event('jagdlatein-logout')); retained(); });
  if (transition === 'unmount') await h.unmount(); if (transition === 'disabled') await h.render({ disabled: true }, retained);
  await h.act(retained); assert.equal(h.edits.length + h.removals.length + h.created.length, 0); assert.equal(Boolean(h.container.querySelector('.placingHint')), false);
});

test('A stale inline removal confirmation cannot delete a replacement record with the same ID', async t => {
  const h = await readyMap(t); await h.click('Synthetic seat anzeigen'); await click(h, 'Einrichtung Synthetic seat entfernen'); const confirm = nativeProps(exactButton(entryArticle(h), 'Entfernen bestätigen')).onClick;
  await h.render({ territory: { ...h.props.territory, facilities: [facility({ name: 'Fresh seat', note: 'Fresh note' })] } }, confirm); await h.act(confirm); assert.equal(h.removals.length, 0); assert.equal(h.edits.length, 0); assert.match(h.container.textContent, /Fresh seat/);
});

for (const result of ['false','reject']) test(`A pending edit is single-flight and ${result} retains current details for explicit retry`, async t => {
  const task = deferred(), calls = []; const h = await readyMap(t, { onEditFacility: record => { calls.push(record); return calls.length === 1 ? task.promise : true; } }); await h.click('Synthetic seat anzeigen'); const held = nativeProps(exactButton(entryArticle(h), 'Einrichtung Synthetic seat bearbeiten')).onClick;
  await h.act(() => { held(); held(); }); assert.equal(calls.length, 1); assert.ok(selected(h)); await h.act(() => result === 'false' ? task.resolve(false) : task.reject(Error('Synthetic edit rejected'))); assert.ok(selected(h)); assert.ok(selected(h).querySelector('[role="alert"]')); assert.equal(h.removals.length + h.created.length, 0); await click(h, 'Einrichtung Synthetic seat bearbeiten'); assert.equal(calls.length, 2);
});

test('A pending remove confirmation runs once and a rejected change preserves its current record for retry', async t => {
  const task = deferred(), calls = []; const h = await readyMap(t, { onRemoveFacility: record => { calls.push(record); return calls.length === 1 ? task.promise : true; } }); await h.click('Synthetic seat anzeigen'); await click(h, 'Einrichtung Synthetic seat entfernen'); const held = nativeProps(exactButton(entryArticle(h), 'Entfernen bestätigen')).onClick;
  await h.act(() => { held(); held(); }); assert.equal(calls.length, 1); await h.act(() => task.resolve(false)); assert.ok(selected(h)); assert.ok(selected(h).querySelector('[role="alert"]')); assert.equal(h.edits.length + h.created.length, 0); await click(h, 'Entfernen bestätigen', entryArticle(h)); assert.equal(calls.length, 2);
});

test('An obsolete pending edit failure cannot reopen details after the account changes', async t => {
  const task = deferred(), calls = []; const h = await readyMap(t, { onEditFacility: record => { calls.push(record); return task.promise; } }); await h.click('Synthetic seat anzeigen'); await click(h, 'Einrichtung Synthetic seat bearbeiten'); assert.equal(calls.length, 1); await h.render({ accountKey: B }); await h.act(() => task.reject(Error('Late old edit error'))); assert.equal(Boolean(selected(h)), false); assert.equal(h.container.textContent.includes('Late old edit error'), false); assert.equal(h.removals.length + h.created.length, 0);
});

test('A retained Behalten callback cannot dismiss a newer removal confirmation for the same facility', async t => {
  const h = await readyMap(t); await h.click('Synthetic seat anzeigen'); await click(h, 'Einrichtung Synthetic seat entfernen'); const oldCancel = nativeProps(exactButton(entryArticle(h), 'Behalten')).onClick; await h.act(oldCancel); assert.doesNotMatch(entryArticle(h).textContent, /Diese Einrichtung entfernen\?/);
  await click(h, 'Einrichtung Synthetic seat entfernen'); const currentConfirm = exactButton(entryArticle(h), 'Entfernen bestätigen'); await h.act(oldCancel); assert.ok(currentConfirm.isConnected); assert.match(entryArticle(h).textContent, /Diese Einrichtung entfernen\?/); assert.equal(h.removals.length, 0); await click(h, 'Behalten', entryArticle(h)); assert.doesNotMatch(entryArticle(h).textContent, /Diese Einrichtung entfernen\?/);
});

test('An old asynchronous Edit success cannot close the replacement record details or leave its actions locked', async t => {
  const task = deferred(), calls = []; const h = await readyMap(t, { onEditFacility: record => { calls.push(record); return calls.length === 1 ? task.promise : true; } }); await h.click('Synthetic seat anzeigen'); await click(h, 'Einrichtung Synthetic seat bearbeiten'); assert.equal(calls.length, 1);
  const replacement = facility({ name: 'Current replacement seat', note: 'Current replacement note' }); await h.render({ territory: { ...h.props.territory, facilities: [replacement] } }); await h.act(() => task.resolve(true)); assert.ok(selected(h)); assert.match(entryArticle(h, 'Current replacement seat').textContent, /Current replacement note/); assert.equal(selected(h).querySelector('[role="alert"]'), null); assert.equal(exactButton(entryArticle(h, 'Current replacement seat'), 'Einrichtung Current replacement seat bearbeiten').disabled, false);
  await click(h, 'Einrichtung Current replacement seat bearbeiten'); assert.equal(calls.length, 2); assert.ok(calls[1] === replacement); assert.equal(h.removals.length + h.created.length, 0);
});

test('Resizing invalidates a retained Add action while a fresh Add preserves the current camera and still requires a chosen point', async t => {
  const h = await readyMap(t); await h.click('Synthetic seat anzeigen'); const oldAdd = nativeProps(exactButton(selected(h), 'Einrichtung hinzufügen')).onClick, oldPath = h.boundary();
  await h.resize(740, 640); const currentPath = h.boundary(); assert.notEqual(currentPath, oldPath, 'The actual measured frame changed'); assert.equal(h.surface().getAttribute('viewBox'), '0 0 740 640'); await h.act(oldAdd);
  assert.ok(selected(h)); assert.equal(Boolean(h.container.querySelector('.placingHint')), false); assert.equal(h.boundary(), currentPath); assert.equal(h.created.length, 0);
  await click(h, 'Einrichtung hinzufügen', selected(h)); assert.equal(Boolean(selected(h)), false); assert.match(h.container.querySelector('.placingHint').textContent, /Ort auf der Karte wählen/); assert.equal(h.boundary(), currentPath, 'A fresh placement cannot restore the earlier fitted camera'); assert.equal(h.created.length, 0);
  await h.click('Mittelpunkt wählen'); assert.equal(h.created.length, 1); assert.equal(h.edits.length + h.removals.length, 0);
});

function listRow(h, name) { const found = [...h.container.querySelectorAll('li')].filter(node => node.querySelector('.itemTitle')?.textContent.trim() === name); assert.equal(found.length, 1, name); return found[0]; }
const listForm = h => { const forms = h.container.querySelectorAll('form'); assert.equal(forms.length, 1, 'One existing list editor'); return forms[0]; };
const submitList = h => h.act(() => nativeProps(listForm(h)).onSubmit({ preventDefault() {} }));

test('List removal preserves a different currently edited facility and removes neither its draft nor a sighting with the same ID', async t => {
  const original = sampleSettings(), h = await readyMain(t, { ansicht: 'einrichtungen', revier: 'wald' }, original); await click(h, 'Bearbeiten', listRow(h, 'Other seat')); await fill(h, 'Bezeichnung', 'Keep unsaved other editor'); await fill(h, 'Kommentar', 'Still editing the other facility');
  await click(h, 'Aus Entwurf entfernen', listRow(h, 'Synthetic seat')); assert.equal(findField(h.container, 'Bezeichnung').value, 'Keep unsaved other editor'); assert.equal(findField(h.container, 'Kommentar').value, 'Still editing the other facility'); assert.equal(findField(h.container, 'Eintrag').disabled, true); assert.equal(puts(h).length, 0); assert.ok(listRow(h, 'Synthetic roe · 2'));
  await submitList(h); const sent = await explicitSave(h); assert.deepEqual(sent.territories[0].facilities.map(item => item.id), ['other']); assert.equal(sent.territories[0].facilities[0].name, 'Keep unsaved other editor'); assert.equal(sent.territories[0].facilities[0].note, 'Still editing the other facility'); assert.deepEqual(sent.territories[0].observations, original.territories[0].observations); assert.deepEqual(sent.territories[1].facilities, original.territories[1].facilities);
});

test('Deleting the matching list facility resets only its own editor and leaves an equal-ID sighting intact', async t => {
  const original = sampleSettings(), h = await readyMain(t, { ansicht: 'einrichtungen', revier: 'wald' }, original); await click(h, 'Bearbeiten', listRow(h, 'Synthetic seat')); assert.equal(findField(h.container, 'Bezeichnung').value, 'Synthetic seat'); await click(h, 'Aus Entwurf entfernen', listRow(h, 'Synthetic seat'));
  assert.equal(findField(h.container, 'Bezeichnung').value, ''); assert.equal(findField(h.container, 'Kommentar').value, ''); assert.equal(findField(h.container, 'Eintrag').disabled, false); assert.ok(listRow(h, 'Synthetic roe · 2')); assert.equal(puts(h).length, 0); const sent = await explicitSave(h); assert.equal(sent.territories[0].facilities.length, 1); assert.equal(sent.territories[0].facilities[0].id, 'other'); assert.deepEqual(sent.territories[0].observations, original.territories[0].observations);
});

test('Retained list handlers cannot reopen or delete a same-ID facility after an accepted edit replaced its record', async t => {
  const h = await readyMain(t, { ansicht: 'einrichtungen', revier: 'wald' }), row = listRow(h, 'Synthetic seat'), oldEdit = nativeProps(exactButton(row, 'Bearbeiten')).onClick, oldRemove = nativeProps(exactButton(row, 'Aus Entwurf entfernen')).onClick;
  await h.act(oldEdit); await fill(h, 'Bezeichnung', 'Replacement list seat'); await fill(h, 'Kommentar', 'Accepted replacement note'); await submitList(h); assert.ok(listRow(h, 'Replacement list seat')); await h.act(() => { oldEdit(); oldRemove(); }); assert.ok(listRow(h, 'Replacement list seat')); assert.equal(findField(h.container, 'Bezeichnung').value, ''); assert.equal(puts(h).length, 0);
  const sent = await explicitSave(h); assert.equal(sent.territories[0].facilities.find(item => item.id === 'shared').name, 'Replacement list seat'); assert.equal(sent.territories[0].facilities.find(item => item.id === 'shared').note, 'Accepted replacement note'); assert.equal(sent.territories[0].observations[0].id, 'shared');
});

test('Main save marks busy immediately so retained list Edit and Remove cannot race the revision-bound payload', async t => {
  const h = await readyMain(t, { ansicht: 'einrichtungen', revier: 'wald' }); await click(h, 'Bearbeiten', listRow(h, 'Other seat')); await fill(h, 'Bezeichnung', 'Prepared unrelated change'); await submitList(h);
  const row = listRow(h, 'Synthetic seat'), edit = nativeProps(exactButton(row, 'Bearbeiten')).onClick, remove = nativeProps(exactButton(row, 'Aus Entwurf entfernen')).onClick, save = nativeProps(exactButton(h.container, 'Im Konto speichern')).onClick;
  await h.act(() => { save(); edit(); remove(); }); assert.equal(puts(h).length, 1); assert.ok(listRow(h, 'Synthetic seat')); assert.equal(findField(h.container, 'Bezeichnung').value, ''); const request = puts(h)[0], sent = JSON.parse(request.options.body); assert.equal(sent.territories[0].facilities.length, 2); assert.equal(sent.territories[0].facilities.find(item => item.id === 'other').name, 'Prepared unrelated change'); await h.respond(request, dto(sent, A, 4)); assert.equal(puts(h).length, 1);
});

for (const transition of ['raw-url','route','logout','unmount']) test(`Main retained list actions cannot alter their captured facility after ${transition}`, async t => {
  const h = await readyMain(t, { ansicht: 'einrichtungen', revier: 'wald' }), row = listRow(h, 'Synthetic seat'), edit = nativeProps(exactButton(row, 'Bearbeiten')).onClick, remove = nativeProps(exactButton(row, 'Aus Entwurf entfernen')).onClick, retained = () => { edit(); remove(); };
  if (transition === 'raw-url') h.dom.window.history.replaceState({}, '', h.router.asPath + '#uncommitted-context'); if (transition === 'route') await h.route({ ansicht: 'einrichtungen', revier: 'zweites' }, retained); if (transition === 'logout') await h.act(() => { h.dom.window.dispatchEvent(new h.dom.window.Event('jagdlatein-logout')); retained(); }); if (transition === 'unmount') await h.unmount();
  await h.act(retained); assert.equal(puts(h).length, 0); assert.equal(h.navigations.length, 0); if (transition === 'raw-url') { assert.ok(listRow(h, 'Synthetic seat')); assert.equal(findField(h.container, 'Bezeichnung').value, ''); } if (transition === 'route') { assert.ok(listRow(h, 'Same ID in other territory')); assert.equal(findField(h.container, 'Bezeichnung').value, ''); }
});
