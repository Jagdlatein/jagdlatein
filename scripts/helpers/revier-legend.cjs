const assert = require('node:assert/strict');

function legendPicker(h) {
  return h.container.querySelector('details[open] select[aria-label="Kartenobjekt ansehen"]');
}

async function openLegend(h) {
  const summary = h.container.querySelector('summary[aria-label="Legende & Quellen"]');
  assert.ok(summary, 'Map legend is available');
  if (!summary.parentElement.open) await h.act(() => summary.click());
  assert.ok(summary.parentElement.open, 'Map legend opens');
  return legendPicker(h);
}

module.exports = { openLegend, legendPicker };
