// Complete public identities with synthetic geometry/transport only.
// No provider, database, customer account, location or map SDK is contacted.
const test=require('node:test'),assert=require('node:assert/strict');
const {createLoader}=require('./helpers/project-module.cjs');
const NI_IDENTITIES = [
  ["JAGDBEZIRKE_0","Nr. 9 Godensholt - Rothenmethen","Apen","4"],
  ["JAGDBEZIRKE_1","Nr. 8 Godensholterfeld","Apen","4"],
  ["JAGDBEZIRKE_2","Nr. 1 Espern","Apen","4"],
  ["JAGDBEZIRKE_3","Nr. 2 Augustfehn","Apen","4"],
  ["JAGDBEZIRKE_4","Nr. 6 Hengstforderfeld","Apen","4"],
  ["JAGDBEZIRKE_5","Nr. 3 Hengstforde","Apen","4"],
  ["JAGDBEZIRKE_6","Nr. 5 Tange","Apen","4"],
  ["JAGDBEZIRKE_7","Nr. 1 Fintlandsmoor","Edewecht","6"],
  ["JAGDBEZIRKE_8","Nr. 2 Westerscheps","Edewecht","6"],
  ["JAGDBEZIRKE_9","E. Nr. 19 Budden","Edewecht","6"],
  ["JAGDBEZIRKE_10","Nr. 3 Osterscheps","Edewecht","6"],
  ["JAGDBEZIRKE_11","Nr. 4 Holttange","Edewecht","6"],
  ["JAGDBEZIRKE_12","Nr. 5 Gählwischen","Edewecht","6"],
  ["JAGDBEZIRKE_13","Nr. 6 Brannen","Edewecht","6"],
  ["JAGDBEZIRKE_14","Nr. 7 Süddorf","Edewecht","6"],
  ["JAGDBEZIRKE_15","Nr. 13 Nord - Edewecht","Edewecht","6"],
  ["JAGDBEZIRKE_47","Nr. 8 Westerstederfeld","Westerstede","3"],
  ["JAGDBEZIRKE_16","Nr. 12 Jeddeloh","Edewecht","6"],
  ["JAGDBEZIRKE_17","Nr. 8 Husbäke","Edewecht","6"],
  ["JAGDBEZIRKE_18","Nr. 9 Langendamm","Edewecht","6"],
  ["JAGDBEZIRKE_19","Nr. 10 Klein Scharrel","Edewecht","6"],
  ["JAGDBEZIRKE_20","Nr. 11 Kleefeld","Edewecht","6"],
  ["JAGDBEZIRKE_21","E. Staatsforst Wildenloh","Edewecht","6"],
  ["JAGDBEZIRKE_22","Nr. 13 Petersfehn I","Bad Zwischenahn","10"],
  ["JAGDBEZIRKE_23","Nr. 12 Petersfehn II","Bad Zwischenahn","5"],
  ["JAGDBEZIRKE_24","Nr. 9 Kayhauser Moor","Bad Zwischenahn","5"],
  ["JAGDBEZIRKE_25","Nr. 8 Ekern","Bad Zwischenahn","5"],
  ["JAGDBEZIRKE_26","E. Nr. 8 Woltmann","Bad Zwischenahn","5"],
  ["JAGDBEZIRKE_27","E. Dänikhorster Moor","Bad Zwischenahn","5"],
  ["JAGDBEZIRKE_28","E. Nr. 11 Golfplatz am Meer","Bad Zwischenahn","5"],
  ["JAGDBEZIRKE_29","Nr. 4 Langebrügge","Bad Zwischenahn","5"],
  ["JAGDBEZIRKE_30","E. Nr. 4 Döpker","Bad Zwischenahn","5"],
  ["JAGDBEZIRKE_31","Nr. 2 Aschhausen","Bad Zwischenahn","5"],
  ["JAGDBEZIRKE_32","Nr. 10 Aschhauserfeld - Haarenstroth","Bad Zwischenahn","5"],
  ["JAGDBEZIRKE_33","Nr. 11 Westerholtsfelde","Bad Zwischenahn","10"],
  ["JAGDBEZIRKE_34","E. Staatsforst Bloh","Bad Zwischenahn","10"],
  ["JAGDBEZIRKE_35","Nr. 14 Ofen","Bad Zwischenahn","10"],
  ["JAGDBEZIRKE_36","Nr. 3 Helle - Meyerhausen","Bad Zwischenahn","5"],
  ["JAGDBEZIRKE_37","E. Nr. 9 Baasen","Bad Zwischenahn","5"],
  ["JAGDBEZIRKE_38","Nr. 20 Karlshof","Westerstede","3"],
  ["JAGDBEZIRKE_39","Nr. 21 Ocholt - Lindenerfeld","Westerstede","3"],
  ["JAGDBEZIRKE_40","E. Nr. 10 Zu Jeddeloh","Westerstede","3"],
  ["JAGDBEZIRKE_41","Nr. 19 Howiek - Ollenharde","Westerstede","3"],
  ["JAGDBEZIRKE_42","E. Nr. 5 Ohlroggen","Westerstede","3"],
  ["JAGDBEZIRKE_43","Nr. 18 Torsholt","Westerstede","3"],
  ["JAGDBEZIRKE_44","E. Staatsforst Südholt","Westerstede","3"],
  ["JAGDBEZIRKE_45","E. Nr. 11 Kreye","Westerstede","3"],
  ["JAGDBEZIRKE_46","Nr. 17 Seggern - Mansie","Westerstede","3"],
  ["JAGDBEZIRKE_48","Nr. 7 Ihausen","Westerstede","1"],
  ["JAGDBEZIRKE_49","Nr. 6 Hollwegerfeld","Westerstede","1"],
  ["JAGDBEZIRKE_50","Nr. 4 Kielburg","Westerstede","1"],
  ["JAGDBEZIRKE_51","E. Nr. 13 Giesmann","Westerstede","1"],
  ["JAGDBEZIRKE_52","Nr. 3 Hollriede","Westerstede","1"],
  ["JAGDBEZIRKE_53","Nr. 1 Tarbarg","Westerstede","1"],
  ["JAGDBEZIRKE_54","Nr. 2 Halsbek - Eggeloge","Westerstede","1"],
  ["JAGDBEZIRKE_55","Nr. 10 Burgforde","Westerstede","1"],
  ["JAGDBEZIRKE_56","E. Nr. 2 Reents","Westerstede","2"],
  ["JAGDBEZIRKE_57","E. Nr. 3 Hümme","Westerstede","2"],
  ["JAGDBEZIRKE_58","Nr. 9 Halstrup - Westestede","Westerstede","1"],
  ["JAGDBEZIRKE_59","Nr. 11 Linswege","Westerstede","2"],
  ["JAGDBEZIRKE_60","E. Nr. 12 Reiners","Westerstede","2"],
  ["JAGDBEZIRKE_61","Nr. 12 Petersfeld","Westerstede","2"],
  ["JAGDBEZIRKE_62","E. Nr. 8 Deye","Westerstede","2"],
  ["JAGDBEZIRKE_63","Nr. 14 Garnholt","Westerstede","2"],
  ["JAGDBEZIRKE_64","E. Nr. 9 Borgmann","Westerstede","2"],
  ["JAGDBEZIRKE_65","Nr. 13 Garnholterdamm","Westerstede","2"],
  ["JAGDBEZIRKE_66","Nr. 7 Mansholt","Wiefelstede","7"],
  ["JAGDBEZIRKE_67","Nr. 8 Neuenkruge","Wiefelstede","7"],
  ["JAGDBEZIRKE_68","E. Nr. 16 Weinland","Wiefelstede","7"],
  ["JAGDBEZIRKE_69","Nr. 10 Heidkamperfeld","Wiefelstede","7"],
  ["JAGDBEZIRKE_70","E. Nr. 15 Büsing","Wiefelstede","7"],
  ["JAGDBEZIRKE_71","E. Staatsforst Mansholter Büsche","Wiefelstede","7"],
  ["JAGDBEZIRKE_72","Nr. 9 Bokel","Wiefelstede","7"],
  ["JAGDBEZIRKE_73","Nr. 5 Dingsfelde","Wiefelstede","7"],
  ["JAGDBEZIRKE_74","E. Staatsforst Horstbüsche","Wiefelstede","7"],
  ["JAGDBEZIRKE_75","Nr. 3 Wiefelstedermoor","Wiefelstede","7"],
  ["JAGDBEZIRKE_76","Nr. 4 Wemkendorf","Wiefelstede","7"],
  ["JAGDBEZIRKE_77","Nr. 2 Mollberg","Wiefelstede","7"],
  ["JAGDBEZIRKE_78","Nr. 1a Hollen","Wiefelstede","7"],
  ["JAGDBEZIRKE_79","Nr. 8a Spohle","Wiefelstede","7"],
  ["JAGDBEZIRKE_80","Nr. 1 Dringenburg","Wiefelstede","7"],
  ["JAGDBEZIRKE_81","E. Nr. 11 Kaeseberg","Wiefelstede","7"],
  ["JAGDBEZIRKE_82","Nr. 7a Liethermoor","Wiefelstede","7"],
  ["JAGDBEZIRKE_83","Nr. 12 Wahnbek","Rastede","9"],
  ["JAGDBEZIRKE_84","E. Nr. 11 Zur Horst","Rastede","9"],
  ["JAGDBEZIRKE_85","E. Nr. 1 Hullmann","Rastede","9"],
  ["JAGDBEZIRKE_86","E. Nr. 9 Funch","Rastede","9"],
  ["JAGDBEZIRKE_87","Nr. 10/11 Ipwege/Ipweger Moor","Rastede","9"],
  ["JAGDBEZIRKE_88","E. Nr. 5 Folte","Rastede","9"],
  ["JAGDBEZIRKE_89","Nr. 9 Barghorn","Rastede","9"],
  ["JAGDBEZIRKE_90","Nr. 8 Südende","Rastede","9"],
  ["JAGDBEZIRKE_91","E. Nr. 10 Erbgroßherzog","Rastede","9"],
  ["JAGDBEZIRKE_92","Nr. 7 Leuchtenburg - Kleinenfelde","Rastede","9"],
  ["JAGDBEZIRKE_93","E. Nr. 3 von Essen","Rastede","9"],
  ["JAGDBEZIRKE_94","E. Nr. 8 Daun","Rastede","8"],
  ["JAGDBEZIRKE_95","E. Nr. 7 Büsselmann","Rastede","8"],
  ["JAGDBEZIRKE_96","Nr. 6 Hankhausen - Kleibrok","Rastede","8"],
  ["JAGDBEZIRKE_97","Nr. 5 Delfhausen","Rastede","8"],
  ["JAGDBEZIRKE_98","Nr. 4 Lehmden","Rastede","8"],
  ["JAGDBEZIRKE_99","E. Nr. 6 Hümme","Rastede","8"],
  ["JAGDBEZIRKE_100","E. Nr. 4 Gut Hahn","Rastede","8"],
  ["JAGDBEZIRKE_101","E. Nr. 2 Bulling","Rastede","8"],
  ["JAGDBEZIRKE_102","Nr. 2 Bekhausen","Rastede","8"],
  ["JAGDBEZIRKE_103","Nr. 3 Hahnermoor - Rastederberg","Rastede","8"],
  ["JAGDBEZIRKE_104","Nr. 1 Heubült","Rastede","8"],
  ["JAGDBEZIRKE_105","E. Nr. 14 Hollwegermoor (NSG)","Westerstede","1"],
  ["JAGDBEZIRKE_106","Nr. 5 Moorburg","Westerstede","1"],
  ["JAGDBEZIRKE_107","Nr. 7 Dänikhorst","Bad Zwischenahn","5"],
  ["JAGDBEZIRKE_108","Nr. 7 Nordloh","Apen","4"],
  ["JAGDBEZIRKE_109","Nr. 16 Fikensolt - Maxwald","Westerstede","3"],
  ["JAGDBEZIRKE_110","Nr. 15 Hüllstede- -Gießelhorst","Westerstede","2"],
  ["JAGDBEZIRKE_111","E. Staatsforst Wittenheim - Herrenkamp","Westerstede","1"],
  ["JAGDBEZIRKE_112","E. Nr. 11 Meyerhausen","Bad Zwischenahn","5"],
  ["JAGDBEZIRKE_113","E. Nr. 12 Meyer - Hullmann","Rastede","8"],
  ["JAGDBEZIRKE_114","E. Nr. 2 Oltmanns","Apen","4"],
  ["JAGDBEZIRKE_115","Nr. 9a Conneforde","Wiefelstede","7"],
  ["JAGDBEZIRKE_116","E. Nr. 16 Ocholter Moor","Edewecht","3/6"],
  ["JAGDBEZIRKE_117","E. Nr. 1 Schröder Holtgast","Apen","4"],
  ["JAGDBEZIRKE_118","Nr. 4 Vreschen - Bokel","Apen","4"],
  ["JAGDBEZIRKE_119","Nr. 15 Wehnen","Bad Zwischenahn","10"],
  ["JAGDBEZIRKE_120","E. Nr. 12 Struß/Dringenburg","Wiefelstede","7"],
  ["JAGDBEZIRKE_121","Nr. 6 Ohrwege","Bad Zwischenahn","5"],
  ["JAGDBEZIRKE_122","Nr. 5 Rostrup","Bad Zwischenahn","5"],
  ["JAGDBEZIRKE_123","Nr. 1 Zwischenahner Meer","Bad Zwischenahn","5"],
  ["JAGDBEZIRKE_124","E. Nr. 7 Deetjen","Westerstede","2"],
  ["JAGDBEZIRKE_125","E. Nr. 2 Bloh","Bad Zwischenahn","10"],
  ["JAGDBEZIRKE_126","Nr. 6 Gristede","Wiefelstede","7"],
  ["JAGDBEZIRKE_127","E. Nr. 18 Bruns","Wiefelstede","7"]
];
const RP_IDENTITIES = [
  [1,"gemeinschaftlicher Teiljagdbezirk Trier-Pfalzel","JB Trier-Pfalzel"],
  [2,"Teileigenjagdbezirk Pfalzel-Nord","JB Pfalzel-Nord"],
  [3,"gemeinschaftlicher Teiljagdbezirk Trier IV (Biewer)","JB Trier IV (Biewer)"],
  [4,"Teileigenjagdbezirk Pfalzel-Süd","JB Pfalzel-Süd"],
  [5,"gemeinschaftlicher Teiljagdbezirk Zewen","JB Zewen"],
  [8,"gemeinschaftlicher Teiljagdbezirk Trier-Ehrang","JB Trier-Ehrang"],
  [9,"gemeinschaftlicher Teiljagdbezirk Kernscheid","JB Kernscheid"],
  [10,"gemeinschaftlicher Teiljagdbezirk Irsch","JB Irsch"],
  [11,"gemeinschaftlicher Teiljagdbezirk Trier Ia","JB Trier Ia"],
  [12,"Eigenjagdbezirk Domäne Avelsbach","EJB Domäne Avelsbach"],
  [13,"gemeinschaftlicher Teiljagdbezirk Ruwer-Paulin","JB Ruwer-Paulin"],
  [14,"Eigenjagdbezirk Karthäuser Hof","EJB Karthäuser Hof"],
  [15,"Staatswald","JB Staatswald"],
  [18,"Eigenjagdbezirk Staatsforst Altenhof","EJB Staatsforst Altenhof"],
  [19,"Eigenjagdbezirk VH Sievenicher Hof","EJB VH Sievenicher Hof"],
  [24,"Eigenjagdbezirk VH Kockelsberg","EJB VH Kockelsberg"],
  [25,"gemeinschaftlicher Teiljagdbezirk Kürenz","JB Kürenz"],
  [26,"gemeinschaftlicher Teiljagdbezirk Ruwer-Eitelsbach","EJB Grüneberg"],
  [27,"Eigenjagdbezirk Grünhaus","EJB Grünhaus"],
  [28,"gemeinschaftlicher Teiljagdbezirk Tarforst-Filsch","JB Tarforst-Filsch"],
  [29,"Eigenjagdbezirk Grüneberg","EJB Grünhaus"],
  [31,"gemeinschaftlicher Teiljagdbezirk Trier III-C","JB Trier III-C"],
  [37,"gemeinschaftlicher Teiljagdbezirk Trier III-A","JB Trier III-A"],
  [38,"gemeinschaftlicher Teiljagdbezirk Trier III-B","JB Trier III-B"],
  [41,"Eigenjagdbezirk Kobenbach","EJB Kobenbach"],
  [50,"Bund","JB Bund"],
  [53,"gemeinschaftlicher Teiljagdbezirk Trier Ib","JB Trier Ib"],
  [54,"Eigenjagdbezirk Mattheiser Wald","EJB Mattheiser Wald"]
];
const RP_ENVELOPE = {
  "serviceTitle": "Ordnungsrecht Trier",
  "collectionId": "4350",
  "collectionName": "ms:jagdbezirke",
  "collectionTitle": "Jagdbezirke Trier",
  "title": "Jagdbezirke Trier",
  "id": "ms:jagdbezirke",
  "description": "Jagdbezirke der Stadt Trier untergliedert in Jagdbezirk (Abkürzung JB) und Eigenjagdbezirk (Abkürzung EJB). (Polygon)",
  "extent": {
    "spatial": {
      "minx": "6.541518",
      "miny": "49.691966",
      "maxx": "6.755924",
      "maxy": "49.861523"
    },
    "temporal": []
  },
  "type": "FeatureCollection",
  "links": [
    {
      "rel": "self",
      "type": "application/geo+json",
      "title": "this document",
      "href": "https://www.geoportal.rlp.de/spatial-objects/630/collections/ms:jagdbezirke/items?f=json&limit=100&offset=0"
    },
    {
      "rel": "next",
      "type": "application/geo+json",
      "title": "next page",
      "href": "https://www.geoportal.rlp.de/spatial-objects/630/collections/ms:jagdbezirke/items?f=json&limit=100&offset=100"
    },
    {
      "rel": "last",
      "type": "application/geo+json",
      "title": "last page",
      "href": "https://www.geoportal.rlp.de/spatial-objects/630/collections/ms:jagdbezirke/items?f=json&limit=100&offset=0"
    }
  ],
  "numberMatched": 28,
  "numberReturned": 28,
  "timeStamp": "2026-12-02T16:47:15.3600Z",
  "genTime": 0.45880794525146484
};
const STAMP='2026-12-02T18:00:00.000Z',ACCOUNT='11111111-1111-4111-8111-111111111111',OTHER='22222222-2222-4222-8222-222222222222';
const profile=key=>({country:'DE',region:key==='ni'?'NI':'RP'}),count=key=>key==='ni'?128:28,firstId=key=>key==='ni'?'0':'1';
const ring=(x=8,y=50,size=.01,z=400)=>[[x,y,z],[x+size,y,z+1],[x+size,y+size,z+2],[x,y+size,z+3],[x,y,z]];
const polygon=()=>({type:'Polygon',coordinates:[ring(),ring(8.002,50.002,.002,410)]});
const multipart=()=>({type:'MultiPolygon',coordinates:[polygon().coordinates,[ring(8.02,50,.004,420)]]});
function collection(key){return key==='ni'?{type:'FeatureCollection',features:NI_IDENTITIES.map(([id,name,town,hegering])=>({type:'Feature',id,geometry:multipart(),properties:{Gemeinde:town,Jagdbezirk:name,Hegering:hegering,Hektar:1,Flaeche_qm:10000}}))}:{...structuredClone(RP_ENVELOPE),features:RP_IDENTITIES.map(([id,name,short])=>({type:'Feature',properties:{ID1:id,Jagdbezirk:name,Kurzname:short},bbox:[8,50,8.024,50.01],geometry:multipart(),$schema:null,$context:null}))};}
function ready(key){const load=createLoader();return{load,source:load('lib/revier-boundary-sources.js').getRevierBoundarySource('DE',profile(key).region),server:load('lib/revier-boundaries-server.js'),adapter:load('lib/revier-german-boundaries-server.js'),map:load('lib/revier-map-boundaries.js'),core:load('lib/revier-core.js'),team:load('lib/revier-team-core.js'),provenance:load('lib/revier-provenance.js')};}
function prepared(key){const a=ready(key),raw=collection(key),before=structuredClone(raw),parsed=a.server.parseOfficialBoundaries(raw,STAMP,a.source,{count:count(key)}),body=a.map.createRevierMapBoundaryResponse(parsed,profile(key));assert.ok(body);const client=a.map.normalizeRevierMapBoundaries({...body,accountKey:ACCOUNT},{...profile(key),accountKey:ACCOUNT});assert.ok(client);assert.deepEqual(raw,before);return{...a,raw,parsed,body,client};}
const response=(body,mime='application/geo+json')=>new Response(typeof body==='string'?body:JSON.stringify(body),{headers:{'content-type':mime}});
const hits=key=>`<wfs:FeatureCollection xmlns:wfs="http://www.opengis.net/wfs/2.0" numberMatched="${count(key)}" numberReturned="0"/>`;
function transport(a,key,raw=collection(key)){const featureUrl=key==='ni'?a.adapter.AMMERLAND_BOUNDARY_URL:a.adapter.TRIER_BOUNDARY_URL,hitsUrl=key==='ni'?a.adapter.AMMERLAND_BOUNDARY_HITS_URL:a.adapter.TRIER_BOUNDARY_HITS_URL,calls=[];return{calls,fetcher:async(url,request)=>{calls.push({url,request});assert.ok([featureUrl,hitsUrl].includes(url));return url===hitsUrl?response(hits(key),'application/xml'):response(raw,key==='ni'?'application/geo+json':'application/vnd.geo+json');}};}
const tick=()=>new Promise(resolve=>setImmediate(resolve));

test('Two new registry profiles state local coverage, original licence and metadata date without metre or rights promises',()=>{
  const ni=ready('ni'),rp=ready('rp');for(const a of [ni,rp]){assert.ok(a.source.partial);assert.equal(a.source.country,'DE');assert.equal(a.source.dateLabel,'Metadatenstand');assert.match(a.source.description,/Keine vollständige Landesabdeckung/);assert.match(a.source.description,/keine Bestätigung heutiger Rechtsgrenzen/);assert.ok(Object.isFrozen(a.source));assert.equal(a.provenance.getRevierBoundaryDateLabel(a.source.id),'Metadatenstand');}
  assert.equal(ni.source.id,'de-ni-ammerland-jagdbezirke-20250619');assert.equal(ni.source.area,'Landkreis Ammerland');assert.equal(ni.source.datasetDate,'2025-06-19');assert.match(ni.source.license,/Zero/);assert.match(ni.source.description,/1:50 000/);assert.match(ni.provenance.getRevierBoundaryDateNotice(ni.source.id),/keine grundstücks- oder metergenaue/);
  assert.equal(rp.source.id,'de-rp-trier-jagdbezirke-20240716');assert.equal(rp.source.area,'Stadt Trier');assert.equal(rp.source.datasetDate,'2024-07-16');assert.match(rp.source.license,/Namensnennung/);assert.equal(rp.source.licenseUrl,'https://www.govdata.de/dl-de/by-2-0');
});

test('Shared parser, map DTO and authenticated client retain every full-catalogue coordinate including holes and altitude',()=>{
  for(const key of ['ni','rp']){const a=prepared(key);assert.equal(a.client.entries.length,count(key));assert.equal(a.client.completeness.territories,count(key));assert.equal(a.client.completeness.ready,count(key));for(const entry of a.client.entries){assert.deepEqual(entry.boundary,multipart());assert.equal(entry.boundarySource.featureId,entry.id);assert.equal(entry.boundarySource.sourceId,a.source.id);assert.equal(entry.boundarySource.datasetDate,a.source.datasetDate);assert.equal(entry.boundarySource.fetchedAt,STAMP);assert.equal(entry.boundarySource.changed,false);}assert.ok(a.client.entries.some(x=>x.id===firstId(key)));}
});

test('Concurrent list/map/detail requests share one source fetch and cache without following any provider link',async()=>{
  for(const key of ['ni','rp']){const a=ready(key),io=transport(a,key),options={fetcher:io.fetcher,now:()=>Date.parse(STAMP)};
    const [map,list,detail]=await Promise.all([a.server.getOfficialBoundaryResponse({...profile(key),mode:'map'},options),a.server.getOfficialBoundaryResponse({...profile(key),id:null},options),a.server.getOfficialBoundaryResponse({...profile(key),id:firstId(key)},options)]);
    assert.equal(io.calls.length,2);assert.equal(map.entries.length,count(key));assert.equal(list.entries.length,count(key));assert.ok(list.entries.every(x=>!Object.hasOwn(x,'boundary')));assert.equal(map.completeness.complete,true);assert.equal(detail.boundarySource.featureId,firstId(key));assert.deepEqual(detail.entry.boundary,map.entries.find(x=>x.id===firstId(key)).boundary);
    await a.server.fetchOfficialBoundaries({...profile(key),now:()=>Date.parse(STAMP),fetcher(){throw Error('Must use the successful source cache')}});assert.equal(io.calls.length,2);
    for(const call of io.calls){assert.equal(call.request.redirect,'error');assert.equal(call.request.headers['Accept-Encoding'],'identity');assert.equal(call.request.headers.Cookie,undefined);assert.equal(call.request.headers.Authorization,undefined);}
    const http=a.server.officialBoundaryHttpResponse({...map,accountKey:ACCOUNT});assert.equal(http.status,200);assert.match(http.headers.get('cache-control'),/no-store/);assert.deepEqual(await http.json(),{...map,accountKey:ACCOUNT});
  }
});

test('NI original ID zero is selectable, and NSG original name remains a district with a precise separate caution',async()=>{
  const a=ready('ni'),io=transport(a,'ni'),options={fetcher:io.fetcher,now:()=>Date.parse(STAMP)};
  const zero=await a.server.getOfficialBoundaryResponse({...profile('ni'),id:'0'},options);assert.equal(zero.entry.id,'0');assert.equal(zero.boundarySource.featureId,'0');assert.deepEqual(zero.entry.boundary,multipart());
  const nsg=await a.server.getOfficialBoundaryResponse({...profile('ni'),id:'105'},options);assert.equal(nsg.entry.kind,'territory');assert.match(nsg.entry.name,/\(NSG\)$/);assert.match(nsg.entry.message,/Schutzregelungen.*gesondert/);assert.match(nsg.entry.message,/keine Aussage.*pauschales Jagdverbot/);assert.equal(io.calls.length,2);
});

test('Unsupported source shapes remain named in complete maps and are never adopted through shared detail',async()=>{
  for(const key of ['ni','rp']){const a=ready(key),raw=collection(key),id=firstId(key);raw.features[0].geometry={type:'Point',coordinates:[8,50]};const before=structuredClone(raw),io=transport(a,key,raw),options={fetcher:io.fetcher,now:()=>Date.parse(STAMP)};
    const map=await a.server.getOfficialBoundaryResponse({...profile(key),mode:'map'},options),entry=map.entries.find(x=>x.id===id);assert.equal(entry.status,'unsupported');assert.equal(entry.boundary,null);assert.equal(entry.boundarySource,null);assert.ok(entry.name);assert.equal(map.completeness.unsupported,1);assert.equal(map.entries.length,count(key));
    await assert.rejects(a.server.getOfficialBoundaryResponse({...profile(key),id},options),{code:'REVIER_BOUNDARY_UNSUPPORTED',status:422});assert.deepEqual(raw,before);assert.equal(io.calls.length,2);
  }
});

test('Client normalizer rejects account, jurisdiction, role, provenance and count forgeries',()=>{
  for(const key of ['ni','rp']){const a=prepared(key),base={...a.body,accountKey:ACCOUNT};for(const change of [x=>x.accountKey=OTHER,x=>x.source.country='AT',x=>x.source.region='NW',x=>x.source.datasetDate='2026-12-02',x=>x.entries[0].boundarySource.changed=true,x=>x.entries[0].boundarySource.featureId='999999',x=>x.entries[0].boundarySource.fetchedAt='2026-12-01T18:00:00.000Z',x=>x.entries[0].kind='special-area',x=>x.completeness.protectedAreas=1,x=>x.completeness.featureCount--,x=>x.entries[0].contact='PRIVATE']){const bad=structuredClone(base);change(bad);assert.equal(a.map.normalizeRevierMapBoundaries(bad,{...profile(key),accountKey:ACCOUNT}),null);}}
});

test('Personal/team settings and KML preserve original coordinates, date role, source/licence and changed provenance',()=>{
  for(const key of ['ni','rp']){const a=prepared(key),entry=a.client.entries.find(x=>x.id===firstId(key));for(const changed of [false,true]){
    const own={id:'synthetic-de',name:'Eigene Revierskizze',...profile(key),boundary:entry.boundary,boundarySource:{...entry.boundarySource,changed},facilities:[],observations:[]},input={version:1,territories:[own],activeId:own.id,channels:{email:false,push:false}},before=structuredClone(input);
    for(const stored of [a.core.normalizeRevierSettings(input),a.team.sharedRevierSettings(input)]){assert.ok(stored);assert.deepEqual(stored.territories[0].boundary,own.boundary);assert.deepEqual(stored.territories[0].boundarySource,own.boundarySource);}
    const kml=a.core.exportRevierKml(own),back=a.core.importRevierKml(kml);assert.deepEqual(back.boundary,own.boundary);assert.deepEqual(back.boundarySource,own.boundarySource);assert.deepEqual(input,before);assert.match(kml,/Metadatenstand/);assert.match(kml,changed?/Bearbeitete Grenzskizze/:/Übernommene Grenzskizze/);assert.doesNotMatch(kml,/rechtlich geprüft am|metergenau bestätigt/);
    if(key==='rp'){assert.match(kml,/Stadt Trier/);assert.match(kml,/dl-de\/by2-0/);assert.match(kml,/govdata.de\/dl-de\/by-2-0/);assert.match(kml,/www.trier.de/);}else{assert.match(kml,/Landkreis Ammerland/);assert.match(kml,/govdata.de\/dl-de\/zero-2-0/);assert.match(kml,/1:50 000/);}
  }}
});

test('Trier mandatory visible credit includes year and licence once; NI zero licence has no invented mandatory credit',()=>{
  const ni=prepared('ni'),rp=prepared('rp'),record=rp.client.entries[0].boundarySource,get=rp.load('lib/revier-map-credits.js').getRevierMapRequiredCredits;
  const credits=get([record,{...record,featureId:'12'},{...record,featureId:'25',changed:true}],new Date(STAMP));assert.equal(credits.length,1);assert.equal(credits[0].text,'(c) Stadt Trier (2026) / dl-de/by2-0, www.trier.de');assert.equal(credits[0].url,rp.source.url);assert.equal(credits[0].licenseUrl,'https://www.govdata.de/dl-de/by-2-0');assert.doesNotMatch(JSON.stringify(credits),/featureId|fetchedAt|11111111/);
  assert.equal(rp.provenance.getRevierBoundaryAttribution(record,new Date('2027-01-01T00:00:00Z')),'(c) Stadt Trier (2027) / dl-de/by2-0, www.trier.de');assert.deepEqual(get([ni.client.entries[0].boundarySource],new Date(STAMP)),[]);
  assert.deepEqual(get([{...record,datasetDate:'2026-12-02'},{...record,url:'https://example.invalid/private'}]),[]);
});

test('Google drawing projection keeps complete XY geometry and never sends original district labels or provenance to the SDK',()=>{
  for(const key of ['ni','rp']){const a=prepared(key),entry=a.client.entries[0],before=structuredClone(entry),g=a.load('lib/revier-google-maps.js'),result=g.createRevierGoogleFeatures([{role:'official',key:a.source.id+':'+entry.id,geometry:entry.boundary}],[]);assert.equal(result.geojson.features.length,1);assert.deepEqual(result.geojson.features[0].properties,{role:'official'});assert.deepEqual(result.geojson.features[0].geometry,{type:'MultiPolygon',coordinates:entry.boundary.coordinates.map(p=>p.map(r=>r.map(point=>point.slice(0,2))))});assert.deepEqual(entry,before);assert.doesNotMatch(JSON.stringify(result.geojson),/Jagdbezirk|Gemeinde|boundarySource|featureId|11111111/);}
});

test('A failed wrapper deadline never poisons the cache or lets an obsolete result replace a newer complete source',async()=>{
  for(const key of ['ni','rp']){const a=ready(key),originalSet=global.setTimeout,originalClear=global.clearTimeout,waiters=[];let deadline;
    global.setTimeout=(fn,ms,...args)=>ms===18000?(deadline=fn,{deadline:true}):originalSet(fn,ms,...args);global.clearTimeout=id=>id?.deadline?undefined:originalClear(id);
    try{const job=a.server.fetchOfficialBoundaries({...profile(key),fetcher:(url,request)=>new Promise(resolve=>waiters.push({url,request,resolve})),now:()=>Date.parse(STAMP)}),rejected=assert.rejects(job,{code:'REVIER_BOUNDARIES_UNAVAILABLE'});await tick();assert.equal(waiters.length,2);deadline();await rejected;assert.ok(waiters.every(x=>x.request.signal.aborted));}
    finally{global.setTimeout=originalSet;global.clearTimeout=originalClear;}
    const io=transport(a,key),fresh=await a.server.fetchOfficialBoundaries({...profile(key),fetcher:io.fetcher,now:()=>Date.parse(STAMP)});for(const old of waiters)old.resolve(old.url===(key==='ni'?a.adapter.AMMERLAND_BOUNDARY_HITS_URL:a.adapter.TRIER_BOUNDARY_HITS_URL)?response(hits(key),'application/xml'):response(collection(key),key==='ni'?'application/geo+json':'application/vnd.geo+json'));await tick();assert.equal(await a.server.fetchOfficialBoundaries({...profile(key),now:()=>Date.parse(STAMP),fetcher(){throw Error('Use fresh cached source')}}),fresh);assert.equal(io.calls.length,2);
  }
});
