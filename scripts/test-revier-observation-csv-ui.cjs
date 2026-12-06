// Real MeinRevier/ReactDOM with synthetic own HTTP and local download doubles.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{createRequire}=require('node:module');
const file=path.join(__dirname,'test-revier-map-territory-choice.cjs'),source=fs.readFileSync(file,'utf8'),end=source.indexOf('\ntest('),m={exports:{}};
assert(end>0);new Function('require','module','exports',source.slice(0,end)+'\nmodule.exports={fixture,own,settings,propsOf,puts};\n')(createRequire(file),m,m.exports);
const {fixture,own,settings,propsOf,puts}=m.exports;
let downloadFixture=0;
const STAMP='2026-12-06T16:01:02.345Z';
const sighting=(extra={})=>({id:'same',species:'Selected private sighting',count:2,observedAt:STAMP,position:[9.123,47.456],note:'Selected private note',...extra});
const value=()=>settings({territories:[own({observations:[sighting()]}),own({id:'other',name:'OTHER_PRIVATE_AREA',observations:[sighting({species:'OTHER_PRIVATE_SPECIES',note:'OTHER_PRIVATE_NOTE'})]})]});
const button=h=>{const node=[...h.container.querySelectorAll('button')].find(n=>n.textContent.trim()==='Sichtungen herunterladen');assert.ok(node);return node};
async function ready(t,extra={}){
 const h=await fixture(t,{main:true,google:false,query:{ansicht:'einrichtungen',revier:'original',q:'keep'},value:value(),...extra});
 const blobs=[],links=[],revoked=[],urls=[],prefix='blob:synthetic-csv-'+(++downloadFixture)+'-';let duringCreate=null;
 t.mock.method(URL,'createObjectURL',blob=>{blobs.push(blob);const url=prefix+blobs.length;urls.push(url);duringCreate?.();return url});
 // Cleanup from an earlier fixture may finish later. URL identities stay
 // unique, and each fixture observes only its own simulated resources.
 t.mock.method(URL,'revokeObjectURL',url=>{if(url.startsWith(prefix))revoked.push(url)});
 t.mock.method(h.dom.window.HTMLAnchorElement.prototype,'click',function(){links.push({href:this.href,download:this.download,connected:this.isConnected})});
 return Object.assign(h,{blobs,links,revoked,urls,onCreate(fn){duringCreate=fn}});
}
test('Explicit CSV download contains only the current territory and neither saves nor opens another window',async t=>{
 const h=await ready(t),calls=h.calls.length,before=value();await h.act(()=>button(h).click());
 assert.equal(h.blobs.length,1);assert.equal(h.blobs[0].type,'text/csv;charset=utf-8;header=present');assert.equal(h.links.length,1);assert.equal(h.links[0].download,'jagdlatein-sichtungen.csv');assert.equal(h.links[0].connected,true);
 const raw=await h.blobs[0].text();for(const text of ['Selected private sighting','Selected private note',STAMP,'47.456','9.123'])assert(raw.includes(text));assert.doesNotMatch(raw,/OTHER_PRIVATE|Private seat|Private original note|accountKey|example\.invalid/);
 assert.match(h.container.textContent,/CSV-Datei mit den aktuellen Sichtungen vorbereitet/);assert.equal(h.container.querySelectorAll('[role="dialog"]').length,0);assert.equal(h.container.querySelectorAll('a[download]').length,0);assert.equal(h.calls.length,calls);assert.equal(puts(h).length,0);assert.deepEqual(before,value());
});
for(const state of ['raw-query','raw-hash','new-territory','new-view','logout','unmount'])test(`A retained CSV action cannot export after ${state}`,async t=>{
 const h=await ready(t),held=propsOf(button(h)).onClick,invoke=()=>held();
 if(state==='raw-query')h.path(h.router.asPath+'&changed=1');
 else if(state==='raw-hash')h.path(h.router.asPath+'#retired');
 else if(state==='new-territory')await h.route({ansicht:'einrichtungen',revier:'other'},invoke);
 else if(state==='new-view')await h.route({revier:'original'},invoke);
 else if(state==='logout')await h.act(()=>h.dom.window.dispatchEvent(new h.dom.window.Event('jagdlatein-logout')));
 else await h.unmount();
 await h.act(invoke);assert.equal(h.blobs.length,0);assert.equal(h.links.length,0);assert.equal(puts(h).length,0);
 if(state==='new-territory'){await h.act(()=>button(h).click());const raw=await h.blobs[0].text();assert(raw.includes('OTHER_PRIVATE_SPECIES'));assert(!raw.includes('Selected private sighting'));}
});
test('Address retirement during URL preparation stops the click while cleanup can still revoke the temporary URL',async t=>{
 const h=await ready(t);h.onCreate(()=>h.path(h.router.asPath+'#changed'));await h.act(()=>button(h).click());
 assert.equal(h.blobs.length,1);assert.equal(h.links.length,0);assert.equal(h.container.querySelectorAll('a[download]').length,0);assert.equal(puts(h).length,0);
 await new Promise(resolve=>setTimeout(resolve,1100));assert.deepEqual(h.revoked,h.urls);
});
test('Empty sightings omit the export control without inventing a blank download',async t=>{
 const h=await ready(t,{value:settings({territories:[own()]})});assert.equal([...h.container.querySelectorAll('button')].some(n=>n.textContent.trim()==='Sichtungen herunterladen'),false);assert.equal(h.blobs.length,0);assert.equal(puts(h).length,0);
});
test('An edited current sighting supersedes the old export callback before render and exports the new draft only explicitly',async t=>{
 const h=await ready(t),held=propsOf(button(h)).onClick;
 const row=[...h.container.querySelectorAll('li')].find(n=>n.textContent.includes('Selected private sighting'));
 const edit=[...row.querySelectorAll('button')].find(n=>n.textContent==='Bearbeiten');assert(edit);await h.act(()=>edit.click());
 const form=h.container.querySelector('#revier-pin-title').closest('section').querySelector('form');assert(form);
 const label=[...form.querySelectorAll('label')].find(n=>n.textContent.startsWith('Kommentar'));assert(label);const note=label.querySelector('textarea');assert(note);
 await h.act(()=>propsOf(note).onChange({target:{value:'Changed current draft note'}}));
 await h.act(()=>{propsOf(form).onSubmit({preventDefault(){}});held()});assert.equal(h.blobs.length,0);assert.equal(puts(h).length,0);
 await h.act(()=>button(h).click());const raw=await h.blobs[0].text();assert(raw.includes('Changed current draft note'));assert(!raw.includes('Selected private note'));assert(raw.includes(STAMP));assert.equal(puts(h).length,0);
 const stale=propsOf(button(h)).onClick;await h.click('Im Konto speichern');assert.equal(puts(h).length,1);const count=h.blobs.length;await h.act(()=>stale());assert.equal(h.blobs.length,count);assert.equal(button(h).disabled,true);
});
