const test = require('node:test');
const assert = require('node:assert/strict');
const { createLoader } = require('./helpers/project-module.cjs');

const route = 'app/api/lernen/unterkategorie/route.js';
const auth = '../../../../lib/account-access';
const reading = '../../../../lib/learning-topic-reading-server';
const valid = 'kategorie=wildkunde&bereich=schalenwild';
const request = query => new Request('https://jagdlatein.invalid/api/lernen/unterkategorie?' + query);
const calls = [];
const load = createLoader({ [auth]: { requirePaidAccount: async req => {
  calls.push(req);
  return { account: 'never-send-this', paid: true };
} } });
const { GET } = load(route);
const { getLearningTopicReading } = load('lib/learning-topic-reading-server.js');
const { learningModules } = load('lib/learning-curriculum.js');
const { learningTopicTree } = load('lib/learning-topic-tree.js');
const { getCourseLessonPhotos } = load('lib/lesson-photos-server.js');
const { getLearningMedia } = load('lib/learning-media.js');

async function responseJSON(response, expectedStatus) {
  assert.equal(response.status, expectedStatus);
  assert.equal(response.headers.get('cache-control'), 'private, no-store, max-age=0');
  assert.equal(response.headers.get('vary'), 'Cookie');
  const result = await response.json();
  if (expectedStatus !== 200) {
    assert.deepEqual(Object.keys(result), ['message']);
    assert.ok(result.message);
    assert.doesNotMatch(result.message, /private-test-detail/);
  }
  return result;
}

test('A fresh paid-access check precedes parsing and reading even on malformed requests', async () => {
  for (const status of [401, 403, 500, undefined]) {
    const attempts = [];
    const api = createLoader({
      [auth]: { requirePaidAccount(req) {
        attempts.push(req);
        throw Object.assign(new Error('private-test-detail'), { status });
      } },
      [reading]: { getLearningTopicReading() { attempts.push('unexpected read'); } },
    })(route);
    for (const query of [valid, 'kategorie=&bereich=x&bereich=y']) {
      const req = request(query);
      await responseJSON(await api.GET(req), [401, 403].includes(status) ? status : 503);
      assert.deepEqual(attempts.splice(0), [req]);
    }
  }
});

test('Missing, repeated, mixed and foreign topics never select a fallback course', async () => {
  const invalid = [
    '', 'kategorie=wildkunde', 'bereich=schalenwild', 'kategorie=&bereich=schalenwild', 'kategorie=wildkunde&bereich=',
    'kategorie=wildkunde&bereich=%20', valid + '&kategorie=wildkunde', valid + '&bereich=schalenwild',
    valid + '&%62ereich=andere', valid + '&kurs=wissen-jagdrecht-de', valid + '&lektion=reh-jahreszeiten',
    'kategorie=wildkunde&bereich=schalenwild%2Ffoo', 'kategorie=' + 'a'.repeat(81) + '&bereich=abc',
    'kategorie=wildkunde&bereich=' + 'a'.repeat(81), 'kategorie=__proto__&bereich=schalenwild',
  ];
  for (const query of invalid) await responseJSON(await GET(request(query)), 400);
  for (const query of ['kategorie=hundewesen&bereich=schalenwild', 'kategorie=wildkunde&bereich=fremd', 'kategorie=fremd&bereich=schalenwild']) {
    await responseJSON(await GET(request(query)), 404);
  }
  for (const value of [null, undefined, {}, ['schalenwild'], 1, '', ' schalenwild', 'schalenwild ']) {
    assert.equal(getLearningTopicReading('wildkunde', value), null);
  }
  assert.equal(getLearningTopicReading(['wildkunde'], 'schalenwild'), null);
});

test('Unavailable curriculum returns no partial or internal data', async () => {
  const api = createLoader({
    [auth]: { requirePaidAccount: async () => ({ paid: true }) },
    [reading]: { getLearningTopicReading() { throw new Error('private-test-detail'); } },
  })(route);
  await responseJSON(await api.GET(request(valid)), 503);
});

test('All topic responses match the authored order, complete lessons, scope notes, evidence and teaching photos', async () => {
  const catalog = new Map(learningModules.map(course => [course.id, course]));
  const seen = new Set();
  const counts = { covers: 0, photos: 0, diagrams: 0, evidence: 0, reviewDates: 0 };
  for (const branch of learningTopicTree) for (const group of branch.groups) {
    const expected = group.moduleIds.filter(id => catalog.has(id));
    if (!expected.length) continue;
    const req = request(new URLSearchParams({ kategorie: branch.categorySlug, bereich: group.id }));
    const before = calls.length;
    const body = await responseJSON(await GET(req), 200);
    assert.equal(calls.length, before + 1);
    assert.equal(calls[before], req);
    assert.deepEqual(Object.keys(body).sort(), ['category', 'group', 'modules']);
    assert.equal(body.category, branch.categorySlug);
    assert.equal(body.group, group.id);
    assert.deepEqual(body.modules.map(course => course.id), expected);
    assert.doesNotMatch(JSON.stringify(body), /never-send-this|"(?:questions|answers|correct|flashcardExpansion|account|user|progress|sourceReview)"\s*:/);
    for (const actual of body.modules) {
      assert.equal(seen.has(actual.id), false, actual.id);
      seen.add(actual.id);
      const original = catalog.get(actual.id);
      const { id, title, countries, countryNotes, reviewedOn, sources } = original;
      const lessonPhotos = getCourseLessonPhotos(original);
      counts.photos += Object.values(lessonPhotos).flat().length;
      const { cover, lessons, ...rest } = actual;
      assert.deepEqual(rest, { id, title, countries, countryNotes, reviewedOn, sources, lessonPhotos }, id);
      assert.deepEqual(lessons, original.lessons.map(lesson => {
        const { id, title, paragraphs, takeaway, exercise, evidence, reviewedOn, diagram } = lesson;
        if (evidence) counts.evidence++;
        if (reviewedOn) counts.reviewDates++;
        if (diagram) counts.diagrams++;
        return { id, title, paragraphs, takeaway, exercise, ...(evidence && { evidence }),
          ...(reviewedOn && { reviewedOn }), ...(diagram && { diagram }) };
      }), id);
      const media = getLearningMedia(original);
      const showCover = original.lessons.some(lesson => !lessonPhotos[lesson.id]?.length &&
        media?.coursePhotoUse?.lessonId === lesson.id && (!media.pictures || media.pictures.length < 2));
      if (showCover) {
        counts.covers++;
        assert.ok(cover.alt);
        assert.equal(cover.alt, media.alt || media.name || media.caption);
        for (const field of ['src', 'width', 'height', 'fit', 'objectPosition', 'caption', 'coursePhotoUse',
          'file', 'name', 'credit', 'author', 'license', 'creditUrl', 'licenseUrl', 'sourceUrl', 'originalUrl', 'url', 'modifications']) {
          assert.deepEqual(cover[field], media[field], id + ' ' + field);
        }
        assert.equal(cover.pictures, undefined);
        assert.equal(cover.diagram, undefined);
      } else assert.equal(cover, undefined, id);
    }
  }
  assert.deepEqual(seen, new Set(catalog.keys()));
  for (const [key, count] of Object.entries(counts)) assert.ok(count > 0, key);
});
