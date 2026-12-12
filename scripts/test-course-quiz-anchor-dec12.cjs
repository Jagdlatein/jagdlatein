// Genuine native anchor/hashchange regression with the real course and lower-menu portal.
// Isolated layout/router/progress doubles; real bank answers are never selected.
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {createLoader,local,root:repository}=require('./helpers/project-module.cjs');
const React=local('react'),{JSDOM}=require(process.env.JAGDLATEIN_TEST_DOM||path.join(process.env.TEMP,'jagdlatein-page-menu-dom/node_modules/jsdom'));
const data=createLoader()('lib/learning-curriculum.js').getLearningModule('wissen-ausbau-oekologie-blattfunktion-2026');
assert.equal(data.lessons.length,9);assert.equal(data.questions.length,40);assert.equal(data.lessons.at(-1).id,'sonnen-schattenblaetter');assert.equal(data.questions.filter(q=>q.lessonId===data.lessons.at(-1).id).length,1);for(const q of data.questions)assert.equal(q.answers.length,4);
const realCards=createLoader()('lib/learning-flashcards.js').getFlashcardLessonSummary(data.id);assert.equal(realCards.lessons['sonnen-schattenblaetter'],1);
const settle=async()=>{for(let i=0;i<8;i++)await Promise.resolve();};
async function fixture({hash='#lesson-sonnen-schattenblaetter',ready=true,course=data,cards=realCards}={}){
 const base='/kurse/'+course.id,dom=new JSDOM('<!doctype html><html><body><div id="root"></div><nav id="nav"><details id="menu"><summary>Menü</summary><div data-navigation-view><div id="jl-page-menu"></div></div></details></nav></body></html>',{url:'https://example.invalid'+base+hash});
 const saved=new Map(),events=[],progress=[],records=[],scrolls=[],commits=[],calls=[];
 dom.window.HTMLElement.prototype.scrollIntoView=function(){scrolls.push(this.id);};dom.window.scrollTo=()=>{};
 for(const[key,value]of Object.entries({window:dom.window,document:dom.window.document,navigator:dom.window.navigator,IS_REACT_ACT_ENVIRONMENT:true})){saved.set(key,Object.getOwnPropertyDescriptor(globalThis,key));Object.defineProperty(globalThis,key,{value,configurable:true,writable:true});}
 const router={isReady:ready,asPath:base+hash,query:{},replace(href){calls.push(href);return new Promise(()=>{});}};
 const wrap=value=>({__esModule:true,default:value});
 const load=createLoader({'next/router':{useRouter:()=>router},'next/link':({children,href,...props})=>React.createElement('a',{href:typeof href==='string'?href:href.pathname,...Object.fromEntries(Object.entries(props).filter(([key])=>key!=='prefetch'))},children),
 './LearningToolLayout':wrap(({children})=>React.createElement('main',null,children)),'../lib/learning-media':{getLearningMedia:()=>null},'../hooks/useCourseProgress':(id,state)=>{progress.push({...state});return{};},'../lib/daily-review':{recordReviewAnswer:(...args)=>records.push(args)},'./CourseProgressNotice':wrap(()=>null)});
 const Course=load('components/LearningCourse.js').default;
 const cleanupNav=load('lib/single-view-navigation.js').installSingleViewNavigation(document.getElementById('nav'),document.getElementById('menu'));
 window.addEventListener('hashchange',()=>events.push({type:'hashchange',hash:window.location.hash}));
 document.addEventListener('click',event=>{if(event.target.textContent==='Zum Wissenscheck')events.push({type:'footer-native-click',defaultPrevented:event.defaultPrevented,hash:window.location.hash});});
 let root=local('react-dom/client').createRoot(document.getElementById('root'));
 const render=()=>React.act(async()=>{root.render(React.createElement(React.Profiler,{id:'course',onRender:()=>commits.push(window.location.hash)},React.createElement(Course,{module:course,flashcards:cards})));await settle();});
 const act=action=>React.act(async()=>{action();await settle();});
 const ticks=()=>React.act(async()=>{await new Promise(resolve=>window.setTimeout(resolve,15));await settle();});
 await render();await ticks();
 const footer=()=>[...document.querySelectorAll('a')].find(a=>a.textContent==='Zum Wissenscheck');
 const practice=()=>document.querySelector('[data-course-lesson-practice]');
 const menu=()=>document.getElementById('menu');
 const snapshot=()=>({hash:window.location.hash,history:window.history.length,menuOpen:menu().open,quizOpen:document.getElementById('wissenscheck').open,question:document.getElementById('current-question')?.textContent||null,answers:document.querySelectorAll('#wissenscheck button.answer').length,focus:document.activeElement.id,progress:progress.at(-1),records:[...records]});
 const openMenu=async()=>{await act(()=>menu().querySelector('summary').click());await ticks();assert.equal(menu().open,true);};
 const unmount=async()=>{if(root){await React.act(async()=>root.unmount());root=null;}};
 const close=async()=>{await unmount();cleanupNav();dom.window.close();for(const[key,descriptor]of saved)if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];};
 return{dom,data,router,events,progress,records,scrolls,commits,calls,render,act,ticks,footer,practice,menu,snapshot,openMenu,unmount,close};
}
async function reproduce(){
 const h=await fixture();try{const before=h.snapshot();await h.act(()=>h.footer().click());await h.ticks();const afterFooter=h.snapshot();await h.openMenu();await h.act(()=>h.practice().click());await h.ticks();return{before,afterFooter,afterPractice:h.snapshot(),events:h.events,commits:h.commits,scrolls:h.scrolls,practiceLabel:h.practice().getAttribute('aria-label'),flashcardText:[...document.querySelectorAll('a')].find(a=>a.textContent.startsWith('Diese Lektion mit'))?.textContent};}finally{await h.close();}
}
const handler=node=>node[Object.keys(node).find(key=>key.startsWith('__reactProps$'))].onClick;
const fakeEvent=extra=>({button:0,defaultPrevented:false,preventDefault(){this.defaultPrevented=true;},...extra});
const button=text=>[...document.querySelectorAll('button')].find(node=>node.textContent===text);
async function setup(t,options){const h=await fixture(options);t.after(()=>h.close());return h;}
test('Native footer click retains the committed lesson URL/history and opens/focuses the one existing quiz',async()=>{
 const h=await reproduce();
 assert.equal(h.afterFooter.hash,h.before.hash);assert.equal(h.afterFooter.history,h.before.history);
 assert.equal(h.afterFooter.quizOpen,true);assert.equal(h.afterFooter.focus,'quiz-heading');assert.equal(h.events.filter(e=>e.type==='hashchange').length,0);
 assert.equal(h.events.find(e=>e.type==='footer-native-click').defaultPrevented,true);
 assert.equal(h.afterPractice.menuOpen,false);assert.equal(h.afterPractice.focus,'quiz-heading');assert.equal(h.afterPractice.answers,4);assert.equal(h.afterPractice.question,data.questions.find(q=>q.lessonId==='sonnen-schattenblaetter').q);
 assert.deepEqual(h.afterPractice.progress,h.before.progress);assert.deepEqual(h.afterPractice.records,[]);
});
test('Fresh hard lesson URL directly starts its one actual question with four blind choices',async t=>{
 const h=await setup(t);await h.openMenu();await h.act(()=>h.practice().click());await h.ticks();
 assert.equal(h.snapshot().answers,4);assert.equal(h.menu().open,false);assert.equal(document.activeElement.id,'quiz-heading');
 assert.match(document.getElementById('wissenscheck').textContent,/Frage 1 von 1/);assert.equal(document.querySelector('#wissenscheck .feedback'),null);
 assert.equal(document.querySelectorAll('#wissenscheck').length,1);assert.equal(document.querySelectorAll('dialog').length,0);
});
test('Fresh direct quiz deep link still opens/focuses its forty-question intro and full round',async t=>{
 const h=await setup(t,{hash:'#wissenscheck'});assert.equal(h.snapshot().quizOpen,true);assert.equal(document.activeElement.id,'quiz-heading');
 assert.match(document.getElementById('wissenscheck').textContent,/Beantworte 40 Fragen/);await h.act(()=>button('Wissen prüfen').click());await h.ticks();
 assert.equal(h.snapshot().answers,4);assert.match(document.getElementById('wissenscheck').textContent,/Frage 1 von 40/);assert.equal(document.querySelector('#wissenscheck .feedback'),null);assert.deepEqual(h.records,[]);
});
test('The one-question aria label and one-card text use singular nouns',async t=>{
 const h=await setup(t);assert.equal(h.practice().getAttribute('aria-label'),'Sonnen- und Schattenblätter: 1 Frage üben');
 assert.equal([...document.querySelectorAll('a')].find(a=>a.textContent.startsWith('Diese Lektion mit')).textContent,'Diese Lektion mit 1 Lernkarte wiederholen');
});
const notes={CH:'Eigene Testdaten.',DE:'Eigene Testdaten.',AT:'Eigene Testdaten.'};
const synthetic={id:'anchor-fixture',title:'Eigener Testkurs',category:'Wildkunde',description:'Isolierte Testdaten.',objectives:['Zustand prüfen'],countries:['CH','DE','AT'],countryNotes:notes,sources:[],reviewedOn:'2026-10-04',lessons:[{id:'own',title:'Eigene Lektion',paragraphs:['Eigene Testdaten.'],takeaway:'Eigene Testdaten.',exercise:'Eigene Testdaten.'}],questions:[1,2].map(n=>({id:'own-q'+n,lessonId:'own',q:'Eigene Testfrage '+n,answers:[{id:'a',text:'Eigene Auswahl A'},{id:'b',text:'Eigene Auswahl B'},{id:'c',text:'Eigene Auswahl C'},{id:'d',text:'Eigene Auswahl D'}],correct:['a'],explain:'Eigene Erklärung.',countries:['DE','AT','CH']}))};
test('Reopening the current panel retains a synthetic answered run, feedback, progress and history',async t=>{
 const h=await setup(t,{course:synthetic,hash:'#lesson-own',cards:{lessons:{own:2}}});
 assert.match(h.practice().getAttribute('aria-label'),/2 Fragen üben$/);assert.match([...document.querySelectorAll('a')].find(a=>a.textContent.startsWith('Diese Lektion mit')).textContent,/2 Lernkarten wiederholen$/);
 await h.act(()=>document.querySelector('#wissenscheck summary').click());await h.ticks();await h.act(()=>button('Wissen prüfen').click());await h.act(()=>button('Eigene Auswahl A').click());await h.ticks();
 const before=h.snapshot(),feedback=document.querySelector('#wissenscheck .feedback').textContent,answered=[...document.querySelectorAll('#wissenscheck .answer')].map(node=>({text:node.textContent,disabled:node.disabled,pressed:node.getAttribute('aria-pressed')}));
 await h.act(()=>document.querySelector('#wissenscheck summary').click());await h.ticks();assert.equal(h.snapshot().quizOpen,false);
 await h.act(()=>h.footer().click());await h.ticks();const after=h.snapshot();assert.equal(after.quizOpen,true);assert.equal(after.focus,'quiz-heading');assert.equal(after.question,before.question);assert.equal(after.hash,before.hash);assert.equal(after.history,before.history);assert.deepEqual(after.progress,before.progress);assert.deepEqual(after.records,before.records);
 assert.equal(document.querySelector('#wissenscheck .feedback').textContent,feedback);assert.deepEqual([...document.querySelectorAll('#wissenscheck .answer')].map(node=>({text:node.textContent,disabled:node.disabled,pressed:node.getAttribute('aria-pressed')})),answered);assert.deepEqual(h.records,[['own-q1',true]]);
});
for(const change of ['unready','raw-hash','router-path','query','account-deleted','unmount'])test('Outgoing footer is inert before action after '+change,async t=>{
 const h=await setup(t),click=handler(h.footer()),before=h.snapshot(),event=fakeEvent();
 if(change==='unready')h.router.isReady=false;
 if(change==='raw-hash')window.history.replaceState(null,'','/kurse/'+data.id+'#lesson-photosynthese');
 if(change==='router-path')h.router.asPath='/kurse/another-course';
 if(change==='query')h.router.query={account:'different'};
 if(change==='account-deleted')await h.act(()=>window.dispatchEvent(new window.Event('jagdlatein-account-deleted')));
 if(change==='unmount')await h.unmount();
 await h.act(()=>click(event));await h.ticks();assert.equal(event.defaultPrevented,true);assert.deepEqual(h.records,[]);assert.equal(h.scrolls.includes('quiz-heading'),false);assert.equal(h.calls.length,0);
 if(change!=='unmount'){assert.equal(h.snapshot().quizOpen,false);assert.deepEqual(h.snapshot().progress,before.progress);}
});
test('Modified or already cancelled link gestures retain their anchor semantics without opening the panel',async t=>{
 const h=await setup(t),click=handler(h.footer());assert.equal(h.footer().getAttribute('href'),'#wissenscheck');
 for(const extra of [{ctrlKey:true},{metaKey:true},{shiftKey:true},{altKey:true},{button:1},{defaultPrevented:true}]){const event=fakeEvent(extra);await h.act(()=>click(event));assert.equal(event.defaultPrevented,!!extra.defaultPrevented);assert.equal(h.snapshot().quizOpen,false);}
 assert.deepEqual(h.records,[]);assert.equal(h.calls.length,0);
});
test('A primary detail-zero activation reselect focuses the current quiz without another native hash event',async t=>{
 const h=await setup(t);await h.act(()=>h.footer().click());await h.ticks();document.getElementById('current-lesson-heading').focus();const count=h.scrolls.filter(id=>id==='quiz-heading').length;
 const activation=new window.MouseEvent('click',{bubbles:true,cancelable:true,button:0,detail:0});await h.act(()=>h.footer().dispatchEvent(activation));await h.ticks();assert.equal(activation.defaultPrevented,true);assert.equal(document.activeElement.id,'quiz-heading');assert.equal(h.scrolls.filter(id=>id==='quiz-heading').length,count+1);assert.equal(h.events.filter(e=>e.type==='hashchange').length,0);assert.equal(h.snapshot().history,1);
});
