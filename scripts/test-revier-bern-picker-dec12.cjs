// Actual legacy Picker ReactDOM/StrictMode with the pinned Bern catalogue.
// Deferred same-origin fetch/account/DOM doubles only; no provider, DB or GPS.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{createRequire}=require('node:module');
const {createLoader}=require('./helpers/project-module.cjs');
const fixtureFile=path.join(__dirname,'test-revier-boundary-lifecycle.cjs'),fixtureText=fs.readFileSync(fixtureFile,'utf8'),end=fixtureText.indexOf('\ntest(');assert.ok(end>0&&!fixtureText.slice(0,end).includes('\ntest('));
const fixtureModule={exports:{}};new Function('require','module','exports','__dirname',fixtureText.slice(0,end)+'\nmodule.exports={fixture,propsOf,accountKey};')(createRequire(fixtureFile),fixtureModule,fixtureModule.exports,__dirname);
const {fixture,propsOf,accountKey}=fixtureModule.exports,load=createLoader(),server=load('lib/revier-boundaries-server.js');
const profile={country:'CH',region:'BE'},own={id:'bern',...profile};
async function body(){return{...await server.getOfficialBoundaryResponse(profile,{useCache:true,fetcher(){throw Error('No provider network');}}),accountKey};}
function loadButton(h){const nodes=[...h.dom.window.document.querySelectorAll('button')].filter(node=>/^(Verfügbare Reviere|Wildräume) abrufen$/.test(node.textContent));assert.equal(nodes.length,1);return nodes[0];}
const picker=h=>h.dom.window.document.querySelector('section[aria-labelledby="revier-official-picker"]');
const sourceSelect=h=>picker(h)?.querySelector('select:not([aria-label])');
async function begin(h){const before=h.requests.length;await h.call(propsOf(loadButton(h)).onClick);assert.equal(h.requests.length,before+1);return h.requests.at(-1);}
async function ready(t,extra={}){const h=await fixture(t,{territory:own,...extra}),request=await begin(h);await h.reply(request,await body());return h;}
function assertNoAdoption(h){assert.equal(h.selected.length,0);assert.equal([...h.dom.window.document.querySelectorAll('button')].some(node=>/Grenze zur Vorschau|Zur Importvorschau/.test(node.textContent)),false);assert.equal(!!h.dom.window.document.querySelector('.status h4'),false);}

test('The complete17 Bern Wildräume catalogue loads without error and offers only disabled management references',async t=>{
 const h=await ready(t),section=picker(h);assert.ok(section);assert.equal(!!section.querySelector('[role="alert"]'),false);
 assert.equal(section.querySelector('h3').textContent,'Wildräume Bern');assert.equal(loadButton(h).textContent,'Wildräume abrufen');
 const select=sourceSelect(h);assert.ok(select);const groups=[...select.querySelectorAll('optgroup')];assert.equal(groups.length,1);assert.equal(groups[0].label,'Wildräume · keine Revierübernahme');
 const rows=[...groups[0].querySelectorAll('option')],catalogue=(await body()).entries;
 assert.equal(rows.length,17);assert.ok(rows.every(node=>node.disabled));assert.deepEqual(rows.map(node=>node.value).sort(),catalogue.map(entry=>entry.id).sort());
 for(const row of rows){const entry=catalogue.find(value=>value.id===row.value);assert.ok(row.textContent.startsWith(entry.name+' · Wildraum'));assert.equal(/Grenze nicht darstellbar/.test(row.textContent),entry.id==='2');}
 assert.match(section.textContent,/17 Wildräume · keine Revierübernahme/);assert.match(section.textContent,/16 darstellbar · 1 nicht darstellbar/);assert.match(section.textContent,/1 nicht darstellbar/);
 assert.doesNotMatch(groups[0].textContent,/Schongebiet|Banngebiet/);assertNoAdoption(h);
 const request=h.requests[0],address=new URL(request.url,'https://example.invalid');assert.equal(address.pathname,'/api/revier/boundaries');assert.deepEqual([...address.searchParams],[['country','CH'],['region','BE']]);assert.equal(request.options.credentials,'same-origin');assert.equal(request.options.cache,'no-store');assert.equal(request.options.body,undefined);
});

test('A forged selection of any Bern reference never starts a detail fetch or an adoption preview',async t=>{
 const h=await ready(t),select=sourceSelect(h);assert.ok(select);const change=propsOf(select).onChange,before=h.requests.length;
 for(const id of ['1','2','17','18'])await h.call(change,{target:{value:id}});
 assert.equal(select.value,'');assert.equal(h.requests.length,before);assertNoAdoption(h);
});

for(const [name,mutate]of[
 ['missing original',value=>value.entries.pop()],['alias ID',value=>value.entries[0].id='01'],['renamed original',value=>value.entries[0].name+=' false'],['territory role',value=>value.entries[0].kind='territory'],
 ['unsupported state',value=>value.entries.find(entry=>entry.id==='2').status='ready'],['ready count',value=>value.completeness.ready=17],['reference count',value=>value.completeness.referenceAreas=16],
 ['protection count',value=>value.completeness.protectedAreas=17],['download receipt',value=>value.fetchedAt='2026-12-12T09:00:00.000Z'],['source metadata',value=>value.source.description+=' false'],
 ['object message',value=>value.message={private:'No rendered object'}],['oversized message',value=>value.message='x'.repeat(1001)],['extra root field',value=>value.privateNote='No private root field'],
])test(`Bern ${name} forgery fails closed`,async t=>{
 const h=await fixture(t,{territory:own}),request=await begin(h),incoming=structuredClone(await body());mutate(incoming);await h.reply(request,incoming);
 assert.ok(picker(h).querySelector('[role="alert"]'));assert.equal(!!sourceSelect(h),false);assertNoAdoption(h);
});

test('A refused Bern catalogue load preserves a single explicit retry without silently requesting again',async t=>{
 const h=await fixture(t,{territory:own}),first=await begin(h);
 await h.call(()=>first.resolve({ok:false,status:503,json:async()=>({message:'Synthetic unavailable Wildraum catalogue'})}));
 assert.match(picker(h).querySelector('[role="alert"]').textContent,/Synthetic unavailable/);assert.equal(h.requests.length,1);assertNoAdoption(h);
 const retry=await begin(h);await h.reply(retry,await body());assert.equal(!!picker(h).querySelector('[role="alert"]'),false);assert.equal(picker(h).querySelectorAll('optgroup option').length,17);assert.equal(h.requests.length,2);assertNoAdoption(h);
});

test('The original Chemnitz legacy picker retains19 territory rows and its separate disabled neutral reference',async t=>{
 const source=load('lib/revier-boundary-sources.js').getRevierBoundarySource('DE','SN'),original=JSON.parse(fs.readFileSync(path.join(__dirname,'fixtures/revier-sn-chemnitz-20260917.geojson'),'utf8'));
 const stamp='2026-12-11T18:00:00.000Z',parsed=server.parseOfficialBoundaries(original,stamp,source,{count:20,objectIdFieldName:'OBJECTID',objectIds:original.features.map(feature=>feature.properties.OBJECTID)});
 const incoming={available:true,source,fetchedAt:stamp,accountKey,completeness:parsed.completeness,entries:parsed.entries.map(({boundary,...entry})=>entry),message:'Original dated Chemnitz catalogue; no current rights confirmation.'};
 const h=await fixture(t,{territory:{id:'chemnitz',country:'DE',region:'SN'}}),request=await begin(h);await h.reply(request,incoming);
 assert.equal(!!picker(h).querySelector('[role="alert"]'),false);assert.equal(picker(h).querySelector('h3').textContent,'Amtliches Revier auswählen');
 const select=sourceSelect(h),groups=[...select.querySelectorAll('optgroup')];assert.deepEqual(groups.map(group=>group.label),['Reviere','Referenzflächen · keine Revierübernahme']);
 assert.equal(groups[0].querySelectorAll('option').length,19);assert.equal([...groups[0].querySelectorAll('option')].filter(node=>!node.disabled).length,15);
 assert.equal(groups[1].querySelectorAll('option').length,1);assert.equal(groups[1].querySelector('option').value,'15');assert.equal(groups[1].querySelector('option').disabled,true);assert.match(groups[1].textContent,/Chemnitz Zentrum · Referenzfläche/);assert.doesNotMatch(groups[1].textContent,/Schongebiet|Banngebiet|Wildraum/);
 await h.call(propsOf(select).onChange,{target:{value:'15'}});assert.equal(select.value,'');assert.equal(h.requests.length,1);assertNoAdoption(h);
});

for(const transition of ['account','region','raw-url','unmount'])test(`Old Bern load actions and unread responses stop after ${transition}`,async t=>{
 let guard=true;const h=await fixture(t,{territory:own,isCurrent:()=>guard}),held=propsOf(loadButton(h)).onClick,request=await begin(h);let reads=0;
 if(transition==='account')await h.render({accountKey:'22222222-2222-4222-8222-222222222222'});
 else if(transition==='region')await h.render({territory:{id:'zurich',country:'CH',region:'ZH'}});
 else if(transition==='raw-url'){const original=h.dom.window.location.pathname+h.dom.window.location.search;await h.render({isCurrent:()=>guard&&h.dom.window.location.pathname+h.dom.window.location.search+h.dom.window.location.hash===original});h.dom.window.history.replaceState({},'','/mein-revier#changed');}
 else await h.unmount();
 const count=h.requests.length;await h.call(held);await h.call(()=>request.resolve({ok:true,status:200,json:async()=>{reads++;return body();}}));
 assert.equal(reads,0);assert.equal(h.requests.length,count);assertNoAdoption(h);
});
