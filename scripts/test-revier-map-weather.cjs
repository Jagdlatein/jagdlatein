// Independent display and real ReactDOM/StrictMode tests. Synthetic model props
// only: no hook mock, provider forecast, map SDK, account, geolocation or storage.
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {createLoader,local}=require('./helpers/project-module.cjs');
const React=local('react'),{JSDOM}=require(process.env.JAGDLATEIN_TEST_DOM||path.join(process.env.TEMP||'','jagdlatein-page-menu-dom/node_modules/jsdom'));
const display=createLoader()('lib/revier-weather-display.js');
const first={time:'2026-11-29T19:00:00.000Z',temperature:-2,windSpeed:5,windDirection:0,windGust:8};
const second={time:'2026-11-29T22:00:00.000Z',temperature:4,windSpeed:2.5,windDirection:90};
const third={time:'2026-11-30T00:00:00.000Z',temperature:0,windSpeed:1};
const model=()=>({point:{lat:47.01,lon:8.01},modelUpdatedAt:'2026-11-29T16:00:00.000Z',fetchedAt:'2026-11-29T18:00:00.000Z',checkedAt:'2026-11-29T18:01:00.000Z',nextFetchAt:'2026-11-29T18:31:00.000Z',deprecated:false,entries:[{...first},{...second},{...third}]});
const propsOf=node=>node?.[Object.keys(node).find(key=>key.startsWith('__reactProps$'))];
async function fixture(t,extra={}){
  const dom=new JSDOM('<!doctype html><div id="root"></div>',{url:'https://example.invalid/mein-revier?ansicht=karte',pretendToBeVisual:true});
  const descriptors=new Map(),events=[],network=[],storage=[],geolocation=[],errors=[];let disposed=false;
  for(const name of ['localStorage','sessionStorage'])Object.defineProperty(dom.window,name,{get(){storage.push(name);throw Error('No persistent weather UI state')}});
  Object.defineProperty(dom.window.navigator,'geolocation',{value:{getCurrentPosition(){geolocation.push(true);throw Error('No location access')},watchPosition(){geolocation.push(true);throw Error('No location access')}}});
  for(const[name,value]of Object.entries({window:dom.window,document:dom.window.document,navigator:dom.window.navigator,HTMLElement:dom.window.HTMLElement,SVGElement:dom.window.SVGElement,IS_REACT_ACT_ENVIRONMENT:true,fetch:(...args)=>{network.push(args);throw Error('Presentation must not fetch')}})){
    descriptors.set(name,Object.getOwnPropertyDescriptor(globalThis,name));Object.defineProperty(globalThis,name,{configurable:true,writable:true,value});
  }
  const oldError=console.error;console.error=(...args)=>{errors.push(args.map(String).join(' '));oldError(...args)};
  const Component=createLoader()('components/RevierMapWeather.js').default;
  let props={weather:{phase:'ready',data:model(),point:{lat:47.01,lon:8.01},error:''},entry:{...first},country:'CH',open:true,hidden:false,disabled:false,onOpen:()=>events.push(['open']),onClose:()=>events.push(['close']),onLoad:()=>events.push(['load']),onSelect:value=>events.push(['select',value]),onFit:()=>events.push(['fit']),...extra};
  const container=dom.window.document.getElementById('root'),root=local('react-dom/client').createRoot(container);
  async function act(callback){await React.act(async()=>{callback?.();await new Promise(done=>setImmediate(done))})}
  const render=async(next={})=>{props={...props,...next};await act(()=>root.render(React.createElement(React.StrictMode,null,React.createElement(Component,props))))};
  const button=label=>{const matches=[...container.querySelectorAll('button')].filter(node=>node.getAttribute('aria-label')===label||node.textContent.trim()===label);assert.equal(matches.length,1,label);return matches[0]};
  const click=label=>act(()=>button(label).dispatchEvent(new dom.window.MouseEvent('click',{bubbles:true})));
  async function unmount(){if(!disposed){await act(()=>root.unmount());disposed=true}}
  t.after(async()=>{try{await unmount();assert.equal(network.length,0);assert.equal(storage.length,0);assert.equal(geolocation.length,0);assert.equal(errors.filter(value=>/not wrapped in act|unmounted component|Cannot update a component/i.test(value)).length,0)}finally{console.error=oldError;dom.window.close();for(const[name,descriptor]of descriptors){if(descriptor)Object.defineProperty(globalThis,name,descriptor);else delete globalThis[name]}}});
  await render();return{container,window:dom.window,events,network,render,act,button,click,unmount,get props(){return props}};
}

test('North/east origins become south/west flow arrows, including the equivalent360degree origin',()=>{
  for(const[direction,from,flow]of [[0,'N',180],[90,'O',270],[180,'S',0],[270,'W',90],[360,'N',180]]){
    const wind=display.getRevierWindDisplay({windSpeed:5,windDirection:direction});assert.equal(wind.from,from);assert.equal(wind.flowBearing,flow);assert.equal(wind.direction,direction%360);assert.ok(Object.isFrozen(wind));
  }
  assert.match(display.REVIER_WIND_ARROW_PATH,/^M 0 -13 /,'The unrotated arrow points north rather than south');
});

test('All16cardinal sectors have explicit German origin labels and cannot be confused with their flow bearing',()=>{
  const names=['N','NNO','NO','ONO','O','OSO','SO','SSO','S','SSW','SW','WSW','W','WNW','NW','NNW'];
  for(let i=0;i<names.length;i++){const wind=display.getRevierWindDisplay({windSpeed:1,windDirection:i*22.5});assert.equal(wind.from,names[i]);assert.equal(wind.flowBearing,(i*22.5+180)%360)}
  assert.equal(display.getRevierWindDisplay({windSpeed:1,windDirection:359.9}).from,'N');
});

test('Speed and optional gust convert from metres per second to km/h exactly without fabricating unavailable gusts',()=>{
  const entry={windSpeed:5,windDirection:90,windGust:8},original=structuredClone(entry),wind=display.getRevierWindDisplay(entry);assert.equal(wind.speedKmh,18);assert.equal(wind.gustKmh,28.8);assert.deepEqual(entry,original);
  for(const value of [undefined,null,-1,151,NaN,Infinity,'8'])assert.equal(display.getRevierWindDisplay({windSpeed:5,windGust:value}).gustKmh,null);
  assert.equal(display.getRevierWindDisplay({windSpeed:5,windGust:0}).gustKmh,0);
});

test('Missing or invalid direction and exact calm never turn into a north-origin arrow',()=>{
  for(const direction of [undefined,null,-1,361,NaN,Infinity,'90']){const wind=display.getRevierWindDisplay({windSpeed:5,windDirection:direction});assert.equal(wind.direction,null);assert.equal(wind.from,null);assert.equal(wind.flowBearing,null);assert.equal(wind.calm,false)}
  const calm=display.getRevierWindDisplay({windSpeed:0,windDirection:90});assert.equal(calm.calm,true);assert.equal(calm.from,null);assert.equal(calm.flowBearing,null);
  for(const value of [null,{}, {windSpeed:-1},{windSpeed:151},{windSpeed:NaN},{windSpeed:Infinity},{windSpeed:'5'}])assert.equal(display.getRevierWindDisplay(value),null);
});

test('Formatting uses Swiss local time, finite numbers and no invented values',()=>{
  assert.equal(display.revierWeatherTime('2026-11-29T19:00:00.000Z'),'20:00');assert.equal(display.revierWeatherTime('2026-07-01T19:00:00.000Z'),'21:00');assert.match(display.revierWeatherTime('2026-11-30T00:00:00.000Z',true),/30\.11\..*01:00/);
  for(const value of [undefined,null,'bad-time',{}])assert.equal(display.revierWeatherTime(value),'–');
  assert.equal(display.formatRevierWeatherNumber(28.8),'28.8');assert.equal(display.formatRevierWeatherNumber(0),'0');assert.equal(display.formatRevierWeatherNumber(-2),'-2');for(const value of [NaN,Infinity,null,'2'])assert.equal(display.formatRevierWeatherNumber(value),'–');
});

test('Real DOM renders one north-origin rose sector without an arrow, with temperature and optional gust',async t=>{
  const h=await fixture(t),rose=h.container.querySelector('[data-revier-windrose]'),origin=rose.querySelector('[data-revier-wind-origin]');assert.ok(origin);assert.equal(rose.dataset.windroseState,'direction');assert.deepEqual([...rose.querySelectorAll('text')].map(node=>node.textContent),['N','O','S','W']);assert.equal(origin.getAttribute('cx'),'40');assert.equal(origin.getAttribute('cy'),'19');assert.equal(rose.querySelectorAll('[data-revier-wind-sector]').length,1);assert.equal(Boolean(rose.querySelector(`path[d="${display.REVIER_WIND_ARROW_PATH}"]`)),false);
  assert.match(h.container.textContent,/-2\s*°C/);assert.match(h.container.textContent,/18\s*km\/h/);assert.match(h.container.textContent,/aus N \(0°\)/);assert.match(h.container.textContent,/Böen: 28\.8 km\/h/);assert.match(h.container.textContent,/woher der Wind kommt/);assert.equal(h.events.length,0);
});

test('Changing the actual entry replaces direction and omits missing gust while keeping the same panel',async t=>{
  const h=await fixture(t),panel=h.container.querySelector('aside');await h.render({entry:{...second}});assert.equal(h.container.querySelector('aside')===panel,true);const origin=h.container.querySelector('[data-revier-wind-origin]');assert.ok(origin);assert.equal(origin.getAttribute('cx'),'61');assert.equal(origin.getAttribute('cy'),'40');assert.match(h.container.textContent,/aus O \(90°\)/);assert.doesNotMatch(h.container.textContent,/Böen:/);assert.match(h.container.textContent,/9\s*km\/h/);assert.equal(h.events.length,0);
});

for(const entry of [{...first,windSpeed:0},{...first,windDirection:undefined}])test(`Actual DOM never draws an invented arrow for ${entry.windSpeed===0?'calm':'missing direction'}`,async t=>{
  const h=await fixture(t,{entry});assert.equal(h.container.querySelectorAll(`path[d="${display.REVIER_WIND_ARROW_PATH}"]`).length,0);assert.equal(h.container.querySelectorAll('[data-revier-wind-sector]').length,0);assert.equal(h.container.querySelector('[data-revier-windrose]').dataset.windroseState,entry.windSpeed===0?'calm':'missing-direction');assert.ok(h.container.querySelector('svg circle'));assert.match(h.container.textContent,entry.windSpeed===0?/Windgeschwindigkeit 0 vorhergesagt; keine Richtungsmarkierung/:/keine Windrichtung verfügbar; die Windrose bleibt ohne Richtungsmarkierung/);
  await h.render({open:false});assert.equal(h.container.querySelectorAll('svg path').length,0);assert.match(h.container.querySelector('button').getAttribute('aria-label'),entry.windSpeed===0?/Wind 0 km\/h/:/Richtung fehlt/);
});

test('Hour selection contains only real model times, including gaps, and only emits a local callback',async t=>{
  const h=await fixture(t),select=h.container.querySelector('select');assert.deepEqual([...select.options].map(item=>item.value),[first.time,second.time,third.time]);assert.equal(select.value,first.time);assert.equal(select.options.length,3,'No interpolated hours inserted into a gapped model');
  assert.match(select.options[1].textContent,/29\.11\..*23:00.*4 °C.*9 km\/h/);await h.act(()=>propsOf(select).onChange({target:{value:second.time}}));assert.deepEqual(h.events,[['select',second.time]]);await h.render({entry:{...second}});assert.equal(h.container.querySelector('select').value,second.time);assert.equal(h.network.length,0);
});

test('Learning limits remain visible before closed sources and source links are grouped at the bottom',async t=>{
  const h=await fixture(t),aside=h.container.querySelector('aside'),details=h.container.querySelector('details');assert.equal(details.hasAttribute('open'),false);assert.equal(aside.lastElementChild,details);assert.match(h.container.querySelector('.pointLimit').textContent,/Modellprognose.*gerundeten Flächenmittelpunkt.*Keine Live-Messung.*Gelände und Wald/s);
  assert.match(details.textContent,/Temperaturprognose für 2 m, Wind für 10 m/);assert.match(details.textContent,/kein flächiges Windfeld/);assert.match(details.textContent,/ausserhalb.*Reviergrenze/);assert.match(details.textContent,/ersetzt keine amtlichen Warninformationen/);assert.ok(details.querySelector('a[href="https://api.met.no/"]'));assert.ok(details.querySelector('a[href="https://creativecommons.org/licenses/by/4.0/"]'));
  const order=[...aside.children];assert.ok(order.indexOf(h.container.querySelector('.metrics'))<order.indexOf(details));assert.ok(order.indexOf(h.container.querySelector('.time'))<order.indexOf(details));assert.equal(h.container.querySelectorAll('iframe,img,script[src],link[rel="preconnect"]').length,0);
});

for(const[country,expected]of [['CH','MeteoSchweiz'],['DE','DWD'],['AT','GeoSphere Austria']])test(`The ${country} panel keeps its actual official weather/warnings gateway`,async t=>{
  const h=await fixture(t,{country}),link=[...h.container.querySelectorAll('details a')].find(item=>item.textContent.includes('Wetter und Warninformationen'));assert.ok(link);assert.match(link.textContent,new RegExp(expected));assert.equal(new URL(link.href).protocol,'https:');assert.equal(link.target,'_blank');assert.equal(link.rel,'noopener noreferrer');assert.equal(h.events.length,0);
});

test('Closed view is a compact single button whose details require an explicit click',async t=>{
  const h=await fixture(t,{open:false}),button=h.container.querySelector('button');assert.equal(h.container.querySelectorAll('button').length,1);assert.equal(h.container.querySelector('aside,select,details'),null);assert.equal(button.getAttribute('aria-expanded'),'false');assert.match(button.textContent,/Prognose · 20:00/);assert.match(button.textContent,/Modellpunkt · kein Livewert/);assert.match(button.getAttribute('aria-label'),/-2 Grad.*18 Kilometer pro Stunde.*aus N/);
  await h.act(()=>button.dispatchEvent(new h.window.MouseEvent('click',{bubbles:true})));assert.deepEqual(h.events,[['open']]);assert.equal(h.container.querySelector('aside'),null,'Owner must explicitly commit the presentation change');await h.render({open:true});assert.ok(h.container.querySelector('aside'));
});

test('Initial and loading states clearly require an explicit current forecast request and expose rounded point only',async t=>{
  const h=await fixture(t,{entry:null,weather:{phase:'idle',point:{lat:47.01,lon:8.01},data:null,error:''}});assert.match(h.container.textContent,/Keine Live-Messung/);assert.match(h.container.querySelector('.consent').textContent,/47\.01, 8\.01.*Reviername, Konto und genaue Grenze werden nicht mitgesendet/s);assert.equal(h.container.querySelector('select,svg path'),null);assert.equal(h.events.length,0);
  await h.click('Prognose laden');assert.deepEqual(h.events,[['load']]);await h.render({weather:{...h.props.weather,phase:'loading'}});assert.equal(h.button('Prognose wird geladen …').disabled,true);await h.click('Prognose wird geladen …');assert.deepEqual(h.events,[['load']]);await h.render({open:false});assert.match(h.container.textContent,/Wird geladen/);
});

test('Missing boundary, expired, blocked and error states never pretend to contain current model values',async t=>{
  const h=await fixture(t,{entry:null,weather:{phase:'idle',point:null,data:null,error:''}});assert.match(h.container.textContent,/Hinterlege eine Reviergrenze/);assert.equal([...h.container.querySelectorAll('button')].some(item=>item.textContent==='Prognose laden'),false);await h.render({open:false});assert.match(h.container.textContent,/Reviergrenze fehlt/);
  await h.render({weather:{phase:'expired',point:{lat:47.01,lon:8.01},data:null,error:'Bitte erneut abrufen.'}});assert.match(h.container.textContent,/Prognose abgelaufen/);await h.render({open:true,weather:{phase:'blocked',point:{lat:47.01,lon:8.01},data:null,error:'Bitte erneut anmelden.'}});assert.equal(h.button('Prognose laden').disabled,true);assert.match(h.container.querySelector('[role="status"]').textContent,/erneut anmelden/);
  await h.render({weather:{phase:'error',point:{lat:47.01,lon:8.01},data:null,error:'Synthetischer Abruffehler'}});assert.equal(h.container.querySelector('[role="alert"]').textContent,'Synthetischer Abruffehler');assert.equal(h.container.querySelectorAll('svg path').length,0);
});

test('Disabled controls cannot request, select or fit while the explicit close action remains available',async t=>{
  const h=await fixture(t,{disabled:true});assert.equal(h.button('Prognose laden').disabled,true);assert.equal(h.button('Prognosepunkt auf der Karte zeigen').disabled,true);assert.equal(h.container.querySelector('select').disabled,true);await h.click('Prognose laden');await h.click('Prognosepunkt auf der Karte zeigen');assert.equal(h.events.length,0);await h.click('Kartenwetter schliessen');assert.deepEqual(h.events,[['close']]);
  await h.render({open:false});assert.equal(h.container.querySelector('button').disabled,true);await h.act(()=>h.container.querySelector('button').dispatchEvent(new h.window.MouseEvent('click',{bubbles:true})));assert.deepEqual(h.events,[['close']]);
});

test('Model, fetch, check and next-fetch timestamps stay separate; deprecation is explained without inventing a date',async t=>{
  const h=await fixture(t,{weather:{phase:'ready',point:{lat:47.01,lon:8.01},data:{...model(),deprecated:true},error:''}}),meta=h.container.querySelector('.meta').textContent;
  assert.match(meta,/Modellstand 29\.11\., 17:00.*Datenabruf 29\.11\., 19:00.*Abruf geprüft 29\.11\., 19:01.*frühestens 29\.11\., 19:31/s);assert.match(meta,/API-Version als auslaufend/);assert.equal(h.events.length,0);
});

test('Hidden or unmounted presentation removes every overlay without a retained model being rendered elsewhere',async t=>{
  const h=await fixture(t);await h.render({hidden:true});assert.equal(h.container.innerHTML,'');assert.equal(h.events.length,0);await h.render({hidden:false});assert.ok(h.container.querySelector('aside'));await h.unmount();assert.equal(h.container.innerHTML,'');assert.equal(h.events.length,0);
});

test('Opening focuses the real heading without scrolling, Escape closes from a nested control and returns focus to the strip',async t=>{
  const h=await fixture(t,{open:false}),focusCalls=[],prototype=h.window.HTMLElement.prototype,originalFocus=prototype.focus;
  prototype.focus=function(options){focusCalls.push({element:this,options});return originalFocus.call(this,options)};
  const originalStrip=h.container.querySelector('button');await h.act(()=>originalStrip.dispatchEvent(new h.window.MouseEvent('click',{bubbles:true})));assert.deepEqual(h.events,[['open']]);await h.render({open:true});
  const heading=h.container.querySelector('h2');assert.equal(h.window.document.activeElement,heading);assert.equal(heading.tabIndex,-1);assert.ok(focusCalls.some(item=>item.element===heading&&item.options?.preventScroll===true));
  const select=h.container.querySelector('select');await h.act(()=>select.focus());assert.equal(h.window.document.activeElement,select);await h.render({entry:{...second}});assert.equal(h.window.document.activeElement,select,'A local hour update must not refocus the heading');
  let escapedOutside=0;h.window.document.addEventListener('keydown',()=>escapedOutside++);const escape=new h.window.KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true});await h.act(()=>select.dispatchEvent(escape));assert.equal(escape.defaultPrevented,true);assert.equal(escapedOutside,0,'Escape is consumed by the panel instead of reaching outside map shortcuts');assert.deepEqual(h.events,[['open'],['close']]);
  await h.render({open:false});const strip=h.container.querySelector('button');assert.equal(h.window.document.activeElement,strip);assert.ok(focusCalls.some(item=>item.element===strip&&item.options?.preventScroll===true));assert.equal(h.network.length,0);
});

test('Hiding weather for a competing map tool does not steal focus or expose a second panel',async t=>{
  const h=await fixture(t),outside=h.window.document.createElement('button');outside.textContent='Synthetic other map tool';h.container.parentElement.append(outside);await h.act(()=>outside.focus());
  await h.render({hidden:true,open:false});assert.equal(h.container.innerHTML,'');assert.equal(h.window.document.activeElement,outside);await h.render({hidden:false,open:false});assert.equal(h.window.document.activeElement,outside,'Returning a previously hidden strip must not steal focus from the current tool');assert.equal(h.container.querySelector('aside'),null);assert.equal(h.events.length,0);
});

test('Declared compact420px CSS box budgets use a short footer and preserve the Google64px provider strip',()=>{
  const css=fs.readFileSync(path.join(__dirname,'../styles/RevierMapWeather.module.css'),'utf8'),strip=css.match(/\.strip\{([^}]+)\}/)[1],panel=css.match(/\.panel\{([^}]+)\}/)[1];
  assert.match(strip,/box-sizing:border-box/);assert.match(strip,/top:80px/);assert.match(strip,/left:12px/);assert.match(strip,/right:76px/);assert.match(strip,/max-height:calc\(100% - var\(--map-attribution-height,44px\) - 148px\)/);assert.match(strip,/overflow:auto/);
  const cardHeight=420-44-148,cardBottom=80+cardHeight,providerTop=420-44-64;assert.equal(cardHeight,228);assert.ok(cardBottom<=providerTop);assert.ok(320-76-12>=232,'At320px the weather control has232px width rather than a tiny middle column');
  assert.match(panel,/box-sizing:border-box/);assert.match(panel,/top:12px/);assert.match(panel,/max-height:calc\(100% - var\(--map-attribution-height,44px\) - 92px\)/);assert.match(panel,/overflow:auto/);assert.ok(12+(420-44-92)<=providerTop);assert.match(css,/\.time select\{[^}]*min-height:44px/);assert.match(css,/@media\(max-width:360px\)/);
  // These arithmetic/source checks do not claim a visually rendered phone test.
});
