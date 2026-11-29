// Pure coordinate math. No tile requests, real locations, accounts or storage.
const test=require('node:test'),assert=require('node:assert/strict');
const {createLoader}=require('./helpers/project-module.cjs');
const map=createLoader()('lib/revier-map-view.js');
const viewport={width:390,height:720};
const close=(actual,expected,tolerance=1e-9)=>assert.ok(Math.abs(actual-expected)<tolerance,`${actual} ≈ ${expected}`);
const square=(x,y,size=0.1)=>[[x,y],[x+size,y],[x+size,y+size],[x,y+size],[x,y]];
const shape=()=>({type:'MultiPolygon',coordinates:[[square(8,47),square(8.02,47.02,.02)],[square(8.3,47.1,.05)]]});

test('Web Mercator origin and known world edges use exactly the standard XYZ axis directions',()=>{
  assert.deepEqual(map.lonLatToRevierWorld([0,0],3),[1024,1024]);
  assert.deepEqual(map.lonLatToRevierWorld([-180,90],3),[0,0]);
  assert.deepEqual(map.lonLatToRevierWorld([180,-90],3),[2048,2048]);
  const south=map.lonLatToRevierWorld([0,-45],3),north=map.lonLatToRevierWorld([0,45],3);
  assert.ok(south[1]>1024);assert.ok(north[1]<1024);
});
test('Coordinate round trips remain precise at every supported zoom and accept ignored valid altitude',()=>{
  for(let z=3;z<=18;z++)for(const point of [[8.5,47.2],[-179,-80],[179,80],[0,0]]){
    const world=map.lonLatToRevierWorld(point,z),result=map.revierWorldToLonLat(world,z);
    close(result[0],point[0]);close(result[1],point[1]);assert.ok(Object.isFrozen(world)&&Object.isFrozen(result));
    assert.deepEqual(map.lonLatToRevierWorld([...point,1200],z),world);
  }
});
test('Invalid values and outside-world pixels are rejected rather than coerced into coordinates',()=>{
  for(const point of [null,[],['8',47],[181,47],[8,91],[8,NaN],[8,47,Infinity]])assert.equal(map.lonLatToRevierWorld(point,12),null);
  for(const z of [2,19,Infinity,NaN,'12'])assert.equal(map.lonLatToRevierWorld([8,47],z),null);
  for(const point of [[-1,0],[0,2049],[NaN,0]])assert.equal(map.revierWorldToLonLat(point,3),null);
  for(const size of [null,[],{width:0,height:3},{width:5,height:Infinity},{width:'3',height:5}])assert.equal(map.normalizeRevierMapViewport(size),null);
  assert.deepEqual(map.normalizeRevierMapViewport({width:2000,height:9999}),{width:1280,height:1280});
});
test('Fit uses all parts and holes without modifying, flattening or reordering geometry',()=>{
  const geometry=shape(),original=structuredClone(geometry),view=map.fitRevierMapView(geometry,viewport);
  assert.ok(view);assert.ok(Object.isFrozen(view)&&Object.isFrozen(view.center));
  for(const polygon of geometry.coordinates)for(const ring of polygon)for(const point of ring){const pixel=map.revierPointToMapViewport(view,viewport,point);assert.ok(pixel[0]>=48-1e-7&&pixel[0]<=342+1e-7);assert.ok(pixel[1]>=48-1e-7&&pixel[1]<=672+1e-7);}
  assert.deepEqual(geometry,original);
  const wider={type:'Polygon',coordinates:[square(8,47,.35)]};
  assert.ok(map.fitRevierMapView(wider,viewport).zoom<=view.zoom);
});
test('Absent or invalid geometry gets an honest DACH overview; unfit valid geometry never drops a part',()=>{
  const view=map.fitRevierMapView(null,viewport);assert.ok(view);
  assert.deepEqual(map.fitRevierMapView({type:'Polygon',coordinates:[]},viewport),view);
  for(const p of [[5.5,45.5],[17.5,55.2]]){const pixel=map.revierPointToMapViewport(view,viewport,p);assert.ok(pixel[0]>=0&&pixel[0]<=390&&pixel[1]>=0&&pixel[1]<=720);}
  const global={type:'Polygon',coordinates:[[[-89,-70],[89,-70],[89,70],[-89,70],[-89,-70]]]};
  assert.equal(map.fitRevierMapView(global,viewport),null);
  assert.equal(map.fitRevierMapView(null,viewport,-1),null);
});
test('Display projection and inverse use one scale and reject outside-map clicks',()=>{
  const view=map.fitRevierMapView(shape(),viewport);
  for(const point of [[8,47],[8.35,47.15],[8.02,47.02]]){const pixel=map.revierPointToMapViewport(view,viewport,point),result=map.revierMapViewportToPoint(view,viewport,pixel);close(result[0],point[0]);close(result[1],point[1]);}
  for(const pixel of [[-1,0],[390,721],[Infinity,0],['1',2]])assert.equal(map.revierMapViewportToPoint(view,viewport,pixel),null);
});
test('Panning moves map content predictably and clamps viewport to the world at extreme drags',()=>{
  const view={center:[8,47],zoom:12},moved=map.panRevierMapView(view,viewport,100,50);
  const before=map.revierPointToMapViewport(view,viewport,[8,47]),after=map.revierPointToMapViewport(moved,viewport,[8,47]);
  close(after[0]-before[0],100);close(after[1]-before[1],50);
  for(const amount of [-1e9,1e9]){const clamped=map.panRevierMapView(view,viewport,amount,amount);assert.ok(clamped);const tiles=map.getVisibleRevierTiles(clamped,viewport);assert.ok(tiles?.length);for(const tile of tiles)assert.ok(tile.x>=0&&tile.y>=0&&tile.x<4096&&tile.y<4096);}
  assert.equal(map.panRevierMapView(view,viewport,NaN,0),null);
});
test('Zoom is bounded and keeps the exact geographic anchor stable without automatic movement',()=>{
  const view={center:[8,47],zoom:12},anchor=[83,177],point=map.revierMapViewportToPoint(view,viewport,anchor);
  const zoomed=map.zoomRevierMapView(view,viewport,1,anchor),pixel=map.revierPointToMapViewport(zoomed,viewport,point);
  close(pixel[0],anchor[0],1e-7);close(pixel[1],anchor[1],1e-7);assert.equal(zoomed.zoom,13);
  assert.equal(map.zoomRevierMapView(view,viewport,1e3).zoom,18);assert.equal(map.zoomRevierMapView(view,viewport,-1e3).zoom,3);
  assert.equal(map.zoomRevierMapView(view,viewport,1,[-1,2]),null);assert.equal(map.zoomRevierMapView(view,viewport,NaN),null);
  assert.equal(map.clampRevierMapView({center:[8,47],zoom:1000},viewport).zoom,18);
});
test('Tile grid requests exactly the current viewport, valid XYZ indices, no off-screen or extra zoom tiles',()=>{
  const dimensions={width:512,height:512},view={center:[0,0],zoom:3},tiles=map.getVisibleRevierTiles(view,dimensions);
  assert.equal(tiles.length,4);assert.deepEqual(tiles.map(t=>[t.x,t.y]),[[3,3],[4,3],[3,4],[4,4]]);
  assert.ok(Object.isFrozen(tiles)&&tiles.every(Object.isFrozen));
  assert.deepEqual(tiles.map(t=>[t.left,t.top]),[[0,0],[256,0],[0,256],[256,256]]);
  for(const tile of tiles){assert.equal(tile.z,3);assert.equal(tile.size,256);assert.equal(tile.key,`${tile.z}/${tile.x}/${tile.y}`);assert.deepEqual(Object.keys(tile).sort(),['key','left','size','top','x','y','z']);}
});
test('Viewport and tile limits bound work without returning a partial map',()=>{
  for(let z=3;z<=18;z++)for(const center of [[0,0],[8.12,47.21],[-179,84],[179,-84]]){
    const tiles=map.getVisibleRevierTiles({center,zoom:z},{width:1280,height:1024});assert.ok(tiles&&tiles.length<=32);
    for(const tile of tiles){assert.ok(tile.left<1280&&tile.left+256>0&&tile.top<1024&&tile.top+256>0);assert.ok(tile.x>=0&&tile.x<2**z&&tile.y>=0&&tile.y<2**z);}
  }
  assert.equal(map.getVisibleRevierTiles({center:[8.12,47.21],zoom:13},{width:1280,height:1280}),null);
  assert.equal(map.getVisibleRevierTiles({center:[8,NaN],zoom:12},viewport),null);
});
test('A real existing point frames at zoom15 without inventing a boundary or modifying its coordinates',()=>{
  const points=[[8.123456,47.123456]],before=structuredClone(points),view=map.fitRevierMapPoints(points,viewport);
  assert.equal(view.zoom,15);close(view.center[0],points[0][0]);close(view.center[1],points[0][1]);assert.deepEqual(points,before);
  assert.ok(Object.isFrozen(view)&&Object.isFrozen(view.center));
  assert.deepEqual(map.fitRevierMapPoints(Array.from({length:150},()=>[...points[0]]),viewport),view);
});
test('Point framing includes every separated entry in one bounded Mercator view',()=>{
  const points=[[8,47],[8.45,47.2],[8.1,47.65]],before=structuredClone(points),view=map.fitRevierMapPoints(points,viewport,48);assert.ok(view);
  for(const point of points){const pixel=map.revierPointToMapViewport(view,viewport,point);assert.ok(pixel[0]>=48-1e-7&&pixel[0]<=342+1e-7&&pixel[1]>=48-1e-7&&pixel[1]<=672+1e-7)}
  assert.deepEqual(points,before);assert.ok(map.getVisibleRevierTiles(view,viewport).length<=32);
});
test('Point framing rejects missing, excessive or invalid records as a whole rather than selecting a substitute',()=>{
  for(const points of [null,[],[{position:[8,47]}],[[8,47],[NaN,47]],[[181,47]],[[8,'47']],Array.from({length:151},()=>[8,47])])assert.equal(map.fitRevierMapPoints(points,viewport),null);
  assert.equal(map.fitRevierMapPoints([[8,47]],viewport,-1),null);
  assert.equal(map.fitRevierMapPoints([[-179,-70],[179,70]],viewport),null);
});

test('A combined extent fits every loaded territory without changing the source envelopes',()=>{
  const bounds=[{west:8,south:47,east:8.1,north:47.1},{west:8.3,south:47.2,east:8.6,north:47.4}],before=structuredClone(bounds);
  const view=map.fitRevierMapBounds(bounds,viewport,48);assert.ok(view);
  for(const box of bounds)for(const point of [[box.west,box.south],[box.east,box.north]]){
    const pixel=map.revierPointToMapViewport(view,viewport,point);assert.ok(pixel[0]>=48-1e-7&&pixel[0]<=342+1e-7&&pixel[1]>=48-1e-7&&pixel[1]<=672+1e-7);
  }
  assert.deepEqual(bounds,before);
});

test('Viewport culling keeps enclosing and touching envelopes, and rejects genuinely distant areas',()=>{
  const view={center:[8,47],zoom:15};
  assert.equal(map.revierMapBoundsVisible({west:7,south:46,east:9,north:48},view,viewport),true);
  assert.equal(map.revierMapBoundsVisible({west:8,south:47,east:8.001,north:47.001},view,viewport),true);
  assert.equal(map.revierMapBoundsVisible({west:13,south:52,east:13.1,north:52.1},view,viewport),false);
  assert.equal(map.revierMapBoundsVisible(null,view,viewport),false);
});

test('Invalid or unframeable combined envelopes do not produce a guessed partial view',()=>{
  for(const bounds of [null,[],[{west:9,south:47,east:8,north:48}],[{west:8,south:NaN,east:9,north:48}],Array.from({length:511},()=>({west:8,south:47,east:9,north:48}))])assert.equal(map.fitRevierMapBounds(bounds,viewport),null);
  assert.equal(map.fitRevierMapBounds([{west:-179,south:-70,east:179,north:70}],viewport),null);
});

test('A catalogue projector exactly matches the single-point transform at zoom and world edges',()=>{
  for(const view of [{center:[8,47],zoom:18},{center:[8,47],zoom:12.375},{center:[0,0],zoom:3},{center:[179,80],zoom:7.75}]){
    const project=map.createRevierMapProjector(view,viewport);assert.ok(project);
    for(const point of [[8,47],[8.05,47.07],[0,0],[-180,-90],[180,90],[179,85]])assert.deepEqual(project(point),map.revierPointToMapViewport(view,viewport,point));
    assert.equal(project([NaN,47]),null);
  }
  assert.equal(map.createRevierMapProjector(null,viewport),null);
});

test('Fractional display zoom has precise inverse coordinates and never rounds a user gesture',()=>{
  for(const zoom of [3.001,7.25,12.5,17.999])for(const point of [[8.123,47.456],[0,0],[-179,80]]){
    const world=map.lonLatToRevierWorld(point,zoom),back=map.revierWorldToLonLat(world,zoom);
    close(back[0],point[0]);close(back[1],point[1]);
    const view=map.clampRevierMapView({center:[8,47],zoom},viewport);assert.equal(view.zoom,zoom);
    const pixel=map.revierPointToMapViewport(view,viewport,[8,47]),roundtrip=map.revierMapViewportToPoint(view,viewport,pixel);
    close(roundtrip[0],8);close(roundtrip[1],47);
  }
});

test('Fractional tile grids request integer native levels and meet the vector projection exactly',()=>{
  for(const zoom of [3.01,7.25,12.5,17.999,18]){
    const view={center:[8.123,47.456],zoom},tiles=map.getVisibleRevierTiles(view,viewport),native=Math.floor(zoom),size=256*2**(zoom-native);
    assert.ok(tiles&&tiles.length<=32);assert.ok(tiles.every(tile=>tile.z===native&&tile.size===size));
    for(const tile of tiles){
      const corner=map.revierWorldToLonLat([tile.x*256,tile.y*256],native),pixel=map.revierPointToMapViewport(view,viewport,corner);
      close(pixel[0],tile.left,1e-7);close(pixel[1],tile.top,1e-7);
      assert.ok(tile.left<viewport.width&&tile.left+size>0&&tile.top<viewport.height&&tile.top+size>0);
    }
    const columns=[...new Set(tiles.map(tile=>tile.left))].sort((a,b)=>a-b),rows=[...new Set(tiles.map(tile=>tile.top))].sort((a,b)=>a-b);
    assert.ok(columns[0]<=0&&columns.at(-1)+size>=viewport.width);assert.ok(rows[0]<=0&&rows.at(-1)+size>=viewport.height);
    for(let i=1;i<columns.length;i++)close(columns[i]-columns[i-1],size,1e-7);
    for(let i=1;i<rows.length;i++)close(rows[i]-rows[i-1],size,1e-7);
  }
});

test('Pinch combines smooth scaling and moving midpoint while preserving the starting world anchor',()=>{
  const view={center:[8,47],zoom:12},start=[140,270],midpoint=[183,312],anchor=map.revierMapViewportToPoint(view,viewport,start),original=structuredClone(view);
  for(const scale of [.5,.8,1,1.15,Math.sqrt(2),2]){
    const next=map.pinchRevierMapView(view,viewport,scale,start,midpoint),pixel=map.revierPointToMapViewport(next,viewport,anchor);
    close(next.zoom,12+Math.log2(scale));close(pixel[0],midpoint[0],1e-7);close(pixel[1],midpoint[1],1e-7);
  }
  assert.deepEqual(view,original);assert.equal(map.pinchRevierMapView(view,viewport,1e100,start,midpoint).zoom,18);
  assert.equal(map.pinchRevierMapView(view,viewport,1e-100,start,midpoint).zoom,3);
  for(const scale of [0,-1,NaN,Infinity,'2'])assert.equal(map.pinchRevierMapView(view,viewport,scale,start,midpoint),null);
  assert.equal(map.pinchRevierMapView(view,viewport,2,[-1,270],midpoint),null);
  assert.equal(map.pinchRevierMapView(view,viewport,2,start,[NaN,20]),null);
});

test('Fractional views remain inside world bounds with bounded complete grids at extreme pan and zoom',()=>{
  for(const zoom of [3.01,8.5,17.999])for(const center of [[-180,90],[180,-90]])for(const amount of [-1e9,1e9]){
    const view=map.panRevierMapView({center,zoom},viewport,amount,amount),tiles=map.getVisibleRevierTiles(view,viewport);
    assert.ok(tiles&&tiles.length<=32);
    for(const tile of tiles)assert.ok(Number.isInteger(tile.z)&&tile.x>=0&&tile.y>=0&&tile.x<2**tile.z&&tile.y<2**tile.z);
  }
});
