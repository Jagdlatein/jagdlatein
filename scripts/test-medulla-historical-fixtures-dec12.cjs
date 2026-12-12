// Isolated mutation/consistency proof for the externally proposed two helpers.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process'),{createHash}=require('node:crypto');
const {createLoader,root:repo}=require('./helpers/project-module.cjs');
const foot=require(path.join(repo,'scripts/helpers/woodpecker-foot-addition-nov25.cjs'));
const guttation=require(path.join(repo,'scripts/helpers/guttation-addition-nov25.cjs'));
const medulla=require(path.join(repo,'scripts/helpers/medullary-bone-addition-dec06.cjs'));
const biology='data/learning-expansion-biology-2026-10-16.json',bioKey='../'+biology,afternoon='../data/learning-expansion-afternoon-2026-10-16.json';
const normal=createLoader(),raw=normal(biology),live=normal('lib/learning-curriculum.js'),course=live.getLearningModule(medulla.addition.courseId);
const beforeRaw=JSON.parse(execFileSync('git',['show',`${medulla.baselineCommit}:${biology}`],{cwd:repo,encoding:'utf8',maxBuffer:30000000}));
const beforeCourse=createLoader({[bioKey]:beforeRaw})('lib/learning-curriculum.js').getLearningModule(medulla.addition.courseId);
const originalFootSource=execFileSync('git',['show','e0d606c65d8905561de970d51c321a8c03aacca3:scripts/helpers/woodpecker-foot-addition-nov25.cjs'],{cwd:repo,encoding:'utf8'});
const originalFoot={exports:{}};new Function('require','module','exports',originalFootSource)(require,originalFoot,originalFoot.exports);
const beforeFoot=originalFoot.exports.stripWoodpeckerFootDataset(beforeRaw);
const cards=normal('lib/learning-flashcards.js').getFlashcards(),namedCard=cards.find(card=>card.id===medulla.newCardId);
const sha=value=>createHash('sha256').update(value).digest('hex');

test('Raw direct projections and fixture imports preserve the complete original pre-Medulla biology; the normal loader still retains the exact live appendix',()=>{
 assert.deepEqual(guttation.stripGuttationDataset(raw),beforeRaw);
 assert.deepEqual(foot.stripWoodpeckerFootDataset(raw),beforeFoot);
 assert.deepEqual(guttation.guttationBaselineFixture()[bioKey],beforeRaw);
 assert.deepEqual(foot.woodpeckerFootBaselineFixture()[bioKey],beforeFoot);
 for(const fixture of [guttation.guttationBaselineFixture(),foot.woodpeckerFootBaselineFixture()]){
  const historical=medulla.createMedullaHistoricalLoader(createLoader,fixture);
  assert.deepEqual(historical(biology),fixture[bioKey]);
  assert.deepEqual(historical('lib/learning-curriculum.js').getLearningModule(medulla.addition.courseId),beforeCourse);
 }
 assert.equal(course.lessons.length,6);assert.equal(course.lessons.at(-1).id,'medulla');assert.equal(normal(biology).modules.find(item=>item.id===course.id).lessons.at(-1).id,'medulla');
 assert.equal(cards.filter(card=>card.id===medulla.newCardId).length,1);
});

test('Both shared prepared-course entrypoints remove only the pinned Medulla object and keep every previous course field exact',()=>{
 for(const project of [foot.stripWoodpeckerFootCourse,guttation.stripGuttationCourse]){
  assert.deepEqual(project(course),beforeCourse);
  const changed=structuredClone(course);changed.lessons[0].paragraphs[0]+=' old text must survive';
  const actual=project(changed);assert.equal(actual.lessons[0].paragraphs[0],changed.lessons[0].paragraphs[0]);assert.notDeepEqual(actual,beforeCourse);
  for(const change of [item=>item.lessons.at(-1).paragraphs[0]+=' changed',item=>item.lessons.at(-1).reviewedOn='2026-10-16',item=>item.questions.at(-1).answers.reverse(),item=>item.sources.at(-1).label+=' changed',item=>item.lessons.push({id:'not-approved'}),item=>item.questions.at(-1).id+='-forged']){const value=structuredClone(course);change(value);assert.throws(()=>project(value));}
 }
});

test('Both raw dataset entrypoints reject altered lesson, answer, sources and claim roles while retaining old unrelated text changes visibly',()=>{
 for(const project of [foot.stripWoodpeckerFootDataset,guttation.stripGuttationDataset]){
  for(const change of [item=>item.modules.find(value=>value.id===course.id).lessons.at(-1).paragraphs[0]+=' drift',item=>item.modules.find(value=>value.id===course.id).questions.at(-1).answer=3,item=>item.modules.find(value=>value.id===course.id).sources.at(-1).checkedOn='2026-10-16',item=>item.evidence.at(-1).claims[0].claim+=' drift',item=>item.evidence.at(-1).claims[0].sourceRoles[item.evidence.at(-1).claims[0].sourceUrls[0]]+=' drift',item=>item.evidence.push({moduleId:'unapproved',lessonId:'other',claims:[]})]){const changed=structuredClone(raw);change(changed);assert.throws(()=>project(changed));}
  const changed=structuredClone(raw);changed.modules.find(value=>value.id===course.id).lessons[0].paragraphs[0]+=' old change';
  const actual=project(changed);assert.equal(actual.modules.find(value=>value.id===course.id).lessons[0].paragraphs[0],changed.modules.find(value=>value.id===course.id).lessons[0].paragraphs[0]);
 }
});

test('Plain-card projections reject changed appendix cards and retain complete old card objects; fixture-derived practice choices stay exact',()=>{
 const sample=[cards[0],namedCard,cards[1]],expected=[cards[0],cards[1]];
 for(const project of [foot.stripWoodpeckerFootCards,guttation.stripGuttationCards]){
  assert.deepEqual(project(sample),expected);
  for(const change of [item=>item.answer+=' drift',item=>item.reviewedOn='2026-10-16',item=>item.sources.reverse(),item=>item.id+='-forged']){const changed=structuredClone(sample);change(changed[1]);assert.throws(()=>project(changed));}
  const changed=structuredClone(sample);changed[0].explanation+=' old edit';assert.equal(project(changed)[0].explanation,changed[0].explanation);
 }
 const practice=normal('lib/learning-flashcards.js').getFlashcardExport(null,{withChoices:true}).cards;
 const projected=createLoader(foot.woodpeckerFootBaselineFixture())('lib/learning-flashcards.js').getFlashcardExport(null,{withChoices:true}).cards;
 const removed=new Set([medulla.newCardId,...foot.newCardIds]);assert.deepEqual(projected,practice.filter(item=>!removed.has(item.id)));
 assert.equal(practice.find(item=>item.id===medulla.newCardId).choices.length,4);
});

test('Seven exact byte guards execute the correct original/canonical assertions and reject unknown or changed external working bytes',()=>{
 const working='23e6e8fc8fd6c3e1b5ad115b92036b901d0dc3613332d4edd0deb0c283a607c9',canonicalHash='7f9764ac4d41ba85c5a471e1a5a1d0923d25aa3fd60c8ce33821479b4180e2e6';
 const relative=afternoon.replace('../',''),filename=path.resolve(repo,relative),before=fs.readFileSync(filename);
 const canonical=execFileSync('git',['show','e0d606c65d8905561de970d51c321a8c03aacca3:'+relative],{cwd:repo}),crlf=Buffer.from(canonical.toString('utf8').replaceAll('\n','\r\n'));
 assert.equal(sha(canonical),canonicalHash);assert.equal(sha(crlf),working);assert.deepEqual(JSON.parse(canonical.toString('utf8')),JSON.parse(crlf.toString('utf8')));
 assert.deepEqual(guttation.guttationBaselineFixture({[afternoon]:{untrusted:'not admitted'}})[afternoon],JSON.parse(canonical.toString('utf8')));
 const guardSource=fs.readFileSync(path.join(repo,'scripts/helpers/afternoon-source-isolation-dec06.cjs'),'utf8');
 const external=path.join(repo,'isolated-protected-working-file-only.json');
 const names=['test-exam-catalog-expansion-nov17.cjs','test-fish-gill-learning-nov25.cjs','test-forest-regeneration-learning.cjs','test-insect-respiration-learning-nov25.cjs','test-marmot-hibernation-learning.cjs','test-red-deer-flehmen-learning-nov25.cjs','test-stockente-lamellae-lesson.cjs'];
 function execute(block,current,protectedBytes=crlf){
  const mockFs={readFileSync(file){const resolved=path.resolve(String(file));if(resolved===filename)return current;if(resolved===external)return protectedBytes;throw new Error('Unexpected isolated file read');}};
  const guard={exports:{}};new Function('require','module','exports','process',guardSource)(id=>id==='node:fs'?mockFs:require(id),guard,guard.exports,{env:{JAGDLATEIN_PROTECTED_WORKING_FILE:external}});
  const pins=[],checked={equal(actual,expected,...rest){pins.push(expected);return assert.equal(actual,expected,...rest);}};
  new Function('assert','createHash','fs','path','root','isProtectedAfternoonWorkingCopy',block)(checked,createHash,mockFs,path,repo,guard.exports.isProtectedAfternoonWorkingCopy);
  return pins;
 }
 for(const name of names){
  const source=fs.readFileSync(path.join(repo,'scripts',name),'utf8');
  const blocks=[...source.matchAll(/  if \(isProtectedAfternoonWorkingCopy\(root\)\) \{\n[\s\S]*?\n  \} else \{\n[\s\S]*?\n  \}/g)];assert.equal(blocks.length,1,name);
  const block=blocks[0][0];assert.equal((block.match(/assert\.equal\(/g)||[]).length,2);assert.ok(block.includes(working)&&block.includes(canonicalHash));
  assert.deepEqual(execute(block,crlf),[working],`${name}: original working-byte assertion executes`);
  assert.deepEqual(execute(block,canonical),[canonicalHash],`${name}: exact canonical assertion executes`);
  assert.throws(()=>execute(block,Buffer.concat([canonical,Buffer.from(' ')])),`${name}: even JSON-equal unknown byte variants fail`);
  assert.throws(()=>execute(block,canonical,canonical),`${name}: separately named protected working bytes must stay exact`);
  assert.throws(()=>execute(block.replace(working,canonicalHash),crlf),`${name}: changed original pin fails`);
  assert.throws(()=>execute(block.replace(canonicalHash,working),canonical),`${name}: changed canonical pin fails`);
 }
 assert.equal(sha(fs.readFileSync(filename)),sha(before));
});
