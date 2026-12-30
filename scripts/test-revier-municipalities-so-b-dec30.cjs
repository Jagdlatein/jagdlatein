// Original catalogue labels, existing AT archive. SO shapes below are isolated
// test squares. The tests never request a location or use a live provider.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { createLoader } = require('./helpers/project-module.cjs');
const load = createLoader();
const { SOLOTHURN, municipalityDetails } = load('lib/revier-municipality-register.js');
const { SO_ORIGINAL_CATALOGUE } = load('lib/revier-solothurn-catalogue.js');
const { BURGENLAND, regionalIndex, regionalSource } = load('lib/revier-regional-sources.js');
const { getRevierBoundarySource } = load('lib/revier-boundary-sources.js');
const { territorySearchRows, matchRevierTerritories, municipalityMapChoices, burgenlandDistrictChoices } = load('lib/revier-territory-search.js');
const soSource = getRevierBoundarySource('CH','SO'), atSource = regionalSource(BURGENLAND);
const soEntries = SO_ORIGINAL_CATALOGUE.map(({number,name,kind}) => ({id:String(number),name,kind,status:'ready'}));
const pages = regionalIndex(BURGENLAND).pages.map((_,i) => require('../data/geodata/regional-v1/' + BURGENLAND + '/' + i + '.json'));
const atEntries = pages.flat().map(({id,name,kind,geometry}) => ({id,name,kind,status:geometry ? 'ready' : 'unsupported'}));
const so = territorySearchRows({source:soSource,entries:soEntries},[]);
const at = territorySearchRows({source:atSource,entries:atEntries},[]);
const ids = rows => rows.map(row => Number(row.entry.id)).sort((a,b) => a-b);
const search = (rows,query) => ids(matchRevierTerritories(rows,query));
const hash = data => createHash('sha256').update(JSON.stringify(data)).digest('hex');
const filtered = (rows,field) => ids(rows.filter(field));
const town = (rows,name) => filtered(rows,row => row.municipalities.includes(name));
const available = rows => rows.filter(row => row.entry.status==='ready');

const { fixture, propsOf } = require('./helpers/kaernten-normal-map-fixture-dec12.cjs');

test('Solothurn keeps every original WFS label on its matching territory, excludes six special areas and guards role changes', () => {
  assert.equal(soSource.id,SOLOTHURN);
  assert.equal(soSource.datasetDate,'2023-03-01');
  assert.equal(soSource.dateLabel,'Metadatenstand');
  assert.equal(so.length,66);
  assert.equal(soEntries.length,72);
  assert.equal(so.flatMap(row=>row.municipalities).length,345);
  assert.equal(hash(Object.fromEntries(so.map(row=>[row.entry.id,row.municipalities.join(', ')]))),
    '54a80f9f4ba283dbe89d36b12e0c585115e9e654c624049cfbb9878fb4bc8c3b');
  for (const entry of soEntries) {
    assert.equal(municipalityDetails(BURGENLAND,entry),null);
    assert.equal(municipalityDetails(SOLOTHURN,{...entry,name:entry.name + '.'}),null);
    assert.equal(municipalityDetails(SOLOTHURN,{...entry,kind:'special-area'}),null);
    if (entry.kind !== 'territory') {
      assert.equal(municipalityDetails(SOLOTHURN,{...entry,kind:'territory'}),null);
      assert.deepEqual(search(so,entry.id),[]);
    } else {
      assert.deepEqual(search(so,'Nr. '+entry.id),[+entry.id]);
      assert.ok(search(so,entry.name).includes(+entry.id));
    }
  }
});

test('SO names with and without the cantonal suffix match only their own records, including shared territories', () => {
  const choices = municipalityMapChoices(so,'');
  assert.equal(choices.length,107);
  assert.equal(choices.filter(x=>x.town.endsWith(' (SO)')).length,10);
  for (const option of choices) {
    const expected = town(so,option.town);
    assert.deepEqual(option.entries.map(e=>+e.id).sort((a,b)=>a-b),expected);
    for (const q of [option.town, option.town.replace(/ \(SO\)$/, ''), 'Gemeinde ' + option.town]) {
      assert.deepEqual(search(so,q),expected,q);
    }
  }
  assert.deepEqual(search(so,'Oberdorf'),[6,7,8,9,26,27]);
  assert.deepEqual(search(so,'Oberdorf (SO) Nr. 7'),[7]);
  assert.deepEqual(search(so,'Günsberg'),[9,28]);
  assert.deepEqual(search(so,'Guensberg'),[9,28]);
  assert.deepEqual(search(so,'Bettlach Grenchen Selzach'),[1,3,4]);
  assert.deepEqual(search(so,'Bettlach Olten'),[]);
  assert.deepEqual(search(so,'Olten 1'),[]);
  assert.deepEqual(search(so,'Olten'),[43,44,45,48,49]);
  assert.deepEqual(search(so,'Gemeinde 2'),[]);
  assert.deepEqual(search(so,'Gemeinde Nr. 2'),[]);
  assert.deepEqual(search(so,'Nr. 11 1'),[]);
  assert.deepEqual(search(so,'Nr. -11'),[]);
});

test('All 483 Burgenland territory attributes agree with the checked original and exclude Apetlon reference ID 187', () => {
  assert.equal(atSource.datasetDate,'2026-12-22');
  assert.equal(atSource.dateLabel,'Archivstand');
  assert.equal(atSource.license,'CC BY 4.0');
  assert.equal(at.length,483);
  assert.equal(available(at).length,424);
  assert.equal(hash(atEntries.map(({id,name,kind})=>[id,name,kind])),
    '43239d99a8b88d98d7d6ab96a56f898d8ce3a27f82e3c994a7e6baf9ef43a3f0');
  const values = {};
  for (const row of at) {
    const {entry,municipalities,municipalCode,countyCode,county}=row;
    assert.equal(municipalities.length,1);
    values[entry.id]=[municipalCode,municipalities[0],countyCode,county];
    assert.equal(municipalityDetails(SOLOTHURN,entry),null);
    assert.equal(municipalityDetails(BURGENLAND,{...entry,kind:'reference-area'}),null);
    assert.equal(municipalityDetails(BURGENLAND,{...entry,name:entry.name.replace(/Eigenjagd|Genossenschaftsjagd/, t=>t==='Eigenjagd'?'Genossenschaftsjagd':'Eigenjagd')}),null);
    assert.deepEqual(search(at,entry.name),[+entry.id]);
    assert.deepEqual(search(at,'Quell-ID '+entry.id),[+entry.id]);
  }
  assert.equal(hash(values),'fecf09ea81cfc1bb4fc0da5c507248ae505aebcbf73a7d4f2d897dceaeb092e6');
  assert.equal(municipalityDetails(BURGENLAND,{...atEntries[186],kind:'territory'}),null);
  assert.deepEqual(search(at,'Apetlon'),[259,270,395,439]);
  assert.deepEqual(search(at,'Quell-ID 187'),[]);
});

test('AT distinguishes all towns, districts, source IDs, municipality numbers and missing outlines', () => {
  const counties = new Map(at.map(row=>[row.countyCode,row.county]));
  const places = new Map(at.map(row=>[row.municipalCode,row.municipalities[0]]));
  assert.equal(counties.size,9);
  assert.equal(places.size,170);
  const options = burgenlandDistrictChoices(at,'');
  assert.equal(options.length,9);
  for (const [code,name] of counties) {
    const rows = at.filter(row=>row.countyCode===code);
    assert.deepEqual(search(at,code),[+code]);
    for (const query of ['Bezirk '+name,'Bezirk '+code,'Bezirk '+name+' · '+code]) assert.deepEqual(search(at,query),ids(rows),query);
    assert.deepEqual(options.find(o=>o.town==='Bezirk '+name).entries, available(rows).map(row=>row.entry));
  }
  assert.equal(municipalityMapChoices(at,'').length,159);
  for (const [code,name] of places) {
    const expected = town(at,name);
    for (const q of [name,'Gemeinde '+name,'Gemeinde '+code,'Gemeinde Nr. '+code,code]) assert.deepEqual(search(at,q),expected,q);
  }
  assert.deepEqual(search(at,'Bezirk Eisenstadt Umgebung'),search(at,'Bezirk 103'));
  assert.deepEqual(search(at,'Bezirk Eisenstadt · 103'),[]);
  assert.deepEqual(search(at,'Bezirk Oberwart – 109'),search(at,'Bezirk 109'));
  for (const value of ['-109','−109','Bezirk -109','Gemeinde -10917','Quell-ID -109']) assert.deepEqual(search(at,value),[]);
  assert.deepEqual(search(at,'St. Andrae am Zicksee'),[18,283]);
  assert.deepEqual(search(at,'Rechnitz'),[73,75,108,226,334]);
  assert.deepEqual(search(at,'Güssing'),[46,162,163,193,249,457]);
  assert.deepEqual(search(at,'Oberwart'),[64,111,404]);
  for (const invalid of ['Gemeinde 109','Gemeinde 10','Gemeinde-Nr. 109','Gemeinde Nummer 109','Quell-ID 109 1','Oberwart 109','Bezirk 187','Bezirk 10917']) assert.deepEqual(search(at,invalid),[],invalid);
  assert.deepEqual(search(at,'Breitenbrunn'),[1,104]);
  assert.deepEqual(municipalityMapChoices(at,'Breiten'),[]);
});

test('Private labels cannot expand either municipal register or change the map bounds for explicit places', () => {
  for (const [source,entries,rows,query] of [[atSource,atEntries,at,'Oberwart'],[soSource,soEntries,so,'Olten']]) {
    const copies = [{country:source.country,region:source.region,name:query,boundarySource:{sourceId:source.id,featureId:'1'}}];
    const withAlias=territorySearchRows({source,entries},copies);
    assert.deepEqual(search(withAlias,query),search(rows,query));
    assert.deepEqual(municipalityMapChoices(withAlias,''),municipalityMapChoices(rows,''));
    copies[0].name='Private Hütte';
    assert.deepEqual(search(territorySearchRows({source,entries},copies),'Private Hütte'),[1]);
  }
});

function testMap() {
  const features=SO_ORIGINAL_CATALOGUE.map(({number:nummer,name:aname},index)=>{
    const x=7.45+index*.004,y=47.1;
    const geometry={type:'Polygon',coordinates:[[[x,y],[x+.003,y],[x+.003,y+.003],[x,y+.003],[x,y]]]};
    if (nummer===8) geometry.coordinates=[];
    return {type:'Feature',id:'ch.so.awjf.jagdreviere.'+(index+1),bbox:[7,46,9,48],properties:{nummer,aname},geometry};
  });
  const raw={type:'FeatureCollection',bbox:[7,46,9,48],features};
  const parsed=load('lib/revier-boundaries-server.js').parseOfficialBoundaries(raw,'2026-12-30T11:00:00.000Z',soSource,{count:72});
  return load('lib/revier-map-boundaries.js').createRevierMapBoundaryResponse(parsed,{country:'CH',region:'SO'});
}

test('SO real picker uses the selected data only, drops stale shortcuts and keeps a missing outline out of the preview', async t => {
  const body=testMap(), chosen=[], reads=[];
  const h=await fixture(t,{componentName:'components/RevierTerritoryChoice.js',configuration:{enabled:'false'},
    initial:{territory:null,territories:[],onChoose(value){chosen.push(value);return true;}}});
  globalThis.fetch=async(raw,options)=>{
    const url=new URL(raw,'https://example.invalid');
    assert.equal(url.origin+url.pathname,'https://example.invalid/api/revier/boundaries');
    assert.deepEqual(Object.fromEntries(url.searchParams),{country:'CH',region:'SO',mode:'map'});
    assert.equal(options.method||'GET','GET');
    reads.push(raw);
    return new Response(JSON.stringify({...body,accountKey:h.props.accountKey}),{headers:{'Content-Type':'application/json','X-Jagdlatein-Boundary-Transport':'json-stream-v1'}});
  };
  const one=selector=>h.container.querySelector(selector);
  const select=one('[aria-label="Region wählen"]');
  await h.act(()=>{select.value=SOLOTHURN;select.dispatchEvent(new h.window.Event('change',{bubbles:true}));});
  const input=one('input[aria-label="Revier suchen"]'),panel=input.closest('details');
  const open=()=>h.act(()=>panel.querySelector('summary').click());
  const type=value=>h.act(()=>propsOf(input).onChange({target:{value}}));
  await open();
  const until=performance.now()+10000;
  while (!panel.querySelector('li') && !one('[role=alert]') && performance.now()<until) await h.act();
  assert.equal(panel.querySelectorAll('li').length,66,one('[role=alert]')?.textContent);
  assert.match(panel.textContent,/Gemeinden laut kantonaler Revierliste/);
  const buttons=()=>[...panel.querySelectorAll('[data-revier-town-strip] button')];
  const old=propsOf(buttons()[0]).onClick;
  await type('Oberdo');
  assert.equal(buttons().length,1);
  await h.act(old);
  assert.ok(panel.open);
  assert.equal(buttons()[0].getAttribute('aria-label'),'Oberdorf (SO) · 5 Umrisse auf Karte zeigen');
  await h.act(()=>buttons()[0].click());
  assert.ok(!panel.open);
  const selected=[...h.container.querySelectorAll('[data-revier-search-hit=true]')].map(n=>n.querySelector('title').textContent).sort();
  assert.deepEqual(selected,soEntries.filter(e=>[6,7,9,26,27].includes(+e.id)).map(e=>e.name).sort());
  await open();
  assert.equal(input.value,'Oberdorf (SO)');
  assert.equal(panel.querySelectorAll('li').length,6);
  assert.equal(panel.querySelectorAll('[data-revier-preview-one]').length,5);
  assert.ok(panel.querySelector('li button[disabled]'));
  await type('Nr. 90');
  assert.equal(panel.querySelectorAll('li').length,0);
  assert.equal(one('[data-revier-search-map]'),null);
  assert.equal(reads.length,1);
  assert.equal(h.location.length+h.requests.length+chosen.length,0);
});
