// Real Main/Canvas and hooks. Reuse only the existing isolated fixture, without
// registering its inspection tests. No provider, SDK, account or database access.
const {openLegend}=require('./helpers/revier-legend.cjs');
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{createRequire}=require('node:module');
const file=path.join(__dirname,'test-revier-map-territory-choice.cjs'),source=fs.readFileSync(file,'utf8'),end=source.indexOf('\ntest(');
assert(end>0&&!source.slice(0,end).includes('\ntest('),'Only the isolated fixture may be reused');
const fixtureModule={exports:{}};
new Function('require','module','exports',source.slice(0,end)+'\nmodule.exports={fixture,commit,forecast,catalogue,own,settings,polygon,keyFor,propsOf,selection,top,weatherCalls,puts,deferred,exact,stGallenCatalogue,chooseRegion,A,B};\n')(createRequire(file),fixtureModule,fixtureModule.exports);
const{fixture,commit,forecast,catalogue,own,settings,polygon,keyFor,propsOf,selection,top,weatherCalls,puts,deferred,exact,stGallenCatalogue,chooseRegion,A,B}=fixtureModule.exports;
const noWindow=h=>{assert.equal(selection(h),null,'A direct territory tap has no selection window');assert.equal(h.container.querySelector('[role="dialog"]'),null);assert.equal(h.container.querySelector('input[aria-label="Name im Revierkonto"]'),null);assert.equal([...h.container.querySelectorAll('button')].some(b=>b.textContent.trim()==='Dieses Revier öffnen'),false)};
async function frame(h,key=keyFor(h.body)){
 if(!h.google.boundaries.some(n=>n.key===key)){const entry=key.startsWith('own:')?(h.canvases.at(-1)?.territories||h.props.territories).find(n=>key==='own:'+n.id):h.body.entries.find(n=>key===keyFor(h.body,n.id));assert(entry?.boundary);const p=entry.boundary.coordinates[0][0];await h.act(()=>h.google.onViewChange({...h.google.view,center:[p[0]+.005,p[1]+.005]}))}
 assert(h.google.boundaries.some(n=>n.key===key),'A natural tap needs a drawn feature');
}
async function tap(h,key=keyFor(h.body)){await frame(h,key);await h.act(()=>h.google.onBoundary(key))}
async function svgReady(t){const h=await fixture(t,{google:false});await h.click('Nur Grenzen anzeigen');const menu=await openLegend(h);assert(menu);await h.act(()=>propsOf(menu).onChange({target:{value:keyFor(h.body)}}));assert(selection(h));assert.equal(h.choices.length,0,'Explicit legend inspection stays separate from direct map selection');await h.click('Reviergrenze schliessen');return h}
const svgLine=h=>{const line=h.container.querySelector('path[aria-label="Amtliches Grenzobjekt: Synthetic target"]');assert(line);return line};

test('One Google tap invokes the exact validated territory callback without opening a choice window',async t=>{const job=deferred(),chosen=[],h=await fixture(t,{initial:{onChooseTerritory:entry=>{chosen.push(entry);return job.promise}}});await tap(h);noWindow(h);assert.equal(chosen.length,1);const p=chosen[0];assert.equal(p.country,'CH');assert.equal(p.region,'ZH');assert.equal(p.entry.id,'1');assert(p.dataset.entries.includes(p.entry));assert(Object.isFrozen(p.entry));assert.deepEqual(p.entry.boundary,h.body.entries[0].boundary);assert.equal(p.dataset.accountKey,A);const current=h.google.onBoundary;await h.act(()=>{current(keyFor(h.body));current(keyFor(h.body,'2'))});assert.equal(chosen.length,1,'One pending selection owns the action');await h.act(()=>job.resolve(true));noWindow(h);assert.equal(puts(h).length,0)});

test('One tap on another saved boundary uses its own callback and opens no official copy flow',async t=>{const h=await fixture(t);await tap(h,'own:saved-two');noWindow(h);assert.deepEqual(h.ownChoices,['saved-two']);assert.equal(h.choices.length,0);assert.equal(puts(h).length,0)});

for(const mode of ['pointer','keyboard'])test(`A natural SVG ${mode} selects the territory directly without imagery or a second action`,async t=>{const h=await svgReady(t),line=svgLine(h);await h.act(()=>mode==='pointer'?line.dispatchEvent(new h.dom.window.MouseEvent('click',{bubbles:true})):propsOf(line).onKeyDown({key:'Enter',preventDefault(){}}));noWindow(h);assert.equal(h.choices.length,1);assert.equal(h.choices[0].entry.id,'1');assert.equal(h.container.querySelectorAll('svg image').length,0)});

for(const gesture of ['drag','pinch'])test(`An SVG ${gesture} followed by a browser click does not select a territory`,async t=>{const h=await svgReady(t),canvas=h.container.querySelector('svg.surface');assert(canvas);const event=(type,id,x,y,primary=id===41)=>{const e=new h.dom.window.Event(type,{bubbles:true,cancelable:true});Object.assign(e,{pointerId:id,pointerType:'touch',button:0,isPrimary:primary,clientX:x,clientY:y});canvas.dispatchEvent(e)};await h.act(()=>event('pointerdown',41,170,300));if(gesture==='pinch')await h.act(()=>event('pointerdown',93,230,300,false));await h.act(()=>event('pointermove',41,gesture==='pinch'?150:200,300));await h.act(()=>event('pointerup',41,gesture==='pinch'?150:200,300));if(gesture==='pinch')await h.act(()=>event('pointerup',93,230,300,false));await h.act(()=>svgLine(h).dispatchEvent(new h.dom.window.MouseEvent('click',{bubbles:true})));noWindow(h);assert.equal(h.choices.length,0);await h.act(()=>{event('pointerdown',41,195,320);event('pointerup',41,195,320)});await h.act(()=>svgLine(h).dispatchEvent(new h.dom.window.MouseEvent('click',{bubbles:true})));assert.equal(h.choices.length,1,'A new unmoved tap remains usable')});

test('Main keeps the old map until the real URL commit, then shows the new boundary and its matching weather',async t=>{const value=settings({territories:[own({region:'ZH'})]}),before=structuredClone(value),h=await fixture(t,{main:true,value,automatic:true}),oldWeather=weatherCalls(h).at(-1);assert(oldWeather);await h.respond(oldWeather,forecast(oldWeather,3));await tap(h);noWindow(h);assert.equal(h.navigations.length,1);const job=h.navigations[0],target=job.href.query.revier;assert.notEqual(target,'original');assert.equal(top(h).value,'original');assert.deepEqual(h.google.boundaries.find(n=>n.role==='active').geometry,own().boundary);assert.equal(job.href.query.q,'retain');assert.equal(job.href.query.filter,'context');assert.equal(puts(h).length,0);await h.act(()=>job.resolve(true));noWindow(h);assert.equal(top(h).value,'original','A resolved push alone is not a committed URL');assert.equal(h.canvases.at(-1).disabled,true);assert(weatherCalls(h).every(c=>c===oldWeather||c.options.body===oldWeather.options.body));await h.route(job.href.query);noWindow(h);assert.equal(top(h).value,target);assert.deepEqual(h.google.boundaries.find(n=>n.role==='active').geometry,h.body.entries[0].boundary);const fresh=weatherCalls(h).at(-1);assert.notEqual(fresh,oldWeather);assert.equal(oldWeather.options.signal.aborted,true);assert.deepEqual(JSON.parse(fresh.options.body),{lat:47.01,lon:8});await h.respond(oldWeather,forecast(oldWeather,-12));assert.doesNotMatch(exact(h.container,'Wind & Wetter').title,/-12 Grad/);await h.respond(fresh,forecast(fresh,13));assert.match(exact(h.container,'Wind & Wetter').title,/13 Grad/);assert.equal(puts(h).length,0);await h.click('Im Konto speichern');const sent=JSON.parse(puts(h)[0].options.body);assert.equal(sent.activeId,target);assert.deepEqual(sent.territories.filter(n=>n.id!==target),h.core.normalizeRevierSettings(before).territories);assert.deepEqual(value,before)});

test('A rejected direct selection keeps the old territory and a new tap retries the same one local copy',async t=>{const h=await fixture(t,{main:true});await tap(h);noWindow(h);const first=h.navigations[0],target=first.href.query.revier;await h.act(()=>first.resolve(false));noWindow(h);assert.equal(top(h).value,'original');assert.deepEqual(h.google.boundaries.find(n=>n.role==='active').geometry,own().boundary);assert(h.container.querySelector('[role="alert"]'));await tap(h);noWindow(h);const retry=h.navigations[1];assert.equal(retry.href.query.revier,target);await commit(h,retry);noWindow(h);assert.equal(top(h).value,target);assert.equal([...top(h).options].filter(n=>n.value===target).length,1);assert.equal(puts(h).length,0)});

test('A directly tapped owned long-name source feature preserves its changed geometry, private records and custom name',async t=>{const name='Synthetic long source name '.repeat(4).trim(),body=catalogue({rows:[{id:'1',name,kind:'territory',status:'ready'}]}),copy=own({id:'existing',name:'My private target',country:'CH',region:'ZH',boundary:polygon(8.2),boundarySource:{...body.entries[0].boundarySource,changed:true}}),h=await fixture(t,{main:true,body,zhRecords:[['1',name,1]],value:settings({territories:[own({region:'ZH'}),copy]})});await tap(h);noWindow(h);assert.equal(h.navigations[0].href.query.revier,'existing');await commit(h,h.navigations[0]);noWindow(h);assert.equal(top(h).value,'existing');assert.deepEqual(h.canvases.at(-1).territory,h.core.normalizeRevierSettings(settings({territories:[own(),copy]})).territories[1]);assert.equal([...top(h).options].filter(n=>n.value&&!n.value.startsWith(':')).length,2);assert.equal(puts(h).length,0)});

test('A directly tapped saved territory commits without adding a duplicate or silently saving',async t=>{const copy=own({id:'saved-two',name:'Saved target',boundary:polygon(8.1)}),value=settings({territories:[own(),copy]}),h=await fixture(t,{main:true,value,body:stGallenCatalogue()});await tap(h,'own:saved-two');noWindow(h);assert.equal(h.navigations[0].href.query.revier,'saved-two');await commit(h,h.navigations[0]);noWindow(h);assert.equal(top(h).value,'saved-two');assert.deepEqual(h.google.boundaries.find(n=>n.role==='active').geometry,copy.boundary);assert.equal(puts(h).length,0)});

test('An already active official feature is a direct no-op without a window, route or dirty save',async t=>{const body=catalogue(),h=await fixture(t,{main:true,body,value:settings({territories:[own({country:'CH',region:'ZH',boundary:body.entries[0].boundary,boundarySource:body.entries[0].boundarySource})]})});await tap(h);noWindow(h);assert.equal(h.navigations.length,0);assert.equal(top(h).value,'original');assert.equal(puts(h).length,0);assert.equal([...h.container.querySelectorAll('button')].some(n=>n.getAttribute('aria-label')==='Im Konto speichern'),false)});

test('Long official names receive a clear bounded account label without a name window or truncating the source',async t=>{const name='Synthetic long official name '.repeat(4).trim(),body=catalogue({rows:[{id:'123',name,kind:'territory',status:'ready'}]}),h=await fixture(t,{main:true,body,zhRecords:[['123',name,1]]});await tap(h,keyFor(body,'123'));noWindow(h);const job=h.navigations[0];assert(job);await commit(h,job);noWindow(h);const current=h.canvases.at(-1).territory;assert.equal(current.name,'Revier CH-ZH 123');assert.equal(current.boundarySource.featureId,'123');assert.deepEqual(current.boundary,body.entries[0].boundary);assert.equal(body.entries[0].name,name);assert.equal(puts(h).length,0)});

for(const limit of ['full','ambiguous'])test(`A ${limit} account keeps its current map and shows a nonmodal selection error`,async t=>{const body=catalogue(),proof=body.entries[0].boundarySource,areas=limit==='full'?Array.from({length:10},(_,i)=>own({id:i?'own-'+i:'original',region:'ZH'})):[own({region:'ZH'}),own({id:'copy1',country:'CH',region:'ZH',boundarySource:proof}),own({id:'copy2',country:'CH',region:'ZH',boundarySource:proof})],h=await fixture(t,{main:true,body,value:settings({territories:areas})});await tap(h);noWindow(h);assert.equal(h.navigations.length,0);assert.equal(top(h).value,'original');assert.match(h.container.textContent,limit==='full'?/bereits zehn eigene Reviere/:/mehrere eigene Kopien/);assert(h.container.querySelector('[role="alert"]'));assert.equal(puts(h).length,0)});

test('A tap on a protected area never changes territory and unsupported geometry is not selectable',async t=>{const body=catalogue({region:'LU',rows:[{id:'11',name:'Synthetic protected',kind:'federal-ban',status:'ready'},{id:'12',name:'Synthetic unsupported',kind:'territory',status:'unsupported'}]}),h=await fixture(t,{main:true,body});await tap(h,keyFor(body,'11'));assert(selection(h));assert.match(selection(h).textContent,/kein Jagdrevier|keine Revierübernahme/);assert.equal(h.navigations.length,0);assert.equal(top(h).value,'original');assert.equal(h.google.boundaries.some(n=>n.key===keyFor(body,'12')),false);await h.act(()=>h.google.onBoundary(keyFor(body,'12')));assert.equal(h.navigations.length,0);assert.equal(puts(h).length,0)});

for(const transition of ['raw-url','account','scope','disabled','external-panel','logout','unmount'])test(`A retained direct map tap is inert after ${transition}`,async t=>{const h=await fixture(t);await frame(h);const held=h.google.onBoundary,invoke=()=>held(keyFor(h.body));if(transition==='raw-url')h.path(h.router.asPath+'#retired');else if(transition==='account')await h.render({accountKey:B},invoke);else if(transition==='scope')await h.render({scopeKey:{}},invoke);else if(transition==='disabled')await h.render({disabled:true},invoke);else if(transition==='external-panel')await h.render({externalPanelOpen:true},invoke);else if(transition==='logout')await h.act(()=>h.dom.window.dispatchEvent(new h.dom.window.Event('jagdlatein-logout')));else await h.unmount();await h.act(invoke);assert.equal(h.choices.length+h.ownChoices.length,0);assert.equal(puts(h).length,0)});

test('Layer hiding, placing, and replacing the direct callback retire old tap actions',async t=>{const h=await fixture(t);await frame(h);const held=h.google.onBoundary;await h.click('Kartenwerkzeuge');const label=[...h.container.querySelectorAll('label')].find(n=>n.textContent.includes('Amtliche Grenzobjekte')),input=label?.querySelector('input');assert(input);await h.act(()=>propsOf(input).onChange({target:{checked:false}}));await h.act(()=>held(keyFor(h.body)));assert.equal(h.choices.length,0);await h.act(()=>propsOf(input).onChange({target:{checked:true}}));await h.click('Kartenwerkzeuge');await h.click('Neuen Eintrag auf der Karte anlegen');await h.act(()=>h.google.onBoundary(keyFor(h.body)));assert.equal(h.choices.length,0);await h.click('Neuen Eintrag auf der Karte anlegen');await frame(h);const old=h.google.onBoundary,chosen=[];await h.render({onChooseTerritory:p=>{chosen.push(p);return true}},()=>old(keyFor(h.body)));assert.equal(h.choices.length+chosen.length,0);await tap(h);noWindow(h);assert.equal(chosen.length,1)});

test('Late failure of a retired direct choice cannot cover or lock the next scope',async t=>{const pending=deferred(),chosen=[],h=await fixture(t,{initial:{onChooseTerritory:p=>{chosen.push(p);return chosen.length===1?pending.promise:true}}});await tap(h);noWindow(h);await h.render({scopeKey:{}});await tap(h,keyFor(h.body,'2'));noWindow(h);assert.equal(chosen.length,2);await h.act(()=>pending.reject(Error('Retired selection failure')));noWindow(h);assert.equal(h.container.textContent.includes('Retired selection failure'),false);assert.equal(h.container.querySelector('[data-revier-map-selection-status][role="alert"]'),null)});

test('A direct country change commits its exact country, region and geometry without a setup window',async t=>{const body=catalogue({country:'AT',region:'V'}),h=await fixture(t,{main:true,body,value:settings(),catalogues:[stGallenCatalogue()]});assert.equal(h.canvases.at(-1).territory.country,'CH');assert.equal(h.canvases.at(-1).territory.region,'SG');await chooseRegion(h,'AT','V');await tap(h);noWindow(h);await commit(h,h.navigations[1]);noWindow(h);const chosen=h.canvases.at(-1).territory;assert.equal(chosen.country,'AT');assert.equal(chosen.region,'V');assert.deepEqual(chosen.boundary,body.entries[0].boundary);assert.equal(puts(h).length,0)});

test('A direct choice from a bare GPS map keeps the selected boundary centred after the URL commits',async t=>{const h=await fixture(t,{main:true,query:{},granted:true});assert.equal(h.gps.length,1);await h.act(()=>h.gps[0].success({coords:{latitude:47.1,longitude:8.3,accuracy:10},timestamp:Date.now()}));await tap(h);noWindow(h);const job=h.navigations[0];await h.act(()=>job.resolve(true));assert.equal(h.gps.length,1);await h.route(job.href.query);noWindow(h);assert.equal(h.gps.length,1);assert.equal(h.canvases.at(-1).autoLocateGranted,false);assert.deepEqual(h.google.boundaries.find(n=>n.role==='active').geometry,h.body.entries[0].boundary);assert.equal(puts(h).length,0)});


test('A failed direct callback offers a compact retap retry without reopening an inspection window',async t=>{let attempts=0;const h=await fixture(t,{initial:{onChooseTerritory:()=>{attempts++;if(attempts===1)return false;if(attempts===2)throw Error('Synthetic direct failure');return true}}});await tap(h);noWindow(h);assert.equal(attempts,1);assert(h.container.querySelector('[data-revier-map-selection-status][role="alert"]'));await tap(h);noWindow(h);assert.equal(attempts,2);assert.match(h.container.querySelector('[data-revier-map-selection-status][role="alert"]').textContent,/Synthetic direct failure/);await tap(h);noWindow(h);assert.equal(attempts,3);assert.equal(h.container.querySelector('[data-revier-map-selection-status][role="alert"]'),null);assert.equal(puts(h).length,0)});

const hitList = h => h.container.querySelector('[data-revier-boundary-hits]');
function sharedEdge() {
  const body = catalogue();
  body.entries[1].boundary = polygon(8.01);
  return body;
}

test('Shared district edge holds both choices without saving, moving, locating or refreshing the weather', async t => {
  const body = sharedEdge(), h = await fixture(t, { body });
  await frame(h);
  const camera = h.google.view, calls = h.calls.length;
  await h.act(() => h.google.onBoundary(keyFor(body, '2'), [8.01, 47.005]));
  assert.ok(hitList(h)); noWindow(h);
  assert.equal(h.choices.length + h.navigations.length, 0);
  assert.equal(h.calls.length, calls);
  assert.deepEqual(h.google.view, camera);
  const buttons = hitList(h).querySelectorAll(':scope > div:last-child > button');
  assert.deepEqual([...buttons].map(el => el.querySelector('strong').textContent), ['Synthetic target', 'Synthetic second']);
  const choose = propsOf(buttons[0]).onClick;
  await h.act(() => { choose(); choose(); });
  assert.equal(h.choices.length, 1);
  assert.equal(h.choices[0].entry.id, '1');
  assert.deepEqual(h.choices[0].entry.boundary, body.entries[0].boundary);
  assert.equal(hitList(h), null);
  assert.equal(puts(h).length + weatherCalls(h).length, 0);
});

test('Same-name private areas on top of each other have distinct labels and keep their own keys private', async t => {
  const copies = ['a', 'b'].map(id => own({ id: 'private-key-' + id, name: 'Weide', boundary: polygon(8.1) }));
  const h = await fixture(t, { initial: { territories: [own(), ...copies] } });
  await h.act(() => h.google.onViewChange({ center: [8.105, 47.005], zoom: 14 }));
  await h.act(() => h.google.onBoundary('own:private-key-b', [8.105, 47.005]));
  const list = hitList(h);
  assert.ok(list);
  assert.doesNotMatch(list.textContent, /private-key/);
  const choices = [...list.querySelectorAll('div:last-child > button')];
  assert.deepEqual(choices.map(button => button.querySelector('strong').textContent), ['Weide · CH–SG · 1', 'Weide · CH–SG · 2']);
  await h.act(() => choices[1].click());
  assert.deepEqual(h.ownChoices, ['private-key-b']);
  assert.equal(puts(h).length, 0);
});

test('Pan, parent lock, account replacement and unmount retire old shared-edge actions', async t => {
  const body = sharedEdge(), h = await fixture(t, { body });
  const ask = async () => {
    await frame(h);
    await h.act(() => h.google.onBoundary(keyFor(body), [8.01, 47.005]));
    assert.ok(hitList(h));
    return propsOf(hitList(h).querySelector(':scope > div:last-child > button')).onClick;
  };
  const old = await ask();
  await h.act(() => h.google.onViewChange({ ...h.google.view, center: [8.011, 47.005] }));
  assert.equal(hitList(h), null);
  await h.act(old);
  const lock = await ask();
  await h.render({ disabled: true }, lock);
  await h.render({ disabled: false }, lock);
  assert.equal(hitList(h), null);
  const gone = await ask();
  await h.render({ accountKey: B }, gone);
  assert.equal(hitList(h), null);
  await h.unmount();
  old(); lock(); gone();
  assert.equal(h.choices.length + h.ownChoices.length + puts(h).length, 0);
});

test('SVG handles a surface-retargeted touch, explicit outline choice and keyboard activation separately', async t => {
  const body = catalogue();
  body.entries[1].boundary = polygon(8);
  const h = await fixture(t, { google: false, body });
  await h.click('Nur Grenzen anzeigen');
  const menu = await openLegend(h);
  await h.act(() => propsOf(menu).onChange({ target: { value: keyFor(body) } }));
  await h.click('Reviergrenze schliessen');
  const path = svgLine(h), svg = path.ownerSVGElement;
  for (const element of [path, svg]) {
    await h.act(() => element.dispatchEvent(new h.dom.window.MouseEvent('click', { bubbles: true, detail: 1, clientX: 195, clientY: 320 })));
    assert.ok(hitList(h)); assert.equal(h.choices.length, 0);
    await h.act(() => hitList(h).dispatchEvent(new h.dom.window.KeyboardEvent('keydown', { bubbles: true, key: 'Escape' })));
    assert.equal(hitList(h), null);
  }
  await h.act(() => path.dispatchEvent(new h.dom.window.KeyboardEvent('keydown', { bubbles: true, key: 'Enter' })));
  assert.equal(hitList(h), null); assert.equal(h.choices.length, 1);
  assert.equal(h.choices[0].entry.id, '1');
});

test('A denied GPS notice keeps the shared-edge choice open through footer and map remeasurement', async t => {
  const body = sharedEdge(), h = await fixture(t, { body, granted: true });
  const map = h.container.querySelector('[data-revier-map]');
  const footer = map.querySelector('footer');
  const canvas = map.querySelector('[aria-label^="Revierkarte verschieben"]');
  const notice = () => footer.querySelector('[data-revier-gps-notice]');
  // Fixed available height. The footer occupies normal flow, so the map
  // resizes one layout pass after a change to its measured footer inset.
  const rect = height => ({ left: 0, top: 0, width: 390, height, right: 390, bottom: height });
  map.getBoundingClientRect = () => rect(684);
  footer.getBoundingClientRect = () => rect(notice() ? 100 : 44);
  canvas.getBoundingClientRect = () => rect(684 - (parseFloat(map.style.getPropertyValue('--map-attribution-height')) || 44));
  const resize = () => h.act(() => h.dom.window.dispatchEvent(new h.dom.window.Event('resize')));

  await h.act(() => map.querySelector('[aria-label="Mein Standort anzeigen"]').click());
  assert.equal(h.gps.length, 1);
  await h.act(() => h.gps[0].error({ code: 1 }));
  await resize();
  await resize();
  assert.ok(notice());
  assert.equal(map.style.getPropertyValue('--map-canvas-height'), '584px');

  await frame(h);
  await h.act(() => h.google.onBoundary(keyFor(body), [8.01, 47.005]));
  assert.ok(hitList(h));
  await resize();
  await resize();
  assert.ok(hitList(h), 'Opening the choices must not resize the camera and invalidate them');
  assert.ok(notice());
  assert.equal(map.style.getPropertyValue('--map-canvas-height'), '584px');
  assert.equal(h.choices.length + h.ownChoices.length + puts(h).length + weatherCalls(h).length, 0);
  await h.act(() => hitList(h).lastElementChild.querySelector('button').click());
  assert.equal(h.choices.length, 1);
  assert.equal(h.gps.length, 1);
  assert.equal(puts(h).length + weatherCalls(h).length, 0);
});
