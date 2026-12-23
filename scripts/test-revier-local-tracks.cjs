// Synthetic records only. The default double models compound keys, serialized
// writes, rollback and late opens. For an additional run, set NODE_PATH to an
// isolated fake-indexeddb installation and JAGDLATEIN_TEST_TRACK_IDB=1.
const test = require('node:test'), assert = require('node:assert/strict');
const load = require('./helpers/project-module.cjs').createLoader();
const { localTracks, validTrack, trackLimit } = load('lib/revier-tracks.js');
const { REVIER_PHOTO_MAX_SAVED_BYTES } = load('lib/revier-photo-storage.js');
const account = '11111111-1111-4111-8111-111111111111';
const other = '22222222-2222-4222-8222-222222222222';
const current = () => true;
const photo = data => new Blob([data],{type:'image/jpeg'});
const find = (extra={}) => ({id:'first',day:'2026-12-20',label:'Fährte',note:'Privater Vermerk',position:[8.2,47.1],photo:null,...extra});
const read = (a=account,r='berg') => localTracks(a,r,current);
const add = (entry,a=account,r='berg') => localTracks(a,r,current,'add',entry);
const remove = entry => localTracks(account,'berg',current,'remove',entry);
const ids = items => items.map(row=>row.id);
const compound = row => [row.account,row.territory,row.id];

function memoryDB(options) {
  const state = { opens:0, closes:0, reads:0, writes:0, records: new Map(), pending:[] };
  const IDBKeyRange = { bound:(lower,upper)=>({lower,upper}) };
  function next() {
    if (state.active || !state.pending.length) return;
    const job=state.pending.shift();
    state.active=job;
    const data=new Map(state.records);
    function finish() {
      state.active=null;
      if (job.failed) job.tx.onabort?.();
      else {
        if (job.mode==='readwrite') state.records=data;
        options.beforeComplete?.();
        job.tx.oncomplete?.();
      }
      next();
    }
    const store={
      getAll({lower,upper},count) {
        assert.equal(count,31);
        assert.deepEqual(lower.slice(0,2),upper.slice(0,2));
        assert.equal(lower[2],''); assert.equal(upper[2],'\uffff');
        state.reads++;
        const req=job.read;
        queueMicrotask(()=>{
          if(job.failed) return;
          req.result=structuredClone(options.inject || [...data.values()].filter(row=>
            row.account===lower[0] && row.territory===lower[1] && row.id>=lower[2] && row.id<=upper[2]).slice(0,count));
          options.beforeRead?.();
          req.onsuccess?.();
          queueMicrotask(finish);
        });
        return req;
      },
      add(row) {
        assert.equal(job.mode,'readwrite');state.writes++;
        const key=JSON.stringify(compound(row));
        if (options.quota || data.has(key)) { job.tx.abort(); return; }
        data.set(key,structuredClone(row));
      },
      delete(key) {
        assert.equal(job.mode,'readwrite');state.writes++;
        data.delete(JSON.stringify(key));
      }
    };
    job.store=store;
    store.getAll(...job.range);
  }
  const db={
    close(){ state.closes++ },
    createObjectStore(name,{keyPath}) {
      assert.equal(name,'finds'); assert.deepEqual(keyPath,['account','territory','id']);
      state.created=true;
    },
    transaction(name,mode) {
      assert.equal(name,'finds');
      const job={mode};
      job.tx={
        abort(){ job.failed=true },
        objectStore(key) {
          assert.equal(key,name);
          return {
            getAll(...range) {
              job.range=range;
              job.read={};
              queueMicrotask(next);
              return job.read;
            },
            add:row=>job.store.add(row),
            delete:key=>job.store.delete(key)
          };
        }
      };
      state.pending.push(job);
      return job.tx;
    }
  };
  const indexedDB={open(name,version) {
    assert.equal(name,'jagdlatein-spuren-v1');assert.equal(version,1);state.opens++;
    if(options.denied) throw Error('Synthetic storage denied');
    const req={result:db,transaction:{abort:()=>{req.cancelled=true}}};
    queueMicrotask(()=>{
      if(options.blocked){ req.onblocked?.();queueMicrotask(()=>req.onsuccess?.());return; }
      if(!state.created) req.onupgradeneeded?.();
      if(req.cancelled){req.onerror?.();return}
      options.beforeOpen?.();
      req.onsuccess?.();
    });
    return req;
  }};
  return {indexedDB,IDBKeyRange,state};
}

function install(t,options) {
  let api;
  if(!options && process.env.JAGDLATEIN_TEST_TRACK_IDB==='1') {
    const { IDBFactory, IDBKeyRange }=require('fake-indexeddb');
    api={indexedDB:new IDBFactory(),IDBKeyRange};
  } else api=memoryDB(options||{});
  const originals=new Map();
  const forbidden=()=>assert.fail('No HTTP, browser storage or device access');
  const surface={indexedDB:api.indexedDB};
  for (const name of ['localStorage','sessionStorage','navigator']) Object.defineProperty(surface,name,{get:forbidden});
  for(const [key,value] of Object.entries({window:surface,IDBKeyRange:api.IDBKeyRange,fetch:forbidden})){
    originals.set(key,Object.getOwnPropertyDescriptor(globalThis,key));
    Object.defineProperty(globalThis,key,{value,writable:true,configurable:true});
  }
  t.after(()=>{for(const [key,desc] of originals) desc?Object.defineProperty(globalThis,key,desc):delete globalThis[key]});
  return api.state;
}

test('Track validation enforces calendar, label, note, position and prepared JPEG limits',()=>{
  assert.equal(trackLimit,30);
  assert.ok(validTrack(find({day:'2024-02-29',photo:photo(new Uint8Array(REVIER_PHOTO_MAX_SAVED_BYTES))})));
  for(const wrong of [
    {id:''},{id:'unsafe/path'},{day:'2026-02-29'},{label:' '},{label:'A'.repeat(81)},{label:'a\nb'},{note:'a'.repeat(241)},
    {position:[NaN,48]},{position:[181,0]},{position:[14,-91]},{position:[8]},{position:['8',46]},
    {photo:{}},{photo:photo('')},{photo:new Blob(['x'],{type:'image/png'})},{photo:photo(new Uint8Array(REVIER_PHOTO_MAX_SAVED_BYTES+1))}
  ]) assert.equal(validTrack(find(wrong)),false);
});

test('Invalid scope, operation, malformed record or expired caller never opens the local database',async t=>{
  const state=install(t,{});
  await assert.rejects(read('other'));
  await assert.rejects(read(account,'/berg'));
  await assert.rejects(localTracks(account,'berg',()=>false));
  await assert.rejects(localTracks(account,'berg',current,'purge'));
  await assert.rejects(add(find({day:'2026-11-31'})));
  await assert.rejects(remove(null));
  assert.equal(state.opens,0);
});

test('Matching ids in different accounts and territories stay independent on add, read and delete',async t=>{
  install(t);
  const entry=find({photo:photo('synthetic/jpeg')});
  assert.deepEqual(await read(),[]);
  await add(entry);await add(find({label:'Zweite Fläche'}),account,'berg2');await add(find({label:'Zweites Konto'}),other);
  assert.equal((await read())[0].label,entry.label);
  assert.equal(await (await read())[0].photo.text(),'synthetic/jpeg');
  assert.deepEqual(await remove(entry),[]);
  assert.deepEqual(await read(),[]);
  assert.equal((await read(account,'berg2'))[0].label,'Zweite Fläche');
  assert.equal((await read(other))[0].label,'Zweites Konto');
});

test('Most recent local day wins, ids break ties and duplicate ids never overwrite an existing find',async t=>{
  install(t);
  await add(find({id:'a'}));await add(find({id:'b'}));await add(find({id:'z',day:'2026-09-01'}));
  await assert.rejects(add(find({id:'a',label:'Replacement'})));
  const rows=await read();
  assert.deepEqual(ids(rows),['b','a','z']);
  assert.equal(rows[1].label,'Fährte');
});

test('At 29 of 30 findings, simultaneous additions cannot exceed the per-territory limit',async t=>{
  install(t);
  for(let n=0;n<29;n++)await add(find({id:'track'+n}));
  const requests=await Promise.allSettled([add(find({id:'x'})),add(find({id:'y'}))]);
  assert.equal(requests.filter(x=>x.status==='fulfilled').length,1);
  assert.match(requests.find(x=>x.status==='rejected').reason.message,/30 Funde/);
  assert.equal((await read()).length,30);
  assert.equal((await add(find(),other)).length,1);
  await remove(find({id:'track10'}));
  assert.equal((await add(find({id:'final'}))).length,30);
});

test('Post-click form edits cannot corrupt submitted coordinates or redirect deletion to a sibling',async t=>{
  install(t);
  const first=find(), pending=add(first);
  first.label='';first.position[0]=999;
  await pending;
  const one=(await read())[0];
  assert.equal(one.label,'Fährte');assert.deepEqual(one.position,[8.2,47.1]);
  await add(find({id:'sibling'}));
  const pendingRemoval=remove(one);one.id='sibling';
  await pendingRemoval;
  assert.deepEqual(ids(await read()),['sibling']);
});

test('Blocked or denied storage cannot produce a result, including a late open after blocked',async t=>{
  const options={denied:true}, state=install(t,options);
  await assert.rejects(read(),/Speicher/);
  options.denied=false;options.blocked=true;
  await assert.rejects(read(),/Speicher/);
  await new Promise(setImmediate);
  assert.equal(state.closes,1);assert.equal(state.reads,0);
});

test('Quota errors roll back before reporting success and release the connection',async t=>{
  const state=install(t,{quota:true});
  await assert.rejects(add(find()),/Speicher/);
  assert.equal(state.records.size,0);assert.equal(state.opens,state.closes);
});

test('Mis-scoped or malformed existing records and excess counts stop writes',async t=>{
  const options={},state=install(t,options), record={...find(),account,territory:'berg'};
  for(const bad of [[{...record,account:other}],[{...record,territory:'berg2'}],[{...record,day:'not a date'}],Array(31).fill(record)]){
    options.inject=bad;
    await assert.rejects(add(find()),/nicht sicher gelesen/);
  }
  assert.equal(state.writes,0);assert.equal(state.opens,state.closes);
});

for(const phase of ['beforeOpen','beforeRead','beforeComplete'])test('No stale local result after '+phase,async t=>{
  let active=true;
  const state=install(t,{[phase]:()=>{active=false}});
  await assert.rejects(localTracks(account,'berg',()=>active),/gewechselt/);
  assert.equal(state.writes,0);assert.equal(state.opens,state.closes);
});
