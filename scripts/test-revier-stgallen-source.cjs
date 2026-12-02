// Local approved snapshot, exact public identities and isolated geometry/error
// doubles only. No provider, account, database, map SDK or WFS is contacted.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {createLoader}=require('./helpers/project-module.cjs');
const SOURCE={id:'ch-sg-jagdreviere-20240819',country:'CH',region:'SG',datasetDate:'2024-08-19'};
const RECEIPT='2026-12-01T12:25:17.219Z',SHA='397338745bd726f87ac3e8c18b76d11cfb4799d9bf1771e0cc0bbf2f796841ba';
const CONTENT_SHA='2a4c3b9b33ea516354c8f04c22e44adb79983980979a9fba744e5c11acbb600a';
const ARCHIVE_SHA='09b79880a3af85fdb0eb282527df8af6f9f45ef49ed17dff757c7d0adaf9600d';
const failure={code:'REVIER_BOUNDARIES_UNAVAILABLE',status:503};
class IsolatedRevierError extends Error{constructor(code,status,message){super(message);this.code=code;this.status=status}}
function prepared(extra={}){const load=createLoader({'./revier-server':{RevierError:IsolatedRevierError},...extra});return{load,server:load('lib/revier-stgallen-server.js'),catalogue:load('lib/revier-stgallen-catalogue.js'),snapshot:load('data/geodata/sg-jagdreviere-20240819.json')};}
const clone=value=>structuredClone(value),hash=value=>crypto.createHash('sha256').update(value).digest('hex');
const fails=fn=>assert.throws(fn,failure);

test('Approved static file, imported content and original archive retain their separate exact checksums',()=>{
 const a=prepared(),bytes=fs.readFileSync(path.join(__dirname,'../data/geodata/sg-jagdreviere-20240819.json'));
 assert.equal(bytes.length,5017133);assert.equal(hash(bytes),SHA);assert.equal(a.server.ST_GALLEN_SNAPSHOT_SHA256,SHA);
 assert.equal(Buffer.byteLength(JSON.stringify(a.snapshot)),5017132);assert.equal(hash(JSON.stringify(a.snapshot)),CONTENT_SHA);assert.equal(a.server.ST_GALLEN_SNAPSHOT_CONTENT_SHA256,CONTENT_SHA);assert.equal(a.snapshot.provenance.archiveSha256,ARCHIVE_SHA);
 assert.deepEqual(a.server.ST_GALLEN_BOUNDARY_LIMITS,{bytes:8388608,wireBytes:3145728,features:500,positions:250000,operations:12000000});assert.ok(Object.isFrozen(a.server.ST_GALLEN_BOUNDARY_LIMITS));
});

test('All188 original number/name/category pairs have fixed roles and preserve repeated names under distinct original IDs',()=>{
 const a=prepared(),c=a.catalogue,rows=c.ST_GALLEN_ORIGINAL_CATALOGUE;assert.equal(rows.length,188);assert.equal(c.ST_GALLEN_ORIGINAL_OBJECT_COUNT,188);assert.equal(c.ST_GALLEN_TERRITORY_COUNT,144);assert.equal(c.ST_GALLEN_OTHER_COUNT,44);assert.equal(c.ST_GALLEN_ORIGINAL_POSITIONS,131201);assert.equal(new Set(rows.map(x=>x.id)).size,188);assert.ok(Object.isFrozen(rows)&&rows.every(Object.isFrozen));
 const categories=rows.reduce((result,item)=>(result[item.category]=(result[item.category]||0)+1,result),{});assert.deepEqual(categories,{'Jagdgebiet':144,'Kant. Wildasyl':3,'Autobahn':9,'Nichtjagdgebiet':19,'Federwildschongebiet':8,'Nat. Wasservogelschutzgebiet':4,'Eidg. Jagdbanngebiet':1});
 for(const row of rows){assert.equal(c.getStGallenBoundaryKind(row.id,row.name),row.category==='Jagdgebiet'?'territory':'special-area');assert.equal(c.getStGallenBoundaryCategory(row.id,row.name),row.category);assert.equal(c.getStGallenBoundaryKind(Number(row.id),row.name),row.kind);assert.equal(c.getStGallenBoundaryKind(row.id,row.name+' '),null);}
 for(const id of ['056','../56','0',null,{},56.5])assert.equal(c.getStGallenBoundaryKind(id,'Valens'),null);
 assert.equal(c.getStGallenBoundaryKind('56','Valens'),'territory');assert.equal(c.getStGallenBoundaryKind('999999','Valens'),null);
 const repeated=rows.filter(x=>x.name==='Nichtjagdgebiet Rietach/Obermäder');assert.equal(repeated.length,2);assert.notEqual(repeated[0].id,repeated[1].id);
});

test('Full parsed archive keeps all coordinates,144 hunting areas and44 separately categorised other objects without mutations',()=>{
 const a=prepared(),before=clone(a.snapshot),value=a.server.parseStGallenBoundaries(a.snapshot,SOURCE);
 assert.deepEqual(value.completeness,{numberMatched:188,numberReturned:188,featureCount:188,complete:true,territories:144,protectedAreas:44,ready:188,unsupported:0});assert.equal(value.fetchedAt,RECEIPT);assert.equal(value.source,SOURCE);assert.equal(value.entries.length,188);
 for(const entry of value.entries){const original=a.snapshot.features.find(f=>f.id===entry.id);assert.deepEqual(entry.boundary,original.geometry);assert.equal(entry.name,original.properties.R_NAME);assert.equal(entry.category,original.properties.R_KAT);assert.equal(entry.kind,entry.category==='Jagdgebiet'?'territory':'special-area');assert.ok(Object.isFrozen(entry));assert.ok(Object.isFrozen(entry.boundary));assert.match(entry.message,new RegExp(entry.category.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')));}
 assert.deepEqual(a.snapshot,before);assert.ok(Object.isFrozen(value)&&Object.isFrozen(value.entries)&&Object.isFrozen(value.completeness));const valens=value.entries.find(x=>x.id==='56');assert.equal(valens.name,'Valens');assert.equal(valens.category,'Jagdgebiet');assert.equal(valens.status,'ready');
});

test('All44 other areas show their precise source category without a blanket Schongebiet or legal prohibition label',()=>{
 const a=prepared(),value=a.server.parseStGallenBoundaries(a.snapshot,SOURCE),other=value.entries.filter(x=>x.kind==='special-area');assert.equal(other.length,44);
 for(const entry of other){assert.ok(entry.message.includes(`Originalkategorie: ${entry.category}.`));assert.match(entry.message,/nicht als Jagdrevier übernehmbar/);assert.match(entry.message,/nicht als pauschales Jagdverbot/);}
 const highway=other.find(x=>x.id==='1103');assert.equal(highway.category,'Autobahn');assert.equal(highway.name,'Umfahrung Bazenheid');assert.doesNotMatch(highway.message,/Schongebiet|Banngebiet/);
 const notHunting=other.find(x=>x.id==='235');assert.equal(notHunting.category,'Nichtjagdgebiet');assert.doesNotMatch(notHunting.message,/Schongebiet|Banngebiet/);
});

test('Static fetch never reads network or current clock and cannot invent a fresh source receipt',async()=>{
 const a=prepared(),originalFetch=global.fetch,originalNow=Date.now;let calls=0;global.fetch=()=>{calls++;throw Error('No network permitted')};Date.now=()=>{throw Error('No fresh timestamp permitted')};
 try{const first=await a.server.fetchStGallenBoundaries({source:SOURCE}),second=await a.server.fetchStGallenBoundaries({source:SOURCE,fetcher:()=>{throw Error('No alternative provider')},now:()=>{throw Error('No alternate clock')}});assert.equal(first.fetchedAt,RECEIPT);assert.equal(second.fetchedAt,RECEIPT);assert.deepEqual(first.completeness,second.completeness);assert.equal(calls,0);}finally{global.fetch=originalFetch;Date.now=originalNow;}
});

test('Unknown source, jurisdiction and source-edition changes cannot load the static archive under another identity',async()=>{
 const a=prepared();for(const source of [null,{}, {...SOURCE,id:'unknown'},{...SOURCE,country:'DE'},{...SOURCE,region:'ZH'},{...SOURCE,datasetDate:'2026-12-02'}]){fails(()=>a.server.parseStGallenBoundaries(a.snapshot,source));await assert.rejects(a.server.fetchStGallenBoundaries({source}),failure);}
});

test('Archive/projection/accuracy/date/receipt provenance fields are exact and cannot be relabelled',()=>{
 const a=prepared();for(const [key,value]of Object.entries({archiveSha256:'0'.repeat(64),sourceCrs:'EPSG:4326',targetCrs:'EPSG:2056',operation:'APPROXIMATE',operationAccuracyMetres:0,datasetDate:'2026-12-02',fetchedAt:'2026-12-02T18:00:00.000Z'})){const raw=clone(a.snapshot);raw.provenance[key]=value;fails(()=>a.server.parseStGallenBoundaries(raw,SOURCE));}
 const extra=clone(a.snapshot);extra.provenance.geometriesReviewedToday=true;fails(()=>a.server.parseStGallenBoundaries(extra,SOURCE));
 const missing=clone(a.snapshot);delete missing.provenance.archiveSha256;fails(()=>a.server.parseStGallenBoundaries(missing,SOURCE));
});

test('Missing objects, duplicate IDs, changed original names/categories and private properties reject before return',()=>{
 const a=prepared(),mutations=[raw=>raw.features.pop(),raw=>raw.features.push(clone(raw.features[0])),raw=>raw.features[1]=clone(raw.features[0]),raw=>raw.features[0].id='999999',raw=>raw.features[0].id=73,raw=>raw.features[0].properties.R_NR='56',raw=>raw.features[0].properties.R_NAME='Other name',raw=>raw.features[0].properties.R_KAT='JagdgebietX',raw=>raw.features[0].properties.privateContact='PRIVATE-NOT-RETURNED',raw=>raw.features[0].extra=true,raw=>raw.next='https://example.invalid/next',raw=>raw.crs='EPSG:4326'];
 for(const mutate of mutations){const raw=clone(a.snapshot);mutate(raw);fails(()=>a.server.parseStGallenBoundaries(raw,SOURCE));}
});

test('Every original ring and position is accounted for; changed coordinates or ordering cannot pass the pinned snapshot hash',()=>{
 const a=prepared(),mutations=[raw=>raw.features[0].geometry.coordinates[0].pop(),raw=>raw.features[0].geometry.coordinates[0][1][0]+=0.000000001,raw=>raw.features[0].geometry.coordinates[0].reverse(),raw=>raw.features.reverse(),raw=>raw.features[0].geometry.coordinates.push(clone(raw.features[0].geometry.coordinates[0]))];
 for(const mutate of mutations){const raw=clone(a.snapshot);mutate(raw);fails(()=>a.server.parseStGallenBoundaries(raw,SOURCE));}
 const huge=clone(a.snapshot);huge.features[0].geometry={type:'LineString',coordinates:Array.from({length:250001},()=>[8,47])};fails(()=>a.server.parseStGallenBoundaries(huge,SOURCE));
});

test('One shared12M geometry budget retains unsupported original identities without repairs or guessed substitute shapes',()=>{
 const reference=prepared(),raw=reference.snapshot,chosen=raw.features[0].geometry,budget={};let operations,calls=0;
 const a=prepared({'./revier-geometry':{createRevierGeometryBudget:n=>{operations=n;return budget},validateRevierGeometry:(geometry,current)=>{assert.equal(current,budget);calls++;if(hash(JSON.stringify(geometry))===hash(JSON.stringify(chosen)))throw Error('Unsupported original topology');return clone(geometry)}}});
 const value=a.server.parseStGallenBoundaries(raw,SOURCE);assert.equal(operations,12000000);assert.equal(calls,188);assert.equal(value.completeness.ready,187);assert.equal(value.completeness.unsupported,1);const entry=value.entries.find(x=>x.id===raw.features[0].id);assert.equal(entry.name,raw.features[0].properties.R_NAME);assert.equal(entry.category,raw.features[0].properties.R_KAT);assert.equal(entry.boundary,null);assert.equal(entry.status,'unsupported');assert.match(entry.message,/keine vereinfachte oder teilweise Übernahme/);assert.deepEqual(raw,reference.snapshot);
});
