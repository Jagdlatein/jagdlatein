// Real map and weather UI with deterministic, synthetic responses. No external data.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), {createRequire} = require('node:module');
const file = path.join(__dirname, 'test-revier-weather-refresh.cjs');
const source = fs.readFileSync(file, 'utf8'), end = source.indexOf('\ntest(');
assert.ok(end > 0);
const {fixture,forecast,territory,ACCOUNT,PREFIX,START,HOUR,propsOf,burst} =
  new Function('require', '__dirname', source.slice(0, end) + '\nreturn {fixture,forecast,territory,ACCOUNT,PREFIX,START,HOUR,propsOf,burst};')(createRequire(file), __dirname);

const dayList = h => h.container.querySelector('[data-revier-forecast-days]');
const panel = h => h.container.querySelector('[data-revier-map-weather]');
const point = (h, type) => panel(h).querySelector('[data-weather-target="' + type + '"]');
const response = (h, i) => {
  const body = JSON.parse(h.jobs[i].request.body);
  const codes = ['clearsky_day','partlycloudy_day','sleet','lightsnow','rainandthunder','fog'];
  const daySamples = Array.from({length:120}, (_, j) => [
    new Date(START+(j+1)*HOUR).toISOString(), j === 0 ? 4 : j%12-3, 5, codes[Math.floor((j+12)/24)]
  ]);
  return forecast(START, {point:body,daySamples});
};
async function canvas(t, opts) {
  const h = await fixture(t, {}, {canvas:true,...opts});
  await h.click('Nur Grenzen anzeigen');
  return h;
}
function captureGPS(h) {
  const calls = [];
  Object.defineProperty(h.dom.window.navigator, 'geolocation', {configurable:true, value:{
    getCurrentPosition(done, fail, options) { calls.push({done, fail, options}); },
    watchPosition() { calls.push('forbidden watch'); },
  }});
  return calls;
}
const fix = (h, lon=9.35571, lat=47.13332, timestamp=h.now) => ({
  coords:{longitude:lon, latitude:lat, accuracy:6}, timestamp,
});
const gpsError = h => panel(h)?.querySelector('[data-weather-gps-error]');
const gpsLoading = h => panel(h)?.querySelector('[data-weather-gps-loading]');
async function locate(h, lon, lat) {
  let success;
  Object.defineProperty(h.dom.window.navigator, 'geolocation', {configurable:true, value:{
    getCurrentPosition(done) {success=done;}
  }});
  await h.click('Mein Standort anzeigen');
  assert.equal(typeof success,'function');
  await h.act(()=>success({coords:{longitude:lon,latitude:lat,accuracy:7},timestamp:h.now-1000}));
}
test('Five local dates, honest range, icons, wind and hour picker in one panel; no remote icon loads', async t=>{
  const h = await canvas(t);
  await h.respond(h.jobs[0],response(h,0));
  assert.ok(h.button('Wind & Wetter').querySelector('svg[aria-label="Sonnig"]'));
  await h.click('Wind & Wetter');
  assert.equal(point(h,'area').getAttribute('aria-pressed'),'true');
  assert.equal(point(h,'gps').disabled,false);
  const list=dayList(h);
  assert.equal(list.querySelector('h3').textContent,'5-Tage-Prognose');
  assert.deepEqual([...list.querySelectorAll('time')].map(node=>node.dateTime),['05','06','07','08','09'].map(day=>'2026-12-'+day));
  assert.deepEqual([...list.querySelectorAll('svg')].map(node=>node.getAttribute('aria-label')),['Sonnig','Wolkig','Schneeregen','Schneefall','Gewitter']);
  assert.match(list.querySelector('li').textContent,/Heute.*12:00.*18 km\/h.*-2°.*8°/);
  assert.equal(panel(h).querySelectorAll('img,iframe,script[src],svg image').length,0);
  assert.equal(panel(h).lastElementChild.open,false);
  assert.ok([...panel(h).querySelectorAll('a')].every(a=>a.closest('details')));
  const select=panel(h).querySelector('select');
  await h.act(()=>propsOf(select).onChange({target:{value:select.options[1].value}}));
  assert.equal(dayList(h),list);
  assert.equal(h.jobs.length,1);
  await h.click('Kartenwetter schliessen');
  assert.equal(dayList(h),null);
  assert.equal(h.dom.window.document.activeElement,h.button('Wind & Wetter'));
});
test('Manual map GPS rounds the point. The separate GPS picker still requests a fresh fix. Returning to area retires the old response',async t=>{
  const h=await canvas(t);
  await h.respond(h.jobs[0],response(h,0));
  await locate(h,8.32561,46.82156);
  assert.equal(h.jobs.length,2);
  assert.deepEqual(JSON.parse(h.jobs[1].request.body),{lat:46.82,lon:8.33});
  const calls=captureGPS(h);
  await h.click('Wind & Wetter');
  const retired=propsOf(point(h,'center')).onClick;
  assert.equal(point(h,'gps').disabled,false);
  await h.click('GPS-Punkt');
  assert.equal(calls.length,1);
  assert.equal(h.jobs.length,2, 'Never re-use the older map marker');
  await h.act(()=>calls[0].done(fix(h)));
  assert.equal(h.jobs.length,3);
  assert.equal(h.jobs[1].request.signal.aborted,true);
  assert.deepEqual(JSON.parse(h.jobs[2].request.body),{lat:47.13,lon:9.36});
  assert.equal(dayList(h),null);
  assert.equal(point(h,'gps').getAttribute('aria-pressed'),'true');
  await h.act(()=>retired());
  await h.click('GPS-Punkt');
  assert.equal(h.jobs.length,3);
  assert.equal(calls.length,2);
  await h.act(()=>point(h,'area').click());
  assert.equal(h.jobs[2].request.signal.aborted,true);
  await h.act(()=>calls[1].done(fix(h,9.8,46.5)));
  assert.equal(h.jobs.length,4);
  assert.deepEqual(JSON.parse(h.jobs[3].request.body),{lat:47.12,lon:8.12});
  await h.respond(h.jobs[1],response(h,1));
  assert.equal(dayList(h),null);
  await h.respond(h.jobs[2],response(h,2));
  assert.equal(dayList(h),null);
  await h.respond(h.jobs[3],response(h,3));
  assert.ok(dayList(h));
  assert.equal(h.stored.size,0);
  assert.equal(h.created.length,0);
});
test('A map-centre tap works with automatic refresh off; moving to a new fix never follows or stores it',async t=>{
  const h=await canvas(t,{stored:new Map([[PREFIX+ACCOUNT,'0']])});
  await locate(h,9.35571,47.13332);
  await h.click('Wind & Wetter');
  assert.equal(h.jobs.length,0);
  await h.click('Kartenmitte');
  assert.equal(h.jobs.length,1);
  assert.deepEqual(JSON.parse(h.jobs[0].request.body),{lat:47.13,lon:9.36});
  await h.respond(h.jobs[0],response(h,0));
  await h.click('Kartenwetter schliessen');
  await locate(h,8.23,46.21);
  await burst(h);
  assert.equal(h.jobs.length,1);
  await h.click('Wind & Wetter');
  assert.ok(dayList(h));
  await h.click('Kartenmitte');
  assert.deepEqual(JSON.parse(h.jobs[1].request.body),{lat:46.21,lon:8.23});
  assert.deepEqual([...h.stored],[[PREFIX+ACCOUNT,'0']]);
  const old=propsOf(point(h,'area')).onClick;
  await h.render({territory:territory('replacement')});
  assert.equal(h.jobs[1].request.signal.aborted,true);
  await h.act(()=>old());
  assert.equal(h.jobs.length,2);
  await h.click('Wind & Wetter');
  assert.equal(point(h,'area').getAttribute('aria-pressed'),'true');
  assert.equal(dayList(h),null);
});
test('Fallback is explicit for missing data, and leaving prevents old point actions',async t=>{
  const h=await canvas(t);
  await h.respond(h.jobs[0],forecast());
  await h.click('Wind & Wetter');
  assert.equal(dayList(h),null);
  assert.match(panel(h).textContent,/Tageswerte.*nicht verfügbar/);
  const old=propsOf(point(h,'center')).onClick;
  await h.unmount();await h.act(()=>old());
  assert.equal(h.jobs.length,1);
});

test('An explicit weather GPS tap with no marker is a fresh one-shot, keeps the original forecast while waiting and never moves the map',async t=>{
  const h=await canvas(t);
  const calls=captureGPS(h), url=h.dom.window.location.href, area=JSON.stringify(h.props.territory);
  const boundary=()=>h.container.querySelector('path.boundary').getAttribute('d'), before=boundary();
  await h.respond(h.jobs[0],response(h,0));
  await h.click('Wind & Wetter');
  const days=dayList(h), start=propsOf(point(h,'gps')).onClick;
  assert.ok(days);
  assert.equal(calls.length,0);
  await h.act(()=>{start();start();});
  assert.equal(calls.length,1);
  assert.deepEqual(calls[0].options,{enableHighAccuracy:true,timeout:12000,maximumAge:0});
  assert.equal(dayList(h),days);
  assert.equal(h.jobs.length,1);
  assert.equal(point(h,'area').getAttribute('aria-pressed'),'true');
  assert.equal(point(h,'gps').disabled,true);
  assert.equal(gpsLoading(h).getAttribute('role'),'status');
  await h.act(()=>calls[0].done(fix(h)));
  assert.ok(!gpsLoading(h));
  assert.ok(!gpsError(h));
  assert.equal(point(h,'gps').getAttribute('aria-pressed'),'true');
  assert.equal(h.jobs.length,2);
  assert.deepEqual(JSON.parse(h.jobs[1].request.body),{lat:47.13,lon:9.36});
  assert.equal(h.jobs[1].request.mode,'same-origin');
  assert.doesNotMatch(panel(h).textContent,/9\.35571|47\.13332/);
  await h.respond(h.jobs[1],response(h,1));
  assert.ok(dayList(h));
  await h.act(()=>{calls[0].fail({code:1});calls[0].done(fix(h,7,48));start();});
  await h.click('Kartenwetter schliessen');
  assert.equal(h.container.querySelector('.locationPoint'),null);
  assert.equal(boundary(),before);
  await h.click('Wind & Wetter');
  await burst(h);
  assert.equal(calls.length,1);
  assert.equal(h.jobs.length,2);
  assert.equal(h.stored.size,0);
  assert.equal(h.created.length+h.navigated.length,0);
  assert.equal(h.dom.window.location.href,url);
  assert.equal(JSON.stringify(h.props.territory),area);
});

test('A refused, stale, out-of-range or timed-out fix shows a retryable error and preserves the active forecast', async t=>{
  const h=await canvas(t), calls=captureGPS(h);
  await h.respond(h.jobs[0],response(h,0));
  await h.click('Wind & Wetter');
  const days=dayList(h);
  for(const [fire, message] of [
    [call=>call.fail({code:1,message:'private'}), /abgelehnt/],
    [call=>call.done(fix(h,8,47,h.now-30000)), /zuverlässig/],
    [call=>call.done(fix(h,23,52)), /ausserhalb/],
    [call=>call.fail({code:3}), /zu lange/],
    [null, /zu lange/],
  ]) {
    await h.click('GPS-Punkt');
    assert.ok(!gpsError(h));
    const job=calls.at(-1);
    if (fire) await h.act(()=>fire(job));
    else { h.setNow(h.now+12001); await h.runDue(); }
    assert.equal(gpsError(h).getAttribute('role'),'alert');
    assert.match(gpsError(h).textContent,message);
    assert.doesNotMatch(gpsError(h).textContent,/private/);
    assert.equal(point(h,'gps').disabled,false);
    assert.equal(point(h,'area').getAttribute('aria-pressed'),'true');
    await h.act(()=>job.done(fix(h)));
    assert.equal(dayList(h),days);
    assert.equal(h.jobs.length,1);
  }
  await h.click('GPS-Punkt');
  await h.act(()=>calls[0].done(fix(h,7.1,47)));
  assert.ok(gpsLoading(h));
  await h.act(()=>calls.at(-1).done(fix(h)));
  assert.equal(h.jobs.length,2);
  assert.ok(!gpsError(h));
  assert.ok(!gpsLoading(h));
});

test('Map GPS and weather GPS have separate lifetimes, permissions and results even with automatic refresh off', async t=>{
  const h=await canvas(t,{stored:new Map([[PREFIX+ACCOUNT,'0']])}), calls=captureGPS(h);
  await h.click('Mein Standort anzeigen');
  assert.equal(calls[0].options.maximumAge,30000);
  await h.click('Wind & Wetter');
  await h.click('GPS-Punkt');
  assert.equal(calls.length,2);
  await h.act(()=>calls[0].done(fix(h,8.11111,47.22345)));
  assert.ok(gpsLoading(h));
  assert.equal(h.jobs.length,0);
  await h.act(()=>calls[1].done(fix(h)));
  assert.equal(h.jobs.length,1);
  assert.deepEqual(JSON.parse(h.jobs[0].request.body),{lat:47.13,lon:9.36});
  await h.respond(h.jobs[0],response(h,0));
  await h.click('Kartenwetter schliessen');
  await h.click('Mein Standort anzeigen');
  await h.act(()=>calls[2].done(fix(h,7.50021,46.6331)));
  assert.ok(h.container.querySelector('.locationPoint'));
  await h.click('Wind & Wetter');
  await burst(h);
  assert.equal(point(h,'gps').getAttribute('aria-pressed'),'true');
  assert.equal(h.jobs.length,1);
  assert.equal(calls.length,3);
  assert.deepEqual([...h.stored],[[PREFIX+ACCOUNT,'0']]);
});

for(const mode of ['close', 'current', 'center', 'area', 'disabled', 'route', 'logout', 'unmount']) test('No late weather GPS result after '+mode,async t=>{
  const h=await canvas(t,{stored:new Map([[PREFIX+ACCOUNT,'0']])}), calls=captureGPS(h);
  await h.click('Wind & Wetter');
  const retired=propsOf(point(h,'gps')).onClick;
  await h.click('GPS-Punkt');
  const delayed=()=>calls[0].done(fix(h));
  if(mode==='close'){
    const close=propsOf(h.button('Kartenwetter schliessen')).onClick;
    await h.act(()=>{close();delayed();});
    await h.click('Wind & Wetter');
  }
  if(mode==='current') await h.act(()=>point(h,'area').click());
  if(mode==='center') await h.act(()=>point(h,'center').click());
  if(mode==='area') await h.render({territory:territory('other')}, delayed);
  if(mode==='disabled') await h.render({disabled:true},delayed);
  if(mode==='route') h.path('/mein-revier?revier=synthetic#another');
  if(mode==='logout') await h.event('jagdlatein-logout');
  if(mode==='unmount') await h.unmount();
  await h.act(()=>{retired();delayed();calls[0].fail({code:1});});
  assert.equal(calls.length,1);
  assert.equal(h.jobs.length,mode==='center'?1:0);
  if (mode==='center') assert.deepEqual(JSON.parse(h.jobs[0].request.body),{lat:47.12,lon:8.12});
  if (mode==='route') {
    // Raw history replacement must suppress all callbacks before React
    // receives the new route. Only the navigation commit replaces its UI.
    assert.equal(point(h,'gps').getAttribute('aria-pressed'),'false');
    await h.render({routePath:'/mein-revier?revier=synthetic#another'});
    assert.equal(Boolean(panel(h)),false);
    await h.act(delayed);
    assert.equal(h.jobs.length,0);
  }
  if(panel(h)){
    assert.equal(point(h,'gps').getAttribute('aria-pressed'),'false');
    assert.ok(!gpsLoading(h));
    assert.ok(!gpsError(h));
  }
});
