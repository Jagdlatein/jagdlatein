// Real React effects/DOM with an isolated Next boundary. No private account,
// device permissions, provider request or persistent data is used.
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {createLoader,local,root:projectRoot}=require('./helpers/project-module.cjs');
const React=local('react');
const {JSDOM}=require(process.env.JAGDLATEIN_TEST_DOM||path.join(process.env.TEMP,'jagdlatein-page-menu-dom/node_modules/jsdom'));
const nativeProps=node=>node?.[Object.keys(node).find(key=>key.startsWith('__reactProps$'))];
const words=node=>node?.textContent.replace(/\s+/g,' ').trim();
const dockWords=node=>words(node.matches('details')?node.querySelector('summary'):node);
function hrefString(href){if(typeof href==='string')return href;const params=new URLSearchParams();for(const[key,value]of Object.entries(href.query||{}))for(const item of Array.isArray(value)?value:[value])params.append(key,item);return href.pathname+(params.size?'?'+params:'');}
async function fixture(t,{url='/mein-revier',ready=true,strict=true,consumeInvite=false}={}){
  const dom=new JSDOM('<!doctype html><div id="root"></div>',{url:'https://jagdlatein.test'+url});
  const previous=new Map(),pushes=[],links=[],timers=new Map(),viewport=new dom.window.EventTarget();let timer=0,closed=false,probe=null,nonce=0;
  Object.assign(viewport,{height:800,offsetTop:0,scale:1});Object.defineProperty(dom.window,'visualViewport',{configurable:true,value:viewport});
  Object.defineProperty(dom.window,'innerHeight',{configurable:true,value:800});dom.window.scrollTo=()=>{};
  dom.window.setTimeout=fn=>{timers.set(++timer,fn);return timer;};dom.window.clearTimeout=id=>timers.delete(id);
  for(const[key,value]of Object.entries({window:dom.window,document:dom.window.document,navigator:dom.window.navigator,sessionStorage:dom.window.sessionStorage,IS_REACT_ACT_ENVIRONMENT:true})){
    previous.set(key,Object.getOwnPropertyDescriptor(globalThis,key));Object.defineProperty(globalThis,key,{configurable:true,writable:true,value});
  }
  const router={isReady:ready,pathname:'/mein-revier',query:{},asPath:url,push(href){pushes.push(href);return Promise.resolve(true);}};
  function sync(address){const parsed=new URL(address,'https://jagdlatein.test');router.pathname=parsed.pathname;router.asPath=parsed.pathname+parsed.search+parsed.hash;router.query={};for(const key of new Set(parsed.searchParams.keys())){const values=parsed.searchParams.getAll(key);router.query[key]=values.length>1?values:values[0];}dom.window.history.replaceState({},'',router.asPath);}
  sync(url);
  function Link({href,children,prefetch,shallow,scroll,onClick,...props}){
    links.push({href,prefetch,shallow,scroll});return React.createElement('a',{...props,href:hrefString(href),onClick:event=>{onClick?.(event);if(!event.defaultPrevented&&!event.metaKey&&!event.ctrlKey&&!event.shiftKey&&!event.altKey)router.push(href);}},children);
  }
  const load=createLoader({'next/link':{__esModule:true,default:Link},'next/navigation':{usePathname:()=>router.pathname},'next/compat/router':{useRouter:()=>router},
    './AppUpdateStatus':{__esModule:true,default:()=>null},'./WebCoursePlatformEntry':{__esModule:true,default:()=>null}});
  const Navigation=load('components/GlobalHomeButton.js').default,root=local('react-dom/client').createRoot(dom.window.document.getElementById('root'));
  function Probe(){React.useLayoutEffect(()=>{const action=probe;probe=null;action?.();},[nonce]);return null;}
  function ExistingInviteConsumer(){React.useEffect(()=>{if(consumeInvite&&/^#gruppe-einladung=[A-Za-z0-9_-]{43}$/.test(dom.window.location.hash))dom.window.history.replaceState(dom.window.history.state,'',dom.window.location.pathname+dom.window.location.search+'#gruppe');},[]);return null;}
  const tree=()=>React.createElement(strict?React.StrictMode:React.Fragment,{},React.createElement('main',{},'Seiteninhalt',React.createElement(ExistingInviteConsumer)),React.createElement(Navigation),React.createElement(Probe));
  const render=async()=>React.act(async()=>root.render(tree()));
  const unmount=async()=>{if(!closed){await React.act(async()=>root.unmount());closed=true;}};
  t.after(async()=>{await unmount();dom.window.close();for(const[key,value]of previous){if(value)Object.defineProperty(globalThis,key,value);else delete globalThis[key];}});
  await render();
  const document=dom.window.document,nav=()=>document.querySelector('nav[aria-label="Seitennavigation"]');
  const dock=label=>[...nav().children].find(node=>words(node)===label&&!node.matches('details'));
  const event=()=>({defaultPrevented:false,preventDefault(){this.defaultPrevented=true;}});
  return{document,window:dom.window,router,pushes,links,viewport,nav,dock,unmount,render,
    async click(label){const node=dock(label);assert.ok(node,label);const e=event();await React.act(async()=>nativeProps(node).onClick(e));return e;},
    retain(label){const fn=nativeProps(dock(label)).onClick;return()=>{const e=event();fn(e);return e;};},
    async route(address,beforePassive){sync(address);probe=beforePassive;nonce++;await render();},
    setAddress:address=>dom.window.history.replaceState({},'',address),
  };
}

test('One exact-route dock has four Revier choices, one shared menu and one persistent logo',async t=>{
  const h=await fixture(t);assert.equal(h.document.querySelectorAll('nav[aria-label="Seitennavigation"]').length,1);
  assert.ok(h.nav().hasAttribute('data-revier-navigation'));
  assert.ok(h.nav().classList.contains('mapNav'));
  assert.deepEqual([...h.nav().children].filter(n=>!n.matches('[aria-label="Jagdlatein-Chat öffnen"]')).map(dockWords),['Karte','Einträge','Plan','Gruppe','Menü']);
  assert.equal(h.dock('Karte').getAttribute('aria-current'),'page');
  assert.equal(h.document.querySelectorAll('#jl-page-menu').length,1);
  assert.equal(h.document.querySelectorAll('[aria-label="Jagdlatein-Chat öffnen"]').length,1);
  assert.equal(h.document.querySelector('[aria-label="Jagdlatein-Chat öffnen"]').getAttribute('href'),'/lernen/jagdlatein-chat');
  assert.equal(h.document.querySelectorAll('[aria-label="Zurück zur vorherigen Seite"]').length,1);
  assert.ok(h.document.querySelector('a[href="/lernen"]'),'Learning remains reachable in the shared menu');
  assert.equal(h.links.every(link=>link.prefetch===false),true);
  for(const link of h.links.filter(link=>typeof link.href==='object')){assert.equal(link.shallow,true);assert.equal(link.scroll,false);}
});
test('Server rendering has the same inert initial dock and never reads a browser location',()=>{
  const Link=({href,children,prefetch,...props})=>React.createElement('a',{...props,href:hrefString(href)},children);
  const load=createLoader({'next/link':{__esModule:true,default:Link},'next/navigation':{usePathname:()=>'/mein-revier'},
    'next/compat/router':{useRouter:()=>({isReady:true,pathname:'/mein-revier',asPath:'/mein-revier',query:{}})},
    './AppUpdateStatus':{__esModule:true,default:()=>null},'./WebCoursePlatformEntry':{__esModule:true,default:()=>null}});
  const html=local('react-dom/server').renderToStaticMarkup(React.createElement(load('components/GlobalHomeButton.js').default));
  assert.equal((html.match(/<nav\b/g)||[]).length,1);assert.equal((html.match(/<button[^>]*disabled=""/g)||[]).length,5);
  assert.match(html,/data-revier-navigation=""/);assert.doesNotMatch(html,/href="\/mein-revier\?/);
});
test('View choices preserve query context, remove invitation hash and never select optimistically',async t=>{
  const secret='A'.repeat(43),h=await fixture(t,{url:'/mein-revier?revier=wald&q=Spuren&tag=a&tag=b#gruppe-einladung='+secret});
  await h.click('Plan');assert.equal(h.pushes.length,1);assert.deepEqual(h.pushes[0],{pathname:'/mein-revier',query:{revier:'wald',q:'Spuren',tag:['a','b'],ansicht:'planung'}});
  assert.equal(h.dock('Karte').getAttribute('aria-current'),'page');assert.equal(h.dock('Plan').hasAttribute('aria-current'),false);
  assert.doesNotMatch(JSON.stringify(h.pushes),new RegExp(secret));
  await h.route('/mein-revier?revier=wald&q=Spuren&tag=a&tag=b&ansicht=planung');assert.equal(h.dock('Plan').getAttribute('aria-current'),'page');
  assert.equal(h.nav().classList.contains('mapNav'),false,'Non-map Revier views keep the lower left launcher position');
  await h.click('Karte');assert.deepEqual(h.pushes.at(-1).query,{revier:'wald',q:'Spuren',tag:['a','b']});
});
test('Unready, mismatched raw address or query cannot expose active selection links',async t=>{
  const h=await fixture(t,{ready:false,url:'/mein-revier?revier=wald&ansicht=planung'});
  for(const label of ['Karte','Einträge','Plan','Gruppe']){assert.equal(h.dock(label).tagName,'BUTTON');assert.equal(h.dock(label).disabled,true);}
  h.router.isReady=true;h.router.query={revier:'anders',ansicht:'planung'};await h.render();assert.equal(h.dock('Plan').tagName,'BUTTON');
  await h.route('/mein-revier?revier=wald&ansicht=planung');h.setAddress('/mein-revier?revier=wald&ansicht=gruppe');await h.render();assert.equal(h.dock('Gruppe').tagName,'BUTTON');
  assert.equal(h.pushes.length,0);
});
test('The existing one-time invitation scrub retains a working dock without leaking the bearer',async t=>{
  const secret='A'.repeat(43),h=await fixture(t,{url:'/mein-revier?ansicht=gruppe#gruppe-einladung='+secret,consumeInvite:true});
  assert.equal(h.window.location.hash,'#gruppe');assert.match(h.router.asPath,new RegExp(secret));
  assert.equal(h.dock('Gruppe').getAttribute('aria-current'),'page');await h.click('Karte');
  assert.deepEqual(h.pushes.at(-1),{pathname:'/mein-revier',query:{}});assert.doesNotMatch(JSON.stringify(h.pushes),new RegExp(secret));
  assert.doesNotMatch(h.window.sessionStorage.getItem('jl_page_history')||'',new RegExp(secret));
  const old=h.retain('Plan');h.router.asPath='/mein-revier?ansicht=gruppe#gruppe-einladung='+'B'.repeat(43);
  assert.equal(old().defaultPrevented,true,'A different pending invitation is a new origin even while the old scrubbed hash remains');
});
test('Invalid or repeated selection fields never highlight a substitute view',async t=>{
  const h=await fixture(t);
  for(const url of ['/mein-revier?ansicht=','/mein-revier?ansicht=unbekannt','/mein-revier?ansicht=karte&ansicht=gruppe','/mein-revier?revier=','/mein-revier?revier=wald&revier=zweites']){
    await h.route(url);assert.equal([...h.nav().children].filter(node=>node.hasAttribute('aria-current')).length,0,url);assert.equal(h.nav().classList.contains('mapNav'),false,url);
  }
  await h.route('/mein-revier?ansicht=uebersicht');assert.equal([...h.nav().children].filter(node=>node.hasAttribute('aria-current')).length,0,'Explicit overview stays in PageMenu, not a fake map selection');
});
test('Retained handlers stop before render, before passive cleanup and after true unmount',async t=>{
  const h=await fixture(t,{url:'/mein-revier?revier=wald'});
  const beforeAddress=h.retain('Plan');h.setAddress('/mein-revier?revier=wald#anderer-kontext');assert.equal(beforeAddress().defaultPrevented,true);
  await h.route('/mein-revier?revier=wald');const beforeCleanup=h.retain('Gruppe');let old;
  await h.route('/mein-revier?revier=zweites',()=>{old=beforeCleanup();});assert.equal(old.defaultPrevented,true);
  const afterUnmount=h.retain('Plan');await h.unmount();assert.equal(afterUnmount().defaultPrevented,true);assert.equal(h.pushes.length,0);
});
test('Menu keeps one full-page outlet, Back works and keyboard insets remain effective',async t=>{
  const h=await fixture(t,{url:'/mein-revier?revier=wald'});h.window.sessionStorage.setItem('jl_page_history',JSON.stringify(['/lernen','/mein-revier?revier=wald']));
  const menu=h.nav().querySelector('details'),outlet=h.document.getElementById('jl-page-menu');
  await React.act(async()=>{menu.open=true;menu.dispatchEvent(new h.window.Event('toggle'));});
  assert.equal(h.document.querySelector('main').getAttribute('inert'),'');assert.strictEqual(h.document.getElementById('jl-page-menu'),outlet);
  await React.act(async()=>menu.querySelector('summary').dispatchEvent(new h.window.KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true})));assert.equal(menu.open,false);
  await React.act(async()=>{Object.assign(h.viewport,{height:500});h.viewport.dispatchEvent(new h.window.Event('resize'));});
  assert.equal(h.nav().style.getPropertyValue('--navigation-bottom-inset'),'300px');
  const back=h.nav().querySelector('button[aria-label="Zurück zur vorherigen Seite"]');await React.act(async()=>nativeProps(back).onClick({defaultPrevented:false,preventDefault(){this.defaultPrevented=true;}}));
  assert.equal(h.pushes.at(-1),'/lernen');
});
test('Other routes retain the original dock and map-shell styling reserves the right-hand action',async t=>{
  const h=await fixture(t,{url:'/lernen'});assert.equal(h.nav().hasAttribute('data-revier-navigation'),false);
  assert.deepEqual([...h.nav().children].filter(n=>!n.matches('[aria-label="Jagdlatein-Chat öffnen"]')).map(dockWords),['Zurück','Lernen','Suche','Menü']);
  const css=fs.readFileSync(path.join(projectRoot,'styles/GlobalNavigation.module.css'),'utf8');
  assert.match(css,/\.nav\.revierNav\s*\{[^}]*grid-template-columns:repeat\(5,minmax\(0,1fr\)\)/);
  assert.match(css,/\.revierNav \.chatLauncher\s*\{[^}]*left:max\(16px,env\(safe-area-inset-left,0px\)\)[^}]*right:auto/);
  assert.match(css,/\.revierNav \.chatLauncher\s*\{[^}]*navigation-panel-bottom/);
  assert.match(css,/\.revierNav\.mapNav \.chatLauncher\s*\{[^}]*top:auto;[^}]*bottom:calc\(var\(--navigation-panel-bottom,90px\) \+ 58px\)[^}]*width:44px;[^}]*height:44px/);
  assert.match(css,/:global\(body:has\(\[data-revier-map\]\[data-map-google="true"\]\)\)[^}]*navigation-panel-bottom,90px\) \+ 108px/,'Google keeps its native branding strip unobstructed');
});
