const test = require("node:test");
const assert = require("node:assert/strict");
const { createLoader } = require("./helpers/project-module.cjs");
const load = createLoader();
const { createStandPdf } = load("lib/revier-stand-pdf.js");
const { createRevierPlan } = load("lib/revier-planning.js");

const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const territory = {
  id: "gebiet", name: "Privatwald",
  boundary: { type: "Polygon", coordinates: [[[9.41, 47.02], [9.43, 47.02], [9.43, 47.04], [9.41, 47.02]]] },
  boundarySource: { sourceId: "ch-sg-jagdreviere-20240819", featureId: "18", datasetDate: "2024-08-19", fetchedAt: "2026-12-01T00:00:00.000Z", changed: true },
  facilities: [{ name: "Kamera Geheim" }],
};
const plan = {
  ...createRevierPlan(territory.id, id(0)),
  startsAt: "2027-01-12T07:30", endsAt: "2027-01-12T11:00", meeting: "Forsthaus", contact: "Organisation",
  participants: "Alte Namensliste", notes: "Vertrauliche Notiz", tasks: "Interne Aufgabe", documents: "Interner Link",
  stands: [
    { id: id(1), number: 8, name: "Nur Leitung", label: "Alte Tanne", point: [9.412, 47.024] },
    { id: id(2), number: 993, name: "Renée Müller", label: "Hochsitz Süd", point: [9.422, 47.031] },
    { id: id(3), number: 5, name: "Dritte Person", label: "", point: null },
  ],
};

// Capture the actual drawing calls, including anything that would have been
// covered later. Stub only the browser JPEG encoder, not the PDF writer.
function recordCanvas(t, failure = false) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "document");
  const pages = [];
  const noop = () => {};
  let lines = [], paths = 0;
  const ctx = {
    fillRect: noop, strokeRect: noop, closePath: noop, moveTo: noop, lineTo: noop,
    fill: noop, stroke: noop, arc: noop, scale: noop,
    beginPath() { paths++; },
    measureText(value) { return { width: Array.from(value).length * parseFloat(ctx.font.split(" ")[1]) * 0.7 }; },
    fillText(value, x, y) {
      assert.ok(x >= 34 && x <= 561 && y >= 30 && y <= 808, "text remains within page margins");
      lines.push(value);
    },
  };
  const canvas = {
    getContext: () => ctx,
    toBlob(resolve, mime) {
      assert.equal(mime, "image/jpeg");
      pages.push({ lines, paths });
      lines = []; paths = 0;
      resolve(failure ? null : new Blob([Uint8Array.of(255, 216, 0, 127, 255, 217)], { type: mime }));
    },
  };
  globalThis.document = { createElement(tag) { assert.equal(tag, "canvas"); return canvas; } };
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "document", previous);
    else delete globalThis.document;
  });
  return { pages, canvas };
}

async function verifyPdf(blob, pages) {
  assert.equal(blob.type, "application/pdf");
  const data = Buffer.from(await blob.arrayBuffer()).toString("latin1");
  assert.match(data, /^%PDF-1.4/);
  assert.doesNotMatch(data, /\/JavaScript|\/URI|\/Annots|\/Metadata|\/OpenAction|Privatwald|Müller|00000000-0000/);
  assert.equal((data.match(/\/Type \/Page\b/g) || []).length, pages.length);
  assert.equal((data.match(/\/MediaBox \[0 0 595 842\]/g) || []).length, pages.length);
  const offset = Number(data.match(/startxref\n(\d+)\n%%EOF\n$/)[1]);
  const table = data.slice(offset).split("\n");
  assert.equal(table[0], "xref");
  assert.equal(table[1], `0 ${3 * pages.length + 3}`);
  for (let n = 1; n <= 3 * pages.length + 2; n++) {
    assert.ok(data.startsWith(`${n} 0 obj\n`, Number(table[n + 2].slice(0, 10))));
  }
}

test("Personal PDF draws only its recipient, stable number and shared fields", async t => {
  const { pages, canvas } = recordCanvas(t);
  const privateArea = { id: territory.id, get boundary() { throw new Error("private geometry"); } };
  const pdf = await createStandPdf({ plan, territory: privateArea, standId: id(2) });
  await verifyPdf(pdf, pages);
  assert.equal(pages.length, 1);
  assert.equal(pages[0].paths, 0);
  const output = pages[0].lines.join("\n");
  for (const expected of ["Drückjagd", "STAND 993", "Renée Müller", "Hochsitz Süd", "47.031, 9.422", "Forsthaus", "Organisation", "12.01.2027", "07:30", "11:00"]) {
    assert.ok(output.includes(expected), expected);
  }
  assert.doesNotMatch(output, /Alte Tanne|Nur Leitung|Dritte Person|47\.024|9\.412|Namensliste|Vertrauliche|Interne|\/ 3|Privatwald|Geheim|00000000-0000/);
  assert.equal(canvas.width, 0);
});

test("Missing, unknown and unassigned recipients never fall back to exporting all names", async () => {
  for (const standId of [undefined, "", false, id(3), id(22)]) {
    await assert.rejects(createStandPdf({ plan, territory, standId }), /Stand zuweisen/);
  }
  await assert.rejects(createStandPdf({ plan, territory: { id: "anderes" }, standId: null }), /Revier/);
  await assert.rejects(createStandPdf({ plan: { ...plan, stands: [] }, territory, standId: null }), /Stand zuweisen/);
});

test("Organiser roster includes unassigned stands and the boundary credits, no private journal", async t => {
  const { pages } = recordCanvas(t);
  const pdf = await createStandPdf({ plan, territory, standId: null });
  await verifyPdf(pdf, pages);
  assert.ok(pages[0].paths > 0);
  const output = pages.flatMap(page => page.lines).join(" ");
  assert.match(output, /2 \/ 3/);
  assert.match(output, /Nur Leitung.*Renée Müller.*Dritte Person.*Noch offen/);
  assert.match(output, /Bearbeitete Grenzskizze.*© Kanton St\.Gallen · ANJF \/ AREG.*CC BY 4\.0.*creativecommons\.org/);
  assert.doesNotMatch(output, /Geheim|Namensliste|Vertrauliche Notiz|Interne Aufgabe|Interner Link/);
});

test("100 tightly grouped positions produce keyed labels and repeated headers without lost rows", async t => {
  const { pages } = recordCanvas(t);
  const stands = Array.from({ length: 100 }, (_, i) => ({
    id: id(i + 1), number: 900 + i, name: `Person-${i}`, label: "W".repeat(60), point: [9.42 + i / 1e6, 47.031],
  }));
  const pdf = await createStandPdf({ plan: { ...plan, stands, contact: "W".repeat(240), meeting: "M".repeat(240) }, territory, standId: null });
  await verifyPdf(pdf, pages);
  assert.ok(pages.length > 3);
  const labels = pages.flatMap(page => page.lines);
  assert.ok(labels.some(value => value.includes("Gleiche Buchstaben")));
  assert.deepEqual(labels.filter(value => value.startsWith("Person-")), stands.map(stand => stand.name));
  for (const { lines } of pages) if (lines.some(value => value.startsWith("Person-"))) assert.ok(lines.includes("Standplatz"));
});

test("JPEG encoding failure rejects the whole export and releases the canvas", async t => {
  const { canvas } = recordCanvas(t, true);
  await assert.rejects(createStandPdf({ plan, territory, standId: null }), /nicht erstellt/);
  assert.equal(canvas.width, 0);
  assert.equal(canvas.height, 0);
});

test("Switching plans during encoding discards the first page and stops the export", async t => {
  const { pages, canvas } = recordCanvas(t);
  await assert.rejects(createStandPdf({ plan, territory, standId: null, isCurrent: () => pages.length === 0 }), /abgebrochen/);
  assert.equal(pages.length, 1);
  assert.equal(canvas.width, 0);
});

test("A roster without points needs no geometry and never implies a marked location", async t => {
  const { pages } = recordCanvas(t);
  const unassigned = { ...plan, stands: [plan.stands[2]] };
  const pdf = await createStandPdf({ plan: unassigned, territory, standId: null });
  await verifyPdf(pdf, pages);
  assert.equal(pages[0].paths, 0);
  const labels = pages[0].lines.join(" ");
  assert.match(labels, /0 \/ 1.*Dritte Person.*Noch offen/);
  assert.doesNotMatch(labels, /Grenzskizze|Lageskizze|Kanton/);
});
