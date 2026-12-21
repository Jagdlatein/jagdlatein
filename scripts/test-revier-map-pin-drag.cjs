// Actual canvas, gestures, ReactDOM and (where indicated) Google adapter.
// All records, provider callbacks and browser services are isolated doubles.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { createRequire } = require('node:module');
const { createLoader } = require('./helpers/project-module.cjs');
const map = createLoader()('lib/revier-map-view.js');
function harness(name) {
  const file = path.join(__dirname, 'test-revier-' + name + '.cjs');
  const body = fs.readFileSync(file, 'utf8'), end = body.indexOf('\ntest(');
  assert.ok(end > 0);
  return new Function('require', body.slice(0, end) + '\nreturn { fixture, propsOf, territory, OTHER };')(createRequire(file));
}
const local = harness('map-canvas'), google = harness('google-integration');
const viewport = { width: 390, height: 640 };
const camera = { id: 'one', name: 'Kamera Wald', type: 'wildkamera', position: [8.005,47.005], note: 'Lokal' };
const area = () => local.territory({ facilities: [{ ...camera }], observations: [] });
const point = element => [parseFloat(element.style.left) * 3.9, parseFloat(element.style.top) * 6.4];
const pin = h => h.container.querySelector('[data-revier-drag-pin=true]');
const card = h => h.container.querySelector('[data-revier-pin-card]');
const moveMode = h => h.container.querySelector('[data-revier-placement-mode=move]');
function send(h, el, type, x, y, pointerId=7) {
  const e = new h.window.MouseEvent(type, { bubbles:true, cancelable:true, clientX:x, clientY:y, button:0, detail:1 });
  Object.defineProperties(e, { pointerId:{value:pointerId}, isPrimary:{value:pointerId===7}, pointerType:{value:'touch'} });
  el.dispatchEvent(e);
}
const touch = (h,...args) => h.call(() => send(h,...args));
async function ready(t, extra={}) {
  const moves = [];
  const h = await local.fixture(t, { territory:area(), onMoveEntry:(...args)=>{moves.push(args);return true;}, ...extra });
  await h.click('Nur Grenzen anzeigen');
  return Object.assign(h, {moves});
}
function expected(h, initial, delta, heading=0) {
  const view = map.fitRevierMapView(h.props.territory.boundary, viewport, 72);
  return map.revierMapViewportToPoint(view, viewport, initial.map((n,i)=>n+delta[i]), heading);
}
function near(actual, wanted) {
  assert.ok(actual?.length === 2 && actual.every((x,i)=>Math.abs(x-wanted[i])<1e-7), JSON.stringify({actual,wanted}));
}
test('Touch drag previews locally, preserves finger offset and drops exactly once without opening an editor',async t=>{
  const h=await ready(t), el=pin(h), initial=point(el), original=structuredClone(h.props.territory);
  assert.ok(el); await touch(h,el,'pointerdown',202,327);
  await touch(h,el,'pointermove',205,325);assert.equal(el.dataset.pinDragging,undefined);
  await touch(h,el,'pointermove',242,277);
  assert.equal(el.dataset.pinDragging,'true');assert.equal(h.moves.length,0);assert.equal(card(h),null);
  await touch(h,el,'pointerup',242,277);await touch(h,el,'pointerup',242,277);await touch(h,el,'click',242,277);
  assert.equal(h.moves.length,1);assert.equal(h.moves[0][0],'facility');assert.equal(h.moves[0][1],h.props.territory.facilities[0]);
  near(h.moves[0][2],expected(h,initial,[40,-50]));assert.deepEqual(h.props.territory,original);
  assert.equal(el.dataset.pinDragging,undefined);assert.equal(card(h),null);assert.deepEqual(h.created,[]);
});
test('Short tap reveals one compact card. Retargeting by tap changes only the position, without input fields',async t=>{
  const h=await ready(t),el=pin(h);
  await touch(h,el,'pointerdown',195,320);await touch(h,el,'pointerup',196,321);await touch(h,el,'click',196,321);
  assert.equal(card(h).dataset.revierPinCard,'single');assert.equal(card(h).querySelector('details').open,false);
  assert.equal(card(h).querySelector('input'),null);assert.equal(h.moves.length,0);
  await h.click('Einrichtung Kamera Wald verschieben');
  assert.equal(card(h),null);assert.ok(moveMode(h));assert.equal(moveMode(h).querySelector('[aria-label="Eintrag wählen"]'),null);
  assert.equal(h.window.document.activeElement,h.canvas());
  await touch(h,h.surface(),'pointerdown',160,260);await touch(h,h.surface(),'pointerup',160,260);
  assert.equal(h.moves.length,1);near(h.moves[0][2],expected(h,[160,260],[0,0]));assert.deepEqual(h.created,[]);assert.equal(moveMode(h),null);
});
test('A cluster cannot be dragged. Move one sighting by identity even when a facility has the same ID',async t=>{
  const territory=area();territory.observations=[{...local.territory().observations[0],id:camera.id}];
  const h=await ready(t,{territory});assert.equal(pin(h),null);
  await h.click('2 Einträge an diesem Ort anzeigen');assert.equal(card(h).dataset.revierPinCard,'group');
  const retained = local.propsOf(h.button('Sichtung Reh verschieben')).onClick;
  await h.call(retained);await h.click('Abbrechen');await h.call(retained);
  assert.equal(moveMode(h),null);assert.equal(h.moves.length,0);
  await h.click('2 Einträge an diesem Ort anzeigen');await h.click('Sichtung Reh verschieben');
  const place=local.propsOf(h.button('Mittelpunkt wählen')).onClick;
  await h.call(()=>{place();place();});
  assert.equal(h.moves.length,1); assert.equal(h.moves[0][0],'observation');assert.equal(h.moves[0][1],territory.observations[0]);
  assert.deepEqual(h.created,[]);
});
test('Second contact, pointer cancellation, lost capture, Escape, window blur and off-map drops never move a pin',async t=>{
  const h=await ready(t), el=pin(h);
  for(const event of ['pointercancel','lostpointercapture','second','blur','escape','outside']){
    await touch(h,el,'pointerdown',195,320);await touch(h,el,'pointermove',251,267);
    assert.equal(el.dataset.pinDragging,'true');
    if(event==='second')await touch(h,h.canvas(),'pointerdown',260,290,8);
    else if(event==='escape')await h.call(()=>h.window.dispatchEvent(new h.window.KeyboardEvent('keydown',{key:'Escape'})));
    else if(event==='blur')await h.call(()=>h.window.dispatchEvent(new h.window.Event('blur')));
    else if(event!=='outside')await touch(h,el,event,251,267);
    await touch(h,el,'pointerup',event==='outside'?-25:251,267);
    assert.equal(el.dataset.pinDragging,undefined,event);assert.equal(h.moves.length,0,event);
  }
});
test('Retained drag and tap callbacks expire with the record, camera, account, panel or mount',async t=>{
  const h=await ready(t);
  for(const change of ['record','camera','account','panel','unmount']){
    const el=pin(h);assert.ok(el);await touch(h,el,'pointerdown',195,320);await touch(h,el,'pointermove',264,279);
    const up=local.propsOf(el).onPointerUp;
    if(change==='record')await h.render({territory:area()});
    if(change==='camera')await h.click('Karte vergrössern');
    if(change==='account'){await h.render({accountKey:local.OTHER});await h.click('Nur Grenzen anzeigen');}
    if(change==='panel'){await h.render({externalPanelOpen:true});await h.render({externalPanelOpen:false});}
    if(change==='unmount')await h.unmount();
    await h.call(()=>up({pointerId:7,clientX:264,clientY:279}));
    assert.equal(h.moves.length,0,change);
  }
});
test('Rejected move stays in the same strip, supports retry and never falls through to create',async t=>{
  let calls=0;
  const h=await ready(t,{onMoveEntry:()=>++calls===2});
  await h.click('Kamera Wald anzeigen');await h.click('Einrichtung Kamera Wald verschieben');await h.click('Mittelpunkt wählen');
  assert.match(moveMode(h).textContent,/fehlgeschlagen/);
  await h.click('Mittelpunkt wählen');assert.equal(moveMode(h),null); assert.equal(calls,2);assert.deepEqual(h.created,[]);
});
test('Google adapter accepts a drag on a settled camera and rejects provider motion before drop',async t=>{
  const moves=[], territory=area();
  const h=await google.fixture(t,{initial:{territory,territories:[territory],onMoveEntry:(...args)=>{moves.push(args);return true;}}});
  await h.activate();assert.equal(pin(h),null,'No invisible target before the orientation is known');
  h.map.getHeading=()=>0;await h.call(h.map.handler('idle'));
  const el=pin(h);assert.ok(el);assert.equal(el.dataset.googlePin,'true');
  assert.doesNotMatch(JSON.stringify(h.layer.imports),/Kamera Wald|Lokal/);
  await touch(h,el,'pointerdown',195,320);await touch(h,el,'pointermove',215,360);
  assert.equal(el.dataset.pinDragging,'true');
  h.map.zoom++;await touch(h,el,'pointerup',215,360);assert.equal(moves.length,0);
  h.map.zoom--;await touch(h,el,'pointerdown',195,320);await touch(h,el,'pointerup',215,360);
  assert.equal(moves.length,1);near(moves[0][2],expected(h,point(el),[20,40]));
  assert.equal(h.created.length,0);
});
test('Near-edge drag preserves the intended point and keeps the symbol within reach',async t=>{
  const h=await ready(t), el=pin(h), initial=point(el);
  await touch(h,el,'pointerdown',195,320);
  await touch(h,el,'pointerup',120,42);
  assert.equal(h.moves.length,1);
  const position=h.moves[0][2];
  near(position,expected(h,initial,[-75,-278]));
  await h.render({territory:local.territory({facilities:[{...camera,position}],observations:[]})});
  assert.ok(pin(h));near(point(pin(h)),[initial[0]-75,80]);
  await h.render({territory:area()});
  assert.ok(pin(h),'undo should still show the original position');
  near(point(pin(h)),[initial[0],358]);
});
test('A tap on the free map or Escape closes the actions without modifying the symbol',async t=>{
  const h=await ready(t);
  await h.click('Kamera Wald anzeigen');
  const close=h.button('Karteneinträge schliessen');
  assert.equal(h.window.document.activeElement,close);
  await h.call(()=>close.dispatchEvent(new h.window.KeyboardEvent('keydown',{bubbles:true,key:'Escape'})));
  assert.equal(card(h),null);
  await h.click('Kamera Wald anzeigen');
  await touch(h,h.container.querySelector('[data-revier-map]'),'click',150,401);
  assert.equal(card(h),null);assert.equal(h.moves.length,0);assert.equal(h.created.length,0);
});
test('A pointer released outside the Google host does not block subsequent pin drags',async t=>{
  const moves=[],territory=area();
  const h=await google.fixture(t,{initial:{territory,territories:[territory],onMoveEntry:(...args)=>{moves.push(args);return true;}}});
  await h.activate();h.map.getHeading=()=>0;await h.call(h.map.handler('idle'));
  const el=pin(h);
  for(const type of ['pointerup','pointercancel','blur']){
    await touch(h,h.map.host,'pointerdown',120,230);
    if(type==='blur')await h.call(()=>h.window.dispatchEvent(new h.window.Event('blur')));
    else await touch(h,el,type,195,320);
    await touch(h,el,'pointerdown',195,320);
    await touch(h,el,'pointerup',200,375);
  }
  assert.equal(moves.length,3);assert.equal(h.created.length,0);
});
test('A quarter turn on Google keeps direct symbol movement aligned with the displayed map',async t=>{
  const moves=[],territory=area();
  const h=await google.fixture(t,{initial:{territory,territories:[territory],onMoveEntry:(...args)=>{moves.push(args);return true;}}});
  await h.activate();
  let heading=90;
  h.map.getHeading=()=>heading;
  h.map.setHeading=value=>{heading=value;};
  h.map.getRenderingType=()=>'VECTOR';
  await h.call(h.map.handler('idle'));
  const el=pin(h),initial=point(el);
  await touch(h,el,'pointerdown',195,320);
  await touch(h,el,'pointerup',260,347);
  assert.equal(moves.length,1);assert.equal(heading,90);
  near(moves[0][2],expected(h,initial,[65,27],90));
});
