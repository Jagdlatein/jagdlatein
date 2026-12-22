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
  assert.equal(point(h,'gps').disabled,true);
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
test('GPS remains local until selected. Only rounded coordinates travel. Returning to area retires the old response',async t=>{
  const h=await canvas(t);
  await h.respond(h.jobs[0],response(h,0));
  await locate(h,9.35571,47.13332);
  assert.equal(h.jobs.length,1);
  await h.click('Wind & Wetter');
  const retired=propsOf(point(h,'center')).onClick;
  assert.equal(point(h,'gps').disabled,false);
  await h.click('GPS-Punkt');
  assert.equal(h.jobs.length,2);
  assert.deepEqual(JSON.parse(h.jobs[1].request.body),{lat:47.13,lon:9.36});
  assert.equal(dayList(h),null);
  assert.equal(point(h,'gps').getAttribute('aria-pressed'),'true');
  await h.act(()=>retired());
  await h.click('GPS-Punkt');
  assert.equal(h.jobs.length,2);
  await h.act(()=>point(h,'area').click());
  assert.equal(h.jobs[1].request.signal.aborted,true);
  assert.deepEqual(JSON.parse(h.jobs[2].request.body),{lat:47.12,lon:8.12});
  await h.respond(h.jobs[1],response(h,1));
  assert.equal(dayList(h),null);
  await h.respond(h.jobs[2],response(h,2));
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
