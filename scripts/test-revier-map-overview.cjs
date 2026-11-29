// Pure overview and fitting regressions. Existing provider metadata and
// synthetic geometry only; no map, tile, geocoding or private record request.
const test=require('node:test'),assert=require('node:assert/strict');
const {createLoader}=require('./helpers/project-module.cjs');
const loader=createLoader(),map=loader('lib/revier-map-view.js'),backgrounds=loader('lib/revier-map-backgrounds.js');
const free={width:390,height:512},whole={width:390,height:640};
const square=(x,y,s=.01,z)=>[[x,y],[x+s,y],[x+s,y+s],[x,y+s],[x,y]].map(p=>z===undefined?p:[...p,z]);
function fits(view,points,dimensions,padding){assert.ok(view);for(const point of points){const pixel=map.revierPointToMapViewport(view,dimensions,point);assert.ok(pixel&&pixel[0]>=padding-1e-7&&pixel[0]<=dimensions.width-padding+1e-7&&pixel[1]>=padding-1e-7&&pixel[1]<=dimensions.height-padding+1e-7,JSON.stringify({point,pixel,dimensions,padding}));}}
const corners=extent=>[[extent.west,extent.south],[extent.east,extent.south],[extent.east,extent.north],[extent.west,extent.north]];

for(const[country,id]of [['CH','ch-swissimage'],['AT','at-orthofoto']])test(`${country} overview reuses its actual existing provider extent as a camera only`,()=>{
 const source=backgrounds.getRevierMapBackgrounds({country}).find(item=>item.id===id),before=structuredClone(source.extent);assert.ok(source?.extent);
 for(const dimensions of [free,{width:390,height:274},{width:1000,height:620}]){const view=map.fitRevierMapOverview(country,dimensions,48);assert.deepEqual(view,map.fitRevierMapBounds([source.extent],dimensions,48));fits(view,corners(source.extent),dimensions,48);assert.ok(Object.isFrozen(view)&&Object.isFrozen(view.center));assert.deepEqual(Object.keys(view).sort(),['center','zoom']);}
 assert.deepEqual(source.extent,before);assert.deepEqual(map.fitRevierMapOverview(` ${country.toLowerCase()} `,free),map.fitRevierMapOverview(country,free));
});

test('DE and every unknown country keep the existing DACH fallback without inventing a local area',()=>{
 for(const country of ['DE','FR','SG','',null,undefined,{},[],42])assert.deepEqual(map.fitRevierMapOverview(country,free,32),map.fitRevierMapView(null,free,32));
 fits(map.fitRevierMapOverview('DE',free,32),corners(map.REVIER_DACH_VIEW_BOUNDS),free,32);
});

test('new overview does not alter the legacy missing/invalid-geometry DACH semantics',()=>{
 const legacy=map.fitRevierMapView(null,free),invalid=map.fitRevierMapView({type:'Polygon',coordinates:[]},free);
 assert.deepEqual(legacy,invalid);assert.deepEqual(legacy,map.fitRevierMapBounds([map.REVIER_DACH_VIEW_BOUNDS],free));
 assert.notDeepEqual(map.fitRevierMapOverview('CH',free),legacy);assert.notDeepEqual(map.fitRevierMapOverview('AT',free),legacy);
});

test('overview rejects invalid viewport and padding rather than producing a fabricated coordinate',()=>{
 for(const dimensions of [null,[],{}, {width:0,height:512},{width:390,height:NaN},{width:'390',height:512}])assert.equal(map.fitRevierMapOverview('CH',dimensions),null);
 for(const padding of [-1,NaN,Infinity,'48',null])assert.equal(map.fitRevierMapOverview('AT',free,padding),null);
});

test('the reproduced tall polygon fits entirely in the390x512 free frame instead of behind a128px footer',()=>{
 const geometry={type:'Polygon',coordinates:[[[8,47],[8.01,47],[8.01,47.105],[8,47.105],[8,47]]]},before=structuredClone(geometry);
 const oldFullFit=map.fitRevierMapView(geometry,whole,72);assert.ok(geometry.coordinates[0].some(point=>map.revierPointToMapViewport(oldFullFit,whole,point)[1]>free.height),'Fixture reproduces the prior overlay problem');
 const view=map.fitRevierMapView(geometry,free,72);fits(view,geometry.coordinates[0],free,72);assert.deepEqual(geometry,before);assert.ok(view.zoom<oldFullFit.zoom);
});

test('the free-frame fit preserves every disjoint polygon, hole and altitude value',()=>{
 const geometry={type:'MultiPolygon',coordinates:[[square(8,47,.06,450),square(8.01,47.01,.01,460)],[square(8.09,47.04,.02,800)]]},before=structuredClone(geometry),view=map.fitRevierMapView(geometry,free,48);
 const all=geometry.coordinates.flat(2);fits(view,all,free,48);assert.deepEqual(geometry,before);assert.equal(geometry.coordinates.length,2);assert.equal(geometry.coordinates[0].length,2);assert.ok(all.every(point=>point.length===3));
 const project=map.createRevierMapProjector(view,free);for(const point of all)assert.deepEqual(project(point),map.revierPointToMapViewport(view,free,point));
});

test('existing own points retain their exact framing and never become an adopted boundary',()=>{
 const points=[[8.12,47.12],[8.14,47.15],[8.15,47.12,900]],before=structuredClone(points),view=map.fitRevierMapPoints(points,free,48);fits(view,points,free,48);assert.deepEqual(points,before);assert.deepEqual(Object.keys(view).sort(),['center','zoom']);
 const single=map.fitRevierMapPoints([[8.123456,47.123456]],free);assert.equal(single.zoom,15);assert.ok(Math.abs(single.center[0]-8.123456)<1e-9&&Math.abs(single.center[1]-47.123456)<1e-9);assert.equal(map.fitRevierMapPoints([],free),null);
});

test('combined complete envelopes fit the same free frame without replacing the original geometries',()=>{
 const envelopes=[{west:8,south:47,east:8.01,north:47.105},{west:8.3,south:47.2,east:8.4,north:47.3}],before=structuredClone(envelopes),view=map.fitRevierMapBounds(envelopes,free,48);fits(view,envelopes.flatMap(corners),free,48);assert.deepEqual(envelopes,before);
});
