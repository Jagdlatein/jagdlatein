// Synthetic, isolated public-source doubles only. Never request a provider,
// account, database, device location, pacht field or contact/address record.
const test=require('node:test'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {createLoader}=require('./helpers/project-module.cjs');
const CATALOGUE=createLoader()('lib/revier-solothurn-catalogue.js').SO_ORIGINAL_CATALOGUE;
const originalName=number=>CATALOGUE.find(entry=>entry.number===number)?.name;
const PROFILE={country:'CH',region:'SO'},ACCOUNT='11111111-1111-4111-8111-111111111111',STAMP='2026-12-01T13:00:00.000Z';
const SOURCE='ch-so-jagdreviere-20230301',PREFIX='ch.so.awjf.jagdreviere.',WFS='http://www.opengis.net/wfs';
const FEATURES='https://geo.so.ch/api/wfs?SERVICE=WFS&VERSION=1.1.0&REQUEST=GetFeature&TYPENAME=ch.so.awjf.jagdreviere&PROPERTYNAME=geometry%2Cnummer%2Caname&MAXFEATURES=100&SRSNAME=EPSG%3A4326&OUTPUTFORMAT=application%2Fvnd.geo%2Bjson';
const HITS='https://geo.so.ch/api/wfs?SERVICE=WFS&VERSION=1.1.0&REQUEST=GetFeature&TYPENAME=ch.so.awjf.jagdreviere&RESULTTYPE=hits';
const bbox=()=>[7.3,47,8.1,47.6];
const ring=(x=7.6,y=47.3,size=.01)=>[[x,y],[x+size,y],[x+size,y+size],[x,y+size],[x,y]];
const polygon=()=>({type:'MultiPolygon',coordinates:[[ring()]]});
const multipart=()=>({type:'MultiPolygon',coordinates:[[ring(),ring(7.602,47.302,.002)],[ring(7.62,47.3,.004)]]});
const feature=(nummer=1,aname=originalName(nummer),objectId=285+nummer,geometry=polygon())=>({type:'Feature',id:PREFIX+objectId,bbox:bbox(),geometry,properties:{nummer,aname}});
const collection=(features=[feature()])=>({type:'FeatureCollection',bbox:bbox(),features});
const fullFeatures=()=>CATALOGUE.map(entry=>feature(entry.number,entry.name,1000+entry.number));
function completed(raw){if(!Array.isArray(raw?.features))return raw;const numbers=new Set(raw.features.map(f=>f.properties?.nummer));return{...raw,features:[...raw.features,...fullFeatures().filter(f=>!numbers.has(f.properties.nummer))]};}
const hits=(n=1,attrs='',children='')=>`<?xml version="1.0" encoding="UTF-8"?><wfs:FeatureCollection xmlns:wfs="${WFS}" numberOfFeatures="${n}"${attrs}>${children}</wfs:FeatureCollection>`;
const tick=()=>new Promise(done=>setImmediate(done));
function response(body,mime='application/json',extra={}){const r=new Response(typeof body==='string'||body instanceof Uint8Array||body instanceof ReadableStream?body:JSON.stringify(body),{status:extra.status||200,headers:{'content-type':mime,...extra.headers}});for(const k of ['url','redirected'])if(extra[k]!==undefined)Object.defineProperty(r,k,{value:extra[k]});return r;}
function prepared(){const load=createLoader(),server=load('lib/revier-boundaries-server.js'),sources=load('lib/revier-boundary-sources.js');return{load,server,source:sources.getRevierBoundarySource('CH','SO'),map:load('lib/revier-map-boundaries.js')};}
function transport(setup={}){const{raw:input=collection(),xml:givenXml,mime='application/vnd.geo+json; charset=utf-8',xmlMime='text/xml; subtype=gml/3.1.1; charset=utf-8',extra={},xmlExtra={}}=setup,raw=setup.complete===false?input:completed(input),xml=givenXml??hits(raw.features?.length||72),calls=[];return{calls,fetcher:async(url,options)=>{calls.push({url,options});assert.ok([FEATURES,HITS].includes(url));return url===HITS?response(xml,xmlMime,xmlExtra):response(raw,mime,extra);}};}
const options=fetcher=>({...PROFILE,fetcher,useCache:false,now:()=>Date.parse(STAMP)});
const parse=(a,raw,count=raw.features.length)=>a.server.parseOfficialBoundaries(raw,STAMP,a.source,{count});
const checkedMap=(a,raw)=>{const result=a.map.createRevierMapBoundaryResponse(parse(a,raw),PROFILE);assert.ok(result);return a.map.normalizeRevierMapBoundaries({...result,accountKey:ACCOUNT},{...PROFILE,accountKey:ACCOUNT});};

test('SO profile records only the original metadata date, free-use model and explicit partial coverage',()=>{
 const a=prepared(),s=a.source,p=a.load('lib/revier-provenance.js');assert.equal(s.id,SOURCE);assert.equal(s.country,'CH');assert.equal(s.region,'SO');assert.equal(s.partial,true);
 assert.equal(s.datasetDate,'2023-03-01');assert.equal(s.dateLabel,'Metadatenstand');assert.equal(s.license,'Freie Nutzung · opendata.swiss');assert.equal(s.licenseUrl,'https://opendata.swiss/terms-of-use#terms_open');assert.equal(s.termsUrl,s.licenseUrl);
 assert.equal(s.url,'https://data.geo.so.ch?filter=ch.so.awjf.jagdreviere');assert.match(s.attribution,/Kanton Solothurn, Amt für Wald, Jagd und Fischerei/);
 for(const pattern of [/keinen bestätigten Geometriestand/,/Pachtperiode 2021–2028/,/kein pauschales Jagdverbot/,/Keine vollständige Kantonsabdeckung/,/nicht vereinfacht oder repariert/])assert.match(s.description,pattern);
 assert.doesNotMatch(s.license,/CC0|CC BY/);assert.ok(Object.isFrozen(s));assert.equal(p.getRevierBoundaryDateLabel(SOURCE),'Metadatenstand');assert.match(p.getRevierBoundaryDateNotice(SOURCE),/Grenzlinien.*nicht bestätigt/);
});

test('Original numeric Reviernummer differs from object identity and every multipart ring remains unchanged',()=>{
 const a=prepared(),raw=collection([feature(59,'Seewen',347,multipart()),feature(1,'Grenchen-Nord',355)]),before=structuredClone(raw),r=parse(a,raw);
 assert.deepEqual(r.entries.map(e=>e.id),['1','59']);assert.deepEqual(r.entries.find(e=>e.id==='59').boundary,raw.features[0].geometry);assert.deepEqual(raw,before);
 assert.ok(r.entries.every(e=>e.kind==='territory'));assert.deepEqual(r.completeness,{numberMatched:2,numberReturned:2,featureCount:2,complete:true,territories:2,protectedAreas:0,ready:2,unsupported:0});
 const m=checkedMap(a,raw);assert.ok(m);assert.equal(m.entries.find(e=>e.id==='59').boundarySource.featureId,'59');assert.deepEqual(m.entries.find(e=>e.id==='59').boundary,raw.features[0].geometry);
});

test('The complete 72-object synthetic catalogue retains 66 territories plus six precisely named special areas',()=>{
 const a=prepared(),raw=collection(fullFeatures()),r=parse(a,raw),m=checkedMap(a,raw);
 assert.equal(r.entries.length,72);assert.equal(r.completeness.territories,66);assert.equal(r.completeness.protectedAreas,6);assert.equal(r.completeness.ready,72);assert.equal(m.entries.length,72);
 assert.equal(r.entries.find(e=>e.id==='59').kind,'territory');for(const e of r.entries.filter(e=>e.kind==='special-area')){assert.equal(e.name,originalName(Number(e.id)));assert.match(e.message,/genaue örtliche Regelung/);assert.doesNotMatch(e.message,/Banngebiet|Jagdverbot/);}
 assert.match(m.message,/Schongebiet/);assert.doesNotMatch(m.message,/Banngebiete/);
});

test('A special area cannot be adopted through detail even when its full geometry is ready',async()=>{
 const a=prepared(),io=transport({raw:collection([feature(90,'Schongebiet Stadt Grenchen',287),feature(59,'Seewen',347)])});
 await assert.rejects(a.server.getOfficialBoundaryResponse({...PROFILE,id:'90'},options(io.fetcher)),{code:'REVIER_BOUNDARY_PROTECTED',status:422});
 const detail=await a.server.getOfficialBoundaryResponse({...PROFILE,id:'59'},options(io.fetcher));assert.equal(detail.entry.kind,'territory');assert.equal(detail.boundarySource.featureId,'59');
});

test('Unsupported original features retain all names and counts without substituted shapes or provenance',()=>{
 const a=prepared(),bad=polygon();bad.coordinates[0][0].splice(3,0,[...bad.coordinates[0][0][1]]);const raw=collection([feature(),feature(2,'Grenchen Süd',288,bad),feature(90,'Schongebiet Stadt Grenchen',289,{type:'Point',coordinates:[7.6,47.3]})]),before=structuredClone(raw);
 const r=parse(a,raw),m=checkedMap(a,raw);assert.equal(r.completeness.complete,true);assert.equal(r.completeness.ready,1);assert.equal(r.completeness.unsupported,2);assert.equal(r.completeness.protectedAreas,1);
 for(const e of m.entries.filter(e=>e.status==='unsupported')){assert.equal(e.boundary,null);assert.equal(e.boundarySource,null);}assert.deepEqual(raw,before);
});

test('Original top and feature bbox metadata are finite ordered WGS84 and never clip valid coordinates',()=>{
 const a=prepared();for(const b of [null,[],[7,47,8],[7,47,8,48,1],['7',47,8,48],[7,NaN,8,48],[7,47,Infinity,48],[181,47,182,48],[7,91,8,92],[8,47,7,48]]){
  const top=collection();top.bbox=b;assert.throws(()=>parse(a,top),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});const per=collection();per.features[0].bbox=b;assert.throws(()=>parse(a,per),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});
 }
 const raw=collection();raw.bbox=[7.601,47.301,7.609,47.309];raw.features[0].bbox=[7.6011,47.3011,7.6089,47.3089];const original=structuredClone(raw.features[0].geometry);assert.deepEqual(parse(a,raw).entries[0].boundary,original);assert.deepEqual(raw.features[0].geometry,original);
});

test('Missing or conflicting count, pagination and unknown top-level schema fail closed',()=>{
 const a=prepared(),base=collection();for(const count of [null,{},[],{count:0},{count:2},{count:'1'},{count:1,next:'x'}])assert.throws(()=>a.server.parseOfficialBoundaries(base,STAMP,a.source,count),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});
 for(const mutate of [x=>delete x.bbox,x=>x.numberMatched=1,x=>x.numberReturned=1,x=>x.next='page2',x=>x.links=[{rel:'next',href:'page2'}],x=>x.crs={type:'name',properties:{name:'EPSG:2056'}}]){const raw=collection();mutate(raw);assert.throws(()=>parse(a,raw),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});}
});

test('Address fields, altered IDs and non-integer numbers cannot enter the source',()=>{
 const a=prepared();const mutations=[x=>x.features[0].properties.pacht='PRIVATE-PACHT',x=>x.features[0].properties.email='PRIVATE-CONTACT',x=>delete x.features[0].properties.aname,x=>x.features[0].properties.nummer='1',x=>x.features[0].properties.nummer=null,x=>x.features[0].properties.nummer=1.5,x=>x.features[0].properties.nummer=-1,x=>x.features[0].properties.nummer=1000000,x=>x.features[0].properties.aname=' Revier 1',x=>x.features[0].properties.aname='bad\u0000name',x=>delete x.features[0].id,x=>x.features[0].id='other.286',x=>x.features[0].id=PREFIX+'0',x=>x.features[0].id=PREFIX+'0286',x=>x.features[0].id=PREFIX+'x',x=>x.features[0].id=123,x=>delete x.features[0].bbox,x=>x.features[0].extra='not-original'];
 for(const mutate of mutations){const raw=collection();mutate(raw);assert.throws(()=>parse(a,raw),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});}
});

test('Duplicate numeric territory numbers and duplicate original object identities reject the whole catalogue',()=>{
 const a=prepared();for(const raw of [collection([feature(1,'Grenchen-Nord',300),feature(1,'Grenchen-Nord',301)]),collection([feature(1,'Grenchen-Nord',300),feature(2,'Grenchen Süd',300)])])assert.throws(()=>parse(a,raw),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});
});

test('The SO parser accepts only known pairs and keeps the finite 100-object transfer cap',()=>{
 const a=prepared(),known=collection(fullFeatures());assert.equal(parse(a,known).entries.length,72);
 const tooMany=collection(Array.from({length:101},(_,i)=>feature(i%2+1,originalName(i%2+1),1000+i)));assert.throws(()=>parse(a,tooMany),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});
});

test('Only the pinned attribute-minimal layer and count URLs are requested with identity coding and no private identity',async()=>{
 const a=prepared(),io=transport({raw:collection([feature(1,'Grenchen-Nord',300,multipart())])}),r=await a.server.fetchOfficialBoundaries(options(io.fetcher));assert.equal(r.entries.length,72);assert.deepEqual(io.calls.map(c=>c.url),[FEATURES,HITS]);
 for(const c of io.calls){assert.equal(c.options.redirect,'error');assert.ok(c.options.signal instanceof AbortSignal);assert.equal(c.options.headers['Accept-Encoding'],'identity');assert.equal(c.options.headers.Cookie,undefined);assert.equal(c.options.headers.Authorization,undefined);assert.doesNotMatch(c.url,/pacht|email|address|account|11111111|bbox|position/i);}
});

test('The observed vendor JSON MIME applies only to the exact SO source URL and UTF-8 remains strict',async()=>{
 for(const mime of ['application/vnd.geo+json','application/vnd.geo+json; charset=utf-8','application/geo+json','application/json'])assert.equal((await prepared().server.fetchOfficialBoundaries(options(transport({mime}).fetcher))).entries.length,72);
 for(const mime of ['text/html','text/plain','application/xml','application/vnd.geo+json; charset=iso-8859-1','application/vnd.geo+json; charset=utf-8; extra=1'])await assert.rejects(prepared().server.fetchOfficialBoundaries(options(transport({mime}).fetcher)),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});
 for(const raw of ['<!DOCTYPE html><html>not a catalogue</html>',new Uint8Array([123,255,125])])await assert.rejects(prepared().server.fetchOfficialBoundaries(options(transport({raw}).fetcher)),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});
});

test('SO rejects unobserved compressed source coding so streamed wire and decoded byte counts stay measurable',async()=>{
 for(const encoding of ['gzip','br','deflate','identity, gzip'])await assert.rejects(prepared().server.fetchOfficialBoundaries(options(transport({extra:{headers:{'content-encoding':encoding}}}).fetcher)),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});
 assert.equal((await prepared().server.fetchOfficialBoundaries(options(transport({extra:{headers:{'content-encoding':'identity'}}}).fetcher))).entries.length,72);
});

test('Changed transport URLs, redirects, error statuses and false lengths cannot publish a source',async()=>{
 for(const setup of [{extra:{url:FEATURES+'&PROPERTYNAME=pacht'}},{extra:{redirected:true,url:FEATURES}},{xmlExtra:{url:HITS+'&next=1'}},{extra:{status:503}},{xmlExtra:{status:302}},{extra:{headers:{'content-length':'99999'}}}])await assert.rejects(prepared().server.fetchOfficialBoundaries(options(transport(setup).fetcher)),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});
});

test('The source enforces 3 MiB identity transport before and during reading without increasing legacy limits',async()=>{
 const a=prepared();assert.equal(a.server.OFFICIAL_BOUNDARY_MAX_BYTES,8*1024*1024);assert.equal(a.server.OFFICIAL_BOUNDARY_TIMEOUT_MS,18000);let reads=0,cancels=0;
 const fetcher=async url=>url===HITS?response(hits(),'text/xml'):{status:200,redirected:false,url:FEATURES,headers:new Headers({'content-type':'application/vnd.geo+json','content-length':String(3*1024*1024+1)}),body:{getReader(){reads++;throw Error('Do not read oversized body')},cancel(){cancels++;return Promise.resolve()}}};
 await assert.rejects(a.server.fetchOfficialBoundaries(options(fetcher)),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});assert.equal(reads,0);assert.equal(cancels,1);
 await assert.rejects(prepared().server.fetchOfficialBoundaries(options(transport({raw:new Uint8Array(3*1024*1024+1)}).fetcher)),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});
});

test('WFS 1.1 count evidence rejects entities, DTD, children, unexpected namespaces and forged WFS2 counts',async()=>{
 const bad=[hits(0),hits(101),hits('01'),hits('1.0'),hits(2),hits().replace(WFS,WFS+'/2.0'),hits(1,'next="x"'),hits(1,'','<gml:featureMember/>'),hits(1,'','not-empty'),hits().replace('numberOfFeatures="1"','numberMatched="1" numberReturned="0"'),hits().replace('numberOfFeatures="1"','numberOfFeatures="&#49;"'),'<!DOCTYPE root SYSTEM "https://example.invalid/external.dtd">'+hits(),hits()+hits(),hits(1,' xmlns:qgs="https://example.invalid/wrong"')];
 for(const xml of bad)await assert.rejects(prepared().server.fetchOfficialBoundaries(options(transport({xml}).fetcher)),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});
});

test('The observed count schema accepts inert QGIS metadata and aliases without following schema URLs',async()=>{
 const attributes=' xmlns:qgs="http://www.qgis.org/gml" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="https://example.invalid/?a=1&amp;b=2" timeStamp="2026-12-01T13:00:00"';
 for(const xml of [hits(72,attributes),hits(72).replaceAll('wfs:','alternate:').replace('xmlns:wfs=','xmlns:alternate=')])assert.equal((await prepared().server.fetchOfficialBoundaries(options(transport({xml}).fetcher))).entries.length,72);
});

test('Count evidence retains a 64 KiB own limit and cannot smuggle a geometry or another MIME',async()=>{
 for(const xmlMime of ['application/json','application/vnd.geo+json','text/html'])await assert.rejects(prepared().server.fetchOfficialBoundaries(options(transport({xmlMime}).fetcher)),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});
 await assert.rejects(prepared().server.fetchOfficialBoundaries(options(transport({xml:' '.repeat(64*1024)+hits()}).fetcher)),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});
});

test('An abort-ignoring older request cannot outlive the source deadline or replace a newer cached catalogue',async()=>{
 const a=prepared(),set=global.setTimeout,clear=global.clearTimeout,waiters=[],calls=[];let deadline;
 global.setTimeout=(callback,ms,...args)=>ms===18000?(deadline=callback,{ownDeadline:true}):set(callback,ms,...args);global.clearTimeout=id=>id?.ownDeadline?undefined:clear(id);
 try{const promise=a.server.fetchOfficialBoundaries({...PROFILE,fetcher:(url,request)=>{calls.push(request);return new Promise(resolve=>waiters.push({url,resolve}))},now:()=>Date.parse(STAMP)}),rejected=assert.rejects(promise,{code:'REVIER_BOUNDARIES_UNAVAILABLE'});await tick();assert.equal(calls.length,2);deadline();await rejected;assert.ok(calls.every(c=>c.signal.aborted));}finally{global.setTimeout=set;global.clearTimeout=clear;}
 const io=transport({raw:collection([feature(2)])}),fresh=await a.server.fetchOfficialBoundaries({...PROFILE,fetcher:io.fetcher,now:()=>Date.parse(STAMP)});assert.ok(fresh.entries.some(e=>e.id==='2'));
 for(const item of waiters)item.resolve(item.url===HITS?response(hits(72),'text/xml'):response(collection(fullFeatures()),'application/vnd.geo+json'));await tick();assert.equal(await a.server.fetchOfficialBoundaries({...PROFILE,now:()=>Date.parse(STAMP),fetcher(){throw Error('Use current cache')}}),fresh);
});

test('Map, list and detail share one counted cached catalogue and unsupported details remain unavailable',async()=>{
 const a=prepared(),bad=polygon();bad.coordinates[0][0].splice(3,0,[...bad.coordinates[0][0][1]]);const io=transport({raw:collection([feature(),feature(2,'Grenchen Süd',300,bad)])}),args={fetcher:io.fetcher,now:()=>Date.parse(STAMP)};
 const [map,list]=await Promise.all([a.server.getOfficialBoundaryResponse({...PROFILE,mode:'map'},args),a.server.getOfficialBoundaryResponse({...PROFILE,id:null},args)]);assert.equal(io.calls.length,2);assert.equal(map.entries.length,72);assert.equal(list.entries.length,72);assert.equal(Object.hasOwn(list.entries[0],'boundary'),false);
 const detail=await a.server.getOfficialBoundaryResponse({...PROFILE,id:'1'},args);assert.deepEqual(detail.entry.boundary,map.entries.find(e=>e.id==='1').boundary);await assert.rejects(a.server.getOfficialBoundaryResponse({...PROFILE,id:'2'},args),{code:'REVIER_BOUNDARY_UNSUPPORTED'});assert.equal(io.calls.length,2);
});

test('MapDTO rejects forged SO kinds, renaming, counts, account and source while retaining special-area provenance',()=>{
 const a=prepared(),raw=collection([feature(),feature(90,'Schongebiet Stadt Grenchen',287)]),mapped=a.map.createRevierMapBoundaryResponse(parse(a,raw),PROFILE),valid={...mapped,accountKey:ACCOUNT},normalize=x=>a.map.normalizeRevierMapBoundaries(x,{...PROFILE,accountKey:ACCOUNT});assert.ok(normalize(valid));
 const special=valid.entries.find(e=>e.kind==='special-area');assert.equal(special.boundarySource.featureId,'90');
 for(const mutate of [x=>x.entries.find(e=>e.id==='90').kind='territory',x=>x.entries.find(e=>e.id==='1').kind='special-area',x=>x.entries.find(e=>e.id==='90').name='Other area',x=>x.entries.find(e=>e.id==='1').name='Unknown future name',x=>x.entries.find(e=>e.id==='90').kind='cantonal-ban',x=>x.completeness.protectedAreas=0,x=>x.accountKey='22222222-2222-4222-8222-222222222222',x=>x.source.id='ch-sh-jagdreviere-20261125',x=>x.entries[0].pacht='PRIVATE']){const changed=structuredClone(valid);mutate(changed);assert.equal(normalize(changed),null);}
 const sh=a.load('lib/revier-boundary-sources.js').getRevierBoundarySource('CH','SH'),foreign={...structuredClone(valid),source:sh};assert.equal(a.map.normalizeRevierMapBoundaries(foreign,{country:'CH',region:'SH',accountKey:ACCOUNT}),null);
});

test('SO territory KML retains original geometry, attribution, usage link, metadata role and editable provenance',()=>{
 const a=prepared(),entry=parse(a,collection([feature(59,'Seewen',347,multipart())])).entries[0],p=a.load('lib/revier-provenance.js'),core=a.load('lib/revier-core.js');
 const source=p.normalizeRevierBoundarySource({sourceId:SOURCE,featureId:'59',datasetDate:'2023-03-01',fetchedAt:STAMP,changed:false},PROFILE);assert.ok(source);
 for(const changed of [false,true]){const territory={...PROFILE,name:'Eigene Revierskizze',boundary:entry.boundary,boundarySource:{...source,changed}},kml=core.exportRevierKml(territory),back=core.importRevierKml(kml);assert.deepEqual(back.boundary,entry.boundary);assert.deepEqual(back.boundarySource,territory.boundarySource);assert.match(kml,/Metadatenstand 2023-03-01/);assert.match(kml,/Nutzungsnachweis: https:\/\/opendata.swiss\/terms-of-use#terms_open/);assert.match(kml,/Amt für Wald, Jagd und Fischerei/);assert.match(kml,/Quelle: https:\/\/data.geo.so.ch/);assert.doesNotMatch(kml,/Lizenz: CC0|Lizenz: CC BY/);assert.match(kml,changed?/Bearbeitete Grenzskizze/:/Übernommene Grenzskizze/);}
});

test('The frozen 72-pair catalogue matches the independently read attribute-only original snapshot',()=>{
 const {SO_ORIGINAL_CATALOGUE,SO_ORIGINAL_OBJECT_COUNT,getSolothurnBoundaryKind}=prepared().load('lib/revier-solothurn-catalogue.js');
 assert.equal(SO_ORIGINAL_OBJECT_COUNT,72);assert.equal(SO_ORIGINAL_CATALOGUE.length,72);assert.ok(Object.isFrozen(SO_ORIGINAL_CATALOGUE));assert.ok(SO_ORIGINAL_CATALOGUE.every(Object.isFrozen));
 assert.equal(createHash('sha256').update(JSON.stringify(SO_ORIGINAL_CATALOGUE)).digest('hex'),'2faf01c007147ec78411697fcc60c4e3c342efe07706d7bba6968fd624fb86a1');
 assert.equal(SO_ORIGINAL_CATALOGUE.filter(e=>e.kind==='territory').length,66);assert.equal(SO_ORIGINAL_CATALOGUE.filter(e=>e.kind==='special-area').length,6);
 for(const entry of SO_ORIGINAL_CATALOGUE){assert.equal(getSolothurnBoundaryKind(entry.number,entry.name),entry.kind);assert.equal(getSolothurnBoundaryKind(String(entry.number),entry.name),entry.kind);assert.equal(getSolothurnBoundaryKind(entry.number,entry.name+' '),null);}
 for(const invalid of [null,{},[],true,0,-1,1.5,'01','1.0','+1',' 1','1 ',NaN,Infinity])assert.equal(getSolothurnBoundaryKind(invalid,'Grenchen-Nord'),null);
 assert.equal(getSolothurnBoundaryKind(59,'Seewen'),'territory');assert.equal(getSolothurnBoundaryKind(90,'Schongebiet Stadt Grenchen'),'special-area');assert.equal(getSolothurnBoundaryKind(3,'Bettlach'),'territory');
});

test('Unknown or renamed ordinary and special-area source pairs require a new review instead of gaining a territory role',()=>{
 const a=prepared();for(const raw of [collection([feature(1,'Grenchen Nord')]),collection([feature(3,'Wildruhegebiet Bettlach')]),collection([feature(90,'Stadt Grenchen')]),collection([feature(1,'Schongebiet Stadt Grenchen')]),collection([feature(69,'Neues Revier')]),collection([feature(113,'Schongebiet Neu')])])assert.throws(()=>parse(a,raw),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});
});

test('Live transport requires exactly the reviewed 72 pairs and 66 plus six roles, including a fresh full-source count',async()=>{
 const full=collection(fullFeatures());assert.equal((await prepared().server.fetchOfficialBoundaries(options(transport({raw:full,complete:false}).fetcher))).entries.length,72);
 const missing=collection(full.features.slice(1));await assert.rejects(prepared().server.fetchOfficialBoundaries(options(transport({raw:missing,complete:false}).fetcher)),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});
 const renamed=structuredClone(full);renamed.features[0].properties.aname='Future renamed area';await assert.rejects(prepared().server.fetchOfficialBoundaries(options(transport({raw:renamed,complete:false}).fetcher)),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});
 const added=collection([...full.features,feature(69,'New source object',999)]);await assert.rejects(prepared().server.fetchOfficialBoundaries(options(transport({raw:added,complete:false}).fetcher)),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});
});
