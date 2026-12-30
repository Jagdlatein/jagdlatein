// Independent SG archive -> shared wrapper -> map DTO/client -> isolated DOM.
// Original-data checks use only the local approved snapshot. All DOM shapes,
// account IDs, HTTP replies and Google objects are synthetic; no provider,
// customer, actual SDK, GPS, database, notification or persistence is used.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto'),{createRequire}=require('node:module'),{createLoader}=require('./helpers/project-module.cjs');
const {openLegend}=require('./helpers/revier-legend.cjs');
const SOURCE='ch-sg-jagdreviere-20240819',PROFILE={country:'CH',region:'SG'},STAMP='2026-12-01T12:25:17.219Z';
const ACCOUNT='11111111-1111-4111-8111-111111111111',OTHER='22222222-2222-4222-8222-222222222222';
const file=path.join(__dirname,'../data/geodata/sg-jagdreviere-20240819.json'),originalBytes=fs.readFileSync(file),snapshot=JSON.parse(originalBytes);
const clone=x=>structuredClone(x),sha=x=>createHash('sha256').update(x).digest('hex');
const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
function ready(){const load=createLoader();return{load,source:load('lib/revier-boundary-sources.js').getRevierBoundarySource('CH','SG'),server:load('lib/revier-boundaries-server.js'),
 adapter:load('lib/revier-stgallen-server.js'),catalogue:load('lib/revier-stgallen-catalogue.js'),map:load('lib/revier-map-boundaries.js'),core:load('lib/revier-core.js'),team:load('lib/revier-team-core.js'),provenance:load('lib/revier-provenance.js')};}
function prepared(){const a=ready(),parsed=a.server.parseOfficialBoundaries(snapshot,'2026-12-02T23:59:00.000Z',a.source),body=a.map.createRevierMapBoundaryResponse(parsed,PROFILE);
 assert.ok(body,'Shared map projection accepts the complete SG archive');const client=a.map.normalizeRevierMapBoundaries({...body,accountKey:ACCOUNT},{...PROFILE,accountKey:ACCOUNT});assert.ok(client);return{...a,parsed,body,client};}
const territory=entry=>({id:'synthetic-sg',name:'Eigene synthetische Revierskizze',...PROFILE,boundary:entry.boundary,boundarySource:entry.boundarySource,facilities:[],observations:[]});
const counts=value=>{let positions=0,rings=0;for(const part of value.type==='Polygon'?[value.coordinates]:value.coordinates)for(const r of part){positions+=r.length;rings++;}return{positions,rings}};
function prefixFixture(filename,marker,names){const full=path.join(__dirname,filename),text=fs.readFileSync(full,'utf8'),end=text.indexOf(marker);assert.ok(end>0&&!text.slice(0,end).includes('\ntest('));
 const module={exports:{}};new Function('require','module','exports',text.slice(0,end)+'\nmodule.exports={'+names+'};\n')(createRequire(full),module,module.exports);return module.exports;}
const picker=prefixFixture('test-revier-boundary-lifecycle.cjs','\ntest(','fixture,propsOf');
const google=prefixFixture('test-revier-google-direct.cjs','\nconst placeResult=','fixture,propsOf,territory');
// Official identities/categories with independently synthetic, disjoint boxes.
// Never feed these invented coordinates through the hash-pinned SG parser.
function synthetic(){const a=ready(),entries=a.catalogue.ST_GALLEN_ORIGINAL_CATALOGUE.map((item,index)=>{const x=9.3+(index%20)*.006,y=47.1+Math.floor(index/20)*.006;
 return{id:item.id,name:item.name,kind:item.kind,category:item.category,status:'ready',message:'Isoliertes synthetisches Kartenbeispiel.',boundary:{type:'Polygon',coordinates:[[[x,y],[x+.003,y],[x+.003,y+.003],[x,y+.003],[x,y]]]},
 boundarySource:{sourceId:SOURCE,featureId:item.id,datasetDate:'2024-08-19',fetchedAt:STAMP,changed:false}}});
 const completeness={numberMatched:188,numberReturned:188,featureCount:188,complete:true,territories:144,protectedAreas:44,ready:188,unsupported:0};
 const body={available:true,mode:'map',source:a.source,fetchedAt:STAMP,completeness,entries,message:'Synthetische Geometrien mit originalen öffentlichen IDs und Kategorien.'};
 assert.ok(a.map.normalizeRevierMapBoundaries({...body,accountKey:ACCOUNT},{...PROFILE,accountKey:ACCOUNT}));
 return{...a,body,entries,catalogue:{accountKey:ACCOUNT,available:true,source:a.source,fetchedAt:STAMP,completeness,entries:entries.map(({boundary,boundarySource,...e})=>e),message:body.message},
 detail:{accountKey:ACCOUNT,available:true,source:a.source,fetchedAt:STAMP,completeness,entry:entries.find(e=>e.id==='56'),boundarySource:entries.find(e=>e.id==='56').boundarySource}};
}
async function loadPicker(t){const a=synthetic(),h=await picker.fixture(t,{territory:{id:'synthetic-sg',...PROFILE}});Object.assign(h.catalog,a.catalogue);Object.assign(h.detail,a.detail);await h.catalogue();return{a,h};}
async function previewValens(h,detail){await h.call(picker.propsOf(h.dom.window.document.querySelector('select')).onChange,{target:{value:'56'}});await h.call(picker.propsOf(h.button('Grenze zur Vorschau')).onClick);await h.reply(h.requests.at(-1),detail);}
async function readyCanvas(t){const a=synthetic(),overview={type:'Polygon',coordinates:[[[9.25,47.05],[9.5,47.05],[9.5,47.2],[9.25,47.2],[9.25,47.05]]]};
 const h=await google.fixture(t,{initial:{disabled:true,showAllAvailableBoundaries:false,territory:google.territory({...PROFILE,boundary:overview})}});
 global.fetch=async(url,options)=>{assert.equal(typeof url,'string');assert.ok(url.startsWith('/api/revier/boundaries?'));const q=new URL(url,'https://example.invalid').searchParams;
  assert.deepEqual(Object.fromEntries(q),{country:'CH',region:'SG',mode:'map'});assert.equal(options.credentials,'same-origin');assert.equal(options.cache,'no-store');h.requests.push({url,options});return Response.json({...a.body,accountKey:ACCOUNT});};
 await h.render({disabled:false});await h.finish();for(let i=0;i<4;i++)await h.act();return{a,h};}

test('SG is the eleventh source while all ten previous complete source profiles remain exactly unchanged',()=>{
 const a=ready(),sources=a.load('lib/revier-boundary-sources.js').REVIER_BOUNDARY_SOURCES;assert.equal(sources.length,14);assert.equal(sources[10].id,SOURCE);
 assert.equal(sources[0].id,'ch-zh-jagdreviere-20261203');
 const priorZH=a.load('lib/revier-boundary-sources.js').getRevierBoundarySourceById('ch-zh-jagdreviere-20240909');
 assert.equal(sha(JSON.stringify(canonical([priorZH,...sources.slice(1,10)]))),'b2c42f1549b4bbcddc895043a27205491f0bfd62ea29bf81a70ec093ba6840e5');
 assert.equal(a.source.datasetDate,'2024-08-19');assert.equal(a.source.dateLabel,'Archivstand');assert.equal(a.source.partial,true);assert.equal(a.source.license,'CC BY 4.0');
 assert.equal(a.source.licenseUrl,'https://creativecommons.org/licenses/by/4.0/');assert.match(a.source.attribution,/St\.Gallen.*ANJF.*AREG/);
 assert.match(a.source.description,/10–25 m/);assert.match(a.source.description,/2016–2024/);assert.match(a.source.description,/heutige Pachtgrenzen.*nicht bestätigt/);assert.match(a.source.description,/EPSG:1676/);
});

test('Complete local archive passes shared parser, map projection and authenticated client with every original coordinate intact',()=>{
 const before=sha(JSON.stringify(snapshot)),a=prepared();assert.equal(sha(originalBytes),'397338745bd726f87ac3e8c18b76d11cfb4799d9bf1771e0cc0bbf2f796841ba');
 assert.equal(a.adapter.ST_GALLEN_SNAPSHOT_SHA256,sha(originalBytes));assert.equal(a.parsed.fetchedAt,STAMP);assert.equal(a.body.fetchedAt,STAMP);assert.equal(a.client.fetchedAt,STAMP);
 assert.deepEqual(a.client.completeness,{numberMatched:188,numberReturned:188,featureCount:188,complete:true,territories:144,protectedAreas:44,ready:188,unsupported:0});
 let positions=0,rings=0;for(const original of snapshot.features){const entry=a.client.entries.find(e=>e.id===original.id);assert.ok(entry);assert.equal(entry.name,original.properties.R_NAME);assert.equal(entry.category,original.properties.R_KAT);
  assert.equal(entry.kind,entry.category==='Jagdgebiet'?'territory':'special-area');assert.deepEqual(entry.boundary,original.geometry);assert.ok(Object.isFrozen(entry.boundary));assert.ok(Object.isFrozen(entry.boundarySource));
  const c=counts(entry.boundary);positions+=c.positions;rings+=c.rings;assert.deepEqual(entry.boundarySource,{sourceId:SOURCE,featureId:original.id,datasetDate:'2024-08-19',fetchedAt:STAMP,changed:false});}
 assert.equal(positions,131201);assert.equal(rings,271);assert.equal(sha(JSON.stringify(snapshot)),before);
 const valens=a.client.entries.find(e=>e.id==='56');assert.equal(valens.name,'Valens');assert.equal(valens.category,'Jagdgebiet');assert.deepEqual(counts(valens.boundary),{positions:327,rings:1});
});

test('Shared list/map/Valens detail use only the local source and keep the original receipt after later cache hits',async()=>{
 const a=ready();let network=0;const options={fetcher:()=>{network++;throw Error('No network permitted');},now:()=>Date.parse('2026-12-02T23:00:00.000Z')};
 const [map,list]=await Promise.all([a.server.getOfficialBoundaryResponse({...PROFILE,mode:'map'},options),a.server.getOfficialBoundaryResponse({...PROFILE,id:null},options)]);
 const detail=await a.server.getOfficialBoundaryResponse({...PROFILE,id:'56'},options);assert.equal(network,0);assert.equal(map.entries.length,188);assert.equal(list.entries.length,188);assert.ok(list.entries.every(e=>!Object.hasOwn(e,'boundary')));
 for(const v of [map,list,detail])assert.equal(v.fetchedAt,STAMP);assert.equal(detail.entry.name,'Valens');assert.deepEqual(detail.entry.boundary,map.entries.find(e=>e.id==='56').boundary);
 assert.equal(detail.boundarySource.fetchedAt,STAMP);const again=await a.server.fetchOfficialBoundaries({...PROFILE,...options});assert.equal(again.fetchedAt,STAMP);
 const http=a.server.officialBoundaryHttpResponse({...map,accountKey:ACCOUNT});assert.equal(http.status,200);assert.match(http.headers.get('cache-control'),/no-store/);
 if(http.headers.get('content-encoding')==='gzip'){const {gunzipSync}=require('node:zlib');assert.deepEqual(JSON.parse(gunzipSync(Buffer.from(await http.arrayBuffer()))),{...map,accountKey:ACCOUNT});}else assert.deepEqual(await http.json(),{...map,accountKey:ACCOUNT});
});

test('All 44 other SG objects retain exact original categories and shared detail refuses every non-territory',async()=>{
 const a=ready(),options={fetcher(){throw Error('No provider call');},now:()=>Date.parse('2026-12-02T22:00:00.000Z')},map=await a.server.getOfficialBoundaryResponse({...PROFILE,mode:'map'},options);
 const others=map.entries.filter(e=>e.kind!=='territory'),categories={};assert.equal(others.length,44);
 for(const e of others){assert.equal(e.kind,'special-area');categories[e.category]=(categories[e.category]||0)+1;assert.match(e.message,new RegExp(e.category.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')));
  assert.match(e.message,/nicht als Jagdrevier übernehmbar/);assert.doesNotMatch(e.message,/Schongebiet laut|Banngebiet · kein Jagdrevier/);await assert.rejects(a.server.getOfficialBoundaryResponse({...PROFILE,id:e.id},options),{code:'REVIER_BOUNDARY_PROTECTED',status:422});}
 assert.deepEqual(categories,{'Kant. Wildasyl':3,Autobahn:9,Nichtjagdgebiet:19,Federwildschongebiet:8,'Nat. Wasservogelschutzgebiet':4,'Eidg. Jagdbanngebiet':1});
});

test('SG client rejects missing or forged categories, role/name substitution, foreign account and forged source dates',()=>{
 const a=synthetic(),original={...a.body,accountKey:ACCOUNT};for(const change of [x=>delete x.entries[0].category,x=>x.entries[0].category='Autobahn',x=>x.entries[0].name=x.entries[0].name.toUpperCase(),
  x=>x.entries.find(e=>e.category==='Autobahn').kind='territory',x=>x.entries.find(e=>e.category==='Autobahn').category='Nichtjagdgebiet',x=>x.accountKey=OTHER,x=>x.source.datasetDate='2026-12-02',
  x=>x.entries[0].boundarySource.changed=true,x=>x.entries[0].boundarySource.fetchedAt='2026-12-02T12:00:00.000Z',x=>x.entries[0].email='PRIVATE',x=>x.completeness.protectedAreas=43]){
  const bad=clone(original);change(bad);assert.equal(a.map.normalizeRevierMapBoundaries(bad,{...PROFILE,accountKey:ACCOUNT}),null);}
 assert.equal(a.map.normalizeRevierMapBoundaries(original,{country:'CH',region:'ZH',accountKey:ACCOUNT}),null);
});

test('SG-only category cannot leak into a formerly valid ZH map response',()=>{
 const a=ready(),raw={type:'FeatureCollection',numberMatched:1,features:[{type:'Feature',properties:{revnr:1,reviername:'Aesch',jagdbeznr:1,jagdbezirk:'Amt'},geometry:{type:'Polygon',coordinates:[[[8,47],[8.01,47],[8.01,47.01],[8,47]]]}}]};
 const parsed=a.server.parseOfficialBoundaries(raw,'2026-12-03T16:00:00.000Z'),body=a.map.createRevierMapBoundaryResponse(parsed,{country:'CH',region:'ZH'});assert.ok(body);assert.ok(a.map.normalizeRevierMapBoundaries({...body,accountKey:ACCOUNT},{country:'CH',region:'ZH',accountKey:ACCOUNT}));
 const forged={...clone(body),accountKey:ACCOUNT};forged.entries=forged.entries.map(e=>({...e,category:'Jagdgebiet'}));assert.equal(a.map.normalizeRevierMapBoundaries(forged,{country:'CH',region:'ZH',accountKey:ACCOUNT}),null);
});

test('Valens settings and KML preserve all327 transformed positions, fixed archival date and mandatory transformation/licence notices',()=>{
 const a=prepared(),entry=a.client.entries.find(e=>e.id==='56');for(const changed of [false,true]){const own={...territory(entry),boundarySource:{...entry.boundarySource,changed}},settings={version:1,activeId:own.id,territories:[own],channels:{email:false,push:false}};
  for(const stored of [a.core.normalizeRevierSettings(settings),a.team.sharedRevierSettings(settings)]){assert.ok(stored);assert.deepEqual(stored.territories[0].boundary,entry.boundary);assert.deepEqual(stored.territories[0].boundarySource,own.boundarySource);assert.deepEqual(stored.channels,{email:false,push:false});}
  const before=clone(own),kml=a.core.exportRevierKml(own),back=a.core.importRevierKml(kml);assert.deepEqual(back.boundary,entry.boundary);assert.deepEqual(back.boundarySource,own.boundarySource);assert.deepEqual(own,before);
  assert.match(kml,/Archivstand 2024-08-19/);assert.match(kml,/2026-12-01T12:25:17\.219Z/);assert.match(kml,/CC BY 4\.0/);assert.match(kml,/creativecommons.org\/licenses\/by\/4.0/);assert.match(kml,/ANJF.*AREG/);assert.match(kml,/EPSG:1676/);assert.match(kml,/10–25 m/);assert.match(kml,/2016–2024/);assert.match(kml,changed?/Bearbeitete Grenzskizze/:/Übernommene Grenzskizze/);
  assert.doesNotMatch(kml,/rechtlich geprüft am|metergenaue Grenzgarantie|heutige Grenzen bestätigt/);}
});

test('Mandatory SG credit is one public attribution for official, imported and changed copies',()=>{
 const a=prepared(),record=a.client.entries.find(e=>e.id==='56').boundarySource,get=a.load('lib/revier-map-credits.js').getRevierMapRequiredCredits,credits=get([record,{...record,featureId:'57'},{...record,changed:true}],new Date('2026-12-02'));
 assert.equal(credits.length,1);assert.equal(credits[0].text,a.source.attribution);assert.equal(credits[0].license,'CC BY 4.0');assert.equal(credits[0].licenseUrl,a.source.licenseUrl);assert.equal(credits[0].url,a.source.url);assert.ok(Object.isFrozen(credits[0]));assert.doesNotMatch(JSON.stringify(credits),/featureId|fetchedAt|11111111|Valens/);
 assert.deepEqual(get([{...record,datasetDate:'2026-12-02'},{...record,url:'https://example.invalid'}]),[]);
});

test('Google receives every original Valens XY position while private names and provenance remain outside its feature payload',()=>{
 const a=prepared(),entry=a.client.entries.find(e=>e.id==='56'),before=clone(entry.boundary),googleMap=a.load('lib/revier-google-maps.js');
 const result=googleMap.createRevierGoogleFeatures([{role:'official',key:'official:'+SOURCE+':56',geometry:entry.boundary}],[]);assert.equal(result.geojson.features.length,1);
 assert.deepEqual(result.geojson.features[0].geometry,entry.boundary);assert.deepEqual(entry.boundary,before);assert.deepEqual(result.geojson.features[0].properties,{role:'official'});assert.doesNotMatch(JSON.stringify(result.geojson.features[0].properties),/Valens|boundarySource|fetchedAt|account/);
});

test('Fourteen-source aggregate reserves remain finite and each source keeps its previously reviewed per-source envelope',()=>{
 const a=ready(),limits=a.load('lib/revier-boundary-limits.js'),all=a.load('hooks/useRevierMapBoundaries.js').REVIER_ALL_MAP_BOUNDARY_LIMITS,sdk=a.load('lib/revier-google-maps.js').REVIER_GOOGLE_BOUNDARY_LIMITS;
 assert.equal(limits.getRevierMapBoundaryLimits(SOURCE),limits.REVIER_MAP_BOUNDARY_LIMITS);assert.deepEqual(limits.REVIER_MAP_BOUNDARY_LIMITS,{bytes:8388608,wireBytes:3145728,features:500,positions:250000,operations:12000000});
 assert.deepEqual(all,{sources:14,bytes:11*8388608+4*1048576,wireBytes:11*3145728+3*1048576,features:5627,positions:2867000,operations:144000000});assert.deepEqual(sdk,{features:5638,positions:2957112});assert.equal(a.load('lib/revier-geometry.js').REVIER_GEOMETRY_LIMITS.positions,8192);
});

test('Actual picker separates all44 other categories without blanket Schongebiet labels and retained special selections never fetch',async t=>{
 const{a,h}=await loadPicker(t),select=h.dom.window.document.querySelector('select'),groups=[...select.querySelectorAll('optgroup')];assert.equal(groups.length,2);assert.equal(groups[0].querySelectorAll('option').length,144);assert.match(groups[1].label,/Weitere Gebiete/);assert.equal(groups[1].querySelectorAll('option').length,44);
 for(const entry of a.entries.filter(e=>e.kind==='special-area')){const option=groups[1].querySelector('option[value="'+entry.id+'"]');assert.ok(option);assert.equal(option.disabled,true);assert.equal(option.textContent,entry.name+' · '+entry.category);await h.call(picker.propsOf(select).onChange,{target:{value:entry.id}});assert.equal(select.value,'');}
 assert.equal(h.requests.length,1);assert.equal(h.selected.length,0);assert.doesNotMatch(h.dom.window.document.body.textContent,/44 Bann|44 gesonderte Schutzflächen|Schongebiet laut Quelle/);
});

test('Actual Valens56 picker is manual, shows archival uncertainty and consumes its exact preview only once',async t=>{
 const{a,h}=await loadPicker(t);assert.equal(h.selected.length,0);await previewValens(h,a.detail);assert.equal(h.requests.length,2);assert.equal(new URL(h.requests[1].url,'https://example.invalid').searchParams.get('id'),'56');
 const visible=[...h.dom.window.document.querySelectorAll('p')].filter(n=>!n.closest('details')).map(n=>n.textContent).join(' ');assert.match(visible,/2024-08-19/);assert.match(visible,/10–25 m/);assert.match(visible,/2016–2024/);assert.match(visible,/heutige Pachtgrenzen.*nicht bestätigt/);
 const apply=picker.propsOf(h.button('Zur Importvorschau')).onClick;await h.call(()=>{apply();apply()});assert.equal(h.selected.length,1);assert.deepEqual(h.selected[0],[a.detail.entry.boundary,'Valens',a.detail.boundarySource]);
});

test('Picker rejects a category-forged Valens detail even though its name, ID and territory kind remain plausible',async t=>{
 const{a,h}=await loadPicker(t),bad=clone(a.detail);bad.entry.category='Nichtjagdgebiet';await previewValens(h,bad);assert.ok(h.dom.window.document.querySelector('[role="alert"]'));assert.equal(h.selected.length,0);assert.equal(h.dom.window.document.querySelector('.status h4'),null);
});

for(const change of ['account','unmount'])test('Retained SG preview cannot apply after '+change,async t=>{
 const{a,h}=await loadPicker(t);await previewValens(h,a.detail);const apply=picker.propsOf(h.button('Zur Importvorschau')).onClick;
 if(change==='account')await h.render({accountKey:OTHER});else await h.unmount();await h.call(apply);assert.equal(h.selected.length,0);
});

test('Actual SG Canvas keeps mandatory credit and the compact archive limit visible, with complete accuracy/period detail in the existing Info page',async t=>{
 const{a,h}=await readyCanvas(t),credit=h.container.querySelector('[aria-label="Pflichtangaben der sichtbaren Kartenebenen"]');assert.ok(credit);assert.ok(credit.textContent.includes(a.source.attribution));assert.equal(Boolean(credit.closest('details')),false);
 const publicNotes=[...h.container.querySelectorAll('p,[role="status"],[role="note"]')].filter(n=>!n.closest('details')).map(n=>n.textContent).join(' ');assert.match(publicNotes,/SG · Archiv 2024-08-19 · heute nicht bestätigt\./);assert.match(publicNotes,/Ohne Rechtswirkung/);assert.doesNotMatch(publicNotes,/10–25 m|2016–2024/);assert.equal(h.container.querySelector('[aria-label="Grenzstand auf der Karte"]').getAttribute('role'),'note');
 const info=h.container.querySelector('footer .creditLine>details');assert.ok(info);assert.equal(info.open,false);await h.act(()=>info.querySelector('summary').dispatchEvent(new h.window.MouseEvent('click',{bubbles:true,cancelable:true})));
 assert.equal(info.open,true);const full=info.querySelector('[aria-label="St. Galler Grenzstand"]');assert.ok(full);assert.equal(full.closest('details')===info,true);assert.equal(full.getAttribute('role'),'status');assert.equal(full.textContent,'SG · Archiv 2024-08-19 · Produktprofil 2016–2024 · 10–25 m · heutige Pachtgrenzen nicht bestätigt.');assert.match(full.textContent,/10–25 m/);assert.match(full.textContent,/2016–2024/);assert.match(full.textContent,/heutige Pachtgrenzen.*nicht bestätigt/);
 await h.click('Kartenlegende schliessen');assert.equal(info.open,false);
 assert.equal(h.props.territory.boundarySource,undefined);assert.equal(h.created.length,0);assert.equal(h.external.length,0);assert.equal(h.location.length,0);assert.equal(h.sdk.geocodes.length,0);
});

test('Actual Canvas legend finds Valens56 without importing, renaming or changing the own territory',async t=>{
 const{h}=await readyCanvas(t),before=clone(h.props.territory);const select=await openLegend(h),value='official:'+SOURCE+':56';
 assert.ok([...select.options].some(o=>o.value===value&&o.textContent.includes('Valens')));await h.act(()=>google.propsOf(select).onChange({target:{value}}));const panel=h.container.querySelector('[aria-label="Ausgewählte Reviergrenze"]');assert.ok(panel);assert.equal(panel.querySelector('strong').textContent,'Valens');assert.equal(panel.querySelector('details').open,false);
 assert.deepEqual(h.props.territory,before);assert.equal(h.created.length,0);assert.equal(h.external.length,0);assert.equal(h.location.length,0);
});

test('Canvas inspection uses the exact category for every other SG class and exposes no adoption action',async t=>{
 const{a,h}=await readyCanvas(t);for(const category of ['Autobahn','Nichtjagdgebiet','Kant. Wildasyl','Federwildschongebiet','Nat. Wasservogelschutzgebiet','Eidg. Jagdbanngebiet']){
  const entry=a.entries.find(e=>e.category===category);const select=await openLegend(h);assert.ok([...select.options].some(o=>o.value==='official:'+SOURCE+':'+entry.id&&o.textContent.includes(category)));
  await h.act(()=>google.propsOf(select).onChange({target:{value:'official:'+SOURCE+':'+entry.id}}));const panel=h.container.querySelector('[aria-label="Ausgewählte Reviergrenze"]');assert.ok(panel);assert.equal(panel.querySelector('strong').textContent,entry.name);assert.ok(panel.querySelector('p').textContent.startsWith(category+' laut Quelldatensatz'));
  assert.match(panel.querySelector('p').textContent,/keine Revierübernahme/);assert.doesNotMatch(panel.querySelector('p').textContent,/Schongebiet laut Quelldatensatz|Banngebiet · kein Jagdrevier/);assert.equal([...panel.querySelectorAll('button')].some(b=>/übernehmen|Importvorschau|Dieses Revier öffnen/.test(b.textContent)),false);
  await h.click('Reviergrenze schliessen');}
 assert.equal(h.created.length,0);assert.equal(h.location.length,0);assert.equal(h.external.length,0);
});
