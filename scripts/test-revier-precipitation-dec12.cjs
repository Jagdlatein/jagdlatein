// Synthetic model, cache, server and real DOM fixtures only. No MET/Google,
// account service, private location, persistent storage or device access.
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {createLoader,local}=require(process.env.JAGDLATEIN_TEST_PROJECT_HELPER||'./helpers/project-module.cjs');
const helpers=createLoader()('lib/revier-weather.js'),display=createLoader()('lib/revier-weather-display.js');
const NOW=Date.parse('2026-12-12T12:10:00.000Z'),HOUR=3600000,POINT={lat:47.12,lon:8.12},iso=value=>new Date(value).toISOString();
const clone=value=>structuredClone(value);
function raw(){return{type:'Feature',geometry:{type:'Point',coordinates:[8.12,47.12,500]},properties:{meta:{updated_at:iso(NOW-HOUR),units:{air_temperature:'celsius',wind_speed:'m/s',precipitation_amount:'mm'}},timeseries:[1,2,3].map(hour=>({time:iso(NOW+hour*HOUR),data:{instant:{details:{air_temperature:4.3,wind_speed:2.7}}}}))}};}
function add(value,amount=0.8,index=0){value.properties.timeseries[index].data.next_1_hours={details:{precipitation_amount:amount}};return value;}
const normalize=value=>helpers.normalizeRevierForecast(value,POINT,NOW);
const present=value=>helpers.presentRevierForecast(value,POINT,iso(NOW),iso(NOW+3*HOUR),NOW);
const precipitation=(amount=0.8,time=iso(NOW+HOUR))=>({amount,unit:'mm',periodEnd:iso(Date.parse(time)+HOUR)});
function frozen(value){if(value&&typeof value==='object'){Object.values(value).forEach(frozen);Object.freeze(value);}return value;}

test('The exact explicit following-hour amount survives normalization and JSON cache with its derived UTC end',()=>{
  const value=add(raw()),before=clone(value);frozen(value);const normalized=normalize(value),entry=normalized.entries[0];
  assert.deepEqual(entry,{time:iso(NOW+HOUR),temperature:4.3,windSpeed:2.7,precipitation:precipitation()});assert.deepEqual(value,before);
  const cached=JSON.parse(JSON.stringify(normalized));assert.deepEqual(present(cached).entries,normalized.entries);assert.equal(Object.hasOwn(normalized.entries[1],'precipitation'),false);
  assert.ok(Buffer.byteLength(JSON.stringify(normalized))<65536);assert.equal(normalized.fetchedAt,iso(NOW));assert.equal(normalized.modelUpdatedAt,iso(NOW-HOUR));
});
test('Legacy absence stays exact and neither 6/12-hour amounts nor probability/instant/min/max invent an hourly amount',()=>{
  const value=raw(),expected={point:POINT,modelUpdatedAt:iso(NOW-HOUR),fetchedAt:iso(NOW),deprecated:false,entries:[1,2,3].map(hour=>({time:iso(NOW+hour*HOUR),temperature:4.3,windSpeed:2.7}))};
  for(const entry of value.properties.timeseries){entry.data.next_6_hours={details:{precipitation_amount:8}};entry.data.next_12_hours={details:{precipitation_amount:20}};entry.data.next_1_hours={summary:{symbol_code:'rain'},details:{probability_of_precipitation:90,precipitation_amount_min:1,precipitation_amount_max:3}};entry.data.instant.details.precipitation_amount=4;}
  value.properties.meta.units.precipitation_amount='not-used-without-amount';
  const {daySamples,hourDetails,...hourly}=normalize(value);
  assert.deepEqual(hourDetails,daySamples.map(([time])=>[Date.parse(time),null,1,null,null]));
  assert.deepEqual(hourly,expected);assert.deepEqual(present(expected).entries,expected.entries);
  assert.equal(present({...hourly,daySamples}).days[0].symbol,'rain');
  assert.equal(display.getRevierPrecipitationDisplay(expected.entries[0]),null);
});
test('Real numeric zero is an optional forecast amount and tiny positives never become displayed zero',()=>{
  for(const amount of [0,0.001,0.01,0.0999,0.1,0.8,1000]){const entry=normalize(add(raw(),amount)).entries[0],shown=display.getRevierPrecipitationDisplay(entry);assert.equal(entry.precipitation.amount,amount);assert.equal(shown.amount,amount);assert.equal(shown.unit,'mm');assert.equal(shown.amountText,amount>0&&amount<0.1?'<0.1':display.formatRevierWeatherNumber(amount));assert.notEqual(shown.amountText,amount>0?'0':'not-zero');}
});
test('Supplied amounts and their own units are strict before cache storage',()=>{
  for(const amount of [null,undefined,'0','0.8',true,[],{},NaN,Infinity,-Infinity,-0.001,1000.001]){const value=add(raw());value.properties.timeseries[0].data.next_1_hours.details.precipitation_amount=amount;assert.throws(()=>normalize(value),/Niederschlags/);}
  for(const unit of [undefined,null,'','mm/h','cm','%',1,['mm']]){const value=add(raw());if(unit===undefined)delete value.properties.meta.units.precipitation_amount;else value.properties.meta.units.precipitation_amount=unit;assert.throws(()=>normalize(value),/Niederschlags/);}
  for(const malformed of [null,[],1,'bad']){const value=raw();value.properties.timeseries[0].data.next_1_hours=malformed;assert.throws(()=>normalize(value),/Niederschlags/);}
  for(const malformed of [null,[],1,'bad']){const value=raw();value.properties.timeseries[0].data.next_1_hours={details:malformed};assert.throws(()=>normalize(value),/Niederschlags/);}
});
test('Cached and client data require the exact optional object, unit, amount and coherent UTC one-hour window',()=>{
  const mutations=[null,[],{}, {amount:0.8}, {...precipitation(),extra:true}, {...precipitation(),unit:'mm/h'}, {...precipitation(),amount:'0.8'}, {...precipitation(),amount:-1}, {...precipitation(),amount:Infinity}, {...precipitation(),periodEnd:iso(NOW+HOUR)}, {...precipitation(),periodEnd:iso(NOW+7*HOUR)}, {...precipitation(),periodEnd:iso(NOW+2*HOUR+1)}, {...precipitation(),periodEnd:'2026-02-30T14:10:00Z'}, {...precipitation(),periodEnd:'2026-12-12T15:10:00+01:00'}];
  for(const mutation of mutations){const value=normalize(raw());value.entries[0].precipitation=mutation;assert.throws(()=>present(value),/Niederschlags/);assert.equal(display.getRevierPrecipitationDisplay(value.entries[0]),null);}
});
test('One-hour boundaries remain unambiguous at midnight and both Zurich DST transitions',()=>{
  for(const [time,end,expectedStart,expectedEnd]of [
    ['2026-12-12T22:30:00.000Z','2026-12-12T23:30:00.000Z',/12\.12\.2026.*23:30.*GMT\+1/,/13\.12\.2026.*00:30.*GMT\+1/],
    ['2026-10-25T00:30:00.000Z','2026-10-25T01:30:00.000Z',/25\.10\.2026.*02:30.*GMT\+2/,/25\.10\.2026.*02:30.*GMT\+1/],
    ['2026-03-29T00:30:00.000Z','2026-03-29T01:30:00.000Z',/29\.03\.2026.*01:30.*GMT\+1/,/29\.03\.2026.*03:30.*GMT\+2/],
  ]){const entry={time,precipitation:precipitation(0.8,time)},shown=display.getRevierPrecipitationDisplay(entry);assert.equal(entry.precipitation.periodEnd,end);assert.match(shown.start,expectedStart);assert.match(shown.end,expectedEnd);}
});
test('Sorting, horizons and display limit preserve each amount only on its actual original hour',()=>{
  const value=add(raw(),1.5,2);value.properties.timeseries.reverse();const result=normalize(value);assert.equal(result.entries[2].precipitation.amount,1.5);assert.equal(Object.hasOwn(result.entries[0],'precipitation'),false);
  const long=raw(),sample=long.properties.timeseries[0];long.properties.timeseries=Array.from({length:35},(_,i)=>({...clone(sample),time:iso(NOW+(i-2)*HOUR),data:{...clone(sample.data),next_1_hours:{details:{precipitation_amount:i/10}}}}));const normalized=normalize(long),shown=present(normalized);assert.equal(normalized.entries.length,31);assert.equal(shown.entries.length,8);assert.equal(shown.entries[0].precipitation.amount,0.2);assert.equal(shown.entries.at(-1).precipitation.amount,0.9);assert.ok(Buffer.byteLength(JSON.stringify(normalized))<65536);
});

function serverFixture({cached=false,notModified=false,invalid=false}={}){
  const session={accountGeneration:'11111111-1111-4111-8111-111111111111'},lease={state:'fetch',key:'synthetic',lease:'22222222-2222-4222-8222-222222222222',leaseUntil:iso(NOW+30000)},calls=[],requests=[],checks=[];
  const payload=normalize(add(raw()));const db={async rpc(name,args){calls.push({name,args});if(name==='claim_revier_weather')return{data:cached?{state:'cached',payload,checkedAt:iso(NOW),nextFetchAt:iso(NOW+3*HOUR)}:{...lease,payload:notModified?payload:null,lastModified:notModified?'Sat, 12 Dec 2026 11:10:00 GMT':null}};return{data:name==='finish_revier_weather'?{payload:args.p_not_modified?payload:args.p_payload,checkedAt:iso(NOW),nextFetchAt:iso(NOW+3*HOUR)}:null};}};
  const server=createLoader({'./course-progress-server':{getAccountDatabase:()=>db,async requireCurrentAccount(){checks.push(true);}}})('lib/revier-weather-server.js');
  const fetcher=async(url,request)=>{requests.push({url,request});if(notModified)return new Response(null,{status:304});const value=add(raw(),invalid?'wrong':0.8);return Response.json(value,{headers:{Expires:'Sat, 12 Dec 2026 16:10:00 GMT'}});};
  return{server,session,db,fetcher,requests,calls,checks};
}
test('Existing server flow keeps one exact rounded-point request and caches only validated hourly precipitation',async()=>{
  const oldNow=Date.now;Date.now=()=>NOW;try{const h=serverFixture();const result=await h.server.readRevierWeather(h.session,POINT,{database:h.db,fetcher:h.fetcher});assert.equal(h.requests.length,1);assert.equal(h.requests[0].url,'https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=47.12&lon=8.12');assert.equal(h.checks.length,3);assert.deepEqual(h.calls.find(c=>c.name==='finish_revier_weather').args.p_payload.entries[0].precipitation,precipitation());assert.deepEqual(result.entries[0].precipitation,precipitation());assert.deepEqual(Object.keys(h.requests[0].request.headers).sort(),['Accept','Accept-Encoding','User-Agent']);}finally{Date.now=oldNow;}
});
test('Cached and conditional304 flows retain actual precipitation without extra provider requests; malformed fresh amount never finishes cache',async()=>{
  const oldNow=Date.now;Date.now=()=>NOW;try{for(const options of [{cached:true},{notModified:true}]){const h=serverFixture(options),result=await h.server.readRevierWeather(h.session,POINT,{database:h.db,fetcher:h.fetcher});assert.deepEqual(result.entries[0].precipitation,precipitation());assert.equal(h.requests.length,options.cached?0:1);if(options.notModified){assert.equal(h.requests[0].request.headers['If-Modified-Since'],'Sat, 12 Dec 2026 11:10:00 GMT');assert.equal(h.calls.find(c=>c.name==='finish_revier_weather').args.p_not_modified,true);}}
    const bad=serverFixture({invalid:true});await assert.rejects(bad.server.readRevierWeather(bad.session,POINT,{database:bad.db,fetcher:bad.fetcher}));assert.equal(bad.requests.length,1);assert.equal(bad.calls.filter(c=>c.name==='reserve_revier_weather_expiry').length,1);assert.equal(bad.calls.some(c=>c.name==='finish_revier_weather'),false);
  }finally{Date.now=oldNow;}
});

test('The actual Hook rejects malformed precipitation at response time, accepts a current interval and never refetches on presentation',async t=>{
  const React=local('react'),{JSDOM}=require(process.env.JAGDLATEIN_TEST_DOM||path.join(process.env.TEMP||'','jagdlatein-page-menu-dom/node_modules/jsdom'));
  const dom=new JSDOM('<!doctype html><div id="root"></div>',{url:'https://example.invalid/mein-revier?ansicht=karte',pretendToBeVisual:true}),saved=new Map(),requests=[];let current,mounted=true;
  for(const[key,value]of Object.entries({window:dom.window,document:dom.window.document,navigator:dom.window.navigator,HTMLElement:dom.window.HTMLElement,IS_REACT_ACT_ENVIRONMENT:true,fetch:(url,options)=>new Promise(resolve=>requests.push({url,options,resolve}))})){saved.set(key,Object.getOwnPropertyDescriptor(globalThis,key));Object.defineProperty(globalThis,key,{configurable:true,writable:true,value});}
  const oldNow=Date.now;Date.now=()=>NOW;
  const useWeather=createLoader()('hooks/useRevierWeather.js').default,root=local('react-dom/client').createRoot(dom.window.document.getElementById('root'));
  const territory={id:'synthetic',country:'CH',region:'LU',boundary:{type:'Polygon',coordinates:[[[8.12,47.12],[8.121,47.12],[8.121,47.121],[8.12,47.121],[8.12,47.12]]]}};
  function Probe(){current=useWeather({territory,accountKey:'11111111-1111-4111-8111-111111111111',routePath:'/mein-revier?ansicht=karte'});return React.createElement('div',null,current.data?JSON.stringify(current.data):current.phase);}
  const act=async fn=>React.act(async()=>{fn?.();await new Promise(done=>setImmediate(done));await new Promise(done=>setImmediate(done));});
  t.after(async()=>{try{if(mounted)await act(()=>root.unmount());}finally{Date.now=oldNow;dom.window.close();for(const[key,value]of saved)value?Object.defineProperty(globalThis,key,value):delete globalThis[key];}});
  await act(()=>root.render(React.createElement(React.StrictMode,null,React.createElement(Probe))));assert.equal(requests.length,0);
  const value=present(normalize(add(raw()))),bad=clone(value);bad.entries[0].precipitation.unit='mm/h';let pending;
  await act(()=>{pending=current.load();});await act(()=>requests[0].resolve(Response.json(bad)));assert.equal(await pending,false);assert.equal(current.data,null);assert.equal(current.phase,'error');
  await act(()=>{pending=current.load();});await act(()=>requests[1].resolve(Response.json(value)));assert.equal(await pending,true);assert.deepEqual(current.data.entries[0].precipitation,precipitation());
  assert.equal(requests.length,2);assert.deepEqual(JSON.parse(requests[1].options.body),POINT);await act(()=>root.render(React.createElement(React.StrictMode,null,React.createElement(Probe))));await act(()=>dom.window.dispatchEvent(new dom.window.Event('focus')));assert.equal(requests.length,2);assert.equal(current.data.entries[0].precipitation.amount,0.8);
  await act(()=>root.unmount());mounted=false;assert.equal(requests.length,2);
});

async function domFixture(t){
  const React=local('react'),{JSDOM}=require(process.env.JAGDLATEIN_TEST_DOM||path.join(process.env.TEMP||'','jagdlatein-page-menu-dom/node_modules/jsdom'));
  const dom=new JSDOM('<!doctype html><div id="root"></div>',{url:'https://example.invalid/mein-revier?ansicht=karte',pretendToBeVisual:true}),saved=new Map(),attempts=[];
  for(const name of ['localStorage','sessionStorage'])Object.defineProperty(dom.window,name,{get(){attempts.push(name);throw Error('No storage');}});
  Object.defineProperty(dom.window.navigator,'geolocation',{value:{getCurrentPosition(){attempts.push('gps');throw Error('No GPS');}}});
  for(const[key,value]of Object.entries({window:dom.window,document:dom.window.document,navigator:dom.window.navigator,HTMLElement:dom.window.HTMLElement,SVGElement:dom.window.SVGElement,IS_REACT_ACT_ENVIRONMENT:true,fetch:()=>{attempts.push('fetch');throw Error('No network');}})){saved.set(key,Object.getOwnPropertyDescriptor(globalThis,key));Object.defineProperty(globalThis,key,{configurable:true,writable:true,value});}
  const Component=createLoader()('components/RevierMapWeather.js').default,model=present(normalize(add(raw()))),first=model.entries[0],second={...model.entries[1],precipitation:precipitation(2,model.entries[1].time)},third=model.entries[2],root=local('react-dom/client').createRoot(dom.window.document.getElementById('root'));model.entries[1]=second;
  let props={weather:{phase:'ready',point:POINT,data:model,error:''},entry:first,country:'CH',open:true};
  const act=async fn=>React.act(async()=>{fn?.();await new Promise(done=>setImmediate(done));});
  const render=async change=>{props={...props,...change};await act(()=>root.render(React.createElement(React.StrictMode,null,React.createElement(Component,props))));};
  t.after(async()=>{try{await act(()=>root.unmount());assert.deepEqual(attempts,[]);}finally{dom.window.close();for(const[key,value]of saved)value?Object.defineProperty(globalThis,key,value):delete globalThis[key];}});await render({});return{dom,render,first,second,third,container:dom.window.document.getElementById('root')};
}
test('One existing weather panel shows exactly the selected amount and its complete interval; switching hour never propagates it',async t=>{
  const h=await domFixture(t),line=()=>h.container.querySelector('[data-revier-precipitation]');assert.equal(h.container.querySelectorAll('aside').length,1);assert.equal(h.container.querySelectorAll('[data-revier-precipitation]').length,1);assert.match(line().textContent,/Niederschlag.*Prognose: 0.8 mm.*12\.12\.2026.*14:10.*GMT\+1.*12\.12\.2026.*15:10.*GMT\+1/);assert.doesNotMatch(line().textContent,/Regen|%|mm\/h/);
  await h.render({entry:h.second});assert.match(line().textContent,/2 mm.*15:10.*16:10/);await h.render({entry:h.third});assert.equal(line(),null);await h.render({entry:{...h.first,precipitation:precipitation(0)}});assert.match(line().textContent,/0 mm/);await h.render({entry:{...h.first,precipitation:precipitation(0.001)}});assert.match(line().textContent,/<0.1 mm/);
});
test('New limits and evidence stay in the existing closed final source block; closed/hidden panel adds no banner or request',async t=>{
  const h=await domFixture(t),aside=h.container.querySelector('aside'),sources=aside.lastElementChild;assert.equal(sources.tagName,'DETAILS');assert.equal(sources.open,false);assert.match(sources.textContent,/Wasseräquivalent, keine Neuschneehöhe und keine Niederschlagswahrscheinlichkeit/);assert.match(sources.textContent,/Fehlende Angaben werden nicht als 0 mm/);assert.ok(sources.querySelector('a[href="https://docs.api.met.no/doc/ForecastJSON.html"]'));assert.ok(sources.querySelector('a[href="https://weather.metoffice.gov.uk/guides/observations/how-we-measure-rainfall"]'));assert.equal(h.container.querySelectorAll('iframe,img,script[src]').length,0);assert.equal(h.container.querySelectorAll('select').length,1);await h.render({open:false});assert.equal(h.container.innerHTML,'');await h.render({open:true,hidden:true});assert.equal(h.container.innerHTML,'');
});

test('An unsupported shortOffset constructor or formatting failure falls back to explicit UTC while the actual panel and map-facing closed render remain usable',async t=>{
  const h=await domFixture(t),Original=Intl.DateTimeFormat;
  try{
    for(const mode of ['constructor','format']){
      let attempted=0;
      Intl.DateTimeFormat=function(locales,options){
        if(options?.timeZoneName==='shortOffset'){attempted++;if(mode==='constructor')throw new RangeError('Synthetic unsupported shortOffset');return{format(){throw new Error('Synthetic formatter failure');}};}
        return new Original(locales,options);
      };
      const shown=display.getRevierPrecipitationDisplay(h.first);assert.equal(shown.amountText,'0.8');assert.equal(shown.start,'2026-12-12 13:10:00.000 UTC');assert.equal(shown.end,'2026-12-12 14:10:00.000 UTC');
      await h.render({open:false});assert.equal(h.container.innerHTML,'','A closed weather render still computes the optional display safely');
      await h.render({open:true});assert.equal(h.container.querySelectorAll('aside').length,1);assert.equal(h.container.querySelectorAll('[data-revier-precipitation]').length,1);assert.match(h.container.querySelector('[data-revier-precipitation]').textContent,/0.8 mm.*2026-12-12 13:10:00\.000 UTC.*2026-12-12 14:10:00\.000 UTC/);assert.equal(h.container.querySelectorAll('select').length,1);assert.equal(h.container.querySelector('select').options.length,3);assert.ok(attempted>=3,'The genuine new formatter path was reached in direct, closed and open rendering');
    }
  }finally{Intl.DateTimeFormat=Original;}
});
