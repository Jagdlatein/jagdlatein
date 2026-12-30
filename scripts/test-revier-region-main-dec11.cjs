// Actual Main + Choice + Canvas + boundary/weather hooks. Only the Google
// presentation and own HTTP/browser services are isolated doubles. SG source
// identities are original metadata; the two small squares are synthetic.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{createRequire}=require('node:module');
const file=path.join(__dirname,'test-revier-map-territory-choice.cjs'),source=fs.readFileSync(file,'utf8'),end=source.indexOf('\ntest(');assert.ok(end>0);
const mod={exports:{}};new Function('require','module','exports','__dirname',source.slice(0,end)+'\nmodule.exports={fixture,settings,catalogue,stGallenCatalogue,chooseRegion,propsOf,top,keyFor,weatherCalls,puts,forecast,dataLoader};')(createRequire(file),mod,mod.exports,__dirname);
const{fixture,settings,catalogue,stGallenCatalogue,chooseRegion,propsOf,top,keyFor,weatherCalls,puts,forecast,dataLoader}=mod.exports;
const boundaryCalls=h=>h.calls.filter(call=>new URL(call.url,h.dom.window.location.href).pathname==='/api/revier/boundaries');
const requestedRegion=(h,call)=>{const url=new URL(call.url,h.dom.window.location.href);return url.searchParams.get('country')+':'+url.searchParams.get('region')};
const preview=h=>h.canvases.at(-1);

test('An own SG map opens its SG chooser with validated original identities and a single regional source',async t=>{
 const body=stGallenCatalogue(),value=settings(),before=structuredClone(value),h=await fixture(t,{main:true,value,body,automatic:true});
 assert.equal(preview(h).territory.region,'SG');assert.equal(preview(h).showAllAvailableBoundaries,false);
 const oldCount=boundaryCalls(h).length,weather=weatherCalls(h).length;assert.ok(oldCount>0);assert.equal(weather,1);
 await chooseRegion(h,'CH','SG');
 assert.equal(boundaryCalls(h).length,oldCount+1,'Opening the chooser borrows one selected-region catalogue, not eleven');
 assert.deepEqual([...new Set(boundaryCalls(h).map(call=>requestedRegion(h,call)))],['CH:SG']);
 assert.equal(preview(h).selectionPreview,true);assert.equal(preview(h).territory.region,'SG');
 assert.equal(preview(h).boundaryCatalogue.data.source.id,body.source.id);
 const names=preview(h).boundaryCatalogue.data.entries.map(entry=>[entry.id,entry.name,entry.category]);
 assert.deepEqual(names,[['64','Wannachopf','Jagdgebiet'],['56','Valens','Jagdgebiet']]);
 for(const entry of body.entries)assert.ok(h.google.boundaries.some(line=>line.key===keyFor(body,entry.id)));
 assert.equal(h.google.boundaries.some(line=>line.role==='active'||line.role==='own'),false,'The regional preview does not show a private active boundary');
 assert.equal(top(h).value,'original');assert.equal(weatherCalls(h).length,weather);assert.equal(puts(h).length,0);assert.deepEqual(value,before);
});

test('Browsing LU and ZH loads one matching region each while own SG records and weather remain untouched',async t=>{
 const sg=stGallenCatalogue(),zh=catalogue(),lu=catalogue({region:'LU'}),value=settings(),before=structuredClone(value),h=await fixture(t,{main:true,value,body:sg,catalogues:[zh,lu],automatic:true});
 await chooseRegion(h,'CH','SG');const weather=weatherCalls(h).length;
 for(const body of [lu,zh]){
  const select=h.container.querySelector('select[aria-label="Region wählen"]'),count=boundaryCalls(h).length;
  await h.act(()=>propsOf(select).onChange({target:{value:body.source.id}}));
  assert.equal(boundaryCalls(h).length,count+1);assert.equal(requestedRegion(h,boundaryCalls(h).at(-1)),'CH:'+body.source.region);
  assert.equal(preview(h).territory.region,body.source.region);assert.equal(preview(h).selectionPreview,true);
  assert.equal(preview(h).boundaryCatalogue.data.source.id,body.source.id);
  if(body===zh)assert.equal(preview(h).boundaryCatalogue.data.completeness.referenceAreas,0);
  assert.ok(h.google.boundaries.length>0);assert.ok(h.google.boundaries.every(line=>line.key.startsWith('official:'+body.source.id+':')));
  assert.equal(top(h).value,'original');assert.equal(weatherCalls(h).length,weather);assert.equal(puts(h).length,0);assert.deepEqual(value,before);
 }
 assert.equal(h.container.querySelector('[aria-label="Wind und Temperatur"]'),null);
});

test('Tapping original Valens commits one own map copy before its weather starts and preserves all old private entries',async t=>{
 const body=stGallenCatalogue(),value=settings(),before=structuredClone(value),h=await fixture(t,{main:true,value,body,automatic:true});
 const old=weatherCalls(h).at(-1);assert.ok(old);await chooseRegion(h,'CH','SG');const navigationCount=h.navigations.length,weatherCount=weatherCalls(h).length;
 await h.act(()=>h.google.onBoundary(keyFor(body,'56')));
 assert.equal(h.navigations.length,navigationCount+1);const job=h.navigations.at(-1),target=job.href.query.revier;assert.notEqual(target,'original');
 assert.equal(top(h).value,'original');assert.equal(weatherCalls(h).length,weatherCount);assert.equal(puts(h).length,0);
 assert.equal(h.container.querySelector('[aria-label="Ausgewählte Reviergrenze"]'),null,'A direct tap opens no extra choice window');
 await h.act(()=>job.resolve(true));assert.equal(top(h).value,'original');assert.equal(weatherCalls(h).length,weatherCount,'A resolved push alone does not load target weather');
 await h.route(job.href.query);assert.equal(top(h).value,target);const selected=preview(h).territory;
 assert.equal(selected.name,'Valens');assert.equal(selected.country,'CH');assert.equal(selected.region,'SG');assert.equal(selected.boundarySource.featureId,'56');assert.equal(selected.boundarySource.sourceId,body.source.id);
 assert.deepEqual(selected.boundary,body.entries.find(entry=>entry.id==='56').boundary);assert.deepEqual(selected.facilities,[]);assert.deepEqual(selected.observations,[]);
 const current=weatherCalls(h).at(-1);assert.notEqual(current,old);assert.equal(old.options.signal.aborted,true);
 const expected=dataLoader('lib/revier-weather.js').getRevierWeatherPoint(selected);assert.deepEqual(JSON.parse(current.options.body),expected);assert.notDeepEqual(JSON.parse(current.options.body),JSON.parse(old.options.body));
 await h.respond(old,forecast(old,-12));await h.respond(current,forecast(current,12));assert.match(h.container.querySelector('button[aria-label="Wind & Wetter"]').title,/12 Grad/);
 assert.equal(puts(h).length,0);assert.deepEqual(value,before);
 await h.click('Im Konto speichern');assert.equal(puts(h).length,1);const sent=JSON.parse(puts(h)[0].options.body);
 assert.equal(sent.activeId,target);assert.deepEqual(sent.territories.filter(entry=>entry.id!==target),h.core.normalizeRevierSettings(before).territories);
 assert.equal(sent.territories.filter(entry=>entry.id===target).length,1);assert.equal(sent.territories.find(entry=>entry.id===target).boundarySource.featureId,'56');assert.deepEqual(value,before);
});
