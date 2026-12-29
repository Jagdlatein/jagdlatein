// Independent map-ruler regressions: real Canvas/Main/Google adapter and pure
// math, isolated own HTTP/browser services and synthetic Google SDK only.
// No provider, live GPS, account, database, notification or persisted ruler.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{createRequire}=require('node:module');
const{createLoader}=require('./helpers/project-module.cjs');
function prefix(file,stop,exports){const full=path.join(__dirname,file),source=fs.readFileSync(full,'utf8'),end=source.indexOf(stop),m={exports:{}};assert(end>0&&!source.slice(0,end).includes('\ntest('));new Function('require','module','exports','__dirname',source.slice(0,end)+'\nmodule.exports={'+exports+'};\n')(createRequire(full),m,m.exports,path.dirname(full));return m.exports}
const{fixture,own,settings,propsOf,puts,keyFor,A,B}=prefix('test-revier-map-territory-choice.cjs','\ntest(','fixture,own,settings,propsOf,puts,keyFor,A,B');
const{fixture:sdkFixture}=prefix('test-revier-google-direct.cjs','\nconst placeResult=','fixture');
const{ready:touchReady,pair:touchPair,point:touchPoint}=prefix('test-revier-google-touch.cjs','\ntest(','ready,pair,point');
const load=createLoader(),math=load('lib/revier-map-measure.js'),R=6371000,P=[8.502,47.002],Q=[8.508,47.008];
const controls=h=>h.container.querySelector('[data-revier-map-measure]'),line=h=>h.container.querySelector('[data-revier-measure-line]');
const button=(h,label,scope=h.container)=>{const nodes=[...scope.querySelectorAll('button')].filter(n=>n.getAttribute('aria-label')===label||n.textContent.trim()===label);assert.equal(nodes.length,1,label);return nodes[0]};
const click=(h,label,scope=h.container)=>h.act(()=>button(h,label,scope).dispatchEvent(new (h.dom?.window||h.window).MouseEvent('click',{bubbles:true,cancelable:true})));
async function begin(h){await click(h,'Kartenwerkzeuge');await click(h,'Abstand messen');assert(controls(h));assert.equal(Boolean(h.container.querySelector('aside[aria-label="Kartenwerkzeuge"]')),false);assert.equal(Boolean(h.container.querySelector('[role="dialog"]')),false);assert.equal(controls(h).querySelector('form'),null)}
const noEntry=h=>{assert.equal(Boolean(h.container.querySelector('[data-map-entry-panel]')),false);assert.equal(Boolean(h.container.querySelector('[aria-label="Ausgewählte Karteneinträge"]')),false);assert.equal(Boolean(h.container.querySelector('[aria-label="Ausgewählte Reviergrenze"]')),false);assert.equal(puts(h).length,0)};
const rad=n=>n*Math.PI/180,unit=([lon,lat])=>{const p=rad(lat),l=rad(lon);return[Math.cos(p)*Math.cos(l),Math.cos(p)*Math.sin(l),Math.sin(p)]};
// Vector cross/dot central angle is an independent oracle, not the tested
// half-angle haversine implementation repeated in a test.
function oracle(a,b){const x=unit(a),y=unit(b),cross=[x[1]*y[2]-x[2]*y[1],x[2]*y[0]-x[0]*y[2],x[0]*y[1]-x[1]*y[0]],dot=x.reduce((n,p,i)=>n+p*y[i],0);return R*Math.atan2(Math.hypot(...cross),dot)}
const near=(a,b,tolerance=1e-5)=>assert(Math.abs(a-b)<=tolerance,`${a} is within ${tolerance} of ${b}`);
function labelValue(text){const m=text.match(/^ca\.\s*([\d.,'’\s]+)\s*(m|km)$/);assert(m,text);return Number(m[1].replace(/[\s'’]/g,'').replace(',','.'))*(m[2]==='km'?1000:1)}

test('The spherical distance matches an independent vector-angle oracle at DACH, equator, polar and date-line points',()=>{const pairs=[[P,Q],[[0,0],[1,0]],[[0,0],[0,1]],[[8,50],[9,50]],[[179.9,0],[-179.9,0]],[[0,90],[120,90]],[[0,0],[180,0]],[[-180,-90],[180,90]],[[8,47],[8.0000001,47.0000001]]];for(const[a,b]of pairs){const before=structuredClone([a,b]),actual=math.getRevierMapDistance(Object.freeze(a),Object.freeze(b));assert(Number.isFinite(actual));near(actual,oracle(a,b),Math.max(1e-5,oracle(a,b)*1e-12));near(actual,math.getRevierMapDistance(b,a),1e-7);assert.deepEqual([a,b],before);assert(actual>=0&&actual<=Math.PI*R+1e-6)}assert.equal(math.getRevierMapDistance(P,P),0)});

test('Malformed coordinates are rejected without coercion and formatting stays approximate, finite and bounded',()=>{for(const bad of [null,undefined,[],[1],[8,47,12],['8',47],[8,NaN],[Infinity,47],[181,47],[8,91],{lon:8,lat:47}]){assert.equal(math.getRevierMapDistance(bad,Q),null);assert.equal(math.getRevierMapDistance(P,bad),null)}for(const bad of [null,undefined,NaN,Infinity,-1,Math.PI*R+1,'12'])assert.equal(math.formatRevierMapDistance(bad),'–');assert.equal(math.formatRevierMapDistance(.5),'ca. < 1 m');for(const distance of [0,12.3,999,1000,1234,9876]){const text=math.formatRevierMapDistance(distance);assert.match(text,/^ca\. /);near(labelValue(text),distance,distance<999.5?1:51);assert.doesNotMatch(text,/NaN|Infinity|\d{4}\.\d/)}assert.match(math.formatRevierMapDistance(1234),/km$/)});

test('Two actual Google-surface points show the ruler on the map, with no form, save, entry or extra request',async t=>{const value=settings(),before=structuredClone(value),h=await fixture(t,{main:true,value}),requests=h.calls.length;await begin(h);noEntry(h);assert.equal(h.google.measurement,null);assert.equal(h.google.placing,true);await h.act(()=>h.google.onPlace(P));assert.deepEqual(h.google.measurement.points,[P]);noEntry(h);await h.act(()=>h.google.onPlace(Q));assert.deepEqual(h.google.measurement.points,[P,Q]);assert.match(controls(h).textContent,/ca\..*Luftlinie/s);assert(controls(h).textContent.includes(math.formatRevierMapDistance(oracle(P,Q))));assert.equal(button(h,'Ziel ändern',controls(h)).disabled,false);assert.equal(controls(h).querySelectorAll('button').length,3);const snapshot=structuredClone(h.google.measurement.points);await h.act(()=>h.google.onPlace([8.509,47.009]));assert.deepEqual(h.google.measurement.points,snapshot,'A third point does not replace either endpoint');assert.equal(h.calls.length,requests);assert.equal(h.navigations.length,0);assert.deepEqual(value,before);noEntry(h);await click(h,'Beenden',controls(h));assert.equal(Boolean(controls(h)),false);assert.equal(h.google.measurement,null);assert.equal(h.canvases.at(-1).territory.id,'original');assert.equal([...h.container.querySelectorAll('button')].some(n=>n.getAttribute('aria-label')==='Im Konto speichern'),false)});

test('Restarting is explicit and old point, clear and end callbacks cannot alter a successor ruler',async t=>{const h=await fixture(t);await begin(h);const point=h.google.onPlace,clear=propsOf(button(h,'Neu messen',controls(h))).onClick,end=propsOf(button(h,'Beenden',controls(h))).onClick;await h.act(()=>h.google.onPlace(P));await h.act(()=>h.google.onPlace(Q));await click(h,'Neu messen',controls(h));assert.equal(h.google.measurement,null);await h.act(()=>{point(Q);clear();end()});assert(controls(h));assert.equal(h.google.measurement,null);await h.act(()=>h.google.onPlace(Q));assert.deepEqual(h.google.measurement.points,[Q]);noEntry(h)});

test('Camera pan and native rotation keep the chosen geographic ruler endpoints and distance',async t=>{const h=await fixture(t);await begin(h);await h.act(()=>h.google.onPlace(P));await h.act(()=>h.google.onPlace(Q));const text=controls(h).textContent,points=structuredClone(h.google.measurement.points),oldPoint=h.google.onPlace;await h.act(()=>h.google.onViewChange({...h.google.view,center:[8.51,47.01],zoom:h.google.view.zoom+1}));assert.deepEqual(h.google.measurement.points,points);assert.equal(controls(h).textContent,text);await h.act(()=>h.google.onOrientationChange({heading:90,supported:true,known:true,view:h.google.view}));assert.deepEqual(h.google.measurement.points,points);assert.equal(controls(h).textContent,text);await h.act(()=>oldPoint([8.6,47.1]));assert.deepEqual(h.google.measurement.points,points);noEntry(h)});

test('Ending ruler mode restores ordinary territory selection and the normal entry placement controls',async t=>{const h=await fixture(t),target=h.body.entries[0],p=target.boundary.coordinates[0][0];await h.act(()=>h.google.onViewChange({...h.google.view,center:[p[0]+.005,p[1]+.005]}));await begin(h);await h.act(()=>h.google.onBoundary(keyFor(h.body)));assert.equal(h.choices.length,0);await h.act(()=>h.google.onPlace(P));await click(h,'Beenden',controls(h));await h.act(()=>h.google.onBoundary(keyFor(h.body)));assert.equal(h.choices.length,1,'A normal map tap again selects a territory');await click(h,'Neuen Eintrag auf der Karte anlegen');assert(h.container.querySelector('.placingHint'));assert.equal(Boolean(controls(h)),false);assert.equal(h.google.measurement,null);noEntry(h)});

for(const action of ['Wind & Wetter','Kartenebenen','Neuen Eintrag auf der Karte anlegen'])test(`Opening ${action} explicitly retires ruler mode without creating data`,async t=>{const h=await fixture(t);await begin(h);await h.act(()=>h.google.onPlace(P));const old=h.google.onPlace;await click(h,action);assert.equal(Boolean(controls(h)),false);assert.equal(h.google.measurement,null);await h.act(()=>old(Q));assert.equal(h.google.measurement,null);assert.equal(h.choices.length,0);assert.equal(puts(h).length,0);assert.equal(Boolean(h.container.querySelector('[data-map-entry-panel]')),false)});

for(const transition of ['raw-url','account','scope','disabled','external-panel','logout','unmount'])test(`Retained ruler actions cannot cross ${transition}`,async t=>{const h=await fixture(t);await begin(h);await h.act(()=>h.google.onPlace(P));const point=h.google.onPlace,clear=propsOf(button(h,'Neu messen',controls(h))).onClick,end=propsOf(button(h,'Beenden',controls(h))).onClick,invoke=()=>{point(Q);clear();end()};if(transition==='raw-url')h.path(h.router.asPath+'#retired');else if(transition==='account')await h.render({accountKey:B},invoke);else if(transition==='scope')await h.render({scopeKey:{}},invoke);else if(transition==='disabled')await h.render({disabled:true},invoke);else if(transition==='external-panel')await h.render({externalPanelOpen:true},invoke);else if(transition==='logout')await h.act(()=>h.dom.window.dispatchEvent(new h.dom.window.Event('jagdlatein-logout')));else await h.unmount();await h.act(invoke);assert.equal(h.choices.length+h.ownChoices.length,0);assert.equal(puts(h).length,0);assert.equal(Boolean(h.container.querySelector('[data-map-entry-panel]')),false);if(!['raw-url','disabled','logout','unmount'].includes(transition))assert.equal(h.google?.measurement||null,null);if(['logout','unmount'].includes(transition))assert.equal(h.container.textContent,'')});

function svgPoints(h){const d=h.container.querySelector('path.boundary')?.getAttribute('d');assert(d);return[...d.matchAll(/[ML](-?[\d.]+),(-?[\d.]+)/g)].map(m=>[Number(m[1]),Number(m[2])])}
async function pointerTap(h,at,id=41){const surface=h.container.querySelector('svg.surface');assert(surface);const send=type=>{const event=new h.dom.window.Event(type,{bubbles:true,cancelable:true});Object.assign(event,{pointerId:id,pointerType:'touch',button:0,isPrimary:true,clientX:at[0],clientY:at[1]});surface.dispatchEvent(event)};await h.act(()=>send('pointerdown'));await h.act(()=>send('pointerup'))}
test('Two genuine SVG point taps draw the same projected endpoints and approximate distance without loading imagery',async t=>{const h=await fixture(t,{google:false});await click(h,'Nur Grenzen anzeigen');const vertices=svgPoints(h),before=h.calls.length;await begin(h);await pointerTap(h,vertices[0]);await pointerTap(h,vertices[2]);assert(line(h));const first=line(h);for(const[name,expected]of [['x1',vertices[0][0]],['y1',vertices[0][1]],['x2',vertices[2][0]],['y2',vertices[2][1]]])near(Number(first.getAttribute(name)),expected,.1);const corners=own().boundary.coordinates[0],expected=oracle(corners[0],corners[2]);assert(controls(h).textContent.includes(math.formatRevierMapDistance(expected)));assert.equal(h.container.querySelectorAll('svg image').length,0);assert.equal(h.calls.length,before);noEntry(h);await click(h,'Beenden',controls(h));assert.equal(Boolean(line(h)),false)});

const measurementFeatures=h=>[...h.sdk.layers.at(-1).features.values()].filter(n=>['measurement','measurement-point'].includes(n.getProperty('role')));
const sdkFeature = (h, id) => h.sdk.layers.at(-1).getFeatureById(id);
const sdkCoordinates = (h, id) => sdkFeature(h, id)?.data.geometry.coordinates;
const sdkClick = target => target.listeners.find(n => n.name === 'click' && !n.removed).handler;
async function sdkPoint(h, p, feature, handler) {
  const host = h.container.querySelector('[data-revier-google-map]');
  assert(host);
  await h.act(() => {
    for (const type of ['pointerdown', 'pointerup']) {
      const event = new h.window.Event(type, { bubbles: true, cancelable: true });
      Object.assign(event, { pointerId: 41, pointerType: 'mouse', button: 0, isPrimary: true, clientX: 150, clientY: 250 });
      host.dispatchEvent(event);
    }
  });
  const click = handler || sdkClick(feature ? h.sdk.layers.at(-1) : h.sdk.maps.at(-1));
  let stopped = 0;
  await h.act(() => click({ feature, latLng: { lng: () => p[0], lat: () => p[1] }, stop() { stopped++; } }));
  return stopped;
}

const markerTerritory = (other = Q) => own({
  facilities: [{ id: 'seat', name: 'Synthetic seat', type: 'hochsitz', position: P, note: '' }],
  observations: [{ id: 'deer', species: 'Reh', count: 1, observedAt: '2026-12-01T07:00:00.000Z', position: other, note: '' }],
});
const offset = ([x, y]) => [x + .0002, y + .0001];
test('A tap inside a Google seat or sighting symbol uses its saved position at either end of the ruler', async t => {
  const h = await sdkFixture(t, { initial: { territory: markerTerritory() } });
  await h.finish();
  const requests = h.requests.length;
  await begin(h);
  assert.equal(await sdkPoint(h, offset(P), sdkFeature(h, 'p0')), 1);
  assert.deepEqual(sdkCoordinates(h, 'm0'), P);
  assert.equal(await sdkPoint(h, offset(Q), sdkFeature(h, 'p1')), 1);
  assert.deepEqual(sdkCoordinates(h, 'ml'), [P, Q]);
  assert(controls(h).textContent.includes(math.formatRevierMapDistance(oracle(P, Q))));
  const oldMarker = sdkFeature(h, 'p1'), oldClick = sdkClick(h.sdk.layers.at(-1));
  await click(h, 'Ziel ändern', controls(h));
  assert.deepEqual(sdkCoordinates(h, 'm0'), P);
  assert.equal(sdkFeature(h, 'm1'), undefined);
  assert.equal(sdkFeature(h, 'ml'), undefined);
  assert.doesNotMatch(controls(h).textContent, /Luftlinie/);
  await sdkPoint(h, Q, oldMarker);
  await sdkPoint(h, Q, sdkFeature(h, 'p1'), oldClick);
  assert.equal(sdkFeature(h, 'ml'), undefined);
  await sdkPoint(h, offset(Q));
  assert.deepEqual(sdkCoordinates(h, 'ml'), [P, offset(Q)], 'Free taps retain their coordinates');
  assert.equal(h.container.querySelector('[data-revier-pin-card], [data-map-entry-panel]'), null);
  assert.equal(h.requests.length, requests);
  assert.equal(h.sdk.maps.length, 1);
});

for (const [idle, hasPin] of [[false, false], [false, true], [true, false]]) {
  test(`Target changes preserve the native centre and fractional zoom ${idle ? 'after' : 'before'} idle ${hasPin ? 'with a pin' : 'without pins'}`, async t => {
    const territory = hasPin ? own() : own({ facilities: [], observations: [] });
    const h = await sdkFixture(t, { initial: { territory } });
    await h.finish();
    await begin(h);
    assert.equal(Boolean(sdkFeature(h, 'p0')), hasPin);
    await sdkPoint(h, P);
    await sdkPoint(h, Q);
    assert.deepEqual(sdkCoordinates(h, 'ml'), [P, Q]);
    const map = h.sdk.maps.at(-1);
    const fire = name => h.act(() => map.listeners.find(n => n.name === name && !n.removed).handler());
    const center = { lng: 8.506, lat: 47.006 }, zoom = map.zoom + .5;
    await fire('dragstart');
    map.center = { ...center };
    map.zoom = zoom;
    if (idle) await fire('idle');
    const retired = sdkClick(map);
    await click(h, 'Ziel ändern', controls(h));
    assert.equal(h.sdk.maps.length, 1);
    assert.deepEqual(map.center, center);
    near(map.zoom, zoom, 1e-6);
    await sdkPoint(h, Q, undefined, retired);
    assert.deepEqual(sdkCoordinates(h, 'm0'), P);
    assert.equal(sdkFeature(h, 'm1'), undefined);
    await click(h, 'Punkt in Kartenmitte', controls(h));
    const [start, end] = sdkCoordinates(h, 'ml');
    assert.deepEqual(start, P);
    near(end[0], center.lng, 1e-8);
    near(end[1], center.lat, 1e-8);
  });
}

test('Starting, resetting and ending measurement retain a pan and fractional zoom before idle', async t => {
  const h = await sdkFixture(t, { initial: { territory: own() } });
  await h.finish();
  const map = h.sdk.maps.at(-1);
  for (const [step, action] of ['start', 'Neu messen', 'Beenden'].entries()) {
    const center = { lng: 8.506 + .001 * step, lat: 47.006 };
    const zoom = map.zoom + .25;
    await h.act(() => map.listeners.find(n => n.name === 'dragstart' && !n.removed).handler());
    map.center = { ...center };
    map.zoom = zoom;
    if (action === 'start') await begin(h);
    else await click(h, action, controls(h));
    assert.equal(h.sdk.maps.length, 1);
    assert.deepEqual(map.center, center, action);
    near(map.zoom, zoom, 1e-6);
    assert.equal(sdkFeature(h, 'ml'), undefined);
    if (action !== 'Beenden') {
      await sdkPoint(h, P);
      await sdkPoint(h, Q);
      assert.deepEqual(sdkCoordinates(h, 'ml'), [P, Q]);
    }
  }
  assert.equal(controls(h), null);
});

test('A marker from another mode or empty ruler cannot enter a later measurement or open a pin card', async t => {
  const h = await sdkFixture(t, { initial: { territory: markerTerritory() } });
  await h.finish();
  const inactive = sdkFeature(h, 'p0');
  await begin(h);
  await sdkPoint(h, P, inactive);
  assert.equal(sdkFeature(h, 'm0'), undefined);
  const beforeReset = sdkFeature(h, 'p0');
  await click(h, 'Neu messen', controls(h));
  await sdkPoint(h, P, beforeReset);
  assert.equal(sdkFeature(h, 'm0'), undefined);
  const beforeExit = sdkFeature(h, 'p0');
  await click(h, 'Beenden', controls(h));
  await sdkPoint(h, P, beforeExit);
  assert.equal(h.container.querySelector('[data-revier-pin-card]'), null);
  await sdkPoint(h, P, sdkFeature(h, 'p0'));
  assert(h.container.querySelector('[data-revier-pin-card]'));
  assert.equal(measurementFeatures(h).length, 0);
});

test('A new entry on a Google marker still uses the actual tap after ruler mode closes', async t => {
  const placed = [];
  const h = await sdkFixture(t, { initial: {
    territory: markerTerritory(), onCreateAt: point => { placed.push(point); return true; },
  } });
  await h.finish();
  await begin(h);
  const old = sdkFeature(h, 'p0');
  await click(h, 'Beenden', controls(h));
  await click(h, 'Neuen Eintrag auf der Karte anlegen');
  await sdkPoint(h, P, old);
  assert.deepEqual(placed, []);
  await sdkPoint(h, offset(P), sdkFeature(h, 'p0'));
  assert.deepEqual(placed, [offset(P)]);
  assert.equal(h.container.querySelector('[data-revier-pin-card]'), null);
  assert.equal(measurementFeatures(h).length, 0);
});

test('Retained target and marker callbacks cannot cross a lock or a change of account', async t => {
  const h = await fixture(t);
  await begin(h);
  await h.act(() => h.google.onPlace(P));
  await h.act(() => h.google.onPlace(Q));
  const oldChange = propsOf(button(h, 'Ziel ändern', controls(h))).onClick;
  await h.render({ disabled: true }, oldChange);
  await h.render({ disabled: false });
  await h.act(oldChange);
  assert.deepEqual(h.google.measurement.points, [P, Q]);
  const change = propsOf(button(h, 'Ziel ändern', controls(h))).onClick;
  const marker = h.google.onMarker;
  await h.render({ accountKey: B }, change);
  await begin(h);
  await h.act(() => h.google.onPlace(Q));
  await h.act(() => h.google.onPlace(P));
  await h.act(change);
  assert.deepEqual(h.google.measurement.points, [Q, P]);
  await click(h, 'Ziel ändern', controls(h));
  await h.act(() => marker('marker:0'));
  assert.deepEqual(h.google.measurement.points, [Q]);
  await click(h, 'Punkt in Kartenmitte', controls(h));
  assert.deepEqual(h.google.measurement.points, [Q, h.google.view.center]);
  noEntry(h);
});

test('Google keeps different locations in one cluster unselected while co-located entries yield one point', async t => {
  const h = await sdkFixture(t, { initial: { territory: markerTerritory(offset(P)) } });
  await h.finish();
  await begin(h);
  assert.equal(sdkFeature(h, 'p0').getProperty('role'), 'cluster');
  await sdkPoint(h, P, sdkFeature(h, 'p0'));
  assert.match(controls(h).textContent, /Mehrere Orte/);
  assert.equal(sdkFeature(h, 'm0'), undefined);
  await sdkPoint(h, Q);
  assert.doesNotMatch(controls(h).textContent, /Mehrere Orte/);
  await sdkPoint(h, P, sdkFeature(h, 'p0'));
  assert.deepEqual(sdkCoordinates(h, 'm0'), Q);
  assert.equal(sdkFeature(h, 'ml'), undefined);
  await h.render({ territory: markerTerritory(P) });
  await sdkPoint(h, offset(P), sdkFeature(h, 'p0'));
  assert.deepEqual(sdkCoordinates(h, 'ml'), [Q, P]);
  assert.equal(h.container.querySelector('[data-revier-pin-card]'), null);
});

test('A delayed tap on an ambiguous cluster cannot set a point after only the second member moves', async t => {
  const territory = markerTerritory(offset(P));
  const h = await sdkFixture(t, { initial: { territory } });
  await h.finish();
  await begin(h);
  const cluster = sdkFeature(h, 'p0'), retired = sdkClick(h.sdk.layers.at(-1));
  assert.equal(cluster.getProperty('role'), 'cluster');
  // Preserve the boundary, first coordinate, member IDs and the displayed symbol.
  await h.render({ territory: { ...territory, observations: [{ ...territory.observations[0], position: P }] } });
  assert.equal(sdkFeature(h, 'p0').getProperty('role'), 'cluster');
  await sdkPoint(h, offset(P), cluster, retired);
  assert.equal(sdkFeature(h, 'm0'), undefined);
  await sdkPoint(h, offset(P), sdkFeature(h, 'p0'));
  assert.deepEqual(sdkCoordinates(h, 'm0'), P);
  assert.equal(sdkFeature(h, 'ml'), undefined);
});

test('The same SVG start survives a target change, ambiguous taps and retired controls', async t => {
  const h = await fixture(t, { google: false, initial: { territory: markerTerritory(offset(P)) } });
  await click(h, 'Nur Grenzen anzeigen');
  const requests = h.calls.length;
  await begin(h);
  const group = '2 Einträge an verschiedenen Orten';
  await click(h, group);
  assert.match(controls(h).textContent, /Mehrere Orte/);
  assert.equal(h.container.querySelector('[data-revier-measure-point]'), null);
  const [start, second, third] = svgPoints(h);
  await pointerTap(h, start);
  await pointerTap(h, second);
  assert(line(h));
  const change = propsOf(button(h, 'Ziel ändern', controls(h))).onClick;
  const reset = propsOf(button(h, 'Neu messen', controls(h))).onClick;
  const point = n => h.container.querySelector(`[data-revier-measure-point="${n}"]`)?.getAttribute('transform');
  const first = point(1);
  await click(h, 'Ziel ändern', controls(h));
  await h.act(() => { change(); reset(); });
  assert.equal(point(1), first);
  assert.equal(point(2), undefined);
  assert.equal(line(h), null);
  await click(h, group);
  assert.equal(point(1), first);
  assert.equal(point(2), undefined);
  await pointerTap(h, third);
  assert.equal(point(1), first);
  assert(line(h));
  await h.act(() => { change(); reset(); });
  assert(line(h));
  await click(h, 'Neu messen', controls(h));
  assert.equal(point(1), undefined);
  assert.equal(point(2), undefined);
  assert.equal(h.calls.length, requests);
  noEntry(h);
});
test('The actual Google adapter renders two opaque endpoint features and one anchored line without private labels',async t=>{const h=await sdkFixture(t);await h.finish();const requests=h.requests.length;await begin(h);await sdkPoint(h,P);await sdkPoint(h,Q);let features=measurementFeatures(h);assert.equal(features.length,3);const byId=new Map(features.map(n=>[n.getId(),n]));assert.deepEqual([...byId.keys()].sort(),['m0','m1','ml']);assert.deepEqual(byId.get('m0').data.geometry,{type:'Point',coordinates:P});assert.deepEqual(byId.get('m1').data.geometry,{type:'Point',coordinates:Q});assert.deepEqual(byId.get('ml').data.geometry,{type:'LineString',coordinates:[P,Q]});for(const feature of features){assert(Object.keys(feature.data.properties).every(k=>['role','key'].includes(k)));assert.equal(h.sdk.layers.at(-1).style(feature).clickable,false);assert.doesNotMatch(JSON.stringify(feature.data.properties),/synthetic|Privates|11111111|note|name/i)}const map=h.sdk.maps.at(-1),idle=map.listeners.find(n=>n.name==='idle'&&!n.removed);map.center={lng:8.51,lat:47.01};map.zoom+=1;assert(idle);await h.act(()=>idle.handler());features=measurementFeatures(h);assert.deepEqual(features.find(n=>n.getId()==='ml').data.geometry.coordinates,[P,Q]);assert.equal(h.requests.length,requests);assert.equal(h.created.length,0);assert.equal(h.location.length,0);await click(h,'Beenden',controls(h));assert.equal(measurementFeatures(h).length,0);assert.equal(h.sdk.maps.length,1,'The same map and SDK layer remain in use')});


test('Replacing a measurement during native touch waits for every finger before changing the SDK line',async t=>{const first={points:[P,Q]},next={points:[[8.503,47.003],[8.509,47.009]]},h=await touchReady(t,{initial:{measurement:first,placing:true}}),old=h.layer.getFeatureById('ml');assert(old);const imports=h.layer.imports.length,oldClick=h.layer.handler('click');await h.touch('touchstart',touchPair());await h.touch('touchmove',touchPair([95,320],[295,320]));await h.render({measurement:next});assert.equal(h.layer.getFeatureById('ml'),old);assert.equal(h.layer.imports.length,imports);await h.act(()=>oldClick({feature:old,latLng:{lng:()=>P[0],lat:()=>P[1]}}));assert.equal(h.placed.length+h.selectedBoundaries.length+h.selectedMarkers.length,0);await h.touch('touchend',[touchPoint(10,95,320)],[touchPoint(20,295,320)]);assert.equal(h.layer.getFeatureById('ml'),old,'One remaining finger still owns the old drawing');await h.touch('touchend',[]);assert.notEqual(h.layer.getFeatureById('ml'),old);assert.deepEqual(h.layer.getFeatureById('ml').value.geometry.coordinates,next.points);assert.equal(h.layer.imports.length,imports+1);assert.equal(h.sdk.maps.length,1)});

test('Clearing a ruler during native touch removes its features immediately and stale feature clicks never enter the next mode',async t=>{const h=await touchReady(t,{initial:{measurement:{points:[P,Q]},placing:true}}),old=h.layer.getFeatureById('ml'),click=h.layer.handler('click');assert(old);await h.touch('touchstart',touchPair());await h.render({measurement:null,placing:false});for(const id of ['m0','m1','ml'])assert.equal(h.layer.getFeatureById(id),undefined);await h.act(()=>click({feature:old,latLng:{lng:()=>P[0],lat:()=>P[1]}}));assert.equal(h.placed.length+h.selectedBoundaries.length+h.selectedMarkers.length,0);await h.touch('touchend',[]);for(const id of ['m0','m1','ml'])assert.equal(h.layer.getFeatureById(id),undefined);await h.render({measurement:{points:[Q,P]},placing:true});const current=h.layer.getFeatureById('ml');assert(current);assert.notEqual(current,old);await h.act(()=>click({feature:old,latLng:{lng:()=>P[0],lat:()=>P[1]}}));assert.equal(h.placed.length+h.selectedBoundaries.length+h.selectedMarkers.length,0)});


test('Measurement array conversion is bounded and never consumes custom iterators or re-reads validated coordinates',()=>{const api=load('lib/revier-google-maps.js'),first=[8,47],second=[8.1,47.1],points=[first,second];let iterations=0;for(const array of [first,second,points])Object.defineProperty(array,Symbol.iterator,{value(){iterations++;throw Error('A bounded input must not be iterated')}});near(math.getRevierMapDistance(first,second),oracle([8,47],[8.1,47.1]));const features=api.createRevierGoogleFeatures([],[],null,{points}).geojson.features;assert.deepEqual(features.find(n=>n.id==='ml').geometry.coordinates,[[8,47],[8.1,47.1]]);assert.equal(iterations,0);let reads=0;const changing=[8,47];Object.defineProperty(changing,0,{get(){return++reads===1?8:Infinity}});const output=api.createRevierGoogleFeatures([],[],null,{points:[changing]});assert.deepEqual(output.geojson.features[0].geometry.coordinates,[8,47]);assert.equal(reads,1);let mathReads=0;const mathChanging=[8,47];Object.defineProperty(mathChanging,0,{get(){return++mathReads===1?8:Infinity}});near(math.getRevierMapDistance(mathChanging,[8.1,47.1]),oracle([8,47],[8.1,47.1]));assert.equal(mathReads,1);for(const invalid of [[,P],[P,Q,P],[[8,undefined]]])assert.throws(()=>api.createRevierGoogleFeatures([],[],null,{points:invalid}),/Messpunkt/)});

test('Escape retires the ruler and its old point callback before normal placement can begin',async t=>{const entries=[],h=await fixture(t,{initial:{onCreateAt:p=>{entries.push(p);return true}}});await begin(h);await h.act(()=>h.google.onPlace(P));const old=h.google.onPlace,canvas=h.container.querySelector('.canvas');assert(canvas);await h.act(()=>propsOf(canvas).onKeyDown({key:'Escape',target:canvas,currentTarget:canvas,preventDefault(){}}));assert.equal(Boolean(controls(h)),false);assert.equal(h.google.measurement,null);await click(h,'Neuen Eintrag auf der Karte anlegen');await h.act(()=>old(Q));assert.equal(entries.length,0);assert(h.container.querySelector('.placingHint'));await h.act(()=>h.google.onPlace(Q));assert.equal(entries.length,1);assert.deepEqual(entries[0],Q);assert.equal(puts(h).length,0)});

test('An existing local draft cannot be saved through a retained Save action while ruler tools own the map',async t=>{const h=await fixture(t,{main:true});await click(h,'Neuen Eintrag auf der Karte anlegen');await h.act(()=>h.google.onPlace([8.506,47.006]));const editor=h.container.querySelector('[data-map-entry-panel]');assert(editor);await h.act(()=>propsOf(editor.querySelector('input[maxlength="80"]')).onChange({target:{value:'Own draft before measuring'}}));await h.act(()=>propsOf(editor.querySelector('form')).onSubmit({preventDefault(){}}));assert.equal(Boolean(h.container.querySelector('[data-map-entry-panel]')),false);const held=propsOf(button(h,'Im Konto speichern')).onClick;assert.equal(puts(h).length,0);await begin(h);await h.act(()=>h.google.onPlace(P));await h.act(()=>h.google.onPlace(Q));assert.equal(h.container.querySelector('[data-revier-map]').getAttribute('data-map-tools-open'),'true');await h.act(()=>held());assert.equal(puts(h).length,0,'Measuring does not save or expose a stored measure field');await click(h,'Beenden',controls(h));await click(h,'Im Konto speichern');assert.equal(puts(h).length,1);const call=puts(h)[0],sent=JSON.parse(call.options.body);assert.equal(sent.territories[0].facilities.length,2);assert(sent.territories[0].facilities.some(n=>n.name==='Own draft before measuring'));assert.doesNotMatch(JSON.stringify(sent),/measurement|measurePoints|distanceMeasure/);assert(!JSON.stringify(sent).includes(String(P[0])));assert(!JSON.stringify(sent).includes(String(Q[0])));await h.respond(call,{settings:sent,accountKey:A,revision:4,deliveryReady:false,delivery:{message:'Synthetic delivery disabled'}})});


test('A visible SVG facility marker becomes a measurement endpoint without opening its entry details',async t=>{const h=await fixture(t,{google:false});await click(h,'Nur Grenzen anzeigen');await begin(h);const marker=button(h,'Private seat als Messpunkt wählen'),surface=h.container.querySelector('svg.surface'),size=surface.getAttribute('viewBox').split(/\s+/).map(Number),expected=[parseFloat(marker.style.left)/100*size[2],parseFloat(marker.style.top)/100*size[3]];await click(h,'Private seat als Messpunkt wählen');const dot=h.container.querySelector('[data-revier-measure-point="1"]');assert(dot);const transform=dot.getAttribute('transform').match(/^translate\(([-\d.]+) ([-\d.]+)\)$/);assert(transform);near(Number(transform[1]),expected[0],.1);near(Number(transform[2]),expected[1],.1);noEntry(h);assert.equal(h.choices.length+h.ownChoices.length,0);const vertices=svgPoints(h);await pointerTap(h,vertices[2]);assert(line(h));const distance=oracle(own().facilities[0].position,own().boundary.coordinates[0][2]);assert(controls(h).textContent.includes(math.formatRevierMapDistance(distance)));noEntry(h)});

test('Current ruler input rejects polar coordinates unsupported by the SDK before altering the displayed measurement',async t=>{const h=await fixture(t,{main:true});await begin(h);for(const point of [[0,90],[0,-90],[181,47],[8,NaN]]){await h.act(()=>h.google.onPlace(point));assert.equal(h.google.measurement,null);assert(controls(h));noEntry(h)}await h.act(()=>h.google.onPlace(P));assert.deepEqual(h.google.measurement.points,[P]);await h.act(()=>h.google.onPlace([0,90]));assert.deepEqual(h.google.measurement.points,[P]);await h.act(()=>h.google.onPlace(Q));assert.deepEqual(h.google.measurement.points,[P,Q]);noEntry(h)});
