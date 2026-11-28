const test = require('node:test'), assert = require('node:assert/strict');
const { createLoader } = require('./helpers/project-module.cjs');
const load = createLoader(), core = load('lib/revier-core.js'), geometry = load('lib/revier-geometry.js');
const map = load('lib/revier-map.js'), weather = load('lib/revier-weather.js');
const square = (x, y, size = 1) => [[x,y],[x+size,y],[x+size,y+size],[x,y+size],[x,y]];
const polygon = (rings = [square(0, 0, 10)]) => ({ type: 'Polygon', coordinates: rings });
const donut = () => polygon([square(0, 0, 10), square(2, 2, 2)]);
const multi = () => ({ type: 'MultiPolygon', coordinates: [donut().coordinates, [square(12, 0, 2)]] });
const circle = vertices => { const ring = Array.from({length:vertices},(_,i)=>[8+Math.cos(i*2*Math.PI/vertices)*.1,47+Math.sin(i*2*Math.PI/vertices)*.1]);ring.push([...ring[0]]);return polygon([ring]); };
const source = () => ({ sourceId: 'ch-lu-jagdrevx-20241003', featureId: '114', datasetDate: '2024-10-03', fetchedAt: '2026-11-28T17:00:00.000Z', changed: false });
const territory = boundary => ({ id: 'wald', name: 'Wald & <eigene Angaben>', country: 'CH', region: 'LU', boundary, facilities: [], observations: [] });
const settings = area => ({ version: 1, territories: [area], activeId: 'wald', channels: { email: false, push: false } });
const importJson = value => core.importRevierBoundary(JSON.stringify(value), 'json');

test('A 2895-position polygon imports without deleting, rounding or replacing any vertex', () => {
  const input = circle(2894), normalized = importJson(input);
  assert.deepEqual(normalized, input); assert.notEqual(normalized.coordinates[0], input.coordinates[0]);
  assert.equal(normalized.coordinates[0].length, 2895); assert.ok(Object.isFrozen(normalized.coordinates[0][1000]));
  assert.deepEqual(core.importRevierKml(core.exportRevierKml(territory(normalized))).boundary, input);
});

test('The maximum total position budget is explicit and separate from the unchanged byte cap', () => {
  const input = circle(8191), normalized = geometry.validateRevierGeometry(input);
  assert.equal(normalized.coordinates[0].length, 8192); assert.deepEqual(normalized, input);
  assert.ok(core.normalizeRevierSettings(settings(territory(input))));
  assert.throws(() => geometry.validateRevierGeometry(circle(8192)), /8192/);
  assert.throws(() => core.importRevierBoundary(' '.repeat(262144) + '{}', 'json'), /256 KiB/);
  assert.throws(() => core.importRevierKml(' '.repeat(1048576) + '<kml/>'), /1 MiB/);
});

test('Valid holes preserve every ring and do not depend on winding direction', () => {
  const value = donut(); assert.deepEqual(importJson(value), value);
  for (const outerReverse of [true,false]) for (const innerReverse of [true,false]) {
    const shape = polygon([outerReverse ? [...value.coordinates[0]].reverse() : value.coordinates[0], innerReverse ? [...value.coordinates[1]].reverse() : value.coordinates[1]]);
    assert.deepEqual(importJson(shape), shape);
  }
});

test('Several separate holes, disjoint parts and altitude dimensions survive deep normalization', () => {
  const value = multi(); value.coordinates[0].push(square(6, 6, 1));
  value.coordinates = value.coordinates.map(p=>p.map(r=>r.map(point=>[...point,450])));
  const result = importJson(value); assert.deepEqual(result, value);
  assert.ok(Object.isFrozen(result.coordinates[1][0][0]));
  assert.equal(result.coordinates[0].length, 3); assert.equal(result.coordinates.length, 2);
});

test('A separate island inside an excluded hole is a valid distinct polygon', () => {
  const value = { type: 'MultiPolygon', coordinates: [donut().coordinates, [square(2.5,2.5,.5)]] };
  assert.deepEqual(importJson(value), value);
});

test('Outside, crossing, touching, nested and overlapping holes are rejected whole', () => {
  for (const rings of [
    [square(0,0,10),square(12,0,1)], [square(0,0,10),square(9,2,2)],
    [square(0,0,10),square(0,2,2)], [square(0,0,10),square(2,2,4),square(3,3,1)],
    [square(0,0,10),square(2,2,3),square(4,4,2)], [square(0,0,10),square(2,2,2),square(4,2,2)],
  ]) assert.throws(() => importJson(polygon(rings)));
});

test('Overlapping, contained, duplicated and touching MultiPolygon parts never get flattened', () => {
  for (const parts of [[square(0,0,3),square(2,2,3)], [square(0,0,5),square(1,1,1)],
    [square(0,0,1),square(0,0,1)], [square(0,0,1),square(1,0,1)], [square(0,0,1),square(1,1,1)]]) {
    assert.throws(() => importJson({ type: 'MultiPolygon', coordinates: parts.map(ring=>[ring]) }), /Teilflächen|Ringe/);
  }
});

test('Near-collinear binary64 corners and a tiny real gap are retained, while touching is rejected', () => {
  const u = Number.EPSILON;
  const shape = polygon([[[0,0],[1,1+u],[1+u,1+2*u],[2,1],[2,2],[0,2],[0,0]]]);
  assert.deepEqual(importJson(shape), shape);
  const underflowCorner = polygon([[[0,0],[1e-165,0],[1e-165,1e-165],[1,1],[0,1],[0,0]]]);
  assert.deepEqual(importJson(underflowCorner), underflowCorner);
  const narrowGap = polygon([square(0,0,1), [[.2,1e-13],[.4,1e-13],[.4,.3],[.2,.3],[.2,1e-13]]]);
  assert.deepEqual(importJson(narrowGap), narrowGap);
  narrowGap.coordinates[1] = [[.2,0],[.4,0],[.4,.3],[.2,.3],[.2,0]];
  assert.throws(() => importJson(narrowGap), /berühren/);
});

test('Adversarial wide edge slabs hit the real operation bound despite a legal point count', () => {
  const n=6000, ring=[[-1,0],[1,0]];
  for(let i=1;i<n;i++)ring.push([i%2?0:1,i/n]);ring.push([1,1],[-1,1],[-1,0]);
  assert.ok(ring.length<8192);
  assert.throws(()=>geometry.validateRevierGeometry(polygon([ring])),/Rechenleistung/);
});

test('Shared work quotas cannot be forged or reset by mutating the exposed token', () => {
  const budget=geometry.createRevierGeometryBudget(200);assert.ok(Object.isFrozen(budget));
  let accepted=0, exhausted=false;
  for(let i=0;i<20;i++){try{geometry.validateRevierGeometry(polygon([square(i,0,1)]),budget);accepted++;}catch(error){assert.match(error.message,/Rechenleistung/);exhausted=true;break;}}
  assert.ok(accepted>0&&accepted<20);assert.equal(exhausted,true);
  assert.throws(()=>geometry.validateRevierGeometry(polygon(),{remaining:Infinity}),/Prüfgrenze/);
  for(const amount of [0,Infinity,NaN,12000001,'200'])assert.throws(()=>geometry.createRevierGeometryBudget(amount));
});

test('Ring/component counts, dimensions, hidden fields and sparse coordinates stay bounded', () => {
  assert.throws(()=>geometry.validateRevierGeometry({type:'MultiPolygon',coordinates:Array.from({length:33},(_,i)=>[square(i*2,0,1)])}),/32/);
  assert.throws(()=>geometry.validateRevierGeometry(polygon([square(0,0,100),...Array.from({length:64},(_,i)=>square(i,1,.1))])),/64/);
  const mixed=donut();mixed.coordinates[1]=mixed.coordinates[1].map(p=>[...p,0]);assert.throws(()=>importJson(mixed),/Dimension/);
  assert.throws(()=>geometry.validateRevierGeometry({...donut(),extra:1}));
  assert.throws(()=>geometry.validateRevierGeometry(polygon([new Array(4)])));
});

test('KML MultiGeometry and all inner rings round trip exact coordinates and heights', () => {
  const boundary=multi();boundary.coordinates=boundary.coordinates.map(p=>p.map(r=>r.map(point=>[...point,450])));
  const xml=core.exportRevierKml(territory(boundary));
  assert.match(xml,/<MultiGeometry>/);assert.equal((xml.match(/<Polygon>/g)||[]).length,2);assert.equal((xml.match(/<innerBoundaryIs>/g)||[]).length,1);
  assert.deepEqual(core.importRevierKml(xml).boundary,boundary);assert.deepEqual(core.importRevierBoundary(xml,'kml'),boundary);
  assert.equal((xml.match(/<visibility>1<\/visibility>/g)||[]).length,2);assert.match(xml,/<width>4<\/width>/);
});

test('KML winding is display-correct while its bounded mask restores original coordinate order', () => {
  const original=polygon([[...square(0,0,10)].reverse(),square(2,2,2)]),xml=core.exportRevierKml(territory(original));
  assert.match(xml,/<Data name="jagdlateinRingReversal"><value>11<\/value><\/Data>/);
  assert.match(xml,/<outerBoundaryIs><LinearRing><coordinates>0,0 10,0 10,10 0,10 0,0/);
  assert.match(xml,/<innerBoundaryIs><LinearRing><coordinates>2,2 2,4 4,4 4,2 2,2/);
  assert.deepEqual(core.importRevierKml(xml).boundary,original);
  assert.throws(()=>core.importRevierKml(xml.replace('<value>11</value>','<value>1</value>')),/Ringreihenfolge/);
  assert.throws(()=>core.importRevierKml(xml.replace('<value>11</value>','<value>2</value>')),/Ringreihenfolge/);
});

test('KML rejects external references, nested collections, duplicate outers and geometry mixing', () => {
  const xml=core.exportRevierKml(territory(multi()));
  const bad=[xml.replace('<MultiGeometry>','<MultiGeometry><MultiGeometry>').replace('</MultiGeometry>','</MultiGeometry></MultiGeometry>'),
    xml.replace('<MultiGeometry>','<MultiGeometry><Point><coordinates>8,47</coordinates></Point>'),
    xml.replace('<MultiGeometry>','<MultiGeometry><NetworkLink><href>https://example.invalid/</href></NetworkLink>'),
    xml.replace('<Polygon>','<Polygon><outerBoundaryIs><LinearRing><coordinates>0,0 1,0 1,1 0,0</coordinates></LinearRing></outerBoundaryIs>')];
  for(const value of bad)assert.throws(()=>core.importRevierKml(value));
});

test('Known boundary provenance stays optional, frozen and country-specific in account settings', () => {
  const area={...territory(donut()),boundarySource:source()},result=core.normalizeRevierSettings(settings(area));
  assert.deepEqual(result.territories[0].boundarySource,source());assert.ok(Object.isFrozen(result.territories[0].boundarySource));
  const old=core.normalizeRevierSettings(settings(territory(donut())));assert.equal(Object.hasOwn(old.territories[0],'boundarySource'),false);
  for(const change of [s=>s.boundarySource=null,s=>s.boundarySource.sourceId='made-up',s=>s.boundarySource.datasetDate='2026-11-28',s=>s.boundarySource.url='https://example.invalid/',s=>s.region='ZH',s=>s.boundary=null]){
    const candidate=structuredClone(area);change(candidate);assert.equal(core.normalizeRevierSettings(settings(candidate)),null);
  }
});

test('KML preserves source dates, feature identity, attribution and terms without claiming legal currentness', () => {
  const area={...territory(multi()),boundarySource:source()},xml=core.exportRevierKml(area);
  assert.match(xml,/rawi Kanton Luzern/);assert.match(xml,/https:\/\/geoportal\.lu\.ch\/Nutzungsbedingungen/);
  assert.match(xml,/2024-10-03/);assert.match(xml,/2026-11-28T17:00:00.000Z/);assert.match(xml,/keine Rechtswirkung/);
  const imported=core.importRevierKml(xml);assert.deepEqual(imported.boundary,area.boundary);assert.deepEqual(imported.boundarySource,area.boundarySource);
  assert.throws(()=>core.importRevierBoundary(xml,'kml'),/Quellen- und Lizenzangaben/);
  const changed=core.exportRevierKml({...area,boundarySource:{...source(),changed:true}});assert.match(changed,/Bearbeitete Grenzskizze/);assert.equal(core.importRevierKml(changed).boundarySource.changed,true);
});

test('Unknown source fields, stripped-source geometry shortcuts and provenance without geometry fail', () => {
  assert.throws(()=>core.exportRevierKml({...territory(donut()),boundarySource:{...source(),termsUrl:'https://example.invalid/'}}),/Herkunftsangabe/);
  assert.throws(()=>core.exportRevierKml({...territory(null),facilities:[{id:'f',name:'Hütte',type:'huette',position:[8,47],note:''}],boundarySource:source()}));
  assert.throws(()=>importJson({type:'Feature',properties:{boundarySource:source()},geometry:donut()}),/Quellenangaben/);
  const xml=core.exportRevierKml({...territory(donut()),boundarySource:source()});
  assert.throws(()=>core.importRevierKml(xml.replace('ch-lu-jagdrevx-20241003','unknown-source')),/Quellenangaben/);
});

test('Complex SVG paths contain every ring/part with evenodd fill and a shared exact map projection', () => {
  const shape=multi(),preview=core.boundaryPreview(shape),projection=map.getRevierProjection(shape);
  assert.equal(preview.points,null);assert.equal(preview.fillRule,'evenodd');assert.equal((preview.path.match(/M/g)||[]).length,3);assert.equal((preview.path.match(/Z/g)||[]).length,3);
  assert.deepEqual(preview.bounds,{west:0,south:0,east:14,north:10});assert.deepEqual(core.getRevierBounds(shape),preview.bounds);
  for(const poly of shape.coordinates)for(const ring of poly)for(const point of ring){const svg=map.revierPointToSvg(projection,point);assert.deepEqual(map.svgToRevierPoint(projection,svg),point);assert.ok(svg.every(Number.isFinite));}
  assert.equal(map.revierPointToSvg({...projection,scale:Infinity},[1,1]),null);assert.equal(map.svgToRevierPoint({...projection,scale:0},[1,1]),null);
});

test('Weather point subtracts holes and weights every part before retaining the two-decimal privacy bound', () => {
  const withHole=polygon([square(8,47,4),square(10,48,1)]);
  const point=geometry.getRevierGeometryCentroid(withHole);assert.ok(Math.abs(point[0]-149.5/15)<1e-12);assert.ok(Math.abs(point[1]-735.5/15)<1e-12);
  assert.deepEqual(weather.getRevierWeatherPoint({country:'DE',boundary:withHole}),{lon:9.97,lat:49.03});
  const parts={type:'MultiPolygon',coordinates:[[square(8,47,1)],[square(11,48,3)]]};
  assert.deepEqual(weather.getRevierWeatherPoint({country:'DE',boundary:parts}),{lon:12.1,lat:49.3});
  parts.coordinates=parts.coordinates.map(p=>p.map(r=>[...r].reverse()));assert.deepEqual(weather.getRevierWeatherPoint({country:'DE',boundary:parts}),{lon:12.1,lat:49.3});
  assert.equal(weather.getRevierWeatherPoint({country:'DE',boundary:null,facilities:[{position:[8,47]}]}),null);
});
