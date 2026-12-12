const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const repo=process.env.JL_TEST_REPO||path.resolve(__dirname,'..');
const {createLoader}=require(path.join(repo,'scripts/helpers/project-module.cjs'));
const routeRoot=process.env.JL_K_ROUTE_ROOT||repo;
const oldGeneration=process.env.ACCOUNT_GENERATION_ENABLED;process.env.ACCOUNT_GENERATION_ENABLED='true';
test.after(()=>{if(oldGeneration===undefined)delete process.env.ACCOUNT_GENERATION_ENABLED;else process.env.ACCOUNT_GENERATION_ENABLED=oldGeneration;});
const real=createLoader(),progress=real('lib/course-progress-server.js'),revier=real('lib/revier-server.js'),push=real('lib/push-registration.js');
const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222';
const session={email:'isolated@example.invalid',accountGeneration:A,admin:false,paid:false};
function fixture(kind){
 const calls=[],state={anonymous:false,session,profiles:[{email:session.email,account_generation:A},{email:session.email,account_generation:A}],pending:false};let release;const gate=new Promise(r=>release=r);
 const database={from(table){assert.equal(table,'userprofile');calls.push('account');return{select(columns){assert.equal(columns,'email,account_generation');return{ilike(column,email){assert.equal(column,'email');assert.equal(email,session.email);return{async maybeSingle(){return{data:state.profiles.shift()??null,error:null};}};}};}};}};
 const base=kind==='paging'?'../../../../../lib/':'../../../../lib/';
 const overrides={};overrides[base+'course-progress-server']={requireAccountSession(){calls.push('session');if(state.anonymous)throw progress.sessionRenewalRequired();return state.session;},getAccountDatabase(){return database;},requireCurrentAccount:progress.requireCurrentAccount};
 overrides[base+'revier-server']=revier;overrides[base+'push-registration']=push;
 overrides[base+'revier-kaernten-admin-preview-server']={async requireKaerntenPreviewAdmin(){throw Error('NORMAL_K_MUST_NOT_GRANT_OR_REQUIRE_ADMIN_ROLE');}};
 const read=async()=>{calls.push('file');if(state.pending)await gate;return{body:JSON.stringify({accountKey:A,payload:{synthetic:'test-only'}}),headers:{'Content-Type':'application/json','Cache-Control':'private, no-store, max-age=0',Vary:'Cookie'}};};
 if(kind==='paging')overrides[base+'revier-kaernten-pages-server']={KaerntenPageError:class extends Error{},validateKaerntenPageSelection(){return{ordinal:null};},createPinnedKaerntenPageStore(){return{read};}};
 else{overrides[base+'revier-boundaries-server']={validateBoundarySelection(){return{country:'AT',region:'K'};},async getOfficialBoundaryResponse(){await read();return{synthetic:'test-only'};},officialBoundaryHttpResponse(value){return revier.revierJson(value);}};overrides[base+'revier-boundary-transport']={REVIER_BOUNDARY_TRANSPORT_HEADER:'x-revier-boundary-transport',REVIER_BOUNDARY_STREAM_TRANSPORT:'utf8-json-stream-v1'};}
 const filename=kind==='paging'?'app/api/revier/boundaries/kaernten/route.js':'app/api/revier/boundaries/route.js';const route=createLoader(overrides)(path.join(routeRoot,filename));const controller=new AbortController(),req={url:'https://example.invalid/api/revier/boundaries?country=AT&region=K',headers:new Headers({'x-jagdlatein-account-generation':A}),signal:controller.signal};
 return{route,req,controller,state,calls,release};
}
async function noPayload(response,status){assert.equal(response.status,status);assert.match(response.headers.get('cache-control'),/private.*no-store/);assert.equal(response.headers.get('vary'),'Cookie');const data=await response.json();for(const key of['accountKey','payload','synthetic','entries','boundary'])assert(!Object.hasOwn(data,key));}
async function untilRead(h){for(let i=0;i<12&&!h.calls.includes('file');i++)await new Promise(r=>setImmediate(r));assert(h.calls.includes('file'));}
for(const kind of['legacy','paging']){
 test(kind+': normal account can read K without acquiring admin or premium access',async()=>{const h=fixture(kind),response=await h.route.GET(h.req);assert.equal(response.status,200);assert.match(response.headers.get('cache-control'),/private.*no-store/);assert.equal(response.headers.get('vary'),'Cookie');assert.equal((await response.json()).accountKey,A);assert.deepEqual(h.calls,['session','account','file','account']);});
 test(kind+': anonymous request never reads a private page',async()=>{const h=fixture(kind);h.state.anonymous=true;await noPayload(await h.route.GET(h.req),401);assert.deepEqual(h.calls,['session']);});
 test(kind+': malformed account identity is blocked before database and page read',async()=>{for(const invalid of[{...session,email:'INVALID'},{...session,accountGeneration:'not-a-generation'}]){const h=fixture(kind);h.state.session=invalid;await noPayload(await h.route.GET(h.req),401);assert.deepEqual(h.calls,['session']);}});
 for(const mutation of['deleted','generation']){
  test(kind+': '+mutation+' before read uses genuine current-account validation',async()=>{const h=fixture(kind);h.state.profiles[0]=mutation==='deleted'?null:{email:session.email,account_generation:B};await noPayload(await h.route.GET(h.req),401);assert(!h.calls.includes('file'));});
  test(kind+': '+mutation+' during read withholds all returned data',async()=>{const h=fixture(kind);h.state.pending=true;const pending=h.route.GET(h.req);await untilRead(h);h.state.profiles[0]=mutation==='deleted'?null:{email:session.email,account_generation:B};h.release();await noPayload(await pending,401);assert.deepEqual(h.calls,['session','account','file','account']);});
 }
 test(kind+': request already aborted cannot read a page',async()=>{const h=fixture(kind);h.controller.abort();await noPayload(await h.route.GET(h.req),503);assert(!h.calls.includes('file'));});
 test(kind+': abort during page read withholds all data',async()=>{const h=fixture(kind);h.state.pending=true;const pending=h.route.GET(h.req);await untilRead(h);h.controller.abort();h.release();await noPayload(await pending,503);});
}
test('paging: header for another account generation is rejected before database or page access',async()=>{const h=fixture('paging');h.req.headers.set('x-jagdlatein-account-generation',B);await noPayload(await h.route.GET(h.req),409);assert.deepEqual(h.calls,['session']);});
