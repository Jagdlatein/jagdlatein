// Exercise the real day panel independently of the map and its account-keyed mount.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { createLoader, local } = require('./helpers/project-module.cjs');
const { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM ||
  path.join(process.env.TEMP || '', 'jagdlatein-page-menu-dom/node_modules/jsdom'));
const React = local('react');
const camera = { id:'cam', name:'Kamera', type:'wildkamera', position:[9,47], note:'Erster Ort' };
const seat = { id:'seat', name:'Hochsitz', type:'hochsitz', position:[9.01,47.01], note:'' };
const inspection = { checked:'2026-01-01', due:'', status:'checked', battery:52, note:'Ausgangswert' };
const props = node => node[Object.keys(node).find(key => key.startsWith('__reactProps$'))];
const click = node => React.act(() => { node.click(); });

async function setup(t, item = camera) {
  const dom = new JSDOM('<main></main>', { url:'https://example.invalid/mein-revier' });
  const { window } = dom, { document } = window;
  const globals = { window, document, navigator:window.navigator, HTMLElement:window.HTMLElement, IS_REACT_ACT_ENVIRONMENT:true };
  const before = Object.getOwnPropertyDescriptors(globalThis);
  for (const [key,value] of Object.entries(globals)) Object.defineProperty(globalThis,key,{value,configurable:true,writable:true});
  const Day = createLoader()('components/RevierDay.js').default;
  const el = document.querySelector('main');
  const root = local('react-dom/client').createRoot(el);
  t.after(async () => {
    await React.act(() => root.unmount());
    dom.window.close();
    for (const key of Object.keys(globals)) {
      if (before[key]) Object.defineProperty(globalThis,key,before[key]);
      else delete globalThis[key];
    }
  });
  const calls = [];
  const h = { current:true, accept:true, weather:0, calls, el,
    form:() => el.querySelector('form'),
    trigger:id => el.querySelector('[data-field-tool="'+id+'"] > button'),
    drafts:() => el.querySelectorAll('[data-inspection-draft]').length,
    button:text => [...el.querySelectorAll('button')].find(node => node.textContent.startsWith(text)),
    type:(value,event='input') => React.act(() => {
      const input = h.form().elements.note;
      input.value = value;
      input.dispatchEvent(new window.Event(event,{bubbles:true}));
    }),
    render:(facilities=[item,seat], accountKey='first', id='local') => React.act(() => {
      const area = { id, name:'Beispiel', facilities, observations:[], plans:[] };
      root.render(React.createElement(React.StrictMode, null, React.createElement(Day, {
        area, accountKey, start:{section:'checks',itemId:'cam'}, isCurrent:() => h.current,
        onInspect:(record,check) => { calls.push([record.id,check]); return h.accept; },
        onWeather:() => { h.weather++; }
      })));
    })
  };
  await h.render();
  return h;
}

test('The compact reminder follows real differences including a change-only event and clears on undo', async t => {
  const h = await setup(t, {...camera,inspection});
  const input = h.form().elements.note;
  input.focus();
  await h.type('Angefangen','change');
  assert.equal(h.drafts(),1);
  assert.match(h.trigger('checks').textContent,/1 offen.*«Heute» übernehmen/);
  assert.ok(document.activeElement === input);
  assert.doesNotMatch(h.el.textContent,/Angefangen/);
  await h.type(inspection.note);
  assert.equal(h.drafts(),0);
  assert.doesNotMatch(h.trigger('checks').textContent,/übernehmen/);
  assert.equal(h.calls.length,0);
});

test('Failed apply keeps edits and the first successful apply retires the form immediately', async t => {
  const h = await setup(t);
  h.accept = false;
  await h.type('Optik');
  await click(h.button('Kontrolle übernehmen'));
  assert.match(h.el.textContent,/konnte nicht/);
  assert.equal(h.drafts(),1);
  await click(h.trigger('plans'));
  await click(h.trigger('checks'));
  assert.equal(h.form().elements.note.value,'Optik');
  h.accept = true;
  const form = h.form(), submit = props(form).onSubmit;
  const event = { currentTarget:form, preventDefault(){} };
  await React.act(() => { submit(event); submit(event); });
  assert.equal(h.calls.length,2);
  assert.equal(h.calls[1][1].note,'Optik');
  assert.equal(h.drafts(),0);
  assert.ok(!h.form());
});

for (const scope of ['facility','section','external']) {
  test('Retained quick date, removal and submit are retired before the next render on '+scope+' change', async t => {
    const h = await setup(t, {...camera,inspection});
    await h.type('Linse');
    await click(h.button('Kontrollvermerk löschen'));
    const form = h.form(), submit = props(form).onSubmit;
    const quick = props(h.button('Heute kontrolliert')).onClick;
    const remove = props(h.button('Vermerk entfernen')).onClick;
    await React.act(() => {
      if (scope === 'external') h.current = false;
      else props(scope === 'section' ? h.trigger('stats') : h.button('Hochsitz')).onClick();
      quick();
      remove();
      submit({ currentTarget:form, preventDefault(){} });
      assert.equal(form.elements.checked.value,inspection.checked);
    });
    assert.equal(h.calls.length,0);
    if (scope === 'external') h.current = true;
    if (scope === 'facility') await click(h.button('Kamera'));
    if (scope === 'section') await click(h.trigger('checks'));
    assert.equal(h.form().elements.note.value,'Linse');
  });
}

test('Record revisions invalidate retained actions, including a change away and back with the same id', async t => {
  const h = await setup(t);
  await h.type('Nur am alten Ort');
  const old = h.form(), submit = props(old).onSubmit;
  const switchToSeat = props(h.button('Hochsitz')).onClick;
  await h.render([{...camera,inspection},seat]);
  assert.ok(!old.isConnected);
  assert.equal(h.form().elements.note.value,inspection.note);
  assert.equal(h.drafts(),0);
  await h.render();
  await React.act(() => { switchToSeat(); submit({currentTarget:old,preventDefault(){}}); });
  assert.equal(h.form().elements.note.value,'');
  assert.ok(h.form().elements.battery);
  assert.equal(h.calls.length,0);
});

test('While the list is closed, a moved or removed camera cannot inherit the previous edit', async t => {
  const h = await setup(t);
  await h.type('Nord');
  await click(h.trigger('plans'));
  await h.render([{...camera,position:[9.1,47]}, seat]);
  await h.render();
  await click(h.trigger('checks'));
  assert.equal(h.form().elements.note.value,'');
  await h.type('Süd');
  await h.render([seat]);
  await h.render();
  assert.ok(!h.form());
  await click(h.button('Kamera'));
  assert.equal(h.form().elements.note.value,'');
  assert.equal(h.drafts(),0);
});

test('Two accounts or territories with exactly matching camera data never share open checks', async t => {
  const h = await setup(t);
  for (const [user,area] of [['second','local'],['second','other'],['first','local']]) {
    await h.type('Nur hier');
    const old = h.form();
    await h.render([camera,seat],user,area);
    assert.ok(!old.isConnected);
    assert.equal(h.drafts(),0);
    assert.equal(h.form().elements.note.value,'');
  }
  assert.equal(h.calls.length,0);
});

test('Typing or choosing today cancels an earlier removal even within the same event batch', async t => {
  const h = await setup(t, {...camera,inspection});
  for (const change of ['type','today']) {
    await click(h.button('Kontrollvermerk löschen'));
    const remove = props(h.button('Vermerk entfernen')).onClick;
    await React.act(() => {
      if (change === 'type') {
        const input = h.form().elements.note;
        input.value = 'Neue Eingabe';
        input.dispatchEvent(new window.Event('input',{bubbles:true}));
      } else props(h.button('Heute kontrolliert')).onClick();
      remove();
    });
    assert.equal(h.calls.length,0);
    assert.ok(!h.button('Vermerk entfernen'));
    assert.equal(h.form().elements.note.value,'Neue Eingabe');
  }
});

test('An obsolete weather action cannot close the checks after a section change', async t => {
  const h = await setup(t);
  await click(h.trigger('plans'));
  const oldWeather = props(h.button('Wetter öffnen')).onClick;
  await click(h.trigger('checks'));
  await h.type('Batterie bald tauschen');
  await React.act(() => { oldWeather(); });
  assert.equal(h.weather,0);
  assert.equal(h.drafts(),1);
  await click(h.button('Wetter öffnen'));
  assert.equal(h.weather,1);
});
