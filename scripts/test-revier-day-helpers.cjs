// Day overview and optional maintenance records. Synthetic data only.
const test = require('node:test');
const assert = require('node:assert/strict');
const load = require('./helpers/project-module.cjs').createLoader();
const { validFieldDay, normalizeInspection, needsAttention } = load('lib/revier-inspection.js');
const { dayLabel, territoryDay, inspectionOrder, seasons, observationStats, dayPlans } = load('lib/revier-day.js');
const { normalizeRevierSettings, exportRevierKml, importRevierKml } = load('lib/revier-core.js');
const { mergeRevierImport, summarizeRevierImport } = load('lib/revier-import.js');
const { createRevierPlan } = load('lib/revier-planning.js');

const day = '2026-12-23';
const manual = extra => ({ checked: '', due: '', status: 'open', battery: null, note: '', ...extra });
const camera = extra => ({ id: 'cam', name: 'Kamera Waldrand', type: 'wildkamera', position: [9.0123456,47.0012345], note: 'Standortnotiz', ...extra });
const seat = extra => camera({ id: 'seat', name: 'Leiter West', type: 'hochsitz', ...extra });
const sighting = (species, count, observedAt) => Object.freeze({ id: 'cam', species, count, observedAt, position: [9.0123456,47.0012345], note: 'Beobachtung' });
const territory = facilities => ({
  id: 'wald', name: 'Testwald', country: 'CH', region: 'SG', boundary: null, facilities,
  observations: [sighting('Reh', 3, '2026-12-22T23:30:35.681Z')],
});
const config = facilities => ({
  version: 1, activeId: 'wald', territories: [territory(facilities)], channels: { email: true, push: false },
});
const plan = (index, startsAt, endsAt = '', territoryId = 'wald') => Object.freeze({
  ...createRevierPlan(territoryId, '11111111-1111-4111-8111-' + String(index).padStart(12,'0')),
  startsAt, endsAt, title: 'Termin ' + index, meeting: 'Treffpunkt Wald',
});

test('Control days must be real calendar days in the planning range', () => {
  for (const d of ['2000-01-01', '2000-02-29', '2024-02-29', '2099-12-31']) assert.equal(validFieldDay(d), true);
  for (const d of ['1999-12-31', '2100-01-01', '2026-02-29', '2026-04-31', '2026-00-01', '2026-12-00', '2026-1-02',
    '2026-03-01T00:00:00Z', ' 2026-03-01', '', null, undefined, [day], new Date(), 20261223]) assert.equal(validFieldDay(d), false);
  assert.equal(dayLabel(day), '23.12.2026');
  assert.equal(dayLabel(''), '');
});

test('Optional check, due date, repair, zero charge, full charge and maximum single-line note remain representable', () => {
  for (const record of [
    manual({ due: day }), manual({ status: 'repair' }), manual({ note: 'ä'.repeat(180) }), manual({ battery: 0 }),
    manual({ status: 'checked', checked: day, due: day, battery: 100 }),
    manual({ status: 'checked', checked: '2024-02-29', due: day }),
  ]) {
    const normalized = normalizeInspection(record, 'wildkamera');
    assert.deepEqual(normalized, record);
    assert.notEqual(normalized, record);
    assert.ok(Object.isFrozen(normalized));
  }
  const nullProto = Object.assign(Object.create(null), manual({note:'  Eintrag  '}));
  assert.deepEqual(normalizeInspection(nullProto, 'hochsitz'), manual({note:'Eintrag'}));
});

test('Incomplete or invalid checks cannot silently drop fields in account normalization', () => {
  const { note, ...missing } = manual({ due: day });
  const wrongPrototype = Object.assign(Object.create({ inherited:'ignored' }), manual({ due:day }));
  for (const value of [undefined, null, [], '', true, 1, missing, wrongPrototype, manual({ due:day, extra:true }),
    manual(), manual({ note:' ' }), manual({ note:42 }), manual({note:'x'.repeat(181)}), manual({note:'x\ny'}),
    manual({note:'x\u007fy'}), manual({due:'2026-02-29'}), manual({checked:'2026-13-02'}), manual({checked:day,due:'2025-12-23'}),
    manual({status:'other'}), manual({status:'checked',due:day}), ...[-1,101,0.5,'10',NaN,Infinity,false].map(battery=>manual({battery}))]) {
    assert.equal(normalizeInspection(value,'wildkamera'),null);
    assert.equal(normalizeRevierSettings(config([camera({inspection:value})])),null);
  }
});

test('A battery belongs only to a camera and inspection metadata only to a facility', () => {
  const inspection = manual({ battery: 51, note: 'Nicht direkt gemessen' });
  for (const type of ['hochsitz','huette','wildkammer','sonstiges']) {
    assert.equal(normalizeInspection(inspection, type),null);
    assert.equal(normalizeRevierSettings(config([seat({type,inspection})])),null);
  }
  const badSighting = config([camera()]);
  badSighting.territories[0].observations[0] = { ...badSighting.territories[0].observations[0], inspection };
  assert.equal(normalizeRevierSettings(badSighting),null);
  assert.equal(normalizeRevierSettings(config([camera({ inspection, unexpected:true })])),null);
  assert.equal(normalizeRevierSettings(config([camera(),camera({ inspection })])),null);
});

test('Legacy settings keep their shape, extended settings survive account JSON round trips without cross-territory copies', () => {
  const original = config([camera(),seat()]);
  assert.deepEqual(normalizeRevierSettings(original),original);
  const stored = config([camera({ inspection:manual({battery:0,due:day}) }),
    seat({ inspection:manual({status:'repair',checked:day,note:'Kontrollnotiz'}) })]);
  stored.territories[0].plans = [plan(1,'2026-12-23T14:00','2026-12-23T15:00')];
  stored.territories.push({ ...territory([camera()]), id:'zweites' });
  const normalized = normalizeRevierSettings(stored);
  assert.deepEqual(normalized,stored);
  assert.deepEqual(normalizeRevierSettings(JSON.parse(JSON.stringify(normalized))),normalized);
  assert.ok(Object.isFrozen(normalized.territories[0].facilities[0].inspection));
  assert.equal(Object.hasOwn(normalized.territories[1].facilities[0],'inspection'),false);
  stored.territories[0].facilities[0].inspection.battery=99;
  assert.equal(normalized.territories[0].facilities[0].inspection.battery,0);
});

test('Google Earth file retains points, descriptions and observations but excludes private inspection data', () => {
  const inspection = manual({status:'repair', due:day, battery:21, note:'Private Kontrollnotiz'});
  const current = territory([camera({inspection}), seat()]);
  const kml = exportRevierKml(current);
  assert.doesNotMatch(kml, /Private Kontrollnotiz|inspection|\[object Object\]|battery/);
  const imported = importRevierKml(kml);
  assert.deepEqual(imported.facilities,[camera(),seat()]);
  assert.deepEqual(imported.observations,current.observations);
  assert.deepEqual(current.facilities[0].inspection,inspection);
});

test('A KML round trip does not create a false conflict or overwrite a private camera check', () => {
  const inspection = manual({battery:65, due:day, note:'Intern'});
  const saved = normalizeRevierSettings(config([camera({inspection}),seat()])).territories[0];
  const original = importRevierKml(exportRevierKml(saved));
  assert.deepEqual(summarizeRevierImport(saved,original),{additions:0,unchanged:3,conflicts:0,replacesBoundary:false});
  assert.deepEqual(mergeRevierImport(saved,original,true),saved);
  const moved = importRevierKml(exportRevierKml(territory([camera({position:[9,47]})])));
  assert.equal(summarizeRevierImport(saved,moved).conflicts,1);
  assert.deepEqual(mergeRevierImport(saved,moved),saved);
  const applied = mergeRevierImport(saved,moved,true);
  assert.deepEqual(applied.facilities[0].inspection,inspection);
  assert.deepEqual(applied.facilities[0].position,[9,47]);
  assert.deepEqual(applied.facilities[1],saved.facilities[1]);
  const changed = importRevierKml(exportRevierKml(territory([seat({id:'cam'})])));
  assert.deepEqual(mergeRevierImport(saved,changed),saved);
  const replacement = mergeRevierImport(saved,changed,true).facilities[0];
  assert.equal(replacement.type,'hochsitz');
  assert.equal(Object.hasOwn(replacement,'inspection'),false);
  assert.deepEqual(saved.facilities[0].inspection,inspection);
});

test('Only due, repair and zero charge raise attention, then ties follow day and name without mutating the data', () => {
  const make = (name, value) => Object.freeze(value ? { name, inspection:manual(value) } : { name });
  const records = Object.freeze([make('No check'), make('B', {due:day}), make('Repair',{status:'repair'}),
    make('Later',{due:'2026-12-25'}),make('A',{due:day}),make('Earlier',{due:'2026-12-22'}),
    make('Empty',{battery:0,due:'2026-12-30'}),make('One percent',{battery:1}),make('Tomorrow',{due:'2026-12-24'})]);
  const before = JSON.stringify(records);
  const ordered = inspectionOrder(records,day);
  assert.deepEqual(ordered.map(f=>f.name), ['Repair','Earlier','A','B','Empty','Tomorrow','Later','No check','One percent']);
  assert.deepEqual(ordered.filter(f=>needsAttention(f.inspection,day)).map(f=>f.name), ['Repair','Earlier','A','B','Empty']);
  assert.equal(ordered[0],records[2]);
  assert.equal(JSON.stringify(records),before);
});

test('Local dates resolve across both DST transitions and a calendar-year change', () => {
  for (const [stamp,expected] of [
    ['2026-03-28T22:59:59Z','2026-03-28'], ['2026-03-28T23:00:00Z','2026-03-29'],
    ['2026-03-29T22:00:00Z','2026-03-30'], ['2026-10-24T22:00:00Z','2026-10-25'],
    ['2026-10-25T00:30:00Z','2026-10-25'], ['2026-10-25T01:30:00Z','2026-10-25'],
    ['2026-10-25T22:59:59Z','2026-10-25'], ['2026-10-25T23:00:00Z','2026-10-26'],
    ['2026-12-31T23:00:00Z','2027-01-01'],
  ]) assert.equal(territoryDay(Date.parse(stamp)),expected);
  assert.equal(territoryDay(NaN),'');
});

test('Annual observation filters use local month, local year and the four complete three-month seasons', () => {
  const observations = Array.from({length:12}, (_,i)=>sighting('Reh',i+1,'2026-'+String(i+1).padStart(2,'0')+'-15T12:00:00Z'));
  observations.push(sighting('Reh',41,'2026-12-31T23:00:00Z'));
  const groups = { Winter:15, Frühling:12, Sommer:21, Herbst:30 };
  assert.deepEqual(seasons,Object.keys(groups));
  for (const [season,animals] of Object.entries(groups)) {
    const result=observationStats(observations,'2026',season);
    assert.equal(result.total,3);
    assert.equal(result.species[0].animals,animals);
    assert.deepEqual(result.years,['2027','2026']);
  }
  assert.deepEqual(observationStats(observations,'2027','Winter').species,[{species:'Reh',sightings:1,animals:41,latest:'2027-01-01'}]);
  assert.deepEqual(observationStats(observations,'2027','Herbst'),{total:0,years:['2027','2026'],species:[]});
});

test('Species names are normalized, sightings and animals counted separately, newest local day retained per species', () => {
  const observations = Object.freeze([
    sighting(' Gämse ',1,'2026-05-31T22:00:00Z'), sighting('ga\u0308mse',5,'2026-05-31T21:59:59Z'),
    sighting('Reh',9,'2026-02-28T23:00:00Z'), sighting('Dachs',3,'2026-12-01T17:00:00Z'),
    sighting('__proto__',3,'2025-12-01T17:00:00Z'), sighting('Ignored',3,'invalid')
  ]);
  const result = observationStats(observations,'2026');
  assert.equal(result.total,4);
  assert.deepEqual(result.species, [
    {species:'Gämse',sightings:2,animals:6,latest:'2026-06-01'},
    {species:'Dachs',sightings:1,animals:3,latest:'2026-12-01'},
    {species:'Reh',sightings:1,animals:9,latest:'2026-03-01'},
  ]);
  assert.equal(observationStats(observations,'2025').species[0].species,'__proto__');
  assert.deepEqual(observationStats([]),{total:0,years:[],species:[]});
});

test('Schedules belong to this territory, are sorted by start, and expire at the exact end or an unbounded start', () => {
  const current = plan(1,'2026-12-22T23:50','2026-12-23T08:00');
  const next = plan(2,'2026-12-23T08:00');
  const future = plan(3,'2026-12-24T09:00','2026-12-24T10:30');
  const plans = Object.freeze([future,plan(4,'2026-12-23T07:40','','other'),plan(5,''),next,current]);
  const revier = {id:'wald',plans};
  const result = dayPlans(revier,Date.parse('2026-12-22T22:50:00Z'));
  assert.deepEqual(result.map(item=>item.plan),[current,next,future]);
  assert.deepEqual(result.map(item=>item.running),[true,false,false]);
  assert.equal(result[0].plan,current);
  assert.equal(result[0].start,Date.parse('2026-12-22T22:50:00Z'));
  assert.deepEqual(dayPlans(revier,Date.parse('2026-12-23T07:00:00Z')).map(item=>item.plan),[future]);
  assert.deepEqual(dayPlans({id:'wald'},Date.now()),[]);
});

test('Schedules never guess a DST gap or repeated hour, valid cross-change intervals run for actual elapsed time', () => {
  const plans = [
    plan(1,'2026-03-29T02:30'), plan(2,'2026-10-25T02:30'),
    plan(3,'2026-03-29T01:30','2026-03-29T03:30'), plan(4,'2026-10-25T01:30','2026-10-25T03:30'),
  ];
  const at = stamp => dayPlans({id:'wald',plans},Date.parse(stamp)).map(({plan,running})=>[plan.title,running]);
  assert.deepEqual(at('2026-03-29T00:30Z'),[['Termin 3',true],['Termin 4',false]]);
  assert.deepEqual(at('2026-03-29T01:30Z'),[['Termin 4',false]]);
  for (const stamp of ['2026-10-24T23:30Z','2026-10-25T00:30Z','2026-10-25T01:30Z']) assert.deepEqual(at(stamp),[['Termin 4',true]]);
  assert.deepEqual(at('2026-10-25T02:30Z'),[]);
});
