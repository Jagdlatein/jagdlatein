// Synthetic public-source transport and complete-layer fixtures only.
// No provider, saved account, address layer, GPS, notifications or DB is called.
const test = require('node:test'), assert = require('node:assert/strict');
const { createLoader } = require('./helpers/project-module.cjs');
const PROFILE = { country: 'CH', region: 'TG' }, STAMP = '2026-11-30T20:30:00.000Z';
const ACCOUNT = '11111111-1111-4111-8111-111111111111';
const BASE = 'https://ows.geo.tg.ch/geofy_access_proxy/jagdreviere?service=WFS&version=2.0.0&request=GetFeature&typeNames=ms:jagdreviere_Layer';
const FEATURES = BASE + '&srsName=EPSG:4326&outputFormat=GEOJSON&count=500', HITS = BASE + '&resultType=hits';
const WFS = 'http://www.opengis.net/wfs/2.0';
const tick = () => new Promise(resolve => setImmediate(resolve));
const ring = (x = 8.7, y = 47.5, size = .01) => [[x,y],[x+size,y],[x+size,y+size],[x,y+size],[x,y]];
const polygon = () => ({ type: 'Polygon', coordinates: [ring()] });
const multipart = () => ({ type: 'MultiPolygon', coordinates: [[ring(), ring(8.702,47.502,.002)], [ring(8.72,47.5,.004)]] });
const feature = (id = '423', oid = '89', geometry = polygon()) => ({ type: 'Feature', properties: { ogc_fid: oid, rname: `Revier ${id}`, irnummer: id }, geometry });
const collection = (features = [feature()]) => ({ type: 'FeatureCollection', numberMatched: features.length, name: 'jagdreviere_Layer', features });
const hits = (count = 1, attributes = '', children = '') => `<?xml version="1.0" encoding="UTF-8"?><wfs:FeatureCollection xmlns:wfs="${WFS}" numberMatched="${count}" numberReturned="0"${attributes}>${children}</wfs:FeatureCollection>`;
const response = (body, mime = 'application/json', extra = {}) => {
  const value = new Response(typeof body === 'string' || body instanceof Uint8Array || body instanceof ReadableStream ? body : JSON.stringify(body), { status: extra.status || 200, headers: { 'content-type': mime, ...extra.headers } });
  if (extra.url !== undefined) Object.defineProperty(value, 'url', { value: extra.url });
  if (extra.redirected !== undefined) Object.defineProperty(value, 'redirected', { value: extra.redirected });
  return value;
};
function prepared(overrides = {}) {
  const load = createLoader(overrides), server = load('lib/revier-boundaries-server.js'), sources = load('lib/revier-boundary-sources.js');
  return { load, server, sources, source: sources.getRevierBoundarySource('CH','TG'), map: load('lib/revier-map-boundaries.js') };
}
function transport({ raw = collection(), xml = hits(Array.isArray(raw?.features) ? raw.features.length : 1), featureMime = 'text/html; charset=UTF-8', hitsMime = 'text/xml; subtype="gml/3.2.1"; charset=UTF-8', featureExtra = {}, hitsExtra = {} } = {}) {
  const calls = [];
  const fetcher = async (url, options) => { calls.push({url,options}); assert.ok([FEATURES,HITS].includes(url), 'Only the pinned address-free layer and its hits query are permitted'); return url === HITS ? response(xml,hitsMime,hitsExtra) : response(raw,featureMime,featureExtra); };
  return { fetcher, calls };
}
const options = fetcher => ({ ...PROFILE, fetcher, useCache: false, now: () => Date.parse(STAMP) });

test('TG source is a CC BY 4.0 address-free partial layer with an explicit metadata date and no frozen live object count', () => {
  const a = prepared(), source = a.source;
  assert.equal(source.id,'ch-tg-jagdreviere-20260106'); assert.equal(source.partial,true); assert.equal(source.area,'Kanton Thurgau · veröffentlichte Revierebene');
  assert.equal(source.datasetDate,'2026-01-06'); assert.equal(source.dateLabel,'Metadatenstand'); assert.equal(source.license,'CC BY 4.0');
  assert.equal(source.licenseUrl,'https://creativecommons.org/licenses/by/4.0/'); assert.equal(source.termsUrl,'https://data.tg.ch/terms/terms-and-conditions/'); assert.equal(source.url,'https://data.tg.ch/explore/dataset/jagdreviere/');
  assert.match(source.attribution,/Kanton Thurgau, Jagd- und Fischereiverwaltung/); assert.match(source.description,/keinen bestätigten Geometriestand/); assert.match(source.description,/2018–2025/); assert.match(source.description,/Keine vollständige Kantonsabdeckung/);
  assert.doesNotMatch([source.title,source.area,source.description].join(' '),/\b85\b/); assert.ok(Object.isFrozen(source));
});

test('TG IDs are original official territory numbers, with separately unique original object IDs and every polygon part retained', () => {
  const a=prepared(), raw=collection([feature('423','89',multipart()),feature('424','90')]);
  const parsed=a.server.parseOfficialBoundaries(raw,STAMP,a.source,{count:2});
  assert.deepEqual(parsed.entries.map(value=>value.id),['423','424']); assert.equal(parsed.entries[0].name,'Revier 423'); assert.deepEqual(parsed.entries[0].boundary,raw.features[0].geometry);
  assert.deepEqual(parsed.completeness,{numberMatched:2,numberReturned:2,featureCount:2,complete:true,territories:2,protectedAreas:0,ready:2,unsupported:0});
  const built=a.map.createRevierMapBoundaryResponse(parsed,PROFILE), validated=a.map.normalizeRevierMapBoundaries({...built,accountKey:ACCOUNT},{...PROFILE,accountKey:ACCOUNT});
  assert.ok(validated); assert.equal(validated.source.partial,true); assert.equal(validated.source.dateLabel,'Metadatenstand'); assert.equal(validated.entries[0].boundarySource.featureId,'423'); assert.deepEqual(validated.entries[0].boundary,raw.features[0].geometry);
});

test('A complete queried layer remains a partial canton source, and unsupported shapes stay explicit without substitute geometry', () => {
  const a=prepared(), raw=collection([feature(),feature('424','90',{type:'Point',coordinates:[8.7,47.5]})]);
  const parsed=a.server.parseOfficialBoundaries(raw,STAMP,a.source,{count:2}), unsupported=parsed.entries.find(value=>value.id==='424');
  assert.equal(parsed.source.partial,true); assert.equal(parsed.completeness.complete,true); assert.equal(parsed.completeness.unsupported,1); assert.equal(unsupported.status,'unsupported'); assert.equal(unsupported.boundary,null);
  assert.equal(raw.features[1].geometry.type,'Point');
});

test('Missing, conflicting, partial or wrong-layer count evidence rejects the whole catalogue', () => {
  const a=prepared(), raw=collection(), bad = [
    [raw,null],[raw,{count:2}],[raw,{count:'1'}],[raw,{count:1,next:'page2'}],
    [{...raw,numberMatched:undefined},{count:1}],[{...raw,numberMatched:'unknown'},{count:1}],[{...raw,numberMatched:2},{count:1}],
    [{...raw,numberReturned:0},{count:1}],[{...raw,numberReturned:null},{count:1}],
    [{...raw,name:'jagdreviere_adressen'},{count:1}],[{...raw,name:'jagdbann'},{count:1}],
    [{...raw,next:'page2'},{count:1}],[{...raw,links:[{rel:'next',href:'page2'}]},{count:1}],
    [{...raw,crs:{type:'name',properties:{name:'EPSG:2056'}}},{count:1}],
  ];
  for(const [value,confirmation] of bad)assert.throws(()=>a.server.parseOfficialBoundaries(value,STAMP,a.source,confirmation),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});
  assert.equal(a.server.parseOfficialBoundaries({...raw,numberReturned:1},STAMP,a.source,{count:1}).entries.length,1);
});

test('Wrong schema, address fields, invalid IDs and duplicate logical or source-object IDs are never accepted', () => {
  const a=prepared(), mutations=[
    value=>{delete value.features[0].properties.ogc_fid;}, value=>{value.features[0].properties.ogc_fid=89;}, value=>{value.features[0].properties.ogc_fid='bad';},
    value=>{value.features[0].properties.irnummer=423;}, value=>{value.features[0].properties.irnummer='bad';}, value=>{value.features[0].properties.rname='\u0000bad';},
    value=>{value.features[0].properties.strasse='PRIVATE-ADDRESS-MUST-NOT-ESCAPE';}, value=>{value.features[0].properties.email='private@example.invalid';},
    value=>{value.features[0].id='unexpected-id';}, value=>{value.features[0].properties.STATUS='1';},
    value=>{value.features.push(feature('423','90'));value.numberMatched=2;}, value=>{value.features.push(feature('424','89'));value.numberMatched=2;},
  ];
  for(const mutate of mutations){const raw=collection();mutate(raw);assert.throws(()=>a.server.parseOfficialBoundaries(raw,STAMP,a.source,{count:raw.features.length}),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});}
});

test('Runtime obtains the pinned hits and original GeoJSON together, with only source scope in provider requests', async () => {
  const a=prepared(), raw=collection([feature('423','89',multipart())]), io=transport({raw});
  const result=await a.server.fetchOfficialBoundaries(options(io.fetcher)); assert.equal(result.entries[0].id,'423'); assert.deepEqual(result.entries[0].boundary,raw.features[0].geometry);
  assert.deepEqual(io.calls.map(value=>value.url),[FEATURES,HITS]); assert.equal(result.fetchedAt,STAMP);
  for(const {url,options:request} of io.calls){assert.equal(request.redirect,'error');assert.ok(request.signal instanceof AbortSignal);assert.equal(request.headers['Accept-Encoding'],'identity');assert.equal(Object.hasOwn(request.headers,'Cookie'),false);assert.equal(Object.hasOwn(request.headers,'Authorization'),false);assert.doesNotMatch(url,/adressen|jagdbann|vogelreservat|11111111|private|account|bbox|pin|position/i);}
  assert.match(io.calls[0].options.headers.Accept,/application\/json/);assert.match(io.calls[1].options.headers.Accept,/application\/xml/);
});

test('Only the exact known GeoJSON response accepts its observed HTML MIME, while standard JSON remains valid', async () => {
  for(const featureMime of ['text/html; charset=UTF-8','application/json','application/geo+json; charset=utf-8']){const a=prepared(),io=transport({featureMime});assert.equal((await a.server.fetchOfficialBoundaries(options(io.fetcher))).entries.length,1);}
  for(const featureMime of ['text/html','text/html; charset=iso-8859-1','text/html; charset=UTF-8; extra=1','text/plain; charset=UTF-8','application/xml']){const a=prepared(),io=transport({featureMime});await assert.rejects(a.server.fetchOfficialBoundaries(options(io.fetcher)),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});}
  for(const hitsMime of ['text/html; charset=UTF-8','application/json']){const a=prepared(),io=transport({hitsMime});await assert.rejects(a.server.fetchOfficialBoundaries(options(io.fetcher)),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});}
  const a=prepared(),io=transport({raw:'<!DOCTYPE html><html>not data</html>'});await assert.rejects(a.server.fetchOfficialBoundaries(options(io.fetcher)),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});
});

test('Redirects, changed response URLs, status failures and invalid UTF-8 are rejected before a catalogue can be returned', async () => {
  const cases=[
    {featureExtra:{redirected:true,url:FEATURES}}, {featureExtra:{url:FEATURES+'&typeNames=ms:jagdreviere_adressen'}},
    {featureExtra:{url:'https://example.invalid/other'}}, {hitsExtra:{url:HITS+'&next=1'}},
    {featureExtra:{status:302}}, {hitsExtra:{status:503}}, {raw:new Uint8Array([123,255,125])},
    {xml:new Uint8Array([60,255,62])},
  ];
  for(const value of cases){const a=prepared(),io=transport({...value,...(value.raw instanceof Uint8Array?{xml:hits()}: {})});await assert.rejects(a.server.fetchOfficialBoundaries(options(io.fetcher)),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});}
});

test('Hits XML validates namespace and zero returned features, with ordinary escaped metadata kept inert', async () => {
  const a=prepared(), xml=hits(1,' xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="https://example.invalid/?a=1&amp;b=2"'),io=transport({xml});
  assert.equal((await a.server.fetchOfficialBoundaries(options(io.fetcher))).entries.length,1);assert.equal(io.calls.length,2,'Schema metadata is never followed');
  const alias=hits().replaceAll('wfs:','alternate:').replace('xmlns:wfs=','xmlns:alternate=');
  assert.equal((await prepared().server.fetchOfficialBoundaries(options(transport({xml:alias}).fetcher))).entries.length,1);
});

test('DTD, declared or numeric entities, XML features, next links, wrong namespace and count conflicts fail closed', async () => {
  const bad=[
    hits().replace(WFS,'https://example.invalid/not-wfs'), hits().replace('wfs:FeatureCollection','wfs:ExceptionReport'),
    hits(1,'','<wfs:member/>'), hits(1,' next="https://example.invalid/page2"'), hits(1,'','<next>page2</next>'),
    hits(1,'','not-empty'), hits('unknown'), hits(0), hits(501), hits('1.0'), hits('01'), hits(2),
    hits().replace('numberReturned="0"','numberReturned="1"'), hits().replace(' numberReturned="0"',''),
    hits().replace('numberMatched="1"','numberMatched="&#49;"'), hits().replace('numberMatched="1"','numberMatched="&count;"'),
    '<!DOCTYPE wfs:FeatureCollection SYSTEM "https://example.invalid/external.dtd">'+hits(),
    '<!DOCTYPE wfs:FeatureCollection [<!ENTITY count "1">]>'+hits(),
    hits()+hits(), hits().replace('</wfs:FeatureCollection>',''), '<?other processing?>'+hits(),
    hits(1,' xmlns:gml="https://example.invalid/not-gml"'),
  ];
  for(const xml of bad){const a=prepared(),io=transport({xml});await assert.rejects(a.server.fetchOfficialBoundaries(options(io.fetcher)),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});assert.equal(io.calls.length,2);}
});

test('The two transport bodies share the unchanged eight-MiB budget and oversized declared hits are cancelled before reading', async () => {
  const a=prepared(),raw=JSON.stringify(collection()),target=a.server.OFFICIAL_BOUNDARY_MAX_BYTES-32;
  const body=Buffer.concat([Buffer.from(raw),Buffer.alloc(target-Buffer.byteLength(raw),32)]),io=transport({raw:body});
  await assert.rejects(a.server.fetchOfficialBoundaries(options(io.fetcher)),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});
  let hitsRead=0,cancelled=false;
  const fetcher=async url=>url===FEATURES?response(collection(),'text/html; charset=UTF-8'):{status:200,redirected:false,url:HITS,headers:new Headers({'content-type':'text/xml','content-length':String(64*1024+1)}),body:{getReader(){hitsRead++;throw Error('Must not read oversized hits')},cancel(){cancelled=true;return Promise.resolve()}}};
  await assert.rejects(prepared().server.fetchOfficialBoundaries(options(fetcher)),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});assert.equal(hitsRead,0);assert.equal(cancelled,true);
});

test('Actual body overflow and a false declared byte count are rejected rather than clipped or decoded partially', async () => {
  const a=prepared(),large=new Uint8Array(a.server.OFFICIAL_BOUNDARY_MAX_BYTES+1),io=transport({raw:large});
  await assert.rejects(a.server.fetchOfficialBoundaries(options(io.fetcher)),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});
  const mismatch=transport({featureExtra:{headers:{'content-length':String(Buffer.byteLength(JSON.stringify(collection()))+1)}}});
  await assert.rejects(prepared().server.fetchOfficialBoundaries(options(mismatch.fetcher)),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});
});

test('A real source deadline aborts both abort-ignoring requests and late replies cannot overwrite a fresh cached layer', async () => {
  const a=prepared(),set=global.setTimeout,clear=global.clearTimeout,calls=[],waiters=[];let deadline;
  global.setTimeout=(callback,ms,...args)=>{if(ms===a.server.OFFICIAL_BOUNDARY_TIMEOUT_MS){deadline=callback;return {syntheticDeadline:true}}return set(callback,ms,...args)};
  global.clearTimeout=value=>{if(!value?.syntheticDeadline)clear(value)};
  try{
    const old=a.server.fetchOfficialBoundaries({...PROFILE,fetcher:(url,request)=>{calls.push({url,request});return new Promise(resolve=>waiters.push({url,resolve}))},now:()=>Date.parse(STAMP)});
    const rejected=assert.rejects(old,{code:'REVIER_BOUNDARIES_UNAVAILABLE'});await tick();assert.equal(calls.length,2);assert.equal(typeof deadline,'function');deadline();await rejected;assert.ok(calls.every(value=>value.request.signal.aborted));
  }finally{global.setTimeout=set;global.clearTimeout=clear;}
  const freshRaw=collection([feature('424','90')]),fresh=transport({raw:freshRaw});
  assert.equal((await a.server.fetchOfficialBoundaries({...PROFILE,fetcher:fresh.fetcher,now:()=>Date.parse(STAMP)})).entries[0].id,'424');
  for(const pending of waiters)pending.resolve(pending.url===HITS?response(hits(),'text/xml'):response(collection(),'text/html; charset=UTF-8'));await tick();
  const cached=await a.server.fetchOfficialBoundaries({...PROFILE,fetcher(){throw Error('The fresh cache must remain intact')},now:()=>Date.parse(STAMP)});assert.equal(cached.entries[0].id,'424');assert.equal(fresh.calls.length,2);
});

test('Concurrent map, list and single-territory requests share one complete two-request public-source fetch', async () => {
  const a=prepared(),io=transport(),args={fetcher:io.fetcher,now:()=>Date.parse(STAMP)};
  const [map,list]=await Promise.all([a.server.getOfficialBoundaryResponse({...PROFILE,id:null,mode:'map'},args),a.server.getOfficialBoundaryResponse({...PROFILE,id:null},args)]);
  const chosen=await a.server.getOfficialBoundaryResponse({...PROFILE,id:'423'},args);
  assert.equal(io.calls.length,2);assert.equal(map.entries[0].boundarySource.sourceId,a.source.id);assert.equal(Object.hasOwn(list.entries[0],'boundary'),false);assert.deepEqual(chosen.entry.boundary,map.entries[0].boundary);assert.equal(chosen.boundarySource.changed,false);
});

test('An unsupported TG object cannot be selected as a territory and unknown source IDs never fall back to Wesel', async () => {
  const a=prepared(),raw=collection([feature('423','89',{type:'Point',coordinates:[8.7,47.5]})]),io=transport({raw});
  await assert.rejects(a.server.getOfficialBoundaryResponse({...PROFILE,id:'423'},{fetcher:io.fetcher,useCache:false,now:()=>Date.parse(STAMP)}),{code:'REVIER_BOUNDARY_UNSUPPORTED'});
  const fake={...a.source,id:'unreviewed-source'},unknown=prepared({'./revier-boundary-sources':{...a.sources,getRevierBoundarySource:()=>fake}});let calls=0;
  await assert.rejects(unknown.server.fetchOfficialBoundaries({...PROFILE,useCache:false,fetcher(){calls++;throw Error('Must not fetch any fallback')}}),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});assert.equal(calls,0);
});

test('The three existing providers retain their exact public endpoints, JSON-only MIME gate and independent count rules', async () => {
  const profiles=[{country:'CH',region:'ZH',calls:1},{country:'CH',region:'LU',calls:3},{country:'DE',region:'NW',calls:1}];
  for(const profile of profiles)for(const mime of ['application/json','text/html; charset=UTF-8']){
    const a=prepared(profile.region==='ZH'?{'./revier-zurich-catalogue.json':[['1','Aesch',1]]}:{}),calls=[];
    const fetcher=async(url,request)=>{calls.push({url,request});assert.doesNotMatch(url,/geo\.tg\.ch/);let value;
      if(profile.region==='LU')value=url.includes('returnCountOnly')?{count:1}:url.includes('returnIdsOnly')?{objectIdFieldName:'OBJECTID',objectIds:[100]}:{type:'FeatureCollection',features:[{type:'Feature',properties:{OBJECTID:100,REV_NR:1,STATUS:'0',REV_NAME:'Existing LU'},geometry:polygon()}]};
      else if(profile.region==='ZH')value={type:'FeatureCollection',numberMatched:1,features:[{type:'Feature',properties:{revnr:1,reviername:'Aesch',jagdbeznr:1,jagdbezirk:'Amt'},geometry:polygon()}]};
      else value={type:'FeatureCollection',numberMatched:1,numberReturned:1,features:[{type:'Feature',id:1,properties:{name_jagdbezirk:'Existing Wesel',nr_jagdbezirk:'7'},geometry:polygon()}]};
      return response(value,mime);
    };
    const result=a.server.fetchOfficialBoundaries({...profile,fetcher,useCache:false,now:()=>Date.parse(profile.region==='ZH'?'2026-12-03T16:00:00.000Z':STAMP)});
    if(mime==='application/json')assert.equal((await result).entries.length,1);else await assert.rejects(result,{code:'REVIER_BOUNDARIES_UNAVAILABLE'});
    assert.equal(calls.length,profile.calls);for(const call of calls){assert.equal(call.request.headers.Accept,'application/json, application/geo+json');assert.equal(call.request.redirect,'error');}
    assert.ok(calls.every(call=>new URL(call.url).hostname===({ZH:'maps.zh.ch',LU:'public.geo.lu.ch',NW:'gdi-api.krzn.de'})[profile.region]));
  }
});

test('The authenticated TG map route checks a synthetic account twice without sending it to either provider', async () => {
  const original=global.fetch,io=transport();let current=0;
  global.fetch=io.fetcher;
  const actor={requireAccountSession(){return{email:'synthetic@example.invalid',accountGeneration:ACCOUNT}},getAccountDatabase(){return{}},async requireCurrentAccount(){current++}};
  try{
    const route=createLoader({'../../../../lib/course-progress-server':actor})('app/api/revier/boundaries/route.js');
    const result=await route.GET(new Request('https://example.invalid/api/revier/boundaries?country=CH&region=TG&mode=map')),body=await result.json();
    assert.equal(result.status,200);assert.equal(current,2);assert.equal(io.calls.length,2);assert.equal(body.accountKey,ACCOUNT);assert.equal(body.source.id,'ch-tg-jagdreviere-20260106');assert.equal(body.source.partial,true);assert.match(result.headers.get('cache-control'),/private, no-store/);
    for(const call of io.calls){assert.doesNotMatch(call.url,/synthetic|11111111|email|account|adressen/);assert.equal(Object.hasOwn(call.options.headers,'Cookie'),false);assert.equal(Object.hasOwn(call.options.headers,'Authorization'),false);}
  }finally{global.fetch=original;}
});
