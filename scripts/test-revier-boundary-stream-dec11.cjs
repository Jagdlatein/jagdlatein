// Real bounded server/API/HTTP/client-hook transport. Account, DB and browser
// services are isolated doubles; only a local loopback HTTP server is used.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {createRequire}=require('node:module'),{createServer}=require('node:http'),{gunzipSync}=require('node:zlib');
const {createLoader,root}=require('./helpers/project-module.cjs');
const load=createLoader(),server=load('lib/revier-boundaries-server.js'),map=load('lib/revier-map-boundaries.js');
const {REVIER_BOUNDARY_TRANSPORT_HEADER:H,REVIER_BOUNDARY_STREAM_TRANSPORT:ACK,REVIER_BOUNDARY_STREAM_CHUNK_BYTES:CHUNK}=load('lib/revier-boundary-transport.js');
const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222',MiB=1024*1024,PROFILE={country:'CH',region:'SG'};
const nativeFetch=global.fetch,tick=()=>new Promise(resolve=>setImmediate(resolve));
test.before(()=>{global.fetch=()=>{throw Error('No provider or external HTTP in stream regressions')};});
test.after(()=>{global.fetch=nativeFetch;});
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return{promise,resolve,reject}};
function fixtureModule(){const file=path.join(__dirname,'test-revier-map-all-boundaries.cjs'),source=fs.readFileSync(file,'utf8'),end=source.indexOf('\ntest(');assert(end>0);const m={exports:{}};new Function('require','module','exports',source.slice(0,end)+'\nmodule.exports={fixture,dto,sources};')(createRequire(file),m,m.exports);return m.exports;}
const hook=fixtureModule();
let fullPromise;
function fullSG(){return fullPromise??=server.getOfficialBoundaryResponse({...PROFILE,id:null,mode:'map'}).then(value=>({...value,accountKey:A}));}
const header=(extra={})=>({'content-type':'application/json; charset=utf-8',[H]:ACK,...extra});
function byteResponse(bytes,headers=header(),stats={}){
 const value=typeof bytes==='string'?Buffer.from(bytes):bytes;let offset=0;
 const stream=new ReadableStream({pull(c){stats.pulls=(stats.pulls||0)+1;if(offset===value.length){c.close();return;}const end=Math.min(offset+CHUNK,value.length);c.enqueue(value.subarray(offset,end));offset=end;},cancel(){stats.cancelled=(stats.cancelled||0)+1;offset=value.length;}});
 return{ok:true,status:200,headers:new Headers(headers),body:{get locked(){return stream.locked},getReader(){stats.readers=(stats.readers||0)+1;return stream.getReader()},cancel(){stats.cancelled=(stats.cancelled||0)+1;return stream.cancel()}},text:async()=>value.toString('utf8')};
}
async function retry(h){await h.act(()=>{void h.latest.reload();});const job=h.active().at(-1);assert(job);return job;}
function actor(extra={}){return{requireAccountSession(){return{email:'synthetic@example.invalid',accountGeneration:A}},getAccountDatabase(){return{}},async requireCurrentAccount(){},...extra};}
function routeFor(auth,api={}){return createLoader({'../../../../lib/course-progress-server':auth,'../../../../lib/revier-boundaries-server':{...server,...api}})('app/api/revier/boundaries/route.js');}
const req=(headers={},query='country=CH&region=SG&mode=map',signal)=>new Request('https://example.invalid/api/revier/boundaries?'+query,{headers,signal});
async function loopback(route,firstByte){
 const drain=outgoing=>new Promise((resolve,reject)=>{const clear=()=>{outgoing.off('drain',done);outgoing.off('close',done);outgoing.off('error',fail)},done=()=>{clear();resolve()},fail=error=>{clear();reject(error)};outgoing.once('drain',done);outgoing.once('close',done);outgoing.once('error',fail);if(outgoing.destroyed)done();});
 const errors=[],http=createServer(async(incoming,outgoing)=>{let reader;try{const result=await route.GET(req(incoming.headers));outgoing.writeHead(result.status,Object.fromEntries(result.headers));reader=result.body?.getReader();outgoing.on('close',()=>{if(!outgoing.writableEnded)void reader?.cancel().catch(()=>{});});let first=true;while(reader){const next=await reader.read();if(next.done)break;if(first){first=false;firstByte?.();}if(!outgoing.write(Buffer.from(next.value)))await drain(outgoing);if(outgoing.destroyed)break;}if(!outgoing.destroyed)outgoing.end();}catch(error){errors.push(error);if(!outgoing.headersSent)outgoing.writeHead(500);outgoing.end();}finally{try{reader?.releaseLock()}catch{}}});
 await new Promise(resolve=>http.listen(0,'127.0.0.1',resolve));return{url:'http://127.0.0.1:'+http.address().port,errors,close:async()=>{http.closeAllConnections();await new Promise(resolve=>http.close(resolve));}};
}

test('The complete original SG catalogue crosses API, native streaming HTTP and the real hook with all188 geometries unchanged',async t=>{
 const expected=await fullSG(),bytes=Buffer.from(JSON.stringify(expected));assert(bytes.length>4.5e6&&bytes.length<=8*MiB);assert.equal(expected.entries.length,188);
 let checks=0;const route=routeFor(actor({async requireCurrentAccount(){checks++}})),http=await loopback(route,()=>assert.equal(checks,2));t.after(()=>http.close());
 const response=await nativeFetch(http.url+'/api/revier/boundaries?country=CH&region=SG&mode=map',{headers:{[H]:ACK}});
 assert.equal(response.status,200);assert.equal(response.headers.get(H),ACK);assert.equal(response.headers.get('content-encoding'),null);assert.equal(response.headers.get('content-length'),null);assert.equal(response.headers.get('cache-control'),'private, no-store');assert.match(response.headers.get('vary'),/Cookie/);assert(response.headers.get('vary').toLowerCase().includes(H.toLowerCase()));assert.equal(response.headers.get('x-content-type-options'),'nosniff');
 const h=await hook.fixture(t,{allAvailable:false,territory:PROFILE});const job=h.active().at(-1);assert.equal(job.options.headers[H],ACK);await h.respond(job,response);
 // The real HTTP body can outlive the fixture's two immediate React flushes.
 // Wait for completion with a finite two-second I/O allowance; no fake success.
 for(let i=0;i<200&&h.latest.phase==='loading';i++)await h.act(()=>new Promise(resolve=>setTimeout(resolve,10)));
 assert.equal(h.latest.phase,'ready');assert.equal(h.latest.data.entries.length,188);assert.deepEqual(h.latest.data,expected);assert.equal(checks,2);assert.deepEqual(http.errors,[]);
 const snapshot=JSON.parse(fs.readFileSync(path.join(root,'data/geodata/sg-jagdreviere-20240819.json'),'utf8'));
 for(const original of snapshot.features){const actual=h.latest.data.entries.find(entry=>entry.id===original.id);assert.ok(actual);assert.deepEqual(actual.boundary,original.geometry);assert.equal(actual.name,original.properties.R_NAME);assert.equal(actual.category,original.properties.R_KAT);}
 assert.equal(h.latest.data.source.datasetDate,'2024-08-19');assert.equal(h.latest.data.entries.find(entry=>entry.id==='56').name,'Valens');t.diagnostic(JSON.stringify({decodedBytes:bytes.length,entries:188,source:'ch-sg-jagdreviere-20240819'}));
});

test('The stream honours backpressure, limits each queued chunk to64KiB and stops after cancellation',async()=>{
 const value=await fullSG(),original=global.ReadableStream;let pulls=0,cancelled=0;
 global.ReadableStream=class extends original{constructor(source,options){super({...source,pull(controller){pulls++;return source.pull(controller)},cancel(reason){cancelled++;return source.cancel?.(reason)}},options)}};
 let response;try{response=server.officialBoundaryHttpResponse(value,{streamJSON:true})}finally{global.ReadableStream=original;}
 await tick();assert(pulls<=1,'No eager whole-body enqueue');const reader=response.body.getReader();const first=await reader.read();assert.equal(first.value.byteLength,CHUNK);await tick();assert(pulls<=2);await reader.cancel();const before=pulls;await tick();assert.equal(pulls,before);assert.equal(cancelled,1);assert.equal((await reader.read()).done,true);reader.releaseLock();
});

test('UTF8 characters may cross chunk boundaries intact, while the unchanged decoded8MiB server limit still rejects whole oversize maps',async()=>{
 const value={mode:'map',text:'a'.repeat(CHUNK-24)+'ä🙂'.repeat(16)},response=server.officialBoundaryHttpResponse(value,{streamJSON:true}),parts=[];for await(const part of response.body){assert(part.byteLength<=CHUNK);parts.push(part)}
 const bytes=Buffer.concat(parts);assert.deepEqual(bytes,Buffer.from(JSON.stringify(value)));assert.deepEqual(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes)),value);
 assert.throws(()=>server.officialBoundaryHttpResponse({mode:'map',text:'a'.repeat(8*MiB)},{streamJSON:true}),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});
 for(const ordinary of [{entries:[]},{entry:{id:'1'}}]){const out=server.officialBoundaryHttpResponse(ordinary,{streamJSON:true});assert.equal(out.headers.get(H),null);assert.deepEqual(await out.json(),ordinary);}
});

test('Anonymous, revoked, aborted and conflicting API requests cannot reach the streaming response or expose entries',async()=>{
 const value=await fullSG();for(const mode of ['anonymous','revoked','aborted','query']){let checks=0,reads=0,streams=0;const auth=actor({requireAccountSession(){if(mode==='anonymous')throw Object.assign(Error('Synthetic sign-in'),{status:401});return{email:'synthetic@example.invalid',accountGeneration:A}},async requireCurrentAccount(){checks++;if(mode==='revoked'&&checks===2)throw Object.assign(Error('Synthetic revoked'),{status:401})}});
  const route=routeFor(auth,{async getOfficialBoundaryResponse(){reads++;return value},officialBoundaryHttpResponse(...args){streams++;return server.officialBoundaryHttpResponse(...args)}}),controller=new AbortController();if(mode==='aborted')controller.abort();
  const response=await route.GET(req({[H]:ACK},mode==='query'?'country=CH&region=SG&mode=map&region=ZH':'country=CH&region=SG&mode=map',controller.signal));assert.notEqual(response.status,200);assert.equal(response.headers.get(H),null);assert.equal(streams,0);assert.equal(Object.hasOwn(await response.json(),'entries'),false);if(mode!=='revoked')assert.equal(reads,0);else assert.equal(checks,2);
 }
});

test('Only the exact ACK accepts an identity SG body over3MiB, and oversized declarations fail before a reader is opened',async t=>{
 const value=await fullSG(),bytes=Buffer.from(JSON.stringify(value)),h=await hook.fixture(t,{allAvailable:false,territory:PROFILE});let job=h.active().at(-1);
 for(const acknowledgement of [null,'json-stream-v0',ACK+', '+ACK]){const stats={},headers={'content-type':'application/json','content-length':String(bytes.length)};if(acknowledgement!==null)headers[H]=acknowledgement;await h.respond(job,byteResponse(bytes,headers,stats));assert.equal(h.latest.phase,'error');assert.equal(stats.readers||0,0);assert.equal(h.latest.data,null);job=await retry(h);}
 await h.respond(job,byteResponse(bytes,header({'content-length':String(bytes.length)})));assert.equal(h.latest.phase,'ready');assert.equal(h.latest.data.entries.length,188);
});

test('ACK gzip and br responses allow decoded SG UTF8 but keep the declared compressed-wire ceiling at3MiB',async t=>{
 const value=await fullSG(),bytes=Buffer.from(JSON.stringify(value)),h=await hook.fixture(t,{allAvailable:false,territory:PROFILE});let job=h.active().at(-1);
 for(const encoding of ['gzip','br']){const stats={};await h.respond(job,byteResponse(bytes,header({'content-encoding':encoding,'content-length':String(3*MiB+1)}),stats));assert.equal(h.latest.phase,'error');assert.equal(stats.readers||0,0);job=await retry(h);
  // Browser Fetch already decodes content coding but retains its wire headers.
  await h.respond(job,byteResponse(bytes,header({'content-encoding':encoding,'content-length':String(MiB)})));assert.equal(h.latest.phase,'ready');assert.equal(h.latest.data.entries.length,188);if(encoding==='gzip')job=await retry(h);
 }
});

test('The real reader accepts exactly8MiB with ACK and rejects the next byte with cancellation and no partial publication',async t=>{
 const value=await fullSG(),json=Buffer.from(JSON.stringify(value)),exact=Buffer.concat([json,Buffer.alloc(8*MiB-json.length,32)]),h=await hook.fixture(t,{allAvailable:false,territory:PROFILE});await h.respond(h.active().at(-1),byteResponse(exact));assert.equal(h.latest.phase,'ready');assert.equal(h.latest.data.entries.length,188);
 const job=await retry(h),stats={};await h.respond(job,byteResponse(Buffer.concat([exact,Buffer.from(' ')]),header(),stats));assert.equal(h.latest.phase,'error');assert.equal(h.latest.data,null);assert((stats.cancelled||0)>0);assert(job.options.signal.aborted);
});

test('ACK never relaxes UTF8, JSON, source metadata or account validation',async t=>{
 const source=hook.sources.find(s=>s.region==='ZH'),valid=hook.dto(source),h=await hook.fixture(t,{allAvailable:false,territory:{country:'CH',region:'ZH'}});let job=h.active().at(-1);
 const unknown=structuredClone(valid);unknown.source.unreviewed=true;const wrongAccount={...valid,accountKey:B};const cases=[Buffer.from([0xff,0xfe]),Buffer.from('{'),Buffer.from(JSON.stringify(unknown)),Buffer.from(JSON.stringify(wrongAccount))];
 for(let i=0;i<cases.length;i++){await h.respond(job,byteResponse(cases[i]));assert.equal(h.latest.phase,'error');assert.equal(h.latest.data,null);if(i<cases.length-1)job=await retry(h);}
});

test('The existing22-second deadline aborts a never-ending ACK stream and cancels its reader',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});const h=await hook.fixture(t,{allAvailable:false,territory:{country:'CH',region:'ZH'}}),job=h.active().at(-1),pending=deferred();let cancelled=0;
 const body={locked:true,getReader(){return{read:()=>pending.promise,cancel(){cancelled++;return Promise.resolve()},releaseLock(){}}}};await h.respond(job,{ok:true,status:200,headers:new Headers(header()),body});
 await h.act(()=>t.mock.timers.tick(22000));assert.equal(h.latest.phase,'error');assert.equal(h.latest.data,null);assert(job.options.signal.aborted);assert(cancelled>0);await h.act(()=>pending.resolve({done:true}));assert.equal(h.latest.data,null);
});

test('Region/account replacement and unmount cancel old streamed bodies before any late publication',async t=>{
 const h=await hook.fixture(t,{allAvailable:false,territory:{country:'CH',region:'ZH'}});let job=h.active().at(-1),cancelled=0;
 async function hold(call){const pending=deferred();await h.respond(call,{ok:true,status:200,headers:new Headers(header()),body:{locked:true,getReader(){return{read:()=>pending.promise,cancel(){cancelled++;return Promise.resolve()},releaseLock(){}}}}});return pending;}
 const oldRegion=await hold(job);await h.render({territory:PROFILE});assert(job.options.signal.aborted);await h.act(()=>oldRegion.resolve({done:true}));assert.equal(h.latest.data,null);
 job=h.active().at(-1);const oldAccount=await hold(job);await h.render({accountKey:B});assert(job.options.signal.aborted);await h.act(()=>oldAccount.resolve({done:true}));assert.equal(h.latest.data,null);
 job=h.active().at(-1);const oldUnmount=await hold(job);await h.unmount();assert(job.options.signal.aborted);await h.act(()=>oldUnmount.resolve({done:true}));assert.equal(h.latest.data,null);assert(cancelled>=3);
});

test('No-header and unknown-header clients retain the exact bounded legacy gzip contract',async()=>{
 const value=await fullSG(),route=routeFor(actor(),{async getOfficialBoundaryResponse(){return value}});
 for(const wanted of [null,'json-stream-v0',ACK+', '+ACK]){const response=await route.GET(req(wanted===null?{}:{[H]:wanted}));assert.equal(response.status,200);assert.equal(response.headers.get(H),null);assert.equal(response.headers.get('content-encoding'),'gzip');assert.equal(response.headers.get('vary'),'Cookie');const bytes=Buffer.from(await response.arrayBuffer());assert(bytes.length<=3*MiB);assert.equal(Number(response.headers.get('content-length')),bytes.length);assert.deepEqual(JSON.parse(gunzipSync(bytes).toString('utf8')),value);}
});

test('An ACK text-only fetch bridge accepts complete SG JSON under the same decoded budget',async t=>{
 const value=await fullSG(),raw=JSON.stringify(value),h=await hook.fixture(t,{allAvailable:false,territory:PROFILE});await h.respond(h.active().at(-1),{ok:true,status:200,headers:new Headers(header()),body:null,text:async()=>raw});assert.equal(h.latest.phase,'ready');assert.equal(h.latest.data.entries.length,188);
 const job=await retry(h);await h.respond(job,{ok:true,status:200,headers:new Headers(header()),body:null,text:async()=>raw+' '.repeat(8*MiB)});assert.equal(h.latest.phase,'error');assert.equal(h.latest.data,null);
});
