const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), {execFileSync} = require('node:child_process');
const {createLoader, local, root} = require('./helpers/project-module.cjs');
const load = createLoader();
const {getExamReviewProgress, examReviewHref} = load('lib/exam-review-progress.js');
const review = load('lib/daily-review.js'), {packDailyReviewCatalog, unpackDailyReviewCatalog} = load('lib/daily-review-catalog.js');
const now = Date.UTC(2026, 10, 1, 12), day = 86400000;
const items = [{id:'wissen-test-wild',category:'wildkunde'}, {id:'wissen-test-dog',category:'hundewesen'}, {id:'wissen-test-fixed',category:'wildkunde'}, {id:'wissen-test-new',category:'wildkunde'}];
const catalog = packDailyReviewCatalog(items);
function history() {
 let data = review.parseReviewHistory(null);
 data = review.updateReviewHistory(data, items[0].id, false, now-3600000, 'old-error');
 data = review.updateReviewHistory(data, items[1].id, false, now, 'not-due-error');
 data = review.updateReviewHistory(data, items[2].id, false, now-2*day, 'former-error');
 data = review.updateReviewHistory(data, items[2].id, true, now, 'fixed');
 return data;
}
test('Counts actual distinct active questions, current errors and due overlap without treating old mistakes as open', () => {
 const value=history(), before=JSON.stringify(value), result=getExamReviewProgress(catalog,before,now);
 assert.deepEqual(result.total,{available:4,answered:3,due:1,mistakes:2});
 assert.deepEqual(result.byCategory.wildkunde,{available:3,answered:2,due:1,mistakes:1});
 assert.deepEqual(result.byCategory.hundewesen,{available:1,answered:1,due:0,mistakes:1});
 assert.equal(JSON.stringify(value),before);
 assert.deepEqual(getExamReviewProgress(catalog,null,now).total,{available:4,answered:0,due:0,mistakes:0});
});
test('All eligible entries are counted beyond the practice round size and expiry uses the exact existing boundary', () => {
 const many=Array.from({length:36},(_,i)=>({id:`wissen-count-${i}`,category:i%2?'hundewesen':'wildkunde'}));
 let h=review.parseReviewHistory(null);for(const item of many)h=review.updateReviewHistory(h,item.id,false,now,'one-'+item.id);
 const packed=packDailyReviewCatalog(many),raw=JSON.stringify(h);
 assert.deepEqual(getExamReviewProgress(packed,raw,now+599999).total,{available:36,answered:36,due:0,mistakes:36});
 assert.deepEqual(getExamReviewProgress(packed,raw,now+600000).total,{available:36,answered:36,due:36,mistakes:36});
});
test('Unknown and removed stored IDs do not fabricate category progress and inherited names are never answers', () => {
 let h=history();h=review.updateReviewHistory(h,'wissen-removed',false,now-day,'removed');
 assert.deepEqual(getExamReviewProgress(catalog,JSON.stringify(h),now).total,{available:4,answered:3,due:1,mistakes:2});
 const inherited=packDailyReviewCatalog([{id:'constructor',category:'wildkunde'}]);
 assert.deepEqual(getExamReviewProgress(inherited,null,now).total,{available:1,answered:0,due:0,mistakes:0});
});
test('Malformed catalog, duplicate bindings, unknown categories, law and unreadable history fail without false zero', () => {
 for(const value of [undefined,null,{},packDailyReviewCatalog([]),packDailyReviewCatalog([items[0],items[0]]),packDailyReviewCatalog([{id:'wissen-law',category:'jagdrecht'}]),packDailyReviewCatalog([{id:'wissen-other',category:'unknown'}]),{...catalog,rows:[[999,'bad',0]]}])assert.equal(getExamReviewProgress(value,null,now),null);
 for(const raw of [undefined,'','{','null','[]','{}','{"version":2,"entries":{}}','{"version":1,"entries":[]}',' '.repeat(1750001)])assert.equal(getExamReviewProgress(catalog,raw,now),null);
 for(const date of [-1,NaN,Infinity,1.1,8640000000000001])assert.equal(getExamReviewProgress(catalog,null,date),null);
 const invalid=history();invalid.entries[items[0].id].due=-1;
 assert.equal(getExamReviewProgress(catalog,JSON.stringify(invalid),now).total.answered,2);
});
test('Only exact public practice mode/category fields enter the practice URL', () => {
 assert.equal(examReviewHref('faellig'),'/lernen/fuenf-minuten?modus=faellig');
 assert.equal(examReviewHref('fehler','wildkunde'),'/lernen/fuenf-minuten?modus=fehler&kategorie=wildkunde');
 for(const category of ['jagdrecht','unknown','wildkunde&email=private',['wildkunde'],null])assert.equal(examReviewHref('fehler',category),null);
 for(const mode of ['',null,[], 'fehler&token=private'])assert.equal(examReviewHref(mode),null);
});
test('Plan supplement reuses the exact public common catalog while its client transform imports no answer pool or legal bank', () => {
 const actual=load('lib/daily-review-pool.js'),props=require('./helpers/exam-plan-snapshot.cjs').examPlanSnapshot(load);
 assert.deepEqual(props.reviewCatalog,actual.getPackedDailyReviewCatalog());
 assert.deepEqual(unpackDailyReviewCatalog(props.reviewCatalog),actual.getDailyReviewCatalog());
 assert.ok(!props.reviewCatalog.categories.includes('jagdrecht'));
 assert.doesNotMatch(JSON.stringify(props.reviewCatalog),/"q"|"answers"|"correct"|"explain"|"reading"|"sources"|email/);
 // Preserve the original total budget even though the page now fetches a single region.
 assert.ok(Buffer.byteLength(JSON.stringify(load('pages/lernen/pruefungsplan.js').getStaticProps().props))<128*1024);
 const encoded=JSON.stringify(props);
 assert.ok(Buffer.byteLength(encoded)<400000,'All-region study metadata stays within the documented400kB regression budget');
 assert.ok(require('node:zlib').gzipSync(encoded).length<100000,'Local gzip estimate stays within100kB; not a production transfer measurement');
 const filename=path.join(root,'pages/lernen/pruefungsplan.js');
 const {code}=local('next/dist/build/swc').transformSync(fs.readFileSync(filename,'utf8'),{filename,isPageFile:true,disableNextSsg:false,jsc:{parser:{syntax:'ecmascript',jsx:true},target:'es2022',transform:{react:{runtime:'automatic'}}},module:{type:'commonjs'}});
 assert.match(code,/__N_SSG/);assert.doesNotMatch(code,/daily-review-pool|learning-curriculum|exam-study-plan-server|regional-law-data/);
});
test('The November2 package preserves curriculum, regional law, review storage and official projection source text', () => {
 // Pin the complete later files before undoing exactly the reviewed changes.
 // The comparison below still checks every byte of the November 2 baseline.
 const published = (revision, file) => execFileSync('git', ['show', revision + ':' + file],
   {cwd:root, encoding:'utf8', maxBuffer:20e6}).replace(/\r\n/g,'\n');
 for(const name of ['lib/daily-review.js','lib/daily-review-catalog.js','lib/exam-study-plan-server.js','lib/learning-curriculum.js','data/learning-expansion-biology-2026-10-16.json','data/jagdrecht-regional/at.json','data/jagdrecht-regional/ch.json','data/jagdrecht-regional/de.json']){
  const before=published('8b12ce6253ce9bc090aad2c47bd660e5b2280002', name);
  const current=fs.readFileSync(path.join(root,name),'utf8').replace(/\r\n/g,'\n');
  let historical=current;
  if (name === 'data/learning-expansion-biology-2026-10-16.json') {
   assert.equal(current, published('450d88befa54ee63b70a4542e01835da25ed6fdd', name), name);
   const {stripWoodpeckerFootDataset} = require('./helpers/woodpecker-foot-addition-nov25.cjs');
   const {stripDigestionAbsorptionDataset} = require('./helpers/digestion-absorption-addition-nov08.cjs');
   const {stripBroodPatchDataset} = require('./helpers/brood-patch-addition-nov08.cjs');
   // The woodpecker helper first verifies and removes the later medullary-bone lesson.
   const initial = stripBroodPatchDataset(stripDigestionAbsorptionDataset(stripWoodpeckerFootDataset(JSON.parse(current))));
   historical = JSON.stringify(initial, null, 2) + '\n';
  }
  if (name === 'data/jagdrecht-regional/ch.json') {
   assert.equal(current, published('fc557331fe2312b73f7cd9ac3d510bed5597b86a', name), name);
   const data = JSON.parse(current);
   const block = value => value.regions.find(r => r.code === 'SG').articles.find(a => a.id === 'ch-sg-treffsicherheitsnachweis');
   const article = block(data), previous = block(JSON.parse(before));
   article.lawTitle = previous.lawTitle;
   article.sources[0].title = previous.sources[0].title;
   article.sources[0].url = previous.sources[0].url;
   historical = JSON.stringify(data, null, 2) + '\n';
  }
  assert.equal(historical,before,name);
 }
});
