const test = require('node:test');
const assert = require('node:assert/strict');
const { createLoader } = require('./helpers/project-module.cjs');
const load = createLoader();
const { parseNewsHtml, fetchNewsSource } = load('lib/jagd-news-feeds.js');
const source = load('lib/news-catalog.js').newsSources.find(entry => entry.id === 'wsl');
const now = Date.parse('2026-12-03T07:00:00Z');
const page = cards => `<article><div class="newsSubpageSliderContainer">${cards}</div></article>`;
const card = (href, date = '03.12.2026', title = 'Wald &amp; Natur') => `
  <div class="newsItemSlider" >
    <div class="newsImage"><a href="/de/news/image/"><img alt="Wald"></a></div>
    <div class="newsContent">
      <div class="date"> ${date} </div>
      <div class="header"><h3><a href="${href}"> ${title} </a></h3></div>
      <div class="teaser"><p>Waldstudie im Testtext</p></div>
    </div>
  </div>`;

test('WSL reads linked German Wald headlines only and preserves the local calendar day', async () => {
  const html = page(card('/de/news/wald-1/', '17.11.2026') + card('/de/news/wald-2/') + card('/de/news/wald-2/'));
  const result = await fetchNewsSource(source, {
    now: () => now,
    fetchImpl: async (url, options) => {
      assert.equal(url, 'https://www.wsl.ch/de/wald/');
      assert.equal(options.headers.Accept, 'text/html');
      assert.equal(options.redirect, 'error');
      return new Response(html);
    },
  });
  assert.deepEqual(result.items.map(item => item.publishedDate), ['2026-12-03', '2026-11-17']);
  const latest = result.items[0];
  assert.match(latest.id, /^[a-f0-9]{20}$/);
  assert.deepEqual(latest, {
    id: latest.id, title: 'Wald & Natur', url: 'https://www.wsl.ch/de/news/wald-2/',
    publishedDate: '2026-12-03', publishedAt: '2026-12-03T12:00:00.000Z',
    sourceId: 'wsl', sourceLabel: source.label, topic: 'science',
  });
});

test('WSL skips offsite targets, bulletins, invalid dates, politics and teaser-only matches', () => {
  const targets = ['/de/wald/bulletin/', '/fr/news/foret/', '//example.org/de/news/test/',
    'https://www.wsl.ch.example.org/de/news/test/', '/de/news/../wald/', '/de/news/test/?ref=more', '/de/news/test/#link'];
  const invalid = targets.map(href => card(href)).join('') +
    ['', '2026-12-03', '31.02.2026', '04.12.2026', '12.10.2024'].map(date => card('/de/news/date/', date)).join('') +
    ['Waldpolitik', 'Volksabstimmung über Wald', 'UN-Biodiversitätskonferenz', 'Andere Meldung',
      'Wald <span>mit Zusatztitel</span>', 'Wald' + 'x'.repeat(260)].map(title => card('/de/news/test/', '01.12.2026', title)).join('');
  assert.deepEqual(parseNewsHtml(page(invalid), source, now), []);
});

test('WSL does not join dates and links across cards, or import hidden or unrelated headings', () => {
  const sample = card('/de/news/test/');
  const cards = sample.replace('<h3>', '') + sample.replace('03.12.2026', '') +
    `<!-- ${sample} --><script>${sample}</script><template>${sample}</template>`;
  assert.throws(() => parseNewsHtml(sample + page(cards) + sample, source, now), /Struktur/);
  assert.deepEqual(parseNewsHtml(page(cards + card('/de/news/valid/')), source, now).map(item => item.url), ['https://www.wsl.ch/de/news/valid/']);
  assert.throws(() => parseNewsHtml(sample, source, now), /Struktur/);
  assert.throws(() => parseNewsHtml(page(sample).replace('</article>', ''), source, now), /Struktur/);
  assert.throws(() => parseNewsHtml(page('<div>Neue Darstellung</div>'), source, now), /Struktur/);
});
