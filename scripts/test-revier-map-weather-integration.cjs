// Real Canvas, weather hook and weather presentation in ReactDOM/StrictMode.
// Synthetic own-API responses and clocks only. No external forecast, map tile,
// SDK, database, account, geolocation, persisted state or messages.
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {createLoader,local}=require('./helpers/project-module.cjs');
const React=local('react'),{createRoot}=local('react-dom/client'),{JSDOM}=require(process.env.JAGDLATEIN_TEST_DOM||path.join(process.env.TEMP||'','jagdlatein-page-menu-dom/node_modules/jsdom'));
const ACCOUNT='11111111-1111-4111-8111-111111111111',OTHER='22222222-2222-4222-8222-222222222222';
const START=Date.parse('2026-11-29T18:00:00.000Z'),ROUTE='/mein-revier?ansicht=karte&revier=synthetic#karte';
const propsOf=node=>node?.[Object.keys(node).find(key=>key.startsWith('__reactProps$'))];
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return{promise,resolve,reject}};
function territory(){return{id:'synthetic',name:'PRIVATE-REVIER',country:'CH',region:'BE',boundary:{type:'Polygon',coordinates:[[[8.115,47.115],[8.125,47.115],[8.125,47.125],[8.115,47.125],[8.115,47.115]]]},facilities:[{id:'seat',name:'TEST-HOCHSITZ',type:'hochsitz',position:[8.117,47.117],note:'PRIVATE-COMMENT'}],observations:[]};}
function model({direction=true}={}){return{point:{lat:47.12,lon:8.12},modelUpdatedAt:new Date(START-3600000).toISOString(),fetchedAt:new Date(START).toISOString(),checkedAt:new Date(START).toISOString(),nextFetchAt:new Date(START+3*3600000).toISOString(),deprecated:false,entries:[[1,-2,5,0],[3,4,2.5,90],[6,0,1,null]].map(([hour,temperature,windSpeed,windDirection])=>({time:new Date(START+hour*3600000).toISOString(),temperature,windSpeed,...(direction&&windDirection!==null?{windDirection}:{}),...(direction&&hour===1?{windGust:8}:{})}))};}
async function fixture(t,initial={}){
 const dom=new JSDOM('<!doctype html><div id="root"></div>',{url:'https://example.invalid'+ROUTE,pretendToBeVisual:true}),saved=new Map(),jobs=[],timers=[],invalidated=[],navigated=[],created=[],errors=[];let props,before,disposed=false,guard=true,now=START;
 const assign=(key,value)=>{saved.set(key,Object.getOwnPropertyDescriptor(globalThis,key));Object.defineProperty(globalThis,key,{configurable:true,writable:true,value})};
 for(const key of ['window','document','navigator','HTMLElement','SVGElement'])assign(key,dom.window[key]);assign('IS_REACT_ACT_ENVIRONMENT',true);
 for(const name of ['localStorage','sessionStorage'])Object.defineProperty(dom.window,name,{configurable:true,get(){throw Error('No persisted state')}});
 Object.defineProperty(dom.window.navigator,'geolocation',{configurable:true,value:{getCurrentPosition(){throw Error('No location')},watchPosition(){throw Error('No location')}}});
 assign('ResizeObserver',class{observe(){}disconnect(){}});
 assign('setTimeout',(fn,ms)=>{let timer={fn,ms,cleared:false};timers.push(timer);return timer;});assign('clearTimeout',timer=>{if(timer)timer.cleared=true;});
 assign('fetch',(url,options)=>{assert.equal(url,'/api/revier/weather','No boundary, provider or save request is needed in synthetic Bern');const job={url,options,...deferred()};jobs.push(job);return job.promise;});
 const oldNow=Date.now;Date.now=()=>now;
 dom.window.HTMLElement.prototype.getBoundingClientRect=function(){return{left:0,top:0,width:390,height:this.tagName==='FOOTER'?128:640,right:390,bottom:this.tagName==='FOOTER'?128:640}};
 const oldError=console.error;console.error=(...args)=>{errors.push(args.map(String).join(' '));oldError(...args)};
 const helpers=createLoader()('lib/revier-google-maps.js');
 const Canvas=createLoader({'../lib/revier-google-maps':{...helpers,getRevierGoogleMapsConfig:()=>null}})('components/RevierMapCanvas.js').default;
 const area=territory();props={territory:area,territories:[area],accountKey:ACCOUNT,scopeKey:{},routePath:ROUTE,isCurrent:()=>guard,onSessionInvalid:message=>invalidated.push(message),onCreateAt:point=>{created.push(point);return true},onInfo:()=>navigated.push('info'),onBoundary:()=>navigated.push('boundary'),onSelectTerritory:id=>navigated.push(id),...initial};
 const container=dom.window.document.getElementById('root'),root=createRoot(container);
 function Wrapper(){React.useLayoutEffect(()=>{const fn=before;before=null;fn?.()});return React.createElement(Canvas,props)}
 const act=async fn=>React.act(async()=>{await fn?.();await new Promise(done=>setImmediate(done));await new Promise(done=>setImmediate(done))});
 const render=async(next={},early)=>{props={...props,...next};before=early;await act(()=>root.render(React.createElement(React.StrictMode,null,React.createElement(Wrapper))))};
 const button=label=>{const matches=[...container.querySelectorAll('button')].filter(n=>n.getAttribute('aria-label')===label||n.textContent.trim()===label);assert.equal(matches.length,1,label);return matches[0];};
 const click=label=>act(()=>button(label).dispatchEvent(new dom.window.MouseEvent('click',{bubbles:true,cancelable:true})));
 const respond=(job,value=model(),status=200)=>act(()=>job.resolve(new Response(typeof value==='string'?value:JSON.stringify(value),{status,headers:{'Content-Type':'application/json'}})));
 const open=()=>click('Wind & Wetter');
 const load=async(value=model())=>{await open();await click('Prognose laden');await respond(jobs.at(-1),value);};
 const panel=()=>container.querySelector('[aria-label="Wind und Temperatur"]');
 const point=()=>container.querySelector('[data-revier-wind-point]');
 const select=()=>container.querySelector('[aria-label="Prognosestunde auf der Revierkarte"]');
 const change=time=>act(()=>propsOf(select()).onChange({target:{value:time}}));
 const unmount=async()=>{if(!disposed){disposed=true;await act(()=>root.unmount());}};
 t.after(async()=>{try{await unmount();await act(()=>jobs.forEach(job=>job.resolve(Response.json({}))));assert.equal(errors.filter(s=>/not wrapped in act|unmounted component|Cannot update a component/i.test(s)).length,0);}finally{console.error=oldError;Date.now=oldNow;dom.window.close();for(const[k,d]of saved)d?Object.defineProperty(globalThis,k,d):delete globalThis[k]}});
 await render();return{dom,container,jobs,timers,invalidated,navigated,created,act,render,button,click,respond,open,load,panel,point,select,change,unmount,get props(){return props},setNow:value=>{now=value},path:raw=>dom.window.history.replaceState(null,'',raw),setGuard:value=>{guard=value}};
}

test('actual Canvas stays offline until explicit forecast consent; request has rounded point and account generation only',async t=>{
 const h=await fixture(t),before=JSON.stringify(h.props.territory);assert.equal(h.jobs.length,0);assert.equal(h.container.querySelectorAll('image,iframe,script[src]').length,0);await h.open();assert.ok(h.panel());assert.equal(h.jobs.length,0);assert.match(h.panel().textContent,/47\.12, 8\.12.*Reviername, Konto und genaue Grenze werden nicht mitgesendet/s);await h.click('Prognose laden');assert.equal(h.jobs.length,1);const job=h.jobs[0];assert.equal(job.options.method,'POST');assert.equal(job.options.credentials,'same-origin');assert.equal(job.options.headers['X-Jagdlatein-Revier-Account'],ACCOUNT);assert.deepEqual(JSON.parse(job.options.body),{lat:47.12,lon:8.12});assert.doesNotMatch(job.url,/PRIVATE|synthetic|47\.12|111111/);await h.respond(job);assert.match(h.panel().textContent,/-2\s*°C/);assert.equal(JSON.stringify(h.props.territory),before);assert.equal(h.created.length+h.navigated.length,0);assert.equal(h.dom.window.location.pathname+h.dom.window.location.search+h.dom.window.location.hash,ROUTE);
});

const focusPoint = h => h.click('Prognosepunkt auf der Karte zeigen');
function neutralPoint(h) {
  const marker = h.point();
  assert.ok(marker);
  assert.equal(marker.querySelector('path'), null);
  assert.equal(marker.querySelectorAll('circle').length, 2);
  return marker;
}

// Capture the actual callback before jsdom's timer wrapper. A queued callback
// must remain harmless even when invoked after clearTimeout or a replacement.
function capturePointTimers(h) {
  const w = h.dom.window, schedule = w.setTimeout, cancel = w.clearTimeout, tasks = [];
  w.setTimeout = (fn, ms, ...args) => {
    if (ms !== 6000) return schedule.call(w, fn, ms, ...args);
    const task = { run: () => fn(...args), cleared: false };
    tasks.push(task);
    return task;
  };
  w.clearTimeout = handle => {
    if (tasks.includes(handle)) handle.cleared = true;
    else cancel.call(w, handle);
  };
  return tasks;
}

test('Only explicit focus shows a point for six seconds, leaving temperature, wind, view and facility intact', async t => {
  const h = await fixture(t), timers = capturePointTimers(h);
  await h.load();
  await h.click('Kartenwetter schliessen');
  assert.equal(h.point(), null);
  assert.equal(timers.length, 0);
  assert.ok(h.button('TEST-HOCHSITZ anzeigen'));
  await h.open();
  await focusPoint(h);
  const marker = neutralPoint(h);
  assert.equal(timers.length, 1);
  assert.equal(timers[0].cleared, false);
  const position = () => {
    const { left, top } = h.button('TEST-HOCHSITZ anzeigen').style;
    assert.match(left, /%$/);
    assert.match(top, /%$/);
    return [left, top];
  };
  const before = position();
  h.setNow(START + 5999);
  await h.render();
  assert.equal(h.point(), marker);
  assert.equal(timers.length, 1, 'A normal render cannot extend the six seconds');
  h.setNow(START + 6000);
  await h.act(timers[0].run);
  assert.equal(h.point(), null);
  assert.deepEqual(position(), before);
  assert.match(h.button('Wind & Wetter').querySelector('small').textContent, /-2\s*°C/);
  assert.ok(h.container.querySelector('[data-revier-wind-sector]'));
  assert.equal(h.jobs.length, 1);
  assert.equal(h.created.length + h.navigated.length, 0);
});

test('Reopening weather retires a point and its queued timeout cannot dismiss a new focus of the same forecast', async t => {
  const h = await fixture(t), timers = capturePointTimers(h);
  await h.load();
  await focusPoint(h);
  neutralPoint(h);
  h.setNow(START + 2000);
  await h.open();
  assert.equal(h.point(), null);
  assert.equal(timers[0].cleared, true);
  await focusPoint(h);
  const current = neutralPoint(h);
  assert.equal(timers.length, 2);
  h.setNow(START + 6000);
  await h.act(timers[0].run);
  assert.equal(h.point(), current);
  assert.equal(timers[1].cleared, false);
  h.setNow(START + 8000);
  await h.act(timers[1].run);
  assert.equal(h.point(), null);
  assert.equal(h.jobs.length, 1);
});

test('Panning the SVG map withdraws the temporary forecast point without disturbing the facility', async t => {
  const h = await fixture(t), timers = capturePointTimers(h);
  await h.load();
  await focusPoint(h);
  neutralPoint(h);
  const before = h.button('TEST-HOCHSITZ anzeigen').style.left;
  const canvas = h.container.querySelector('.canvas');
  await h.act(() => propsOf(canvas).onKeyDown({ key: 'ArrowRight', target: canvas, currentTarget: canvas, preventDefault() {} }));
  assert.notEqual(h.button('TEST-HOCHSITZ anzeigen').style.left, before, 'Panning moves the facility on screen');
  assert.equal(h.point(), null);
  assert.equal(timers[0].cleared, true);
  assert.ok(h.button('TEST-HOCHSITZ anzeigen'));
  await h.act(timers[0].run);
  assert.equal(h.point(), null);
  assert.equal(h.jobs.length, 1);
  assert.equal(h.created.length + h.navigated.length, 0);
});

test('Unmount clears the six-second preview and a late callback has no effects', async t => {
  const h = await fixture(t), timers = capturePointTimers(h);
  await h.load();
  await focusPoint(h);
  neutralPoint(h);
  await h.unmount();
  assert.equal(timers[0].cleared, true);
  await h.act(timers[0].run);
  assert.equal(h.point(), null);
  assert.equal(h.jobs.length, 1);
  assert.equal(h.created.length + h.navigated.length, 0);
});

test('Actual SVG shows a neutral point on request for either genuine forecast hour and keeps the FROM rose', async t => {
  const h = await fixture(t);
  await h.load();
  assert.equal(h.point(), null);
  assert.equal(h.panel().querySelector('[data-revier-wind-origin]').getAttribute('cy'), '19');
  assert.match(h.panel().textContent, /Böen: 28\.8 km\/h/);
  const times = model().entries.map(e => e.time);
  assert.deepEqual([...h.select().options].map(x => x.value), times);
  await focusPoint(h);
  assert.match(neutralPoint(h).getAttribute('aria-label'), /18 km\/h aus N/);
  await h.open();
  await h.change(times[1]);
  assert.equal(h.select().value, times[1]);
  assert.equal(h.point(), null);
  assert.match(h.panel().textContent, /Wind aus O/);
  assert.match(h.panel().textContent, /9\s*km\/h/);
  await focusPoint(h);
  assert.match(neutralPoint(h).getAttribute('aria-label'), /9 km\/h aus O/);
  assert.equal(h.jobs.length, 1);
  assert.equal(h.created.length + h.navigated.length, 0);
});

test('fit leaves the model point unobstructed; reopening restores the selected real hour without requests or navigation',async t=>{
 const h=await fixture(t);await h.load();const selectedTime=model().entries[1].time;await h.change(selectedTime);const canvas=h.container.querySelector('.canvas');await h.act(()=>propsOf(canvas).onKeyDown({key:'ArrowRight',target:canvas,currentTarget:canvas,preventDefault(){}}));await h.click('Prognosepunkt auf der Karte zeigen');assert.equal(h.panel(),null);assert.equal(h.container.querySelector('[data-revier-map-weather]'),null,'The focus action removes the covering strip as well as the panel');assert.match(h.point().getAttribute('transform'),/^translate\(195(?:\.0*)? 320(?:\.0*)?\)$/);assert.equal(Boolean(h.point().querySelector('path')),false);assert.equal(h.point().querySelectorAll('circle').length,2);assert.match(h.point().textContent,/4\s*°C/);assert.equal(h.jobs.length,1);await h.open();assert.ok(h.panel());assert.equal(h.select().value,selectedTime);assert.match(h.panel().textContent,/Wind aus O/);assert.match(h.panel().textContent,/9\s*km\/h/);assert.equal(h.jobs.length,1);assert.equal(h.created.length+h.navigated.length,0);assert.equal(h.dom.window.location.pathname+h.dom.window.location.search+h.dom.window.location.hash,ROUTE);
});

test('old cached payload with no direction or gust stays usable and never invents a north arrow',async t=>{
  const h = await fixture(t);
  await h.load(model({direction:false}));
  assert.match(h.panel().textContent, /keine Windrichtung verfügbar/);
  assert.equal(h.point(), null);
  assert.equal(h.panel().querySelectorAll('[data-revier-wind-sector]').length, 0);
  assert.doesNotMatch(h.panel().textContent, /Böen:/);
  assert.match(h.panel().textContent, /-2\s*°C/);
  await h.click('Kartenwetter schliessen');
  assert.equal(h.panel(), null);
  assert.equal(h.point(), null);
  const control = h.button('Wind & Wetter');
  assert.equal(h.container.querySelector('[data-revier-map-weather]'), null);
  assert.match(control.title, /-2 Grad.*18 Kilometer pro Stunde/);
  assert.doesNotMatch(control.title, / aus (?:N|O|S|W)/);
  await h.open();
  await focusPoint(h);
  assert.equal(neutralPoint(h).getAttribute('aria-label').includes('aus N'), false);
  assert.equal(h.jobs.length, 1);
});

test('weather, layers, marker details and placing each own one panel, preserving loaded forecast locally',async t=>{
 const h=await fixture(t);await h.load();await h.click('Kartenebenen');assert.equal(h.panel(),null);assert.ok(h.container.querySelector('aside[aria-label="Kartenebenen"]'));assert.equal(h.container.querySelector('[data-revier-map-weather]'),null);await h.open();assert.equal(h.container.querySelector('aside[aria-label="Kartenebenen"]'),null);assert.ok(h.panel());await h.click('Kartenwetter schliessen');await h.click('TEST-HOCHSITZ anzeigen');assert.ok(h.container.querySelector('[aria-label="Ausgewählte Karteneinträge"]'));assert.equal(h.panel(),null);await h.open();assert.equal(h.container.querySelector('[aria-label="Ausgewählte Karteneinträge"]'),null);await h.click('Neuen Eintrag auf der Karte anlegen');assert.equal(h.panel(),null);assert.match(h.container.querySelector('.placingHint').textContent,/Ort auf der Karte wählen/);await h.open();assert.equal(h.container.querySelector('.placingHint'),null);assert.ok(h.panel());assert.equal(h.jobs.length,1);assert.equal(h.created.length+h.navigated.length,0);
});

test('closed and reopened weather rejects its retained load/select/fit callbacks',async t=>{
 const h=await fixture(t);await h.load();const oldLoad=propsOf(h.button('Prognose laden')).onClick,oldFit=propsOf(h.button('Prognosepunkt auf der Karte zeigen')).onClick,oldSelect=propsOf(h.select()).onChange;await h.click('Kartenwetter schliessen');await h.act(()=>{oldLoad();oldFit();oldSelect({target:{value:model().entries[1].time}})});assert.equal(h.panel(),null);assert.equal(h.jobs.length,1);await h.open();await h.act(()=>{oldLoad();oldFit();oldSelect({target:{value:model().entries[1].time}})});assert.ok(h.panel());assert.equal(h.select().value,model().entries[0].time);assert.equal(h.jobs.length,1);
});

test('raw URL change blocks retained load before rerender, and origin replacement aborts its old response',async t=>{
 const h=await fixture(t);await h.open();const oldLoad=propsOf(h.button('Prognose laden')).onClick;await h.act(()=>{h.path(ROUTE+'-other');oldLoad();assert.equal(h.jobs.length,0);h.path(ROUTE);oldLoad();});assert.equal(h.jobs.length,1);const job=h.jobs[0],changed=ROUTE+'-other';h.path(changed);await h.render({routePath:changed},()=>oldLoad());assert.equal(job.options.signal.aborted,true);await h.respond(job);assert.equal(h.jobs.length,1);assert.equal(Boolean(h.point()),false);assert.equal(h.panel(),null);await h.open();assert.doesNotMatch(h.panel().textContent,/-2\s*°C/);
});

test('new account and same-point new territory block old callbacks even before passive cleanup',async t=>{
 const h=await fixture(t);await h.load();const oldLoad=propsOf(h.button('Prognose laden')).onClick,oldFit=propsOf(h.button('Prognosepunkt auf der Karte zeigen')).onClick;const area={...h.props.territory,id:'replacement'};await h.render({territory:area,territories:[area],accountKey:OTHER},()=>{oldLoad();oldFit()});assert.equal(h.jobs.length,1);assert.equal(h.panel(),null);assert.equal(Boolean(h.point()),false);await h.open();await h.act(()=>{oldLoad();oldFit()});assert.equal(h.jobs.length,1);assert.ok(h.panel());
});

test('logout and actual unmount clear wind data and block retained weather load',async t=>{
 const h=await fixture(t);await h.load();const old=propsOf(h.button('Prognose laden')).onClick;await h.act(()=>h.dom.window.dispatchEvent(new h.dom.window.Event('jagdlatein-logout')));assert.equal(h.container.querySelector('[data-revier-map]'),null);await h.act(()=>old());assert.equal(h.jobs.length,1);await h.unmount();await h.act(()=>old());assert.equal(h.jobs.length,1);
});

test('current HTTP401 invalidates the parent once and removes interactive map weather',async t=>{
 const h=await fixture(t);await h.open();await h.click('Prognose laden');await h.respond(h.jobs[0],{message:'not displayed'},401);assert.equal(h.invalidated.length,1);assert.match(h.container.querySelector('[role="alert"]').textContent,/Anmeldung hat sich geändert/);assert.equal(Boolean(h.point()),false);assert.equal(h.container.querySelector('[data-revier-map]'),null);
});

test('foreground clock changes select the next genuine hour and expiry removes marker/values without a new request',async t=>{
  const h = await fixture(t);
  await h.load();
  h.setNow(START + 2 * 3600000);
  await h.act(() => h.dom.window.dispatchEvent(new h.dom.window.Event('focus')));
  assert.equal(h.select().value, model().entries[1].time);
  assert.equal(h.point(), null);
  await focusPoint(h);
  assert.match(neutralPoint(h).textContent, /4\s*°C/);
  h.setNow(START + 8 * 3600000);
  await h.act(() => h.dom.window.document.dispatchEvent(new h.dom.window.Event('visibilitychange')));
  assert.equal(h.point(), null);
  await h.open();
  assert.match(h.panel().textContent, /abgelaufen/);
  assert.equal(h.select(), null);
  await h.click('Kartenwetter schliessen');
  assert.equal(h.container.querySelector('[data-revier-map-weather]'), null);
  assert.match(h.button('Wind & Wetter').title, /abgelaufen/);
  assert.equal(h.button('Wind & Wetter').getAttribute('data-weather-phase'), 'expired');
  assert.equal(h.jobs.length, 1);
});

test('opening/closing and every retained weather action with no boundary stays offline',async t=>{
 const area={...territory(),boundary:null};const h=await fixture(t,{territory:area,territories:[area]});await h.open();assert.match(h.panel().textContent,/Hinterlege eine Reviergrenze/);assert.equal([...h.panel().querySelectorAll('button')].some(n=>n.textContent==='Prognose laden'),false);await h.click('Kartenwetter schliessen');await h.open();assert.equal(h.jobs.length,0);assert.equal(Boolean(h.point()),false);
});
