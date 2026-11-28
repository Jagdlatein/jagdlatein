const test = require('node:test'), assert = require('node:assert/strict');
const { createLoader } = require('./helpers/project-module.cjs');
const load = createLoader(), core = load('lib/revier-core.js'), planning = load('lib/revier-planning.js');
const area = () => ({ id: 'wald', name: 'Waldrevier', country: 'CH', region: 'ZH', boundary: null, facilities: [], observations: [] });
const settings = territory => ({ version: 1, activeId: 'wald', territories: [territory], channels: { email: false, push: false } });
const plan = () => ({ ...planning.createRevierPlan('wald', '11111111-1111-4111-8111-111111111111'), startsAt: '2026-11-28T08:00', endsAt: '2026-11-28T12:00', meeting: 'Eigener Treffpunkt', notes: 'Organisatorischer Entwurf' });
test('account plans retain every field, remain private and share only after explicit group adoption', () => {
  const value = core.normalizeRevierSettings(settings({ ...area(), plans: [plan()] }));
  assert.deepEqual(value.territories[0].plans[0], plan()); assert.ok(Object.isFrozen(value.territories[0].plans));
  const shared = load('lib/revier-team-core.js').sharedRevierSettings({ ...value, channels: { email: true, push: true } });
  assert.deepEqual(shared.territories[0].plans, value.territories[0].plans); assert.deepEqual(shared.channels, { email: false, push: false });
});
test('empty plans preserve old territory shape, malformed, duplicate and foreign plans reject the whole write', () => {
  assert.deepEqual(core.normalizeRevierSettings(settings({ ...area(), plans: [] })).territories[0], area());
  for (const plans of [[{ ...plan(), territoryId: 'fremd' }], [plan(), plan()], [null], new Array(1), Array.from({ length: 11 }, (_, i) => ({ ...plan(), id: `11111111-1111-4111-8111-${String(i).padStart(12, '0')}` })), [{ ...plan(), startsAt: '2026-03-29T02:30' }]]) assert.equal(core.normalizeRevierSettings(settings({ ...area(), plans })), null);
});
test('Google Earth exports enable boundary visibility and terrain styling without external resources', () => {
  const territory = { ...area(), boundary: { type: 'Polygon', coordinates: [[[8,47],[8.1,47],[8.1,47.1],[8,47.1],[8,47]]] } };
  const kml = core.exportRevierKml(territory);
  assert.match(kml, /<Document><name>Waldrevier<\/name><visibility>1<\/visibility>/);
  assert.match(kml, /<LineStyle><color>ff6bc7f4<\/color><width>4<\/width>/);
  assert.match(kml, /<tessellate>1<\/tessellate><altitudeMode>clampToGround<\/altitudeMode>/);
  assert.doesNotMatch(kml, /<NetworkLink|<href>|<visibility>0/);
  assert.deepEqual(core.importRevierKml(kml).boundary, territory.boundary);
  assert.throws(() => core.importRevierKml(kml.replace('<visibility>1</visibility>', '<visibility>anything</visibility>')));
});
