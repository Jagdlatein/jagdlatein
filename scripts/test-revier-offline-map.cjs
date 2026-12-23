// Synthetic sketches only. No real location, map service, account or disk writes.
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
const { createLoader, local } = require('./helpers/project-module.cjs');
const { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM || path.join(process.env.TEMP || '', 'jagdlatein-page-menu-dom/node_modules/jsdom'));
const React = local('react'), load = createLoader();
const { exportRevierOfflineMap: svg } = load('lib/revier-offline-map.js');
const Offline = load('components/RevierOfflineMap.js').default;

const ring = (x, y, size) => [[x,y],[x+size,y],[x+size,y+size],[x,y+size],[x,y]];
const outline = { type: 'MultiPolygon', coordinates: [[ring(8,47,.04),ring(8.01,47.01,.01)], [ring(8.06,47,.015)]] };
const pin = { id:'camera-id-private', name:'Kamera Ost', type:'wildkamera', position:[8.01,47.03], note:'Private Wartung' };
const sighting = { id:'sighting-id-private', species:'Fuchs', count:3, observedAt:'2026-10-25T22:34:00.000Z', position:[8.01,47.03], note:'Private Notiz' };
const area = () => ({ id:'private-area-id', name:'Südhang', country:'CH', region:'SG', boundary:outline, facilities:[pin], observations:[sighting] });
const parse = source => new JSDOM(source,{contentType:'image/svg+xml'}).window.document;
const stamp = new Date('2026-11-01T00:00:00Z');

test('Offline image keeps both polygons, hole, north, scale and all names, excluding observations unless requested',()=>{
  const source=area(), before=structuredClone(source);
  const raw=svg(source,false,stamp), doc=parse(raw);
  const paths=doc.querySelectorAll('path[fill-rule="evenodd"]');
  assert.equal(paths.length,2);
  assert.equal(paths[0].getAttribute('d').match(/M/g).length,2);
  assert.equal(paths[1].getAttribute('d').match(/M/g).length,1);
  assert.match(raw,/>N<\/text>/);
  assert.match(raw,/ca\. [0-9.]+ (km|m)</);
  assert.match(raw,/Kamera Ost/);
  assert.doesNotMatch(raw,/Fuchs|Sichtung|Private Wartung|Private Notiz|private|undefined|NaN|Infinity/);
  const all=svg(source,true,stamp);
  assert.match(all,/Fuchs · 3/); assert.match(all,/Sichtung · .*23:34/);
  assert.match(all,/Nahe Punkte teilen sich eine Nummer/);
  assert.doesNotMatch(all,/Private Wartung|Private Notiz|private/);
  assert.deepEqual(source,before);
});

test('Single point and observations alone are allowed with an explicit no-boundary label, but no shape is invented',()=>{
  const lone={...area(),boundary:null};
  const raw=svg(lone);
  assert.match(raw,/Nur Punkte · keine Reviergrenze/);
  assert.doesNotMatch(raw,/fill-rule|NaN|Infinity/);
  const observations={...lone,facilities:[]};
  assert.throws(()=>svg(observations),/Kartenpunkt/);
  assert.match(svg(observations,true),/Fuchs/);
  assert.throws(()=>svg({...observations,observations:[]},true));
  assert.throws(()=>svg({...lone,facilities:[{...pin,position:[8,94]}]}));
  assert.throws(()=>svg(lone,'yes'));
});

test('XML fragments, control characters and HTML are only inert text. Even SVG has no external resources',()=>{
  const bad='</text><script>alert(42)</script><image href="https://invalid.invalid">';
  const doc=parse(svg({...area(),name:bad,facilities:[{...pin,name:'<img src="abc"> & \ud800\u202eStall'}],
    observations:[{...sighting,species:bad}]},true));
  assert.equal(doc.querySelector('script, a, image, use, foreignObject, style, [href], [onload]'),null);
  assert.match(doc.querySelector('title').textContent,/<script>alert\(42\)<\/script>/);
  assert.match(doc.documentElement.textContent,/Stall/);
  assert.doesNotMatch(doc.documentElement.textContent,/\u202e/);
});

test('Dated SG sketch carries its attribution, archival caveat, edited state, licence and credit as text',()=>{
  const source={...area(),boundarySource:{sourceId:'ch-sg-jagdreviere-20240819',featureId:'56',datasetDate:'2024-08-19',
    fetchedAt:'2026-12-01T00:00:00.000Z',changed:true}};
  const doc=parse(svg(source));
  const printed=doc.documentElement.textContent.replace(/\s/g,'');
  for(const text of ['©KantonSt.Gallen·ANJF/AREG','Archivstand2024-08-19','BearbeiteteGrenzskizze','heutigePachtgrenzenistnichtbestätigt',
    'CCBY4.0','https://creativecommons.org/licenses/by/4.0/','metadata.geo.sg.ch/geo_records/33']) assert.ok(printed.includes(text),text);
  assert.equal(doc.querySelector('[href]'),null);
  assert.throws(()=>svg({...source,region:'ZH'}));
  assert.throws(()=>svg({...source,boundary:null}));
});

test('Fifty facilities and a hundred sightings do not get cropped or omitted',()=>{
  const many={...area(),facilities:Array.from({length:50},(_,i)=>({...pin,id:'m'+i,name:'W'.repeat(78)+String(i)})),
    observations:Array.from({length:100},(_,i)=>({...sighting,id:'s'+i,position:[8.02+i*.0001,47.02]}))};
  const doc=parse(svg(many,true));
  const texts=[...doc.querySelectorAll('text')];
  assert.equal(texts.filter(t=>t.textContent==='Wildkamera').length,50);
  assert.equal(texts.filter(t=>t.textContent.startsWith('Sichtung ·')).length,100);
  const height=Number(doc.documentElement.getAttribute('height'));
  assert.ok(texts.every(t=>Number(t.getAttribute('y'))<height && Number(t.getAttribute('x'))<1040));
});

async function fixture(t, native=false){
  const dom=new JSDOM('<!doctype html><div id="root"></div>',{url:'https://example.invalid/mein-revier'});
  const {window}=dom,{document}=window;
  const unexpected=()=>assert.fail('No storage or network access');
  if(native) Object.defineProperty(window.navigator,'userAgent',{value:'JagdlateinApp/5 (iPhone) AppleWebKit/605.1'});
  for (const property of ['localStorage','sessionStorage']) Object.defineProperty(window,property,{get:unexpected});
  const old=new Map();
  for(const [name,value] of Object.entries({window,document,navigator:window.navigator,HTMLElement:window.HTMLElement,IS_REACT_ACT_ENVIRONMENT:true,fetch:unexpected})){
    old.set(name,Object.getOwnPropertyDescriptor(globalThis,name));
    Object.defineProperty(globalThis,name,{value,writable:true,configurable:true});
  }
  const blobs=[],downloads=[],releases=[],container=document.getElementById('root');
  let active=true,closed=false,onCreate=null;
  t.mock.method(URL,'createObjectURL',blob=>{blobs.push(blob);onCreate?.();return 'blob:synthetic'});
  t.mock.method(URL,'revokeObjectURL',url=>releases.push(url));
  t.mock.method(window.HTMLAnchorElement.prototype,'click',function(){downloads.push([this.download,this.isConnected])});
  const root=local('react-dom/client').createRoot(container);
  const act=fn=>React.act(async()=>{fn()});
  const render=territory=>act(()=>root.render(React.createElement(React.StrictMode,null,React.createElement(Offline,{territory,isCurrent:()=>active}))));
  const close=async()=>{if(!closed){closed=true;await act(()=>root.unmount())}};
  t.after(async()=>{await close();dom.window.close();for(const [key,desc] of old)desc?Object.defineProperty(globalThis,key,desc):delete globalThis[key]});
  const button=label=>[...container.querySelectorAll('button')].find(b=>b.textContent.includes(label));
  const click=label=>act(()=>button(label).click());
  const toggle=()=>act(()=>container.querySelector('input').click());
  const held=label=>{const node=button(label);return node[Object.keys(node).find(k=>k.startsWith('__reactProps$'))].onClick};
  await render(area());
  return {act,render,click,button,held,close,toggle,blobs,downloads,releases,container,setActive:value=>{active=value},duringCreate:fn=>{onCreate=fn}};
}

test('Explicit download uses one disposable SVG and no comments or automatic files. Sightings require opt-in',async t=>{
  const h=await fixture(t);
  assert.match(h.container.textContent,/Privat.*Grenze.*Einrichtungen.*Namen und Orte/);
  assert.equal(h.blobs.length,0);
  await h.click('Karte laden');
  assert.deepEqual(h.downloads,[['jagdlatein-revierkarte.svg',true]]);
  assert.equal(h.blobs[0].type,'image/svg+xml;charset=utf-8');
  assert.doesNotMatch(await h.blobs[0].text(),/Fuchs|Private Wartung|Private Notiz/);
  assert.equal(h.container.ownerDocument.querySelector('a[download]'),null);
  await h.toggle();await h.click('Karte laden');
  assert.match(await h.blobs[1].text(),/Fuchs/);
});

test('Retained controls cannot export after opt-out, territory change, loss of origin, or unmount',async t=>{
  const h=await fixture(t);
  await h.toggle();
  const old=h.held('Karte laden');
  await h.toggle();await h.act(old);
  assert.equal(h.blobs.length,0);
  await h.toggle();const switched=h.held('Karte laden');
  await h.render({...area(),id:'new'});
  assert.equal(h.container.querySelector('input').checked,false);
  await h.act(switched);
  h.setActive(false);await h.click('Karte laden');
  h.setActive(true);h.duringCreate(()=>h.setActive(false));await h.click('Karte laden');
  assert.equal(h.blobs.length,1);assert.equal(h.downloads.length,0);
  const late=h.held('Karte laden');h.setActive(true);await h.close();await h.act(late);
  assert.equal(h.blobs.length,1);
});

test('Native preview opens locally on request, never sends a blob navigation and clears on replacement',async t=>{
  const h=await fixture(t,true);
  assert.equal(h.button('Karte laden'),undefined);
  await h.click('Als Bild anzeigen');
  const image=h.container.querySelector('img');
  assert.match(image.src,/^data:image\/svg\+xml/);
  assert.doesNotMatch(decodeURIComponent(image.src),/Fuchs|Private Wartung|Private Notiz/);
  assert.match(h.container.textContent,/Vorschau allein bleibt nicht offline/);
  await h.render({...area(),id:'other'});
  assert.equal(h.container.querySelector('img'),null);
  assert.equal(h.blobs.length,0);
  assert.equal(h.downloads.length,0);
});

test('The optional camera inspection, user notes and plan details are never embedded in the private image',()=>{
  const inspection={due:'2026-12-24',checked:'2026-12-01',battery:82,status:'open',note:'Geschützte Kontrolle'};
  const { createRevierPlan } = load('lib/revier-planning.js');
  const plan={...createRevierPlan('private-area-id','11111111-1111-4111-8111-111111111111'),title:'Geheime Planung',meeting:'Privater Treffpunkt'};
  const raw=svg({...area(),facilities:[{...pin,inspection}],plans:[plan]},true,stamp);
  assert.match(raw,/Kamera Ost/); assert.match(raw,/Fuchs/);
  assert.doesNotMatch(raw,/Geschützte Kontrolle|Geheime Planung|Privater Treffpunkt|2026-12-24|Private Wartung|Private Notiz/);
});

test('Image is prepared locally only on request, converts to a PNG if supported and disappears on opt-out',async t=>{
  const h=await fixture(t,true);
  const {defaultView:win}=h.container.ownerDocument;
  const pixels=[];
  t.mock.method(win.HTMLCanvasElement.prototype,'getContext',()=>({drawImage(img,x,y){pixels.push([img,x,y])}}));
  t.mock.method(win.HTMLCanvasElement.prototype,'toDataURL',mime=>{
    assert.equal(mime,'image/png');
    return 'data:image/png;base64,c3ludGhldGlj';
  });
  await h.toggle();
  await h.click('Als Bild anzeigen');
  const img=h.container.querySelector('img');
  Object.defineProperties(img,{naturalWidth:{value:1040},naturalHeight:{value:2200}});
  assert.match(decodeURIComponent(img.src),/Fuchs/);
  await h.act(()=>img.dispatchEvent(new win.Event('load')));
  assert.deepEqual(pixels,[[img,0,0]]);
  assert.match(h.container.querySelector('img').src,/^data:image\/png;/);
  await h.toggle();
  assert.equal(h.container.querySelector('img'),null);
  assert.equal(h.blobs.length,0);
  assert.equal(h.downloads.length,0);
});
