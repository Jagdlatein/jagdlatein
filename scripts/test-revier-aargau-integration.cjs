// Synthetic AG parser/map/save/export integration only. No provider, customer,
// browser SDK, database, location or notification activity is performed.
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),{createRequire}=require('node:module');
const {createLoader}=require('./helpers/project-module.cjs');
const PROFILE={country:'CH',region:'AG'},SOURCE='ch-ag-jagdreviere-20190101',STAMP='2026-12-02T15:30:00.000Z';
const ACCOUNT='11111111-1111-4111-8111-111111111111';
const clone=value=>structuredClone(value);
const ring=(x,y,size=.01,z=400)=>[[x,y,z],[x+size,y,z+1],[x+size,y+size,z+2],[x,y+size,z+3],[x,y,z]];
const polygon=()=>({type:'Polygon',coordinates:[ring(8.05,47.4),ring(8.052,47.402,.002,410)]});
const multipart=()=>({type:'MultiPolygon',coordinates:[polygon().coordinates,[ring(8.07,47.4,.004,420)]]});
const feature=(number,name,objectId,geometry)=>({type:'Feature',id:objectId,geometry,properties:{OBJECTID:objectId,NUMMER:number,NAME:name}});
function prepared(){
 const load=createLoader(),source=load('lib/revier-boundary-sources.js').getRevierBoundarySource('CH','AG'),server=load('lib/revier-boundaries-server.js'),map=load('lib/revier-map-boundaries.js');
 const raw={type:'FeatureCollection',features:[feature(1,'Biberstein',91,multipart()),feature(301,'Klingnauer Stausee',96,polygon()),feature(900,'Flachsee',159,polygon())]};
 const parsed=server.parseOfficialBoundaries(raw,STAMP,source,{count:3,objectIds:[91,96,159],objectIdFieldName:'OBJECTID'}),body=map.createRevierMapBoundaryResponse(parsed,PROFILE);
 const client=map.normalizeRevierMapBoundaries({...body,accountKey:ACCOUNT},{...PROFILE,accountKey:ACCOUNT});assert.ok(client);
 return{load,source,raw,parsed,body,client,map,core:load('lib/revier-core.js'),team:load('lib/revier-team-core.js'),provenance:load('lib/revier-provenance.js')};
}
function territory(entry){return{id:'synthetic-ag',name:'Eigene Revierskizze',...PROFILE,boundary:entry.boundary,boundarySource:entry.boundarySource,
 facilities:[{id:'facility',name:'Synthetischer Hochsitz',type:'hochsitz',position:[8.055,47.405],note:'Nur Test & <ohne Adresse>'}],
 observations:[{id:'observation',species:'Rehwild',count:1,observedAt:STAMP,position:[8.055,47.405],note:'Synthetische Sichtung'}]};}
const settings=entry=>({version:1,territories:[territory(entry)],activeId:'synthetic-ag',channels:{email:false,push:false}});
function prefixFixture(filename,marker,names){
 const file=path.join(__dirname,filename),source=fs.readFileSync(file,'utf8'),end=source.indexOf(marker);
 assert.ok(end>0&&!source.slice(0,end).includes('\ntest('),'Reuse only the existing isolated fixture prefix');
 const module={exports:{}};new Function('require','module','exports',source.slice(0,end)+`\nmodule.exports={${names}};\n`)(createRequire(file),module,module.exports);return module.exports;
}
const picker=prefixFixture('test-revier-boundary-lifecycle.cjs','\ntest(','fixture,propsOf');
const google=prefixFixture('test-revier-google-direct.cjs','\nconst placeResult=','fixture,propsOf,territory');
function pickerData(a){
 const catalogue={accountKey:ACCOUNT,available:true,source:a.source,fetchedAt:STAMP,completeness:a.parsed.completeness,
  entries:a.parsed.entries.map(({boundary,...entry})=>entry),message:a.body.message};
 const entry=a.parsed.entries.find(e=>e.id==='1'),detail={accountKey:ACCOUNT,available:true,source:a.source,fetchedAt:STAMP,completeness:a.parsed.completeness,
  entry,boundarySource:a.client.entries.find(e=>e.id==='1').boundarySource};return{catalogue,detail};
}

test('AG client binds each untouched multipart/hole/altitude coordinate to the original territorial number and dated source',()=>{
 const a=prepared(),entry=a.client.entries.find(e=>e.id==='1');assert.deepEqual(entry.boundary,a.raw.features[0].geometry);
 assert.deepEqual(entry.boundarySource,{sourceId:SOURCE,featureId:'1',datasetDate:'2019-01-01',fetchedAt:STAMP,changed:false});
 assert.ok(Object.isFrozen(entry.boundary));assert.ok(Object.isFrozen(entry.boundary.coordinates));assert.ok(Object.isFrozen(entry.boundarySource));
 assert.equal(a.client.entries.find(e=>e.id==='301').kind,'special-area');assert.equal(a.client.entries.find(e=>e.id==='900').kind,'special-area');
});

test('Personal and shared settings preserve AG coordinates, provenance, facilities and observations with consent disabled',()=>{
 const a=prepared(),entry=a.client.entries.find(e=>e.id==='1'),input=settings(entry),before=clone(input),personal=a.core.normalizeRevierSettings(input),shared=a.team.sharedRevierSettings(input);
 assert.ok(personal);assert.ok(shared);for(const normalized of [personal,shared]){assert.deepEqual(normalized.territories[0].boundary,entry.boundary);assert.deepEqual(normalized.territories[0].boundarySource,entry.boundarySource);
  assert.equal(normalized.territories[0].facilities.length,1);assert.equal(normalized.territories[0].observations.length,1);assert.deepEqual(normalized.channels,{email:false,push:false});}
 assert.deepEqual(input,before);
});

test('AG KML export and reimport retain every coordinate, source attribution and original data date for unchanged and edited sketches',()=>{
 const a=prepared(),entry=a.client.entries.find(e=>e.id==='1');for(const changed of [false,true]){const value={...territory(entry),boundarySource:{...entry.boundarySource,changed}},before=clone(value),kml=a.core.exportRevierKml(value),back=a.core.importRevierKml(kml);
  assert.deepEqual(back.boundary,value.boundary);assert.deepEqual(back.boundarySource,value.boundarySource);assert.deepEqual(value,before);
  assert.match(kml,/Daten des Kantons Aargau/);assert.match(kml,/2019-01-01/);assert.match(kml,/NutzungsbedingungenAGIS1/);assert.match(kml,/Nutzungsbedingungen für die weitere Nutzung und Weitergabe/);
  assert.match(kml,/Nutzungsnachweis: https:\/\/ckan\.opendata\.swiss\/api\/3\/action\/package_show\?id=jagdreviere3/);
  assert.doesNotMatch(kml,/Lizenz: CC0|Lizenz: CC BY|Geometriestand 2026/);assert.match(kml,changed?/Bearbeitete Grenzskizze/:/Übernommene Grenzskizze/);
 }
});

test('AG source notices preserve the actual date role and expose period limits separately from supplementary licence URLs',()=>{
 const a=prepared(),source=a.client.entries.find(e=>e.id==='1').boundarySource,notices=a.provenance.getRevierBoundaryNotices(source);
 assert.ok(notices);assert.equal(notices.datasetDate,'2019-01-01');assert.equal(a.provenance.getRevierBoundaryDateLabel(SOURCE),'Datenstand');assert.match(notices.description,/2027.?2034/);
 assert.equal(notices.licenseUrl,'https://ckan.opendata.swiss/api/3/action/package_show?id=jagdreviere3');assert.match(notices.termsUrl,/NutzungsbedingungenAGIS1/);
 assert.doesNotMatch(notices.license,/CC0|CC BY/);
});

test('Forged AG source date, licence, extra fields, other account or other jurisdiction cannot create trusted saved geometry',()=>{
 const a=prepared(),entry=a.client.entries.find(e=>e.id==='1'),input=settings(entry);
 for(const patch of [{datasetDate:'2026-12-02'},{fetchedAt:'2018-12-31T23:59:59.000Z'},{url:'https://example.invalid'},{license:'CC0'},{dateLabel:'Geometriestand'}]){
  const bad=clone(input);bad.territories[0].boundarySource={...entry.boundarySource,...patch};assert.equal(a.core.normalizeRevierSettings(bad),null);assert.equal(a.team.sharedRevierSettings(bad),null);
 }
 for(const region of ['ZH','LU','TG','SH','SO','SG']){const bad=clone(input);bad.territories[0].region=region;assert.equal(a.core.normalizeRevierSettings(bad),null);}
 assert.equal(a.map.normalizeRevierMapBoundaries({...a.body,accountKey:ACCOUNT},{...PROFILE,accountKey:'22222222-2222-4222-8222-222222222222'}),null);
});

test('GeoJSON import does not silently discard AG source provenance, and bare geometry remains explicitly an own sketch',()=>{
 const a=prepared(),entry=a.client.entries.find(e=>e.id==='1'),feature={type:'Feature',geometry:entry.boundary,properties:{}};
 assert.deepEqual(a.core.importRevierBoundary(JSON.stringify(entry.boundary),'geojson'),entry.boundary);assert.deepEqual(a.core.importRevierBoundary(JSON.stringify(feature),'geojson'),entry.boundary);
 feature.properties.boundarySource=entry.boundarySource;for(const raw of [feature,{type:'FeatureCollection',features:[feature]}])assert.throws(()=>a.core.importRevierBoundary(JSON.stringify(raw),'geojson'),/Quellenangaben.*nicht verloren gehen/);
});

test('AG mandatory credit deduplicates across official, own and edited copies and refuses untrusted imported text',()=>{
 const a=prepared(),get=a.load('lib/revier-map-credits.js').getRevierMapRequiredCredits,source=a.client.entries.find(e=>e.id==='1').boundarySource;
 const credits=get([source,{...source,featureId:'2'},{...source,featureId:'3',changed:true}],new Date(STAMP));assert.equal(credits.length,1);
 assert.equal(credits[0].sourceId,SOURCE);assert.equal(credits[0].text,'Daten des Kantons Aargau');assert.equal(credits[0].url,a.source.url);assert.ok(Object.isFrozen(credits));assert.ok(Object.isFrozen(credits[0]));
 const invalid=[{...source,datasetDate:'2026-12-02'},{...source,text:'PRIVATE NAME'},{...source,url:'https://example.invalid/private'},null];assert.deepEqual(get(invalid),[]);
});

test('AG real picker presents both original-named special areas disabled and direct protected events never fetch or apply',async t=>{
 const a=prepared(),d=pickerData(a),h=await picker.fixture(t,{territory:{id:'synthetic-ag',...PROFILE}});Object.assign(h.catalog,d.catalogue);Object.assign(h.detail,d.detail);
 await h.catalogue();const select=h.dom.window.document.querySelector('select'),groups=[...select.querySelectorAll('optgroup')];assert.equal(groups.length,2);assert.equal(groups[0].label,'Reviere');assert.equal(groups[1].label,'Schutzflächen · keine Revierübernahme');
 for(const [id,name] of [['301','Klingnauer Stausee'],['900','Flachsee']]){const option=groups[1].querySelector(`option[value="${id}"]`);assert.ok(option);assert.equal(option.disabled,true);assert.equal(option.textContent,`${name} · Schongebiet laut Quelle`);
  await h.call(picker.propsOf(select).onChange,{target:{value:id}});assert.equal(select.value,'');}
 assert.equal(h.requests.length,1);assert.equal(h.selected.length,0);assert.equal([...h.dom.window.document.querySelectorAll('button')].some(b=>b.textContent.includes('Grenze zur Vorschau')),false);
});

test('AG picker refuses a forged special-area detail after a genuine territory request',async t=>{
 const a=prepared(),d=pickerData(a),h=await picker.fixture(t,{territory:{id:'synthetic-ag',...PROFILE}});Object.assign(h.catalog,d.catalogue);await h.catalogue();
 await h.call(picker.propsOf(h.dom.window.document.querySelector('select')).onChange,{target:{value:'1'}});await h.call(picker.propsOf(h.button('Grenze zur Vorschau')).onClick);
 await h.reply(h.requests[1],{...d.detail,entry:a.parsed.entries.find(e=>e.id==='301')});assert.ok(h.dom.window.document.querySelector('[role="alert"]'));
 assert.equal(h.dom.window.document.querySelector('.status h4'),null);assert.equal(h.selected.length,0);
});

test('AG picker keeps the original data date and changed 2027 period warning visible before explicit adoption',async t=>{
 const a=prepared(),d=pickerData(a),h=await picker.fixture(t,{territory:{id:'synthetic-ag',...PROFILE}});Object.assign(h.catalog,d.catalogue);Object.assign(h.detail,d.detail);await h.preview();
 const text=h.dom.window.document.body.textContent;assert.match(text,/2019-01-01/);assert.match(text,/2019.?2026/);assert.match(text,/2027.?2034/);assert.equal(h.selected.length,0);
 await h.call(picker.propsOf(h.button('Zur Importvorschau')).onClick);assert.equal(h.selected.length,1);assert.deepEqual(h.selected[0][0],d.detail.entry.boundary);assert.deepEqual(h.selected[0][2],d.detail.boundarySource);
});

async function readyCanvas(t){
 const overview={type:'Polygon',coordinates:[[[5,46],[10,46],[10,54],[5,54],[5,46]]]},h=await google.fixture(t,{initial:{disabled:true,showAllAvailableBoundaries:true,territory:google.territory({...PROFILE,boundary:overview})}}),a=prepared(),baseFetch=global.fetch;
 global.fetch=async(url,options)=>{if(typeof url==='string'&&url.startsWith('/api/revier/boundaries?')&&new URL(url,'https://example.invalid').searchParams.get('region')==='AG'){
  h.requests.push({url,options});return Response.json({...a.body,accountKey:ACCOUNT});}return baseFetch(url,options);};
 await h.render({disabled:false});await h.finish();for(let i=0;i<4;i++)await h.act();return{h,a};
}

test('Actual AG Google adapter keeps credit and the short lease distinction visible, with the complete warning in the same Info page',async t=>{
 const{h,a}=await readyCanvas(t),credits=h.container.querySelector('[aria-label="Pflichtangaben der sichtbaren Kartenebenen"]'),compact=h.container.querySelector('[aria-label="Grenzstand auf der Karte"]');
 assert.ok(credits);assert.match(credits.textContent,/Daten des Kantons Aargau/);assert.equal(credits.querySelector('a').href,a.source.url);assert.equal(Boolean(credits.closest('details')),false);
 assert.ok(compact);assert.equal(Boolean(compact.closest('details')),false);assert.match(compact.textContent,/AG · Grenzen 2019–2026 · ab 2027 geändert\./);assert.match(compact.textContent,/Ohne Rechtswirkung/);
 const info=h.container.querySelector('footer .creditLine>details');assert.ok(info);assert.equal(info.open,false);await h.act(()=>info.querySelector('summary').dispatchEvent(new h.window.MouseEvent('click',{bubbles:true,cancelable:true})));
 assert.equal(info.open,true);const banner=info.querySelector('[aria-label="Aargauer Pachtperiode"]');assert.ok(banner);assert.match(banner.textContent,/2019.?2026/);assert.match(banner.textContent,/2027.*geänderte Grenzen/);assert.equal(banner.closest('details')===info,true);assert.equal(banner.textContent,'Aargau: Grenzen 2019–2026 · ab 2027 geänderte Grenzen');
 await h.click('Kartenlegende schliessen');assert.equal(info.open,false);
 const layer=h.sdk.layers.at(-1),special=[...layer.features.values()].filter(f=>f.getProperty('role')==='protected');assert.equal(special.length,2);
 assert.equal(h.created.length,0);assert.equal(h.external.length,0);
});

test('Actual AG map protection click retains the precise name and closes with no adoption or save action',async t=>{
 const{h,a}=await readyCanvas(t),before=clone(h.props.territory),layer=h.sdk.layers.at(-1),feature=[...layer.features.values()].find(f=>f.getProperty('role')==='protected'&&f.data.geometry.coordinates[0][0][0]===8.05);
 assert.ok(feature);const listener=layer.listeners.find(l=>l.name==='click'&&!l.removed);assert.ok(listener);await h.act(()=>listener.handler({feature}));
 const panel=h.container.querySelector('[aria-label="Ausgewählte Reviergrenze"]');assert.ok(panel);assert.ok(['Klingnauer Stausee','Flachsee'].includes(panel.querySelector('strong').textContent));
 assert.match(panel.querySelector('p').textContent,/Schongebiet laut Quelldatensatz.*keine Revierübernahme/);assert.equal([...panel.querySelectorAll('button')].some(b=>/übernehmen|Importvorschau|Dieses Revier öffnen/i.test(b.textContent)),false);
 assert.equal(panel.querySelector('details').open,false);assert.deepEqual(h.props.territory,before);assert.equal(h.created.length,0);
});
