// Preserve historical positive contracts while the named Nov17 additions are
// tested separately against the live48-goal renderer and complete curriculum.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { execFileSync } = require('node:child_process');
const { createLoader, local, root } = require('./project-module.cjs');
const revision = '69e4417ffc881e88432dfc04e3e444f1b1357659';
function assertPreservedBaseBlueprint() {
  const load = createLoader(), filename = path.join(root, 'lib/exam-blueprint-server.js'), module = { exports: {} };
  const source = execFileSync('git', ['show', `${revision}:lib/exam-blueprint-server.js`], { cwd: root, encoding: 'utf8' });
  const { code } = local('next/dist/build/swc').transformSync(source, { filename, jsc: { parser: { syntax: 'ecmascript' }, target: 'es2022' }, module: { type: 'commonjs' } });
  new Function('require', 'module', 'exports', code)(id => id.startsWith('.') ? load(path.resolve(path.dirname(filename), path.extname(id) ? id : `${id}.js`)) : local(id), module, module.exports);
  const before = module.exports.getExamBlueprintData(), current = load('lib/exam-blueprint-server.js').getExamBlueprintData();
  const additions = load('lib/exam-transfer-goals-server.js').getExamTransferGoals();
  assert.equal(additions.length, 12); assert.equal(current.categories.length, 12);
  const categories = current.categories.map(category => {
    assert.equal(category.goals.length, 4);
    assert.equal(category.goals[3].id, additions.find(item => item.slug === category.slug).goal.id);
    return { ...category, goals: category.goals.slice(0, 3) };
  });
  const sourceIds = new Set(categories.flatMap(category => category.goals.flatMap(goal => goal.sourceIds)));
  assert.deepEqual({ ...current, categories, sources: current.sources.filter(source => sourceIds.has(source.id)) }, before);
  assert.deepEqual(current.sources.slice(0, before.sources.length), before.sources);
}
function restoreGoalSelfCheckSource(source) {
  const oldOption = '        {!goalProgress.ready && <option value="">{target ? "Wird geladen …" : "Prüfungsziel wählen"}</option>}';
  const unavailable = '        {!goalProgress.ready && <option value="">{goalProgress.unavailable ? "Nicht verfügbar" : target ? "Wird geladen …" : "Prüfungsziel wählen"}</option>}';
  const current = source.replaceAll('\r\n', '\n');
  assert.equal(current.split(unavailable).length, 2, 'Exactly one unavailable state for a failed regional load');
  const normalized = current.replace(unavailable, oldOption);
  const addition = '    <details className={styles.goalSelfCheck}><summary>Selbstkontrolle</summary>\n      {Array.isArray(goal.selfCheck) ? <ul>{goal.selfCheck.map((criterion, index) => <li key={index}>{criterion}</li>)}</ul> : <p>{goal.selfCheck}</p>}\n    </details>';
  const original = '    <p className={styles.goalSelfCheck}><strong>Selbstkontrolle:</strong> {Array.isArray(goal.selfCheck) ? goal.selfCheck.join(" · ") : goal.selfCheck}</p>';
  assert.equal(normalized.split(addition).length, 2, 'Only the exact native-disclosure addition may be projected');
  return normalized.replace(addition, original);
}
function restoreGoalProgressSource(source) {
  const current = source.replaceAll('\r\n', '\n');
  const signature = 'export function buildExamGoalCatalog(blueprint, alignment, goalIndex) {';
  const index = [
    '    // Keep marks of other regions across saves, including before an additional',
    '    // region has been opened. Only loaded goals have an editable object.',
    '    if (!selected && goalIndex) for (const id of goalIndex[`${country.code}:${region.code}`]) {',
    '      if (!goalId(id) || ids.has(id)) throw new Error("Ungültiger Lernzielbezug");',
    '      ids.set(id, null);',
    '    }',
    '',
  ].join('\n');
  assert.equal(current.split(signature).length, 2);
  const before = '      ids.set(goal.id, goal);\n    }\n';
  const after = '    profiles.set(`${country.code}:${region.code}`, ids);';
  assert.equal(current.split(before + index + after).length, 2);
  return current.replace(before + index + after, before + after).replace(signature, 'export function buildExamGoalCatalog(blueprint, alignment) {');
}
function restoreTransferSearchSource(source) {
  let normalized = source.replaceAll('\r\n', '\n');
  const extraImport = 'import { getExamTransferGoals } from "./exam-transfer-goals-server";\n';
  const focusImport = 'import { examPlanGoalHref } from "./exam-goal-focus";\n';
  const extraEntries = '  ...getExamTransferGoals().map(({ slug, goal }) => ({ id: `exam-transfer:${goal.id}`, title: goal.title, description: goal.task,\n    href: examPlanGoalHref(slug, goal.id), type: "practice", categories: [slug], countries: ["DE", "AT", "CH"],\n    aliases: ["Prüfungsfall", "Prüfungslernziel"], text: [goal.task, goal.caseText, goal.followUp].join(" ") })),\n';
  for (const addition of [extraImport, focusImport, extraEntries]) { assert.equal(normalized.split(addition).length, 2); normalized = normalized.replace(addition, ''); }
  return normalized;
}
module.exports = { assertPreservedBaseBlueprint, restoreGoalSelfCheckSource, restoreGoalProgressSource, restoreTransferSearchSource };
