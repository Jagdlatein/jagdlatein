// Real ReactDOM, real hook/fetch/payload/UI. Only browser/HTTP/accounts are doubles.
const test=require('node:test'),assert=require('node:assert/strict');
const FIXED=true;
const {createLoader,local}=require('./helpers/project-module.cjs');
const {JSDOM,VirtualConsole}=require(process.env.JAGDLATEIN_TEST_DOM||'jsdom');
const React=local('react'),{createRoot}=local('react-dom/client');
const load=createLoader(),{packFlashcards}=load('lib/flashcard-payload.js');
const tick=async()=>{for(let index=0;index<16;index++)await Promise.resolve();};
const sources=[{label:'Isolated source one',url:'https://example.invalid/one'},{label:'Isolated source two',url:'https://example.invalid/two'}];
function data(scope='a',lesson='leaf-'+scope){
 const selection={courseId:'fixture-'+scope,lessonId:lesson,title:'Isolated course '+scope,lessonTitle:'Isolated lesson '+lesson,returnHref:'/kurse/fixture-'+scope+'#lesson-'+lesson};
 const cards=[1,2].map(index=>({id:'flash-'+scope+'-'+lesson+'-'+index,moduleId:selection.courseId,lessonId:selection.lessonId,categoryId:'wildkunde',categoryTitle:'Wildkunde',moduleTitle:selection.title,lessonTitle:selection.lessonTitle,context:selection.title,question:'Isolated question '+scope+' '+index+'?',answer:'Isolated answer '+scope+' '+index,explanation:'No teaching content; isolated fixture.',choices:['Isolated answer '+scope+' '+index,'Other one','Other two','Other three'],sources,sourceScope:'lesson',reviewedOn:'2026-10-16',courseHref:selection.returnHref,learningHref:selection.returnHref}));
 const categories=[{id:'wildkunde',title:'Wildkunde',count:2}];
 return{selection,cards,categories,props:{remote:true,totalCount:2,deck:packFlashcards({cards:cards.slice(0,1),categories,selection,withChoices:true})},full:packFlashcards({cards,categories,selection,withChoices:true})};
}
function nativeHandler(node,name='onClick'){assert.ok(node);const key=Object.keys(node).find(key=>key.startsWith('__reactProps'));assert.ok(key);return node[key][name];}
async function fixture({print=true,initial=data(),hookOnly=false}={}){
 const page=print?'/lernen/lernkarten-drucken':'/lernen/lernkarten';
 const url=value=>page+'?'+new URLSearchParams({kurs:value.selection.courseId,...(value.selection.lessonId?{lektion:value.selection.lessonId}:{})});
 const diagnostics=[],vc=new VirtualConsole();vc.on('jsdomError',error=>diagnostics.push(error.message));
 const dom=new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>',{url:'https://isolated.invalid'+url(initial),virtualConsole:vc});
 const saved=new Map();for(const[key,value]of Object.entries({window:dom.window,document:dom.window.document,navigator:dom.window.navigator,IS_REACT_ACT_ENVIRONMENT:true})){saved.set(key,Object.getOwnPropertyDescriptor(globalThis,key));Object.defineProperty(globalThis,key,{configurable:true,writable:true,value});}
 saved.set('fetch',Object.getOwnPropertyDescriptor(globalThis,'fetch'));
 dom.window.HTMLElement.prototype.scrollIntoView=()=>{};dom.window.scrollTo=()=>{};dom.window.requestAnimationFrame=()=>0;dom.window.cancelAnimationFrame=()=>{};dom.window.setInterval=()=>0;dom.window.clearInterval=()=>{};
 dom.window.Storage.prototype.getItem=()=>null;dom.window.Storage.prototype.setItem=()=>{};
 const calls=[];globalThis.fetch=(href,options)=>new Promise((resolve,reject)=>{
  const call={href:String(href),signal:options.signal,done:false,resolve(body,status=200){if(this.done)return;this.done=true;resolve({ok:status>=200&&status<300,status,json:async()=>structuredClone(body)});}};
  options.signal.addEventListener('abort',()=>{if(call.done)return;call.done=true;reject(Object.assign(new Error('isolated abort'),{name:'AbortError'}));},{once:true});calls.push(call);
 });
 const router={isReady:true,pathname:page,asPath:url(initial),query:Object.fromEntries(new URLSearchParams(url(initial).split('?')[1])),events:{on(){},off(){}},push:async()=>true,replace:async()=>true};
 const Layout=({children})=>React.createElement('main',null,children),Menu=({children})=>React.createElement(React.Fragment,null,children),Link=({href,children,prefetch,scroll,...props})=>React.createElement('a',{...props,href:typeof href==='string'?href:href.pathname+'?'+new URLSearchParams(href.query||{})},children);
 const overrides={'next/router':{useRouter:()=>router},'next/link':{__esModule:true,default:Link},'./LearningToolLayout':{__esModule:true,default:Layout},'../../components/LearningToolLayout':{__esModule:true,default:Layout},'./PageMenu':{__esModule:true,default:Menu,closePageMenu(){}},'../../components/PageMenu':{__esModule:true,default:Menu,closePageMenu(){}},'../hooks/useSelectionPageStart':{__esModule:true,default:()=>({focusSelection(){},cancelSelectionFocus(){}})},'../../hooks/useSelectionPageStart':{__esModule:true,default:()=>({focusSelection(){},cancelSelectionFocus(){}})}};
 const loader=createLoader(overrides),useDeck=loader('components/useFlashcardDeck.js').default;let hookValue=null;
 function HookConsumer(props){hookValue=useDeck(props);return React.createElement('output',null,hookValue.cards.map(card=>card.id).join('|'));}
 const Component=hookOnly?HookConsumer:loader(print?'pages/lernen/lernkarten-drucken.js':'pages/lernen/lernkarten.js').default;
 let props=initial.props,layoutCallback=null,mounted=true;
 function Boundary(){React.useLayoutEffect(()=>{if(layoutCallback){const action=layoutCallback;layoutCallback=null;action();}},[props]);return React.createElement(Component,props);}
 const host=dom.window.document.getElementById('root'),root=createRoot(host);
 async function render(){await React.act(async()=>{root.render(React.createElement(Boundary));await tick();});}
 await render();
 return{dom,host,router,calls,diagnostics,value:()=>hookValue,
  retry:()=>[...host.querySelectorAll('button')].find(node=>node.textContent==='Erneut laden'),
  async resolve(index,body,status=200){await React.act(async()=>{calls[index].resolve(body,status);await tick();});},
  async invoke(handler){await React.act(async()=>{handler();await tick();});},
  async click(node){await React.act(async()=>{node.click();await tick();});},
  async switch(value,{beforePassive}={}){dom.window.history.pushState({},'',url(value));router.asPath=url(value);router.query=Object.fromEntries(new URLSearchParams(url(value).split('?')[1]));props=value.props;layoutCallback=beforePassive||null;await render();},
  raw(value){dom.window.history.pushState({},'',value);router.asPath=value;router.query=Object.fromEntries(new URL(value,'https://isolated.invalid').searchParams);},
  async unmount(){if(mounted){await React.act(async()=>{root.unmount();await tick();});mounted=false;}},
  async cleanup(){if(mounted)await this.unmount();dom.window.close();for(const[key,value]of saved)value?Object.defineProperty(globalThis,key,value):delete globalThis[key];},
 };
}

test('A retained real print retry cannot refetch successful B; detached DOM click alone does not act',async()=>{
 const a=data('a'),b=data('b'),f=await fixture({initial:a});try{
  await f.resolve(0,null,500);const button=f.retry(),retry=nativeHandler(button);await f.switch(b);await f.resolve(1,b.full);assert.equal(f.host.querySelectorAll('article').length,2);
  await f.click(button);assert.equal(f.calls.length,2,'Detached DOM button does not dispatch to React root');
  await f.invoke(retry);assert.equal(f.calls.length,FIXED?2:3);if(!FIXED)assert.match(f.calls[2].href,/kurs=fixture-b/);assert.equal(f.host.querySelectorAll('article').length,2);

 }finally{await f.cleanup();}
});
test('Existing digital retry wrapper rejects the same retained A callback after successful B',async()=>{
 const a=data('a'),b=data('b'),f=await fixture({print:false,initial:a});try{await f.resolve(0,null,500);const retry=nativeHandler(f.retry());await f.switch(b);await f.resolve(1,b.full);await f.invoke(retry);assert.equal(f.calls.length,2);}finally{await f.cleanup();}
});
test('Mounted print and digital retry clicks reject a raw hash transition',async()=>{
 for(const print of [true,false]){const a=data('a'),f=await fixture({print,initial:a});try{await f.resolve(0,null,500);const button=f.retry();const href=f.router.asPath+'#changed-before-render';f.raw(href);await f.click(button);assert.equal(f.calls.length,print&&!FIXED?2:1);}finally{await f.cleanup();}}
});
test('Raw course and lesson changes before a render block a live retained retry',async()=>{
 for(const print of [true,false])for(const field of ['course','lesson']){const a=data('a'),f=await fixture({print,initial:a});try{await f.resolve(0,null,500);const button=f.retry();const href=f.router.pathname+'?'+new URLSearchParams({kurs:field==='course'?'fixture-b':'fixture-a',lektion:field==='lesson'?'other-lesson':'leaf-a'});f.raw(href);await f.click(button);assert.equal(f.calls.length,print&&!FIXED?2:1);}finally{await f.cleanup();}}
});
test('A retained callback in the B layout phase cannot add a redundant B request',async()=>{
 const a=data('a'),b=data('b'),f=await fixture({initial:a});try{await f.resolve(0,null,500);const retry=nativeHandler(f.retry());await f.switch(b,{beforePassive:retry});assert.equal(f.calls.length,FIXED?2:3);}finally{await f.cleanup();}
});
test('After real unmount a non-refresh retry causes no additional fetch; no ignored-setState user bug is claimed',async()=>{
 const f=await fixture();try{await f.resolve(0,null,500);const retry=nativeHandler(f.retry());await f.unmount();await f.invoke(retry);assert.equal(f.calls.length,1);}finally{await f.cleanup();}
});
test('A retained 409 retry cannot call location.reload after scope B or unmount',async()=>{
 for(const after of ['scope-B','unmount']){const a=data('a'),b=data('b'),f=await fixture({initial:a});try{await f.resolve(0,null,409);const retry=nativeHandler(f.retry());if(after==='scope-B'){await f.switch(b);await f.resolve(1,b.full);}else await f.unmount();const count=f.diagnostics.length;await f.invoke(retry);const navigationCalls=f.diagnostics.slice(count).filter(message=>/navigation/i.test(message));assert.equal(navigationCalls.length,FIXED?0:1);}finally{await f.cleanup();}}
});
test('An ordinary current print retry still fetches its own scope and enables the full print list',async()=>{
 const a=data('a'),f=await fixture({initial:a});try{await f.resolve(0,null,500);const change=nativeHandler(f.host.querySelector('input[type="search"]'),'onChange');await f.invoke(()=>change({target:{value:'Isolated'}}));await f.click(f.retry());assert.equal(f.calls.length,2);assert.match(f.calls[1].href,/kurs=fixture-a/);await f.resolve(1,a.full);assert.equal(f.host.querySelectorAll('article').length,2);assert.equal([...f.host.querySelectorAll('button')].find(node=>/2 Karten drucken/.test(node.textContent)).disabled,false);}finally{await f.cleanup();}
});
test('The real hook consumer bounds old retry to the same current error/revision, preserves current retry and rejects reuse after success',async()=>{
 const a=data('a'),f=await fixture({initial:a,hookOnly:true});try{
  await f.resolve(0,null,500);const retry=f.value().onReload;await f.invoke(retry);assert.equal(f.calls.length,2,'Current valid retry starts one request');
  await f.invoke(retry);assert.equal(f.calls.length,FIXED?2:3,'Old error callback during the current request');
  await f.resolve(f.calls.length-1,a.full);assert.equal(f.value().incomplete,false);assert.equal(f.value().cards.length,2);
  await f.invoke(retry);assert.equal(f.calls.length,FIXED?2:4,'Old error callback after success');

 }finally{await f.cleanup();}
});
test('The real hook consumer bounds initial scope independently of the print/digital wrapper',async()=>{
 const a=data('a'),b=data('b'),f=await fixture({initial:a,hookOnly:true});try{
  await f.resolve(0,null,500);const retry=f.value().onReload;await f.switch(b);await f.resolve(1,b.full);await f.invoke(retry);
  assert.equal(f.calls.length,FIXED?2:3);assert.equal(f.value().selection.courseId,'fixture-b');assert.equal(f.value().cards.length,2);

 }finally{await f.cleanup();}
});
test('A fresh live print retry after a real local search render rejects browser/router mismatch and a different URL deck',async()=>{
 for(const status of [500,409])for(const world of ['browser-only','router-and-browser']){
  const a=data('a'),f=await fixture({initial:a});try{
   await f.resolve(0,null,status);const href=f.router.pathname+'?kurs=fixture-b&lektion=leaf-b#changed';
   if(world==='browser-only')f.dom.window.history.pushState({},'',href);else f.raw(href);
   const change=nativeHandler(f.host.querySelector('input[type="search"]'),'onChange');await f.invoke(()=>change({target:{value:'Isolated'}}));
   const before=f.calls.length,navigationBefore=f.diagnostics.length;await f.click(f.retry());
   if(status===500)assert.equal(f.calls.length,before+(FIXED?0:1));
   else assert.equal(f.diagnostics.slice(navigationBefore).filter(message=>/navigation/i.test(message)).length,FIXED?0:1);

  }finally{await f.cleanup();}
 }
});
test('A freshly rendered print retry rejects inconsistent full raw query, duplicated scope fields and the wrong page',async()=>{
 for(const mode of ['query-only','duplicate-scope','wrong-page']){
  const f=await fixture();try{
   await f.resolve(0,null,500);
   if(mode==='query-only')f.router.query={...f.router.query,context:['one','two']};
   if(mode==='duplicate-scope')f.raw(f.router.pathname+'?kurs=fixture-a&kurs=fixture-a&lektion=leaf-a');
   if(mode==='wrong-page')f.raw('/lernen/andere-seite?kurs=fixture-a&lektion=leaf-a');
   const change=nativeHandler(f.host.querySelector('input[type="search"]'),'onChange');await f.invoke(()=>change({target:{value:'Isolated'}}));
   await f.click(f.retry());assert.equal(f.calls.length,FIXED?1:2);

  }finally{await f.cleanup();}
 }
});
test('Actual current server page-data and a genuine paged course snapshot reproduce the same bounded retry without synthetic remote sizing',async()=>{
 const tools=load('lib/learning-flashcards.js'),groups=new Map();for(const card of tools.getFlashcards())groups.set(card.moduleId,(groups.get(card.moduleId)||0)+1);
 const courseIds=[...groups].filter(([id,count])=>count>24).map(([id])=>id).sort();assert.ok(courseIds.length>=2);
 const actual=id=>{const selection={courseId:id,lessonId:'',invalid:false},deck=tools.getFlashcardExport(selection),props=load('lib/flashcard-page-data.js').getFlashcardPageData(selection),snapshot=load('lib/flashcard-snapshot.js').getFlashcardSnapshot(deck);assert.equal(props.remote,true);assert.equal(props.deck.cards.length,24);assert.equal(snapshot.parts.length,1);return{selection:deck.selection,cards:deck.cards,categories:deck.categories,props,full:snapshot.parts[0]};};
 const a=actual(courseIds[0]),b=actual(courseIds[1]),f=await fixture({initial:a});try{
  await f.resolve(0,null,500);const retry=nativeHandler(f.retry());await f.switch(b);await f.resolve(1,b.full);
  assert.equal(f.host.querySelectorAll('article').length,b.cards.length);const before=f.calls.length;await f.invoke(retry);assert.equal(f.calls.length,before+(FIXED?0:1));

 }finally{await f.cleanup();}
});
