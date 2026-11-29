// Real ReactDOM/StrictMode pointer events in isolated DOMs. No images, SDK,
// provider, real account, location service or persistent storage is contacted.
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {createLoader,local}=require('./helpers/project-module.cjs');
const React=local('react');
const {JSDOM}=require(process.env.JAGDLATEIN_TEST_DOM||path.join(process.env.TEMP||'','jagdlatein-page-menu-dom/node_modules/jsdom'));
const ACCOUNT='11111111-1111-4111-8111-111111111111',OTHER='22222222-2222-4222-8222-222222222222';
const propsOf=node=>node?.[Object.keys(node).find(key=>key.startsWith('__reactProps$'))];
const close=(a,b,tolerance=.035)=>assert.ok(Math.abs(a-b)<tolerance,`${a} ≈ ${b}`);
const geometry={type:'Polygon',coordinates:[[[8,47],[8.01,47],[8.01,47.01],[8,47.01],[8,47]]]};
async function fixture(t,extra={}){
  const dom=new JSDOM('<!doctype html><div id="root"></div>',{url:'https://example.invalid/mein-revier?ansicht=karte',pretendToBeVisual:true});
  const descriptors=new Map(),requests=[],api=[],created=[],observers=[],captures=[],releases=[],errors=[];
  let rect={left:0,top:0,width:390,height:640},disposed=false,probe;
  dom.window.HTMLElement.prototype.getBoundingClientRect=function(){return this.classList.contains('canvas')?{...rect,right:rect.left+rect.width,bottom:rect.top+rect.height}:{left:0,top:0,width:0,height:0}};
  dom.window.SVGElement.prototype.setPointerCapture=function(id){captures.push([this,id]);};
  dom.window.SVGElement.prototype.releasePointerCapture=function(id){releases.push([this,id]);};
  for(const name of ['localStorage','sessionStorage'])Object.defineProperty(dom.window,name,{get(){throw Error('No map storage allowed')}});
  Object.defineProperty(dom.window.navigator,'geolocation',{value:{getCurrentPosition(){throw Error('No location access')},watchPosition(){throw Error('No location access')}}});
  class ResizeDouble{constructor(callback){this.callback=callback;this.disconnected=false;observers.push(this)}observe(){}disconnect(){this.disconnected=true}}
  for(const[name,value]of Object.entries({window:dom.window,document:dom.window.document,navigator:dom.window.navigator,HTMLElement:dom.window.HTMLElement,SVGElement:dom.window.SVGElement,ResizeObserver:ResizeDouble,IS_REACT_ACT_ENVIRONMENT:true,fetch:(url,options)=>{
    if(typeof url==='string'&&url.startsWith('/api/revier/boundaries?')){api.push([url,options]);assert.equal(options.credentials,'same-origin');assert.deepEqual([...new URL(url,'https://example.invalid').searchParams.keys()],['country','region','mode']);return Promise.resolve(Response.json({message:'Synthetic unavailable source'},{status:503}));}
    requests.push(url);throw Error('No external fetch');
  }})){descriptors.set(name,Object.getOwnPropertyDescriptor(globalThis,name));Object.defineProperty(globalThis,name,{configurable:true,writable:true,value});}
  const oldError=console.error;console.error=(...args)=>{errors.push(args.map(String).join(' '));oldError(...args)};
  const Component=createLoader()('components/RevierMapCanvas.js').default;
  let props={territory:{id:'synthetic',name:'Synthetic private forest',country:'CH',region:'ZH',boundary:geometry,facilities:[],observations:[]},accountKey:ACCOUNT,scopeKey:'map',routePath:'/mein-revier?ansicht=karte',isCurrent:()=>true,onCreateAt:point=>{created.push(point);return true},...extra};
  const container=dom.window.document.getElementById('root'),root=local('react-dom/client').createRoot(container);
  function Wrapper(){React.useLayoutEffect(()=>{const callback=probe;probe=null;callback?.()});return React.createElement(Component,props)}
  async function act(callback){await React.act(async()=>{callback?.();await new Promise(done=>setImmediate(done))})}
  async function render(next={},beforeCleanup){props={...props,...next};probe=beforeCleanup;await act(()=>root.render(React.createElement(React.StrictMode,null,React.createElement(Wrapper))))}
  const surface=()=>container.querySelector('svg[role="img"]');
  const shape=()=>container.querySelector('path.boundary')?.getAttribute('d')||'';
  const points=()=>[...shape().matchAll(/[ML](-?[\d.]+),(-?[\d.]+)/g)].map(item=>[Number(item[1]),Number(item[2])]);
  const button=label=>{const found=[...container.querySelectorAll('button')].filter(node=>node.getAttribute('aria-label')===label||node.textContent.trim()===label);assert.equal(found.length,1,label);return found[0]};
  const click=label=>act(()=>button(label).dispatchEvent(new dom.window.MouseEvent('click',{bubbles:true})));
  function dispatch(type,id,x=150,y=250,extra={}){const event=new dom.window.Event(type,{bubbles:true,cancelable:true});Object.assign(event,{pointerId:id,pointerType:'touch',button:0,isPrimary:id===41,clientX:x,clientY:y,...extra});surface()?.dispatchEvent(event);}
  const pointer=(...args)=>act(()=>dispatch(...args));
  const pair=()=>act(()=>{dispatch('pointerdown',41,100,250);dispatch('pointerdown',93,200,250)});
  async function resize(width,height){rect={...rect,width,height};await act(()=>observers.filter(item=>!item.disconnected).forEach(item=>item.callback()))}
  async function unmount(){if(!disposed){await act(()=>root.unmount());disposed=true}}
  t.after(async()=>{try{await unmount();assert.equal(requests.length,0);assert.equal(errors.filter(message=>/not wrapped in act|unmounted component|Cannot update a component/i.test(message)).length,0)}finally{console.error=oldError;dom.window.close();for(const[name,descriptor]of descriptors){if(descriptor)Object.defineProperty(globalThis,name,descriptor);else delete globalThis[name]}}});
  await render();return{container,window:dom.window,created,requests,api,captures,releases,observers,act,render,surface,shape,points,button,click,dispatch,pointer,pair,resize,unmount,get props(){return props}};
}

test('A non-primary second touch produces smooth fractional zoom and integer native image requests only after consent',async t=>{
  const h=await fixture(t),before=h.points(),width=before[1][0]-before[0][0];await h.pair();
  await h.pointer('pointermove',93,225,250);const after=h.points();close((after[1][0]-after[0][0])/width,1.25,.001);
  assert.equal(h.container.querySelectorAll('svg image,iframe,script[src]').length,0);assert.equal(h.created.length,0);
  await h.pointer('pointerup',41,100,250);await h.pointer('pointerup',93,225,250);await h.click('Kartenhintergrund laden');
  const images=[...h.container.querySelectorAll('svg image')];assert.ok(images.length>0&&images.length<=32);
  for(const image of images){const url=new URL(image.getAttribute('href'));assert.match(url.pathname,/\/3857\/\d+\/\d+\/\d+\.jpeg$/);close(Number(image.getAttribute('width')),320,.001);assert.equal(image.getAttribute('height'),image.getAttribute('width'));assert.doesNotMatch(url.href,/private|synthetic|11111111/i)}
});

test('Distance doubling and halving use the frozen starting view without rounding or incremental drift',async t=>{
  const h=await fixture(t),before=h.points(),width=before[1][0]-before[0][0];await h.pair();
  for(const x of [210,220,240,260,280,300])await h.pointer('pointermove',93,x,250);
  close((h.points()[1][0]-h.points()[0][0])/width,2,.001);
  await h.pointer('pointermove',93,150,250);close((h.points()[1][0]-h.points()[0][0])/width,.5,.001);
  assert.equal(h.created.length,0);
});

test('Combined midpoint pan and scaling retain the same geographic start anchor in actual rendered geometry',async t=>{
  const h=await fixture(t),before=h.points();await h.pair();
  await h.act(()=>{h.dispatch('pointermove',41,120,280);h.dispatch('pointermove',93,270,280)});
  const after=h.points();for(let i=0;i<before.length;i++){close(after[i][0],195+(before[i][0]-150)*1.5);close(after[i][1],280+(before[i][1]-250)*1.5)}
  assert.equal(h.created.length,0);
});

test('Many pointer updates before React commits reach exactly the same end geometry as a single final update',async t=>{
  const h=await fixture(t);await h.pair();await h.act(()=>{for(let x=201;x<=260;x++)h.dispatch('pointermove',93,x,280)});const dense=h.shape();
  await h.pointer('pointerup',41);await h.pointer('pointerup',93);await h.click('Ganzes Revier anzeigen');await h.pair();await h.pointer('pointermove',93,260,280);
  assert.equal(h.shape(),dense);
});

test('Both touch-ups after any two-finger session suppress placement even if neither finger moved',async t=>{
  const h=await fixture(t);await h.click('Neuen Eintrag auf der Karte anlegen');await h.pair();await h.pointer('pointerup',41,100,250);await h.pointer('pointerup',93,200,250);assert.equal(h.created.length,0);
  await h.pointer('pointerdown',41,150,250);await h.pointer('pointerup',41,150,250);assert.equal(h.created.length,1,'A fresh intentional single tap still works');
});

test('The remaining touch starts a fresh pan baseline without jumping or creating an entry',async t=>{
  const h=await fixture(t);await h.click('Neuen Eintrag auf der Karte anlegen');await h.pair();await h.pointer('pointermove',93,250,250);await h.pointer('pointerup',41,100,250);const before=h.points();
  await h.pointer('pointermove',93,270,280);const after=h.points();for(let i=0;i<before.length;i++){close(after[i][0]-before[i][0],20);close(after[i][1]-before[i][1],30)}
  await h.pointer('pointerup',93,270,280);assert.equal(h.created.length,0);
});

test('Unknown and extra pointer IDs cannot replace the original pair or accidentally create an entry',async t=>{
  const h=await fixture(t);await h.click('Neuen Eintrag auf der Karte anlegen');await h.pair();const before=h.shape();
  await h.pointer('pointerdown',777,300,400);await h.pointer('pointermove',777,350,500);await h.pointer('pointermove',999,350,500);await h.pointer('pointerup',999);assert.equal(h.shape(),before);
  await h.pointer('pointermove',93,250,250);assert.notEqual(h.shape(),before);await h.pointer('pointerup',41);await h.pointer('pointerup',93);await h.pointer('pointerup',777);assert.equal(h.created.length,0);
  await h.pointer('pointerdown',41,150,250);await h.pointer('pointerup',41,150,250);assert.equal(h.created.length,1);
});

for(const cancellation of ['pointercancel','lostpointercapture'])test(`${cancellation} releases the captured pair and makes subsequent retained movement and ups inert`,async t=>{
  const h=await fixture(t);await h.click('Neuen Eintrag auf der Karte anlegen');await h.pair();const before=h.shape();
  await h.pointer(cancellation,41);await h.pointer('pointermove',93,300,250);await h.pointer('pointerup',41);await h.pointer('pointerup',93);assert.equal(h.shape(),before);assert.equal(h.created.length,0);
  assert.ok(h.releases.some(([,id])=>id===41));assert.ok(h.releases.some(([,id])=>id===93));
});

test('Zero separation and invalid coordinates cannot produce non-finite views or unintended placements',async t=>{
  const h=await fixture(t);await h.click('Neuen Eintrag auf der Karte anlegen');await h.pointer('pointerdown',41,150,250);await h.pointer('pointerdown',93,150,250);const before=h.shape();
  await h.pointer('pointermove',93,NaN,250);await h.pointer('pointermove',93,Infinity,250);assert.equal(h.shape(),before);await h.pointer('pointermove',93,200,250);assert.equal(h.shape(),before,'First valid distance rebases a zero-distance start');
  await h.pointer('pointermove',93,250,250);assert.notEqual(h.shape(),before);assert.doesNotMatch(h.shape(),/NaN|Infinity/);await h.pointer('pointerup',41);await h.pointer('pointerup',93);assert.equal(h.created.length,0);
});

test('Resize and disabled transitions cancel active contacts rather than resuming an obsolete coordinate frame',async t=>{
  const h=await fixture(t);await h.click('Neuen Eintrag auf der Karte anlegen');await h.pair();await h.resize(800,900);const resized=h.shape();await h.pointer('pointermove',93,300,250);await h.pointer('pointerup',41);await h.pointer('pointerup',93);assert.equal(h.shape(),resized);assert.equal(h.created.length,0);
  await h.pair();await h.render({disabled:true});await h.render({disabled:false});const enabled=h.shape();await h.pointer('pointermove',93,300,250);await h.pointer('pointerup',41);await h.pointer('pointerup',93);assert.equal(h.shape(),enabled);assert.equal(h.created.length,0);
});

test('Pending navigation clears a gesture immediately and does not permit a late pointer to create a second form',async t=>{
  let finish;const pending=new Promise(resolve=>{finish=resolve});const h=await fixture(t,{onCreateAt:point=>{h.created.push(point);return pending}});await h.click('Neuen Eintrag auf der Karte anlegen');await h.pair();await h.click('Mittelpunkt wählen');assert.equal(h.created.length,1);
  await h.pointer('pointermove',93,300,250);await h.pointer('pointerup',41);await h.pointer('pointerup',93);assert.equal(h.created.length,1);await h.act(()=>finish(false));assert.match(h.container.textContent,/erneut versuchen/);
});

test('Account and scope replacement reject retained pointer handlers even before their old effect cleanup',async t=>{
  const h=await fixture(t);await h.click('Neuen Eintrag auf der Karte anlegen');await h.pair();const old={...propsOf(h.surface())},oldElement=h.surface();
  const late=()=>{const event={pointerId:93,pointerType:'touch',isPrimary:false,button:0,clientX:300,clientY:250,currentTarget:oldElement};old.onPointerMove(event);old.onPointerUp(event);old.onPointerDown(event)};
  await h.render({accountKey:OTHER,scopeKey:'replacement'},late);const current=h.shape();await h.act(late);assert.equal(h.shape(),current);assert.equal(h.created.length,0);assert.equal(h.container.querySelectorAll('svg image').length,0);
});

test('Raw query/hash replacement fences gestures immediately without waiting for React or effect cleanup',async t=>{
  const h=await fixture(t);await h.click('Neuen Eintrag auf der Karte anlegen');await h.pair();const old={...propsOf(h.surface())},element=h.surface(),before=h.shape();
  h.window.history.pushState(null,'','/mein-revier?ansicht=karte&fremd=1#wechsel');await h.act(()=>{for(const name of ['onPointerMove','onPointerUp','onPointerDown'])old[name]({pointerId:93,pointerType:'touch',button:0,clientX:300,clientY:250,currentTarget:element})});assert.equal(h.shape(),before);assert.equal(h.created.length,0);
  await h.render({routePath:'/mein-revier?ansicht=karte&fremd=1#wechsel',scopeKey:'new-url'});assert.ok(h.shape());assert.equal(h.container.querySelectorAll('svg image').length,0);
});

test('Logout and actual unmount release contacts and reject all retained pointer callbacks',async t=>{
  const h=await fixture(t);await h.click('Neuen Eintrag auf der Karte anlegen');await h.pair();const old={...propsOf(h.surface())},element=h.surface();
  await h.act(()=>h.window.dispatchEvent(new h.window.Event('jagdlatein-logout')));assert.equal(h.container.textContent,'');assert.ok(h.releases.some(([,id])=>id===41));assert.ok(h.releases.some(([,id])=>id===93));await h.unmount();
  await h.act(()=>{for(const name of ['onPointerDown','onPointerMove','onPointerUp','onPointerCancel','onLostPointerCapture'])old[name]({pointerId:93,pointerType:'touch',button:0,clientX:300,clientY:250,currentTarget:element})});assert.equal(h.created.length,0);assert.equal(h.container.textContent,'');
});

test('A live captured pair is released on actual unmount independently of the logout event',async t=>{
  const h=await fixture(t);await h.click('Neuen Eintrag auf der Karte anlegen');await h.pair();const old={...propsOf(h.surface())},element=h.surface();await h.unmount();
  assert.ok(h.releases.some(([node,id])=>node===element&&id===41));assert.ok(h.releases.some(([node,id])=>node===element&&id===93));
  await h.act(()=>{old.onPointerMove({pointerId:93,pointerType:'touch',clientX:300,clientY:250,currentTarget:element});old.onPointerUp({pointerId:93,pointerType:'touch',clientX:300,clientY:250,currentTarget:element})});assert.equal(h.created.length,0);assert.equal(h.container.textContent,'');
});

test('Actual pinch gestures clamp at both zoom limits and a fresh gesture still pans correctly there',async t=>{
  const h=await fixture(t);await h.pair();await h.pointer('pointermove',93,10100,250);assert.equal(h.button('Karte vergrössern').disabled,true);assert.doesNotMatch(h.shape(),/NaN|Infinity/);
  await h.pointer('pointerup',41);await h.pointer('pointerup',93);await h.click('Ganzes Revier anzeigen');
  for(let i=0;i<3;i++){await h.pair();await h.pointer('pointermove',93,102,250);await h.pointer('pointerup',41);await h.pointer('pointerup',93)}
  assert.equal(h.button('Karte verkleinern').disabled,true);const before=h.points();await h.pair();await h.act(()=>{h.dispatch('pointermove',41,120,270);h.dispatch('pointermove',93,220,270)});const after=h.points();
  for(let i=0;i<before.length;i++){close(after[i][0]-before[i][0],20);close(after[i][1]-before[i][1],20)}assert.equal(h.created.length,0);
});

test('All MultiPolygon parts and holes survive a fractional gesture without changing the stored geometry',async t=>{
  const h=await fixture(t),compound={type:'MultiPolygon',coordinates:[[geometry.coordinates[0],[[8.002,47.002],[8.004,47.002],[8.004,47.004],[8.002,47.004],[8.002,47.002]]],[[[8.02,47],[8.03,47],[8.03,47.01],[8.02,47.01],[8.02,47]]]]},original=structuredClone(compound);
  await h.render({territory:{...h.props.territory,boundary:compound}});assert.equal((h.shape().match(/M/g)||[]).length,3);await h.pair();await h.pointer('pointermove',93,225,260);
  assert.equal((h.shape().match(/M/g)||[]).length,3);assert.equal((h.shape().match(/Z/g)||[]).length,3);assert.equal(h.container.querySelector('path.boundary').getAttribute('fill-rule'),'evenodd');assert.deepEqual(compound,original);assert.equal(h.created.length,0);
});

test('A validated existing three-dimensional import keeps altitude, all rings and the same smooth two-dimensional display',async t=>{
  const h=await fixture(t),three={type:'Polygon',coordinates:[geometry.coordinates[0].map(point=>[...point,520]),[[8.002,47.002,520],[8.004,47.002,520],[8.004,47.004,520],[8.002,47.004,520],[8.002,47.002,520]]]},valid=createLoader()('lib/revier-geometry.js').validateRevierGeometry(three),before=structuredClone(valid);
  const google=createLoader()('lib/revier-google-maps.js').createRevierGoogleFeatures([{key:'private-local-3d',role:'active',geometry:valid}],[]);
  assert.deepEqual(google.geojson.features[0].geometry,{type:'Polygon',coordinates:valid.coordinates.map(ring=>ring.map(point=>point.slice(0,2)))});assert.deepEqual(valid,before);assert.doesNotMatch(JSON.stringify(google.geojson),/private-local-3d|520/);
  await h.render({territory:{...h.props.territory,boundary:valid}});const points=h.points(),width=points[1][0]-points[0][0];await h.pair();await h.pointer('pointermove',93,225,250);
  close((h.points()[1][0]-h.points()[0][0])/width,1.25,.001);assert.equal((h.shape().match(/M/g)||[]).length,2);assert.equal((h.shape().match(/Z/g)||[]).length,2);assert.deepEqual(valid,before);assert.ok(valid.coordinates.every(ring=>ring.every(point=>point.length===3&&point[2]===520)));assert.equal(h.created.length,0);
});
