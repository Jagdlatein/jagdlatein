// Actual Canvas/Google components, source projection and React effects.
// Synthetic coordinates, accounts, SDK, GPS and API responses only. No tiles,
// official provider, storage, account mutation or external geocoder is used.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), { createRequire } = require('node:module');
const { createLoader } = require('./helpers/project-module.cjs');
const fixturePath = path.join(__dirname, 'test-revier-google-direct.cjs');
const fixtureText = fs.readFileSync(fixturePath, 'utf8'), fixtureEnd = fixtureText.indexOf('\nconst placeResult=');
assert.ok(fixtureEnd > 0 && !fixtureText.slice(0, fixtureEnd).includes('\ntest('));
const fixtureModule = { exports: {} };
new Function('require','module','exports', fixtureText.slice(0, fixtureEnd) + '\nmodule.exports={fixture,territory,propsOf};')(createRequire(fixturePath), fixtureModule, fixtureModule.exports);
const { fixture, territory, propsOf } = fixtureModule.exports;
const ACCOUNT = '11111111-1111-4111-8111-111111111111', STAMP = '2026-12-01T13:00:00.000Z';
const LU = 'ch-lu-jagdrevx-20241003', TG = 'ch-tg-jagdreviere-20260106';
const load = createLoader(), registry = load('lib/revier-boundary-sources.js');
const ring = (x,y,size) => [[x,y],[x+size,y],[x+size,y+size],[x,y+size],[x,y]];
const rectangle = (x=8.004,y=47.004,size=.001) => ({ type:'Polygon', coordinates:[ring(x,y,size)] });
const compound = () => ({ type:'MultiPolygon', coordinates:[
  [ring(8.003,47.003,.001), ring(8.0032,47.0032,.0002).reverse()],
  [ring(8.006,47.004,.001)],
] });
const provenance = sourceId => ({ sourceId,featureId:'1',datasetDate:registry.getRevierBoundarySourceById(sourceId).datasetDate,fetchedAt:STAMP,changed:false });
function catalogue(source, unsupported=false) {
  const geometry = compound(), bbox=[8,47,8.01,47.01], uuid='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  let raw, confirmation=null;
  if(source.region==='LU') {
    const features=[{type:'Feature',properties:{OBJECTID:100,REV_NR:1,STATUS:'0',REV_NAME:'Synthetic LU'},geometry},
      {type:'Feature',properties:{OBJECTID:101,REV_NR:2,STATUS:'1',REV_NAME:'Synthetic LU federal ban'},geometry:rectangle()}];
    raw={type:'FeatureCollection',features};confirmation={count:2,objectIdFieldName:'OBJECTID',objectIds:[100,101]};
  } else if(source.region==='SH') {
    const features=[{type:'Feature',id:'sh.administrative_einteilungen.jagdreviere.'+uuid,bbox,properties:{nummer:'1',name:'Synthetic SH',uuid},geometry}];
    if(unsupported) {const id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';features.push({type:'Feature',id:'sh.administrative_einteilungen.jagdreviere.'+id,bbox,properties:{nummer:'2',name:'Synthetic unsupported SH',uuid:id},geometry:{type:'Polygon',coordinates:[[[8,47],[8.01,47],[8.01,47.01],[8.01,47],[8,47]]]}});}
    raw={type:'FeatureCollection',bbox,features};confirmation={count:features.length};
  } else if(source.region==='SO') {
    // Published identity only; all geometry in this suite is synthetic.
    raw={type:'FeatureCollection',bbox,features:[{type:'Feature',id:'ch.so.awjf.jagdreviere.1',bbox,properties:{nummer:1,aname:'Grenchen-Nord'},geometry}]};confirmation={count:1};
  } else if(source.region==='TG') {
    raw={type:'FeatureCollection',name:'jagdreviere_Layer',numberMatched:1,features:[{type:'Feature',properties:{ogc_fid:'100',irnummer:'1',rname:'Synthetic TG'},geometry}]};confirmation={count:1};
  } else if(source.region==='AG') {
    raw={type:'FeatureCollection',features:[{type:'Feature',id:100,properties:{OBJECTID:100,NUMMER:1,NAME:'Biberstein'},geometry}]};confirmation={count:1,objectIdFieldName:'OBJECTID',objectIds:[100]};
  } else if(source.country==='AT'&&source.region==='V') {
    raw={type:'FeatureCollection',features:[{type:'Feature',id:'reviere.1',geometry_name:'the_geom',bbox,properties:{reviere_:1,reviere_id:1,art_neu:'EJ Synthetic V',gemeinde:'Synthetic municipality'},geometry}],totalFeatures:1,numberMatched:1,numberReturned:1,timeStamp:STAMP,crs:{type:'name',properties:{name:'urn:ogc:def:crs:EPSG::4326'}},bbox};confirmation={count:1};
  } else if(source.country==='DE'&&source.region==='NW') {
    raw={type:'FeatureCollection',numberMatched:1,numberReturned:1,features:[{type:'Feature',id:1,properties:{name_jagdbezirk:'Synthetic Wesel',nr_jagdbezirk:'S1'},geometry}]};
  } else raw={type:'FeatureCollection',numberMatched:1,features:[{type:'Feature',properties:{revnr:1,reviername:'Aesch',jagdbeznr:1,jagdbezirk:'Amt'},geometry}]};
  const parsed=require('./helpers/german-boundary-fixture.cjs').germanFixtureCatalog(source,geometry,STAMP)||require('./helpers/german-boundary-fixture.cjs').stGallenFixtureCatalog(source,geometry,STAMP)||require('./helpers/german-boundary-fixture.cjs').bernFixtureCatalog(source,geometry,STAMP)||load('lib/revier-boundaries-server.js').parseOfficialBoundaries(raw,source.region==='ZH'?'2026-12-03T16:00:00.000Z':STAMP,source,confirmation);
  const result=load('lib/revier-map-boundaries.js').createRevierMapBoundaryResponse(parsed,{country:source.country,region:source.region});
  assert.ok(result);return {...result,accountKey:ACCOUNT};
}
const workspace = h => h.container.querySelector('[data-revier-map]');
const footer = h => h.container.querySelector('footer');
const legend = h => footer(h).querySelector('.creditLine>details');
const required = h => footer(h).querySelector('[aria-label="Pflichtangaben der sichtbaren Kartenebenen"]');
const outsideDetailsText = node => {const clone=node.cloneNode(true);for(const detail of clone.querySelectorAll('details'))detail.remove();return clone.textContent;};
const svgShapes = h => [...h.container.querySelectorAll('path.officialBoundary,path.protectedBoundary,path.referenceBoundary')];
const googleShapes = h => [...h.sdk.layers.at(-1).features.values()].filter(item=>['official','protected','reference'].includes(item.data.properties.role));
async function ready(t,{renderer='google',initial={},unsupported=false,gps=false}={}) {
  const bodies=new Map(registry.REVIER_BOUNDARY_SOURCES.map(source=>[source.region,catalogue(source,unsupported)]));
  const before=structuredClone([...bodies]);
  const h=await fixture(t,{catalogues:true,configuration:renderer==='google'?{enabled:'true',apiKey:'AIza'+'D'.repeat(35)}:{enabled:'false',apiKey:''},expectedLocationRequests:gps?1:0,
    initial:{disabled:true,showAllAvailableBoundaries:true,...initial}});
  const originalFetch=global.fetch;
  global.fetch=(url,options)=> {
    if(typeof url==='string'&&url.startsWith('/api/revier/boundaries?')) {
      const response=originalFetch(url,options), region=new URL(url,'https://example.invalid').searchParams.get('region');
      return Promise.resolve(response).then(()=>Response.json(bodies.get(region)));
    }
    return originalFetch(url,options);
  };
  await h.render({disabled:false});
  if(renderer==='google')await h.finish();else await h.click('Nur Grenzen anzeigen');
  for(let i=0;i<4;i++)await h.act();
  t.after(()=>assert.deepEqual([...bodies],before,'Reading, zooming and selecting never alter the synthetic catalogue objects'));
  h.catalogueBodies=bodies;return h;
}
const tiers = {
  overview:{official:[.6,.65,0],protected:[.8,.75,0]},
  regional:{official:[1.25,.85,.01],protected:[1.5,.9,.04]},
  detail:{official:[2,1,.025],protected:[2.25,1,.08]},
};
function checkTier(h,tier) {
  assert.equal(workspace(h).dataset.mapBoundaryDetail,tier);
  for(const role of ['official','protected']) {
    const [width,opacity,fill]=tiers[tier][role];
    assert.equal(workspace(h).style.getPropertyValue('--'+role+'-boundary-width'),width+'px');
    assert.equal(Number(workspace(h).style.getPropertyValue('--'+role+'-boundary-opacity')),opacity);
    assert.equal(Number(workspace(h).style.getPropertyValue('--'+role+'-boundary-fill-opacity')),fill);
    if(h.sdk.maps.length) {
      const feature=googleShapes(h).find(item=>item.data.properties.role===role);assert.ok(feature);
      const style=h.sdk.layers.at(-1).style(feature);assert.equal(style.strokeWeight,width);assert.equal(style.strokeOpacity,opacity);assert.equal(style.fillOpacity,fill);
    }
  }
  assert.equal(workspace(h).style.getPropertyValue('--boundary-line-shadow'),tier==='overview'?'none':'drop-shadow(0 1px 1px #000)');
}
async function googleView(h,zoom,center={lng:8.005,lat:47.005}) {
  const map=h.sdk.maps.at(-1);
  await h.act(()=>{map.center={...center};map.zoom=zoom;map.listeners.find(item=>item.name==='zoom_changed'&&!item.removed).handler();map.listeners.find(item=>item.name==='idle'&&!item.removed).handler();});
  await h.act();
}

test('Google and Canvas zoom tiers agree while keeping all fourteen source catalogues, holes and disjoint parts',async t=>{
  const h=await ready(t), original=structuredClone(h.props.territory), calls=h.requests.length;
  assert.equal(googleShapes(h).length,135);assert.equal(googleShapes(h).filter(item=>item.data.properties.role==='reference').length,17);
  const shapes=googleShapes(h).map(item=>structuredClone(item.data)), addCalls=h.sdk.layers.at(-1).addCalls;
  assert.equal(shapes.filter(item=>item.geometry.type==='MultiPolygon').length,134);
  assert.equal(new Set([...h.catalogueBodies.values()].map(body=>body.source.id)).size,14);
  assert.deepEqual([...h.catalogueBodies.values()].map(body=>[body.source.id,body.entries.filter(entry=>entry.status==='ready').length]),registry.REVIER_BOUNDARY_SOURCES.map(source=>[source.id,source.region==='BE'?16:source.region==='HE'?87:source.region==='SN'?20:source.region==='LU'?2:1]));
  for(const tier of ['overview','regional','detail']) {
    await googleView(h,{overview:8,regional:11,detail:13}[tier]);checkTier(h,tier);
    assert.deepEqual(googleShapes(h).map(item=>item.data),shapes);
    assert.equal(h.sdk.layers.at(-1).addCalls,addCalls,'A style-only zoom keeps the exact current feature ledger');
  }
  assert.deepEqual(h.props.territory,original);assert.equal(h.requests.length,calls);assert.equal(h.sdk.geocodes.length,0);
});

test('SVG overview, regional and detail styles keep all403 synthetic rings without clipping or source-ID deduplication',async t=>{
  const h=await ready(t,{renderer:'svg'}), original=structuredClone(h.props.territory), calls=h.requests.length;
  const verify=()=>{const paths=svgShapes(h);assert.equal(paths.length,135);assert.equal(paths.filter(node=>node.classList.contains('referenceBoundary')).length,17);assert.equal(paths.find(node=>node.classList.contains('referenceBoundary')).querySelector('title').textContent,'Chemnitz Zentrum');assert.equal(paths.reduce((sum,node)=>sum+(node.getAttribute('d').match(/M/g)||[]).length,0),403);assert.ok(paths.every(node=>node.getAttribute('fill-rule')==='evenodd'));const names=new Set(load('lib/revier-hessen-catalogue.js').HESSEN_GG_CATALOGUE.map(entry=>entry.name));assert.equal(paths.filter(node=>names.has(node.querySelector('title')?.textContent)).length,87);};
  for(let i=0;workspace(h).dataset.mapBoundaryDetail!=='overview'&&i<16;i++)await h.click('Karte verkleinern');
  checkTier(h,'overview');verify();
  for(const tier of ['regional','detail']) {for(let i=0;workspace(h).dataset.mapBoundaryDetail!==tier&&i<16;i++)await h.click('Karte vergrössern');checkTier(h,tier);verify();}
  assert.equal(h.sdk.maps.length,0);assert.equal(h.images().length,0);assert.equal(h.requests.length,calls);assert.deepEqual(h.props.territory,original);
});

test('LU, TG, AG, V, Trier and SG mandatory credits remain outside the closed legend; all fourteen full source descriptions remain available once',async t=>{
  const h=await ready(t), original=structuredClone(h.props.territory), calls=h.requests.length, line=required(h);
  assert.ok(line);assert.equal(line.closest('details'),null);assert.match(line.textContent,/© \d{4}, rawi Kanton Luzern/);assert.match(line.textContent,/Kanton Thurgau · Jagdreviere/);
  assert.match(line.textContent,/Daten des Kantons Aargau/);assert.match(line.textContent,/© Land Vorarlberg · Jagdreviere/);assert.match(line.textContent,/Stadt Trier \(\d{4}\).*dl-de\/by2-0/);assert.match(line.textContent,/Kanton St.Gallen · ANJF \/ AREG/);assert.equal(line.querySelectorAll('span').length,9);assert.equal(line.querySelector('a[href="https://www.govdata.de/dl-de/by-2-0"]').textContent,'dl-de/by-2-0');
  assert.match(line.textContent,/Quelle: Kreis Groß-Gerau · Jagdbezirke, dl-de\/by-2-0/);assert.match(line.textContent,/Quelle: Stadt Chemnitz · Jagdgenossenschaften \/ Jagdbezirksflächen, dl-de\/by-2-0/);assert.equal(line.querySelectorAll('a[href="https://www.govdata.de/dl-de/by-2-0"]').length,3);
  assert.equal(line.querySelector('a[href="https://creativecommons.org/licenses/by/4.0/"]').textContent,'CC BY 4.0');
  assert.equal(line.querySelectorAll('a[href="https://creativecommons.org/licenses/by/4.0/"]').length,3);
  const compact=footer(h).querySelector('[aria-label="Grenzstand auf der Karte"]');assert.ok(compact);assert.equal(Boolean(compact.closest('details')),false);assert.equal(compact.getAttribute('role'),'note');assert.match(compact.textContent,/AG · Grenzen 2019–2026 · ab 2027 geändert\./);
  assert.doesNotMatch(outsideDetailsText(footer(h)),/Zürich|Schaffhausen|Solothurn|Kreis Wesel|Metadatenstand|Teilabdeckung Kanton/);
  assert.equal(legend(h).open,false);
  const details=[...legend(h).querySelectorAll('[data-revier-boundary-source]')];assert.equal(details.length,14);assert.equal(legend(h).querySelectorAll('details.sourceDetails').length,0,'One closed legend contains every source without additional nested panels');
  assert.deepEqual(details.map(node=>node.dataset.revierBoundarySource).sort(),registry.REVIER_BOUNDARY_SOURCES.map(source=>source.id).sort());
  for(const source of registry.REVIER_BOUNDARY_SOURCES) {const block=details.find(node=>node.dataset.revierBoundarySource===source.id);for(const href of [source.url,source.licenseUrl,source.termsUrl])assert.ok([...block.querySelectorAll('a')].some(a=>a.getAttribute('href')===href));}
  for(const source of registry.REVIER_BOUNDARY_SOURCES) assert.equal(details.filter(node=>node.querySelector('p').textContent.includes(source.description)).length,1);
  await h.act(()=>legend(h).querySelector('summary').dispatchEvent(new h.window.MouseEvent('click',{bubbles:true,cancelable:true})));
  assert.equal(legend(h).open,true);assert.ok(details.every(node=>node.closest('details')===legend(h)));assert.match(legend(h).textContent,/Keine vollständige DACH-Abdeckung/);
  const period=legend(h).querySelector('[aria-label="Aargauer Pachtperiode"]');assert.ok(period);assert.equal(period.closest('details')===legend(h),true);assert.equal(period.getAttribute('role'),'status');assert.equal(period.textContent,'Aargau: Grenzen 2019–2026 · ab 2027 geänderte Grenzen');
  await h.click('Kartenlegende schliessen');assert.equal(legend(h).open,false);
  assert.equal(h.requests.length,calls);assert.deepEqual(h.props.territory,original);
});

for(const renderer of ['google','svg'])test(`An isolated GPS move removes offscreen originals and their mandatory credits in ${renderer}`,async t=>{
  const h=await ready(t,{renderer,gps:true}), original=structuredClone(h.props.territory), calls=h.requests.length;
  assert.ok(required(h));assert.equal(renderer==='google'?googleShapes(h).length:svgShapes(h).length,135);
  await h.click('Mein Standort anzeigen');assert.equal(h.location.length,1);
  await h.act(()=>h.location[0].success({coords:{longitude:13.405,latitude:52.52,accuracy:12},timestamp:Date.now()}));
  assert.equal(renderer==='google'?googleShapes(h).length:svgShapes(h).length,0);assert.equal(required(h),null);
  assert.doesNotMatch(outsideDetailsText(footer(h)),/rawi|Thurgau|Zürich|Schaffhausen|Solothurn/);
  assert.equal(legend(h).open,false);assert.equal(legend(h).querySelectorAll('[data-revier-boundary-source]').length,14);assert.equal(legend(h).querySelectorAll('details.sourceDetails').length,0);
  assert.deepEqual(h.props.territory,original);assert.equal(h.requests.length,calls);assert.equal(h.sdk.geocodes.length,0);
});

for(const id of [LU,TG])test(`An active ${id===LU?'LU':'TG'} original keeps its mandatory credit when the official layer is hidden`,async t=>{
  const h=await ready(t,{initial:{territory:territory({boundarySource:provenance(id)})}}), original=structuredClone(h.props.territory), calls=h.requests.length;
  await h.click('Kartenwerkzeuge');const checkbox=[...h.container.querySelectorAll('input[type="checkbox"]')].find(node=>node.parentElement.textContent.includes('Amtliche Grenzobjekte'));
  await h.act(()=>propsOf(checkbox).onChange({target:{checked:false}}));
  assert.equal(googleShapes(h).length,0);const line=required(h);assert.ok(line);assert.equal(line.querySelectorAll('span').length,1);assert.equal(line.closest('details'),null);
  assert.match(line.textContent,id===LU?/© \d{4}, rawi Kanton Luzern/:/Kanton Thurgau · Jagdreviere/);
  assert.equal(Boolean(line.querySelector('a[href="https://creativecommons.org/licenses/by/4.0/"]')),id===TG);
  assert.deepEqual(h.props.territory,original);assert.equal(h.requests.length,calls);
});

test('Unsupported originals keep their visible count and complete partial-coverage warning outside the Info page',async t=>{
  const h=await ready(t,{unsupported:true}), original=structuredClone(h.props.territory), warning=footer(h).querySelector('[aria-label="Grenzstand auf der Karte"]');
  assert.ok(warning);assert.equal(Boolean(warning.closest('details')),false);assert.equal(warning.getAttribute('role'),'note');assert.match(warning.textContent,/Ohne Rechtswirkung.*2 Grenzobjekte nicht darstellbar · Teilabdeckung/);
  assert.equal(legend(h).open,false);assert.equal(googleShapes(h).length,135);assert.deepEqual(h.props.territory,original);
  const full=footer(h).querySelector('[aria-label="Grenzabdeckung"]');assert.ok(full);assert.equal(full.closest('details'),null);assert.equal(full.getAttribute('role'),'status');assert.equal(full.textContent,'2 Grenzobjekte nicht darstellbar · Teilabdeckung');assert.equal(footer(h).querySelectorAll('[aria-label="Grenzabdeckung"]').length,1);
  await h.act(()=>legend(h).querySelector('summary').dispatchEvent(new h.window.MouseEvent('click',{bubbles:true,cancelable:true})));
  assert.equal(legend(h).open,true);assert.equal(footer(h).querySelector('[aria-label="Grenzabdeckung"]'),full);assert.equal(full.closest('details')===legend(h),false);assert.equal(full.getAttribute('role'),'status');assert.equal(full.textContent,'2 Grenzobjekte nicht darstellbar · Teilabdeckung');
  await h.click('Kartenlegende schliessen');assert.equal(legend(h).open,false);assert.equal(googleShapes(h).length,135);assert.deepEqual(h.props.territory,original);assert.equal(full.closest('details'),null);assert.equal(full.getAttribute('role'),'status');assert.equal(full.textContent,'2 Grenzobjekte nicht darstellbar · Teilabdeckung');
});

test('An explicitly loaded isolated forecast keeps its MET credit visible outside the closed legend without another forecast request',async t=>{
  const h=await ready(t), original=structuredClone(h.props.territory), jobs=[], fetcher=global.fetch;
  global.fetch=(url,options)=>{
    if(url!=='/api/revier/weather')return fetcher(url,options);
    assert.equal(options.method,'POST');assert.equal(options.credentials,'same-origin');
    assert.equal(options.headers['X-Jagdlatein-Revier-Account'],ACCOUNT);
    const point=JSON.parse(options.body);assert.deepEqual(Object.keys(point).sort(),['lat','lon']);jobs.push({point});
    const now=Date.now(), iso=offset=>new Date(now+offset).toISOString();
    return Promise.resolve(Response.json({point,modelUpdatedAt:iso(-3600000),fetchedAt:iso(0),checkedAt:iso(0),nextFetchAt:iso(3*3600000),deprecated:false,
      entries:[{time:iso(3600000),temperature:4.3,windSpeed:2.7,windDirection:90}]}));
  };
  assert.equal(jobs.length,0);await h.click('Wind & Wetter');assert.equal(jobs.length,0);await h.click('Prognose laden');
  for(let i=0;i<3;i++)await h.act();assert.equal(jobs.length,1);assert.match(h.container.querySelector('[aria-label="Wind und Temperatur"]').textContent,/4\.3/);
  await h.click('Kartenwetter schliessen');assert.equal(legend(h).open,false);
  const credit=required(h).querySelector('a[href="https://api.met.no/"]');assert.ok(credit);assert.equal(credit.textContent,'Wetter: MET Norway');assert.equal(credit.closest('details'),null);
  await h.click('Karte verkleinern');await h.render();assert.equal(jobs.length,1);assert.equal(required(h).querySelectorAll('a[href="https://api.met.no/"]').length,1);assert.deepEqual(h.props.territory,original);
});

test('A changed own TG copy after unchanged TG entries retains canonical change disclosure only while that copy is drawn',async t=>{
  const active=territory(), own=[active,
    {...territory(),id:'own-tg-first',name:'PRIVATE_UNCHANGED_TITLE',boundary:rectangle(8.004,47.004,.0003),boundarySource:provenance(TG)},
    {...territory(),id:'own-tg-second',name:'PRIVATE_CHANGED_TITLE',boundary:rectangle(8.009,47.004,.0003),boundarySource:{...provenance(TG),featureId:'2',changed:true}}];
  const h=await ready(t,{initial:{territory:active,territories:own}}), before=structuredClone(h.props.territories), calls=h.requests.length;
  const note=()=>footer(h).querySelector('[data-revier-boundary-changes]');
  assert.ok(note());assert.equal(note().closest('details'),legend(h));assert.equal(legend(h).open,false);
  assert.match(note().textContent,/Kanton Thurgau · Jagdreviere/);assert.match(note().textContent,/Eigene Skizzen, keine amtlichen Grenzänderungen/);
  assert.doesNotMatch(note().textContent,/PRIVATE_UNCHANGED_TITLE|PRIVATE_CHANGED_TITLE|own-tg-first|own-tg-second/);
  await h.click('Kartenwerkzeuge');let others=[...h.container.querySelectorAll('input[type="checkbox"]')].find(node=>node.parentElement.textContent.includes('Weitere eigene Reviere'));
  await h.act(()=>propsOf(others).onChange({target:{checked:false}}));assert.equal(note(),null);assert.match(required(h).textContent,/Kanton Thurgau · Jagdreviere/);
  others=[...h.container.querySelectorAll('input[type="checkbox"]')].find(node=>node.parentElement.textContent.includes('Weitere eigene Reviere'));
  await h.act(()=>propsOf(others).onChange({target:{checked:true}}));assert.ok(note());await h.click('Kartenwerkzeuge schliessen');
  await googleView(h,17,{lng:8.004,lat:47.004});assert.equal(note(),null,'An offscreen modified copy must not credit an unchanged visible copy as modified');
  assert.match(required(h).textContent,/Kanton Thurgau · Jagdreviere/);
  const tgCredits=[...required(h).querySelectorAll('span')].filter(node=>node.textContent.includes('Kanton Thurgau · Jagdreviere'));
  assert.equal(tgCredits.length,1);assert.equal(tgCredits[0].querySelectorAll('a[href="https://creativecommons.org/licenses/by/4.0/"]').length,1);
  assert.equal(required(h).querySelectorAll('a[href="https://creativecommons.org/licenses/by/4.0/"]').length,3,'The other visible CC BY licences belong to the independent Vorarlberg and St. Gallen sources');
  assert.match(required(h).textContent,/Land Vorarlberg/);assert.match(required(h).textContent,/Kanton St.Gallen/);
  assert.deepEqual(h.props.territories,before);assert.equal(h.requests.length,calls);assert.equal(h.sdk.geocodes.length,0);
});

test('The SG missing-boundary hint keeps the existing management callback without geocoding, moving or inventing a boundary',async t=>{
  let opened=0;const h=await fixture(t,{initial:{territory:territory({name:'Valens',boundary:null}),onBoundary:()=>{opened++;}}});await h.finish();
  const before={...h.sdk.maps[0].center}, calls=h.requests.length, original=structuredClone(h.props.territory);
  const button=[...h.container.querySelectorAll('button')].find(node=>node.textContent==='Reviergrenze fehlt · zuweisen');assert.ok(button);assert.doesNotMatch(button.textContent,/Grenzebene noch offen/);
  await h.act(()=>button.dispatchEvent(new h.window.MouseEvent('click',{bubbles:true})));
  assert.equal(opened,1);assert.equal(h.sdk.geocodes.length,0);assert.equal(h.location.length,0);assert.deepEqual(h.sdk.maps[0].center,before);assert.deepEqual(h.props.territory,original);assert.equal(h.requests.length,calls);assert.equal(h.props.territory.boundary,null);
});

test('BL still identifies its genuinely unavailable boundary layer without adopting another canton source',async t=>{
  let opened=0;const h=await fixture(t,{initial:{territory:territory({region:'BL',boundary:null}),onBoundary:()=>{opened++;}}});await h.finish();
  const before=structuredClone(h.props.territory),camera={...h.sdk.maps[0].center},calls=h.requests.length;
  const button=[...h.container.querySelectorAll('button')].find(node=>node.textContent.includes('Grenzebene noch offen'));assert.ok(button);assert.match(button.textContent,/Basel-Landschaft · Grenzebene noch offen/);
  await h.act(()=>button.dispatchEvent(new h.window.MouseEvent('click',{bubbles:true})));
  assert.equal(opened,1);assert.deepEqual(h.props.territory,before);assert.deepEqual(h.sdk.maps[0].center,camera);assert.equal(h.requests.length,calls);assert.equal(h.location.length,0);assert.equal(h.sdk.geocodes.length,0);
});

for(const renderer of ['google','svg'])for(const fallback of [false,true])for(const edge of ['top','bottom'])
test(`Measured44/64px credits stay stable at the ${edge} edge in ${renderer} with ${fallback?'zero-height workspace fallback':'measured workspace'}`,async t=>{
  const mapMath=load('lib/revier-map-view.js'), view={center:[8,47],zoom:13}, world=mapMath.lonLatToRevierWorld(view.center,view.zoom), observers=[];
  const edgeRing=outside=>{
    const near=edge==='bottom'?303:-306, offset=outside?(edge==='bottom'?10:-10):0;
    return[[-4,near+offset],[4,near+offset],[4,near+offset+3],[-4,near+offset+3],[-4,near+offset]].map(([dx,dy])=>[...mapMath.revierWorldToLonLat([world[0]+dx,world[1]+dy],13)]);
  };
  const active=territory({region:'BL',boundary:null,facilities:[{id:'synthetic-center',name:'Synthetic centre',type:'hochsitz',note:'',position:[8,47]}]});
  const source=renderer==='google'?LU:TG;
  const copy={...territory(),id:'edge-copy',name:'Synthetic edge copy',boundary:{type:'Polygon',coordinates:[edgeRing(false)]},boundarySource:provenance(source)};
  const outside={...territory(),id:'outside-reference',name:'Outside stable reference',boundary:{type:'Polygon',coordinates:[edgeRing(true)]}};
  const h=await fixture(t,{configuration:renderer==='google'?{enabled:'true',apiKey:'AIza'+'D'.repeat(35)}:{enabled:'false',apiKey:''},
    initial:{territory:active,territories:[active,copy,outside]},beforeEffects(window){
      global.ResizeObserver=class{constructor(callback){this.callback=callback;this.elements=new Map();this.live=true;observers.push(this)}observe(element){this.elements.set(element,null)}disconnect(){this.live=false}};
      window.HTMLElement.prototype.getBoundingClientRect=function(){
        const box=(height,top=0)=>({x:0,y:top,left:0,top,width:390,height,right:390,bottom:top+height});
        if(this.matches('[data-revier-map]'))return box(fallback?0:640);
        if(this.classList.contains('canvas')){const applied=Number.parseFloat(this.closest('[data-revier-map]').style.getPropertyValue('--map-attribution-height'))||44;return box(640-applied);}
        if(this.tagName==='FOOTER'){const height=this.querySelector('[aria-label="Pflichtangaben der sichtbaren Kartenebenen"]')?64:44;return box(height,640-height);}
        return{x:0,y:0,left:0,top:0,width:0,height:0,right:0,bottom:0};
      };
    }});
  if(renderer==='google')await h.finish();else await h.click('Nur Grenzen anzeigen');
  // One existing entry fits at zoom15; two explicit steps reach zoom13
  // without a GPS/geocoder action. Capture the normalized camera exactly.
  await h.click('Karte verkleinern');await h.click('Karte verkleinern');
  const cameraBeforeResize=renderer==='google'?{center:{...h.sdk.maps[0].center},zoom:h.sdk.maps[0].zoom}:null;
  if(cameraBeforeResize){assert.ok(Math.abs(cameraBeforeResize.center.lng-8)<1e-10);assert.ok(Math.abs(cameraBeforeResize.center.lat-47)<1e-10);assert.equal(cameraBeforeResize.zoom,13);}
  const original=structuredClone(h.props.territories), samples=[];
  const sample=()=>({credit:Boolean(required(h)),reserved:Number.parseFloat(workspace(h).style.getPropertyValue('--map-attribution-height')),
    measuredFooter:footer(h).getBoundingClientRect().height,frame:h.container.querySelector('.canvas').getBoundingClientRect().height,
    viewport:Number.parseFloat(workspace(h).style.getPropertyValue('--map-canvas-height')),
    drawn:renderer==='google'?[...h.sdk.layers.at(-1).features.values()].filter(item=>item.data.properties.role==='own').length:h.container.querySelectorAll('path.otherBoundary').length});
  samples.push(sample());let notifications=0,settled=false;
  for(let turn=0;turn<12;turn++){
    const pending=[];
    for(const observer of observers.filter(item=>item.live)){
      const entries=[];
      for(const[element,last]of observer.elements){const rect=element.getBoundingClientRect(),signature=rect.width+'/'+rect.height;if(signature!==last){observer.elements.set(element,signature);entries.push({target:element,contentRect:rect});}}
      if(entries.length)pending.push({observer,entries});
    }
    if(!pending.length){settled=true;break;}
    notifications+=pending.length;
    await h.act(()=>{for(const item of pending)item.observer.callback(item.entries,item.observer)});samples.push(sample());
    if(cameraBeforeResize){assert.deepEqual(h.sdk.maps[0].center,cameraBeforeResize.center);assert.equal(h.sdk.maps[0].zoom,cameraBeforeResize.zoom);}
  }
  assert.ok(notifications>0);assert.ok(settled,'Observed frame/footer changes must converge rather than alternate indefinitely');
  assert.ok(samples.every(value=>value.credit&&value.drawn===1),'One edge original remains in both renderer input and credits; an object outside the stable reference never leaks in during mixed measurements');
  assert.deepEqual(samples.at(-1),{credit:true,reserved:64,measuredFooter:64,frame:576,viewport:576,drawn:1});
  assert.match(required(h).textContent,source===LU?/rawi Kanton Luzern/:/Kanton Thurgau · Jagdreviere/);
  if(renderer==='google'){
    const drawn=[...h.sdk.layers.at(-1).features.values()].find(item=>item.data.properties.role==='own');assert.deepEqual(drawn.data.geometry,copy.boundary);
    assert.deepEqual(h.sdk.maps[0].center,cameraBeforeResize.center);assert.equal(h.sdk.maps[0].zoom,cameraBeforeResize.zoom);
  }else{
    const svg=h.container.querySelector('svg.surface'),shape=h.container.querySelector('path.otherBoundary');assert.equal(svg.getAttribute('viewBox'),'0 0 390 576');
    const project=mapMath.createRevierMapProjector(view,{width:390,height:576});
    const expected=copy.boundary.coordinates[0].map((point,index)=>{const value=project(point);return(index?'L':'M')+value[0].toFixed(2)+','+value[1].toFixed(2)}).join(' ')+'Z';
    assert.equal(shape.getAttribute('d'),expected,'Input culling stays conservative while actual projection/clipping uses the measured576px frame');
  }
  assert.deepEqual(h.props.territories,original);assert.equal(h.requests.length,0);assert.equal(h.location.length,0);assert.equal(h.sdk.geocodes.length,0);assert.equal(h.images().length,0);
});
