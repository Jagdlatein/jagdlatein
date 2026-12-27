// Independent placement/SSG/preservation checks. No image, data, storage or
// network mutation: every photograph is an existing local published asset.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), { execFileSync } = require('node:child_process');
const { createLoader, local, root } = require('./helpers/project-module.cjs');
const ceca = require('./helpers/avian-ceca-addition-oct29.cjs');
const nictitating = require('./helpers/avian-nictitating-addition-nov01.cjs');
const coot = require('./helpers/coot-swimming-lobes-addition-nov01.cjs');
const sharp = local('sharp'), swc = local('next/dist/build/swc');
const load = createLoader(), project = load('lib/lesson-photos-server.js').getCourseLessonPhotos;
const curriculum = load('lib/learning-curriculum.js');
const { learningModules, getLearningModule } = curriculum;

// Editorially approved lesson/paragraph/photo boundaries, independent of the
// implementation's private placement table. Other lessons receive no image.
const expected = {
  'wissen-ausbau-biologie-vogelkoerper-2026': { schwimmlappen: ['lessonDetail-cootFeet'] },
  'wissen-ausbau-raubwildoekologie': {vielfalt:['wildlife-fuchs','wildlife-dachs']},
  'wissen-federwild-beobachtung': {'vogel-merkmale':['wildlife-stockente','wildlife-fasan']},
  'wissen-vertiefung-wild-huehner-nachwuchs': {feldhuehner:['wildlife-rebhuhn']},
  'wissen-vertiefung-kiefernzapfen-round6-2026': {zapfenschuppen:['plant-waldkiefer']},
  'wissen-ausbau-federaufbau-funktion-2026': {feinbau:['detail-mallardFeather']},
  'wissen-vertiefung-geweih-horn-gewebe-2026': {gewebe:['detail-rehSkull']},
  'wissen-gams-steinbock': { 'berg-merkmale': ['wildlife-gamswild', 'wildlife-steinwild'] },
  'wissen-ausbau-hasenartige': { merkmale: ['wildlife-feldhase', 'wildlife-wildkaninchen'] },
  'wissen-vertiefung-wild-hirsche-vergleichen': { jahresmerkmale: ['wildlife-damwild'] },
  'wissen-vertiefung-wild-kleine-beutegreifer': { marder:['wildlife-baummarder','wildlife-steinmarder'], wiesel: ['wildlife-hermelin'] },
  'wissen-ausbau-baumarten-waldaufbau': { nadelmerkmale: ['plant-fichte'], laubmerkmale:['plant-stieleiche'] },
  'wissen-vertiefung-laubblatt-merkmale-round4-2026': { 'blatt-oder-blaettchen':['plant-eberesche'], nervatur: ['plant-rotbuche'], 'umriss-rand': ['plant-haengebirke'] },
  'wissen-vertiefung-jagdhunderassen': { 'kurzhaar-drahthaar': ['breed-deutsch-drahthaar'] },
  'wissen-vertiefung-waldstruktur-standort': { schichten: ['landscape-wald-pflanzen'] },
  'wissen-lebensraeume-biotopverbund': { 'biotop-funktion': ['landscape-natur-revier'] },
};
const expectedPaths = {
  'lessonDetail-cootFeet': '/lernen/pruefungswissen-2026-11-01/blaesshuhn-schwimmlappen.jpg',
  ...Object.fromEntries(['fuchs','dachs','stockente','fasan','rebhuhn','baummarder','steinmarder'].map(id=>['wildlife-'+id,`/wildkunde/nachweise-2026/${id}.jpg`])),
  ...Object.fromEntries(['stieleiche','eberesche','waldkiefer'].map(id=>['plant-'+id,`/lernen/pflanzen/${id}.jpg`])),
  'detail-mallardFeather':'/lernen/wilddetails-2026/stockente-feder.jpg',
  'detail-rehSkull':'/lernen/wilddetails-2026/reh-schaedel.jpg',
  'wildlife-gamswild': '/wildkunde/nachweise-2026/gamswild.jpg',
  'wildlife-steinwild': '/wildkunde/nachweise-2026/steinwild.jpg',
  'wildlife-feldhase': '/wildkunde/nachweise-2026/feldhase.jpg',
  'wildlife-wildkaninchen': '/wildkunde/nachweise-2026/wildkaninchen.jpg',
  'wildlife-damwild': '/wildkunde/nachweise-2026/damwild.jpg',
  'wildlife-hermelin': '/wildkunde/nachweise-2026/hermelin.jpg',
  'plant-fichte': '/lernen/pflanzen/fichte.jpg',
  'plant-rotbuche': '/lernen/pflanzen/rotbuche.jpg',
  'plant-haengebirke': '/lernen/pflanzen/haengebirke.jpg',
  'breed-deutsch-drahthaar': '/lernen/deutsch-drahthaar.jpg',
  'landscape-wald-pflanzen': '/lernen/kategorien-2026/wald-pflanzen.jpg',
  'landscape-natur-revier': '/lernen/kategorien-2026/natur-revier.jpg',
};
const allMaps = learningModules.map(module => [module, project(module)]);
const photos = allMaps.flatMap(([, map]) => Object.values(map).flat());
const paragraphFor = photo => ({'wildlife-fasan':1,'wildlife-rebhuhn':2,'plant-eberesche':1}[photo.id] || 0);
const appendices = [ceca, nictitating, coot];
const newQuestions = new Set(appendices.map(({ courseId, questionId }) => `${courseId}-${questionId}`));
function formerCourse(course) {
  return coot.stripCootSwimmingLobesAddition(nictitating.stripAvianNictitatingAddition(ceca.stripAvianCecaAddition(course)));
}

function historicalLoader(revision) {
  const cache = new Map();
  function oldLoad(relative) {
    const filename = path.resolve(root, relative), gitPath = path.relative(root, filename).replaceAll('\\', '/');
    assert.ok(gitPath && !gitPath.startsWith('../') && !path.isAbsolute(gitPath));
    if (cache.has(filename)) return cache.get(filename).exports;
    const source = execFileSync('git', ['show', `${revision}:${gitPath}`], { cwd: root, encoding: 'utf8', maxBuffer: 30 * 1024 * 1024 });
    const module = { exports: {} }; cache.set(filename, module);
    if (gitPath.endsWith('.json')) { module.exports = JSON.parse(source.replace(/^\uFEFF/, '')); return module.exports; }
    const { code } = swc.transformSync(source, { filename, disableNextSsg: true, jsc: { parser: { syntax: 'ecmascript', jsx: true }, target: 'es2022', transform: { react: { runtime: 'automatic' } } }, module: { type: 'commonjs' } });
    new Function('require', 'module', 'exports', code)(id => {
      if (id.endsWith('.module.css')) return { __esModule: true, default: new Proxy({}, { get: (_, key) => String(key) }) };
      return id.startsWith('.') ? oldLoad(path.resolve(path.dirname(filename), path.extname(id) ? id : `${id}.js`)) : local(id);
    }, module, module.exports);
    return module.exports;
  }
  return oldLoad;
}
// Pin both the original three-appendix milestone and the later published
// inventory. Never derive the expected snapshot from HEAD or the working tree.
const old = historicalLoader('7722b8d0a918bce26e51f7984d3dd877709ab60f');
const illustrated = historicalLoader('7d6c08ac718127ae10c14edb87ed93a78e526e7d');
const published = historicalLoader('2f30e75aca872bcc8e7d8aa6fd0e4205bda90dc4');

test('Exactly sixteen real courses, twenty exact lessons and twenty-five approved photographs receive audited paragraph placements', () => {
  assert.equal(Object.keys(expected).length, 16);
  let courseCount = 0, lessonCount = 0;
  for (const [module, map] of allMaps) {
    const intended = expected[module.id] || {};
    assert.deepEqual(Object.keys(map), Object.keys(intended), module.id);
    if (Object.keys(map).length) courseCount++;
    for (const [lessonId, images] of Object.entries(map)) {
      lessonCount++;
      const lesson = module.lessons.find(lesson => lesson.id === lessonId); assert.ok(lesson);
      assert.deepEqual(images.map(photo => photo.id), intended[lessonId]);
      for (const photo of images) {
        assert.equal(photo.afterParagraph, paragraphFor(photo)); assert.ok(lesson.paragraphs[photo.afterParagraph]);
        assert.equal(photo.src, expectedPaths[photo.id]);
      }
    }
  }
  assert.equal(courseCount, 16); assert.equal(lessonCount, 20); assert.equal(photos.length, 25);
  assert.equal(new Set(photos.map(photo => photo.src)).size, 25);
});

function assertInventory(maps, lessonCount, withoutPhotos) {
  let lessons = 0, unillustrated = 0;
  for (const [module, map] of maps) for (const lesson of module.lessons) {
    lessons++;
    if (!expected[module.id]?.[lesson.id]) { unillustrated++; assert.equal(Object.hasOwn(map, lesson.id), false); }
    for (const photo of map[lesson.id] || []) assert.equal(photo.afterParagraph,paragraphFor(photo));
  }
  assert.equal(lessons, lessonCount); assert.equal(unillustrated, withoutPhotos);
}

test('Both the 876- and 912-lesson inventories exclude photographs from unapproved paragraphs and lessons including Nickhaut', () => {
  const original = illustrated('lib/learning-curriculum.js').learningModules;
  assertInventory(original.map(module => [module, project(module)]), 876, 856);
  assertInventory(allMaps, 912, 892);
  const nickhaut = getLearningModule(nictitating.courseId);
  assert.ok(nickhaut.lessons.some(lesson => lesson.id === nictitating.lessonId));
  assert.equal(Object.hasOwn(project(nickhaut), nictitating.lessonId), false, 'The new Nickhaut explanation has no approved illustrative photograph');
  for (const value of [undefined, null, false, '', [], {}, { id: 'unknown' }, { id: 'wissen-rehwild-jahreslauf', lessons: [] }]) assert.deepEqual(project(value), {});
  const course = getLearningModule('wissen-gams-steinbock');
  assert.throws(() => project({ ...course, lessons: course.lessons.filter(lesson => lesson.id !== 'berg-merkmale') }), /Missing audited photo lesson/);
});

test('All twenty-five actual JPEG files exist in the public allowlist and their decoded pixel dimensions match the payload', async () => {
  const allowed = new Set(load('lib/learning-image-paths.js').learningImagePaths);
  const publicRoot = path.join(root, 'public');
  await Promise.all(photos.map(async photo => {
    assert.ok(allowed.has(photo.src), photo.src); assert.match(photo.src, /^\/(?:lernen|wildkunde)\/.+\.jpg$/);
    const filename = path.resolve(publicRoot, `.${photo.src}`);
    assert.ok(filename.startsWith(publicRoot + path.sep)); assert.ok(fs.statSync(filename).isFile());
    const actual = await sharp(filename).metadata();
    assert.equal(actual.format, 'jpeg', photo.src);
    assert.equal(actual.width, photo.width, photo.src); assert.equal(actual.height, photo.height, photo.src);
    assert.ok(photo.width >= 250 && photo.height >= 300);
  }));
});

test('Every payload carries a visible explanation and limit plus the existing author, license, original source and documented modifications', () => {
  const wildlife = load('lib/wildlife-photographs.js').wildlifePhotographs;
  const plants = load('lib/nature-photos.js').plantPhotos;
  const details = load('lib/wild-detail-atlas.js').wildDetailPhotos;
  const landscapes = load('lib/learning-category-photos.js').categoryPhotographs;
  const breeds = load('lib/learning-media.js').breedPictures;
  const foot = load('data/reviews/coot-foot-photo-2026-11-01.json').assets.find(photo => photo.id === 'cootFeet');
  for (const photo of photos) {
    assert.deepEqual(Object.keys(photo).sort(), ['id', 'src', 'width', 'height', 'alt', 'caption', 'limit', 'afterParagraph', 'author', 'license', 'licenseUrl', 'sourceUrl', 'modifications'].sort());
    assert.equal(photo.alt, photo.caption); assert.ok(photo.caption.length > 65 && photo.limit.length > 55);
    assert.ok(photo.author && photo.modifications); assert.equal(new URL(photo.sourceUrl).hostname, 'commons.wikimedia.org');
    if(photo.id==='plant-waldkiefer'){assert.equal(photo.license,'Public domain');assert.equal(photo.licenseUrl,'https://commons.wikimedia.org/wiki/Commons:Public_domain');}
    else{assert.equal(new URL(photo.licenseUrl).hostname, 'creativecommons.org'); assert.match(photo.license, /CC/);}
    const [kind, ...parts] = photo.id.split('-'), sourceKey = parts.join('-');
    if (kind === 'lessonDetail') assert.equal(sourceKey, 'cootFeet', 'Only the one named new lesson-detail source is approved');
    const source = kind === 'wildlife' ? wildlife[sourceKey] : kind === 'plant' ? plants[sourceKey] : kind === 'landscape' ? landscapes[sourceKey] : kind === 'detail' ? details[sourceKey] : kind === 'lessonDetail' ? foot : breeds.find(item => item.src === photo.src);
    assert.ok(source); assert.equal(photo.license, source.license); assert.equal(photo.licenseUrl, source.licenseUrl);
    assert.equal(photo.sourceUrl, source.sourceUrl || source.sourcePage || source.creditUrl || source.url);
    if (source.author === 'Giles Laurent') assert.equal(photo.author, '© Giles Laurent · gileslaurent.com');
    else if (sourceKey === 'hermelin') assert.equal(photo.author, 'James Lindsey at Ecology of Commanster');
    else assert.equal(photo.author, source.author);
  }
  const byId = Object.fromEntries(photos.map(photo => [photo.id, photo]));
  assert.match(byId['wildlife-wildkaninchen'].limit, /Tasmanien/);
  assert.match(byId['wildlife-steinwild'].limit, /keinen gemeinsamen Maßstab/);
  assert.match(byId['plant-fichte'].limit, /Nadelunterseite/);
  assert.match(byId['breed-deutsch-drahthaar'].limit, /Ausbildungsstand, Gesundheit und individuelle Eignung/);
  assert.match(byId['wildlife-damwild'].modifications, /Originalausschnitt von Ellicrum/);
  assert.match(byId['lessonDetail-cootFeet'].limit, /London, August 2014; andere Aufnahme als der Blässhuhnfilm aus Bled/);
  assert.equal(byId['lessonDetail-cootFeet'].modifications, foot.modifications);
});

test('Projection does not mutate any raw course or shared photo object and callers cannot contaminate later results', () => {
  const photographModules = ['lib/wildlife-photographs.js', 'lib/nature-photos.js', 'lib/learning-category-photos.js', 'lib/learning-media.js', 'data/reviews/coot-foot-photo-2026-11-01.json'];
  const sources = photographModules.map(file => load(file));
  const beforeCourses = JSON.stringify(learningModules), beforePhotos = JSON.stringify(sources);
  for (const module of learningModules) project(module);
  assert.equal(JSON.stringify(learningModules), beforeCourses); assert.equal(JSON.stringify(sources), beforePhotos);
  const module = getLearningModule('wissen-gams-steinbock'), first = project(module);
  first['berg-merkmale'][0].caption = 'caller-only modification'; first['berg-merkmale'].push({ src: 'caller-only' });
  const later = project(module);
  assert.equal(later['berg-merkmale'].length, 2); assert.notEqual(later['berg-merkmale'][0].caption, 'caller-only modification');
  assert.equal(JSON.stringify(learningModules), beforeCourses); assert.equal(JSON.stringify(sources), beforePhotos);
});

test('The illustrated release retains 7722b8d beyond the three exact appendices and all current course and question fields match publication', () => {
  const baseline = old('lib/learning-curriculum.js');
  const milestone = illustrated('lib/learning-curriculum.js');
  assert.deepEqual(milestone.learningCounts, { modules: 198, lessons: 876, questions: 2750 });
  assert.deepEqual(milestone.learningModules.map(formerCourse), baseline.learningModules);
  assert.deepEqual(milestone.learningQuestions.filter(question => !newQuestions.has(question.id)), baseline.learningQuestions);
  const release = published('lib/learning-curriculum.js');
  assert.deepEqual(curriculum.learningCounts, { modules: 198, lessons: 912, questions: 2801 });
  assert.deepEqual(learningModules, release.learningModules);
  assert.deepEqual(curriculum.learningQuestions, release.learningQuestions);
  const retained = new Set(milestone.learningQuestions.map(question => question.id));
  assert.deepEqual(curriculum.learningQuestions.filter(question => retained.has(question.id)), milestone.learningQuestions);
});

test('All 1755 original cards, the three appendices, the 116 starters and the full published deck retain complete fields and order', () => {
  const before = old('lib/learning-flashcards.js').getFlashcards();
  const first = illustrated('lib/learning-flashcards.js').getFlashcards();
  const cards = load('lib/learning-flashcards.js').getFlashcards();
  assert.equal(before.length, 1755);
  assert.equal(first.length, 1758);
  assert.equal(cards.length, 1809);
  const oldIds = new Set(before.map(card => card.id));
  const firstIds = new Set(first.map(card => card.id));
  assert.deepEqual(first.filter(card => oldIds.has(card.id)), before);
  assert.deepEqual(first.slice(0, 116), before.slice(0, 116));
  assert.deepEqual(first.filter(card => !oldIds.has(card.id)).map(card => card.id).sort(), [...newQuestions].map(id => `flash-${id}`).sort());
  assert.deepEqual(cards.filter(card => firstIds.has(card.id)), first);
  assert.deepEqual(cards.slice(0, 116), before.slice(0, 116));
  assert.deepEqual(cards, published('lib/learning-flashcards.js').getFlashcards());
});

test('The ranked bank retains all original questions without photo metadata and never reveals the solution while asking', () => {
  const first = illustrated('data/questions-full.js').QUESTIONS;
  const bank = load('data/questions-full.js').QUESTIONS;
  assert.deepEqual(first.filter(question => !newQuestions.has(question.id)), old('data/questions-full.js').QUESTIONS);
  const firstIds = new Set(first.map(question => question.id));
  assert.deepEqual(bank.filter(question => firstIds.has(question.id)), first);
  assert.deepEqual(bank, published('data/questions-full.js').QUESTIONS);
  const question = curriculum.learningQuestions.find(question => question.learningCategory === 'Wildkunde');
  const state = { phase: 'asking', index: 0, questions: [question], roundId: 'synthetic', country: 'CH', topic: 'Wildkunde', points: 0, correctAnswers: 0, timedOutAnswers: 0, serverNow: 1000, deadlineAt: 2000 };
  const live = load('lib/ranked-quiz-server.js').publicRound(state);
  assert.deepEqual(live, old('lib/ranked-quiz-server.js').publicRound(state));
  assert.deepEqual(Object.keys(live.question).sort(), ['id', 'q', 'answers'].sort());
  for (const file of ['lib/learning-flashcards.js', 'components/LearningFlashcards.js', 'lib/ranked-quiz-server.js', 'app/quiz-app/run/page.jsx']) assert.doesNotMatch(fs.readFileSync(path.join(root, file), 'utf8'), /lesson-photos-server|LessonPhotos|lessonPhotos/);
});

test('All 198 SSG routes retain the seven original props at the photo milestone and match the published course, card and title updates', () => {
  const page = load('pages/kurse/[slug].js'), baseline = old('pages/kurse/[slug].js');
  const first = illustrated('pages/kurse/[slug].js'), release = published('pages/kurse/[slug].js');
  assert.deepEqual(page.getStaticPaths(), baseline.getStaticPaths());
  assert.deepEqual(page.getStaticPaths(), first.getStaticPaths());
  assert.deepEqual(page.getStaticPaths(), release.getStaticPaths());
  for (const module of learningModules) {
    const route = { params: { slug: module.id } };
    const result = page.getStaticProps(route), previous = baseline.getStaticProps(route);
    const milestone = first.getStaticProps(route);
    assert.deepEqual(result, release.getStaticProps(route), module.id);
    assert.deepEqual(Object.keys(result.props), ['module', 'questionTitles', 'flashcards', 'wildlifeLinks', 'miniCourseLinks', 'glossaryLinks', 'oralExamLinks', 'practiceLinks', 'lessonPhotos']);
    const { lessonPhotos, questionTitles, module: currentCourse, flashcards, ...links } = result.props;
    const { lessonPhotos: originalPhotos, ...oldProps } = milestone.props;
    assert.deepEqual(currentCourse, module, module.id);
    assert.deepEqual(lessonPhotos, originalPhotos, module.id);
    for (const [name, value] of Object.entries(links)) assert.deepEqual(value, oldProps[name], name + ': ' + module.id);
    for (const [id, count] of Object.entries(oldProps.flashcards.lessons)) assert.equal(flashcards.lessons[id], count, module.id + '/' + id);
    for (const [id, text] of Object.entries(questionTitles)) {
      assert.ok(module.questions.some(question => question.id === id));
      assert.equal(typeof text, 'string');
    }
    // Only the new audio metadata field is absent from the historical links;
    // retain every other field and compare all seven former props completely.
    const former = { ...oldProps, module: formerCourse(oldProps.module),
      wildlifeLinks: oldProps.wildlifeLinks.map(({ soundLinks, ...historicalLink }) => historicalLink) };
    for (const { courseId, lessonId } of appendices) if (module.id === courseId) {
      assert.equal(oldProps.flashcards.lessons[lessonId], 1, `${module.id}: exact appended lesson card`);
      former.flashcards = { ...former.flashcards, total: former.flashcards.total - 1, lessons: { ...former.flashcards.lessons } };
      delete former.flashcards.lessons[lessonId];
    }
    assert.deepEqual(former, previous.props, module.id);
    assert.deepEqual(lessonPhotos, project(module)); assert.ok(Buffer.byteLength(JSON.stringify(lessonPhotos)) < 6000);
    const child = page.default(result.props);
    for (const prop of Object.keys(result.props)) assert.equal(child.props[prop], result.props[prop]);
  }
  assert.deepEqual(page.getStaticProps({ params: { slug: 'unlisted' } }), { notFound: true });
});

test('The course-page client transform excludes the complete photo catalog and server projection', () => {
  const filename = path.join(root, 'pages/kurse/[slug].js');
  const { code } = swc.transformSync(fs.readFileSync(filename, 'utf8'), { filename, isPageFile: true, disableNextSsg: false, jsc: { parser: { syntax: 'ecmascript', jsx: true }, target: 'es2022', transform: { react: { runtime: 'automatic' } } }, module: { type: 'commonjs' } });
  assert.match(code, /__N_SSG/); assert.doesNotMatch(code, /lesson-photos-server|wildlife-photographs|nature-photos|learning-category-photos|learning-curriculum/);
  assert.match(code, /lessonPhotos/);
});
