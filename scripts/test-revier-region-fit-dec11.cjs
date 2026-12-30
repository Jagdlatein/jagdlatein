// Real Canvas, boundary hook, Google adapter and SVG with the exact local SG
// archive. Only own HTTP, the Google SDK surface, GPS and storage are doubles.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{createRequire}=require('node:module');
const dependencies=require('./helpers/project-module.cjs'),load=dependencies.createLoader();
const fixtureFile=path.join(__dirname,'test-revier-google-direct.cjs'),fixtureSource=fs.readFileSync(fixtureFile,'utf8'),end=fixtureSource.indexOf('\nconst placeResult=');assert.ok(end>0&&!fixtureSource.slice(0,end).includes('\ntest('));
const fixtureModule={exports:{}};new Function('require','module','exports',fixtureSource.slice(0,end)+'\nmodule.exports={fixture,propsOf,territory};')(createRequire(fixtureFile),fixtureModule,fixtureModule.exports);
const{fixture:direct,propsOf,territory}=fixtureModule.exports;
const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222',STAMP='2026-12-02T23:59:00.000Z';
const digest=bytes=>crypto.createHash('sha256').update(bytes).digest('hex'),snapshotBytes=fs.readFileSync(path.join(dependencies.root,'data/geodata/sg-jagdreviere-20240819.json'));
assert.equal(digest(snapshotBytes),'397338745bd726f87ac3e8c18b76d11cfb4799d9bf1771e0cc0bbf2f796841ba');
const source=load('lib/revier-boundary-sources.js').getRevierBoundarySource('CH','SG'),parsed=load('lib/revier-boundaries-server.js').parseOfficialBoundaries(JSON.parse(snapshotBytes),STAMP,source),body={...load('lib/revier-map-boundaries.js').createRevierMapBoundaryResponse(parsed,{country:'CH',region:'SG'}),accountKey:A};
assert.deepEqual(body.completeness,{numberMatched:188,numberReturned:188,featureCount:188,complete:true,territories:144,protectedAreas:44,ready:188,unsupported:0});
const bodyHash=digest(JSON.stringify(body)),valens=body.entries.find(e=>e.id==='56'),math=load('lib/revier-map-view.js'),core=load('lib/revier-core.js');
const square=(x,y)=>({type:'Polygon',coordinates:[[[x,y],[x+.01,y],[x+.01,y+.01],[x,y+.01],[x,y]]]});
const own=()=>territory({name:'Valens',boundary:valens.boundary,boundarySource:valens.boundarySource});
const foreign=()=>territory({id:'far-own',name:'Synthetic own DE territory',country:'DE',region:'NW',boundary:square(6.6,51.6)});
const external=(origin,data=body,phase='ready')=>({origin,data,datasets:data?[data]:[],phase,error:'',reload:()=>true});
const camera=h=>({center:{...h.sdk.maps.at(-1).center},zoom:h.sdk.maps.at(-1).zoom});
const native=h=>propsOf(h.button('Region anzeigen')).onClick;
const visibleGoogle=h=>[...h.sdk.layers.at(-1).features.values()].filter(f=>['official','protected'].includes(f.data.properties.role));
const visibleSvg=h=>[...h.container.querySelectorAll('path[role="button"]')].filter(n=>n.classList.contains('officialBoundary')||n.classList.contains('protectedBoundary'));
async function ready(t,{svg=false,hook=false,data=body,phase='ready',initial={}}={}){
 const origin={},owned=own(),h=await direct(t,{...(svg?{configuration:{enabled:'false',apiKey:''}}:{}),initial:{territory:owned,territories:[owned,foreign()],showAllAvailableBoundaries:false,...(!hook?{boundaryCatalogueOrigin:origin,boundaryCatalogue:external(origin,data,phase)}:{disabled:true}),...initial}});
 if(hook){const fetcher=global.fetch;global.fetch=(url,options)=>{if(typeof url==='string'&&url.startsWith('/api/revier/boundaries?')){void fetcher(url,options);return Promise.resolve(Response.json(data,{headers:{'X-Jagdlatein-Boundary-Transport':'json-stream-v1'}}));}return fetcher(url,options)};await h.render({disabled:false});}
 if(svg)await h.click('Nur Grenzen anzeigen');else await h.finish();
 return{...h,catalogueOrigin:origin};
}
for(const svg of [false,true])test(`${svg?'SVG':'Google'} direct Region shows all144 SG territories and44 other original shapes without a panel or foreign own-territory framing`,async t=>{
 const h=await ready(t,{svg,hook:!svg}),original=structuredClone(h.props.territory),requests=h.requests.length;
 assert.match(h.button('Region anzeigen').textContent,/Region/);assert.match(h.button('Ganzes Revier anzeigen').textContent,/Revier/);assert.equal(h.button('Region anzeigen').disabled,false);
 const before=svg?h.container.querySelector('path.boundary').getAttribute('d'):camera(h);await h.click('Region anzeigen');
 assert.equal(!!h.container.querySelector('aside[aria-label="Kartenebenen"]'),false);assert.equal(!!h.container.querySelector('[aria-label="Ausgewählte Reviergrenze"]'),false);
 if(svg){assert.equal(visibleSvg(h).length,188);assert.equal(h.container.querySelectorAll('path.officialBoundary').length,144);assert.equal(h.container.querySelectorAll('path.protectedBoundary').length,44);assert.equal(h.container.querySelectorAll('path.otherBoundary').length,0);}
 else{const actual=camera(h),expected=math.fitRevierMapBounds(body.entries.map(e=>core.getRevierBounds(e.boundary)),{width:390,height:640},72);assert.ok(Math.abs(actual.center.lng-expected.center[0])<1e-9);assert.ok(Math.abs(actual.center.lat-expected.center[1])<1e-9);assert.equal(actual.zoom,expected.zoom);assert.equal(visibleGoogle(h).length,188);assert.equal(visibleGoogle(h).filter(f=>f.data.properties.role==='official').length,144);assert.equal(visibleGoogle(h).filter(f=>f.data.properties.role==='protected').length,44);assert.deepEqual(visibleGoogle(h).map(f=>digest(JSON.stringify(f.data.geometry))).sort(),body.entries.map(e=>digest(JSON.stringify(e.boundary))).sort(),'Every original SG geometry must reach the SDK unchanged');assert.ok([...h.sdk.layers.at(-1).features.values()].every(f=>f.data.properties.role!=='own'));const calls=h.requests.filter(r=>r.url.startsWith('/api/revier/boundaries?'));assert.ok(calls.length>0);assert.ok(calls.every(r=>new URL(r.url,'https://example.invalid').searchParams.get('region')==='SG'));}
 assert.deepEqual(h.props.territory,original);assert.equal(h.requests.length,requests);await h.render();if(svg)assert.equal(visibleSvg(h).length,188);else assert.equal(visibleGoogle(h).length,188);
 await h.click('Ganzes Revier anzeigen');if(svg)assert.equal(h.container.querySelector('path.boundary').getAttribute('d'),before);else assert.deepEqual(camera(h),before);
 assert.equal(digest(JSON.stringify(body)),bodyHash);assert.equal(digest(fs.readFileSync(path.join(dependencies.root,'data/geodata/sg-jagdreviere-20240819.json'))),digest(snapshotBytes));
});
test('The standard preview retains one Region target and has no private Revier target',async t=>{
 const h=await ready(t,{initial:{selectionPreview:true,territory:territory({id:':region:'+body.source.id,name:'St. Gallen',boundary:null,facilities:[],observations:[]}),territories:[]}});
 assert.equal(h.container.querySelectorAll('button[aria-label="Region anzeigen"]').length,1);assert.equal(h.container.querySelector('button[aria-label="Ganzes Revier anzeigen"]'),null);await h.click('Region anzeigen');assert.equal(visibleGoogle(h).length,188);
});
test('Loading, invalid-account and unavailable regional catalogues cannot fit or fall back to a foreign source',async t=>{
 const h=await ready(t,{data:null,phase:'loading'}),before=camera(h),first=native(h);assert.equal(h.button('Region anzeigen').disabled,true);await h.act(()=>first());assert.deepEqual(camera(h),before);
 const wrong={...body,accountKey:B};await h.render({boundaryCatalogue:external(h.catalogueOrigin,wrong)});assert.equal(h.button('Region anzeigen').disabled,true);await h.act(()=>native(h)());assert.deepEqual(camera(h),before);
 await h.render({boundaryCatalogue:external(h.catalogueOrigin,null,'unavailable')});assert.equal(h.button('Region anzeigen').disabled,true);assert.deepEqual(camera(h),before);
});
test('Held regional fits stop before disabled or external-panel transitions and resume only through the current control',async t=>{
 const h=await ready(t),before=camera(h),held=native(h);await h.render({disabled:true},()=>held());assert.deepEqual(camera(h),before);await h.act(()=>held());assert.deepEqual(camera(h),before);
 await h.render({disabled:false});const current=native(h);await h.render({externalPanelOpen:true},()=>current());assert.deepEqual(camera(h),before);await h.act(()=>current());assert.deepEqual(camera(h),before);
 await h.render({externalPanelOpen:false});await h.click('Region anzeigen');assert.equal(visibleGoogle(h).length,188);
});
test('A replaced catalogue retires an earlier Region action before passive effects and does not pull a manual camera back',async t=>{
 const h=await ready(t),map=h.sdk.maps.at(-1);await h.act(()=>{map.center={lng:9.3,lat:47.2};map.zoom=12;map.listeners.find(l=>l.name==='idle'&&!l.removed).handler()});const before=camera(h),held=native(h);
 await h.render({boundaryCatalogue:external(h.catalogueOrigin,structuredClone(body))},()=>held());assert.deepEqual(camera(h),before);await h.act(()=>held());assert.deepEqual(camera(h),before);await h.render();assert.deepEqual(camera(h),before);
 await h.click('Region anzeigen');assert.equal(visibleGoogle(h).length,188);
});
for(const transition of ['region','account','raw-url','unmount'])test(`A retained Region action is inert after ${transition}`,async t=>{
 const h=await ready(t),held=native(h);let before;
 if(transition==='region'){await h.render({territory:territory({country:'CH',region:'LU',boundary:square(8.2,47.05)}),boundaryCatalogueOrigin:{},boundaryCatalogue:{origin:{},phase:'loading',data:null}},()=>held());before=camera(h);}
 else if(transition==='account'){await h.render({accountKey:B},()=>held());before=camera(h);}
 else if(transition==='raw-url'){h.window.history.replaceState({},'','/mein-revier?ansicht=karte#changed');before=camera(h);}
 else{before=camera(h);await h.unmount();}
 const requests=h.requests.length;await h.act(()=>held());assert.deepEqual(camera(h),before);assert.equal(h.requests.length,requests);
});
test('A pending direct boundary adoption cannot be discarded by an old or newly rendered Region handler',async t=>{
 let resolve;const pending=new Promise(done=>{resolve=done}),h=await ready(t,{svg:true,initial:{onChooseTerritory:()=>pending}}),held=native(h),before=h.container.querySelector('path.boundary').getAttribute('d'),line=h.container.querySelector('path[aria-label="Amtliches Grenzobjekt: Valens"]');assert.ok(line);
 await h.act(()=>line.dispatchEvent(new h.window.MouseEvent('click',{bubbles:true})));assert.equal(h.button('Region anzeigen').disabled,true);await h.act(()=>{held();native(h)()});assert.equal(h.container.querySelector('path.boundary').getAttribute('d'),before);assert.ok(h.container.querySelector('[data-revier-map-selection-status]'));
 await h.act(()=>resolve(false));await h.click('Region anzeigen');assert.equal(visibleSvg(h).length,188);
});
