// Real temporary files and exact known bytes; no fs doubles or repo rewrites.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { createHash } = require('node:crypto'), { execFileSync } = require('node:child_process');
const { root, local } = require('./helpers/project-module.cjs');
const { AFTERNOON_RELATIVE_FILE, PROTECTED_WORKING_SHA256, CANONICAL_RELEASE_SHA256, isProtectedAfternoonWorkingCopy } = require('./helpers/afternoon-source-isolation-dec06.cjs');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const original = fs.readFileSync(path.join(root, AFTERNOON_RELATIVE_FILE));
// Fixtures are reconstructed only to avoid a second large checked-in corpus.
// Both must equal their fixed, previously verified ORIGINAL byte hashes.
// The helper itself never normalizes, parses, rewrites or substitutes bytes.
const canonical = Buffer.from(original.toString('utf8').replaceAll('\r\n', '\n'));
const working = Buffer.from(canonical.toString('utf8').replaceAll('\n', '\r\n'));
assert.equal(hash(canonical), CANONICAL_RELEASE_SHA256);
assert.equal(hash(working), PROTECTED_WORKING_SHA256);

function fixture(t, bytes) {
  const tempRoot = path.resolve(os.tmpdir()), directory = fs.mkdtempSync(path.join(tempRoot, 'jagdlatein-af-isolation-'));
  const sourceRoot = path.join(directory, 'release'), filename = path.join(sourceRoot, AFTERNOON_RELATIVE_FILE), protectedFile = path.join(directory, 'protected-working.json');
  fs.mkdirSync(path.dirname(filename), { recursive: true }); fs.writeFileSync(filename, bytes); fs.writeFileSync(protectedFile, working);
  t.after(() => {
    const resolved = fs.realpathSync(directory);
    assert.ok(resolved.toLowerCase().startsWith((fs.realpathSync(tempRoot) + path.sep).toLowerCase()));
    assert.ok(path.basename(resolved).startsWith('jagdlatein-af-isolation-'));
    fs.rmSync(resolved, { recursive: true, force: true });
  });
  return { root: sourceRoot, filename, protectedFile };
}

for (const [label, bytes, expected] of [['working', working, true], ['canonical', canonical, false]]) {
  test(`Exact original ${label} bytes select only their own fixed-hash branch without changing the file`, t => {
    const h = fixture(t, bytes), before = fs.readFileSync(h.filename);
    assert.equal(isProtectedAfternoonWorkingCopy(h.root, {}), expected);
    assert.deepEqual(fs.readFileSync(h.filename), before);
  });
}

test('Canonical release bytes can additionally verify the explicitly named external protected working file', t => {
  const h = fixture(t, canonical), before = fs.readFileSync(h.protectedFile);
  assert.equal(isProtectedAfternoonWorkingCopy(h.root, { protectedWorkingFile: h.protectedFile }), false);
  assert.equal(hash(fs.readFileSync(h.filename)), CANONICAL_RELEASE_SHA256);
  assert.deepEqual(fs.readFileSync(h.protectedFile), before);
});

test('Unknown, changed and parse-equivalent source bytes never become an accepted working or release file', t => {
  const h = fixture(t, canonical), parsed = JSON.parse(canonical.toString('utf8'));
  const same = [Buffer.concat([canonical, Buffer.from('\n')]), Buffer.from(JSON.stringify(parsed))];
  for (const bytes of same) { assert.deepEqual(JSON.parse(bytes.toString('utf8')), parsed); assert.notEqual(hash(bytes), CANONICAL_RELEASE_SHA256); assert.notEqual(hash(bytes), PROTECTED_WORKING_SHA256); }
  const changed = Buffer.from(JSON.stringify({ ...parsed, independentUnapprovedChange: true }));
  for (const bytes of [Buffer.from('{}'), Buffer.alloc(0), changed, ...same]) {
    fs.writeFileSync(h.filename, bytes);
    assert.throws(() => isProtectedAfternoonWorkingCopy(h.root, {}));
    assert.throws(() => isProtectedAfternoonWorkingCopy(h.root, { protectedWorkingFile: h.protectedFile }));
    assert.deepEqual(fs.readFileSync(h.filename), bytes);
  }
});

test('An external canonical, changed or parse-equivalent file cannot masquerade as the protected working original', t => {
  for (const actual of [working, canonical]) {
    const h = fixture(t, actual);
    for (const external of [canonical, Buffer.from('{}'), Buffer.concat([working, Buffer.from('\n')])]) {
      fs.writeFileSync(h.protectedFile, external);
      assert.throws(() => isProtectedAfternoonWorkingCopy(h.root, { protectedWorkingFile: h.protectedFile }));
    }
    for (const protectedWorkingFile of ['', 'relative-protected-file.json', 0]) assert.throws(() => isProtectedAfternoonWorkingCopy(h.root, { protectedWorkingFile }));
  }
});

test('The named environment path reads real external bytes and fails when they change', t => {
  const h = fixture(t, canonical), helper = path.join(root, 'scripts/helpers/afternoon-source-isolation-dec06.cjs');
  const code = 'const helper=require(process.argv[1]);const options=process.argv[3]?JSON.parse(process.argv[3]):undefined;process.stdout.write(String(helper.isProtectedAfternoonWorkingCopy(process.argv[2],options)));';
  const env = { ...(process.platform === 'win32' ? { SystemRoot: 'C:/Windows' } : {}), JAGDLATEIN_PROTECTED_WORKING_FILE: h.protectedFile };
  const run = options => execFileSync(process.execPath, ['-e', code, helper, h.root, ...(options === undefined ? [] : [JSON.stringify(options)])], { env, encoding: 'utf8', stdio: 'pipe' });
  assert.equal(run(), 'false'); fs.writeFileSync(h.protectedFile, canonical); assert.throws(run);
  const additionallyProtected = path.join(path.dirname(h.protectedFile), 'additional-working.json'); fs.writeFileSync(additionallyProtected, working);
  assert.throws(() => run({}));
  assert.throws(() => run({ protectedWorkingFile: additionallyProtected }));
});

test('The protected external file cannot replace missing actual snapshot input', t => {
  const h = fixture(t, canonical); fs.unlinkSync(h.filename);
  assert.throws(() => isProtectedAfternoonWorkingCopy(h.root, { protectedWorkingFile: h.protectedFile }));
  assert.equal(hash(fs.readFileSync(h.protectedFile)), PROTECTED_WORKING_SHA256);
});

test('All488 prior assertions remain exact and only the five original physical guards are wrapped', () => {
  const parser = local('next/dist/compiled/babel/parser'), names = ['scripts/test-brood-patch-learning.cjs', 'scripts/test-digestion-absorption-learning.cjs', 'scripts/test-leaf-abscission-learning-nov27.cjs', 'scripts/test-guttation-learning-nov25.cjs', 'scripts/test-woodpecker-foot-learning-nov25.cjs'];
  const ignored = new Set(['start', 'end', 'loc', 'extra', 'comments', 'leadingComments', 'trailingComments', 'innerComments']);
  const clean = value => Array.isArray(value) ? value.map(clean) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).filter(([key]) => !ignored.has(key)).map(([key, child]) => [key, clean(child)])) : value;
  const result = []; let guarded = 0;
  for (const name of names) {
    const calls = [];
    function walk(value, ancestors = []) {
      if (!value || typeof value !== 'object') return;
      if (value.type === 'CallExpression' && value.callee?.type === 'MemberExpression' && value.callee.object?.name === 'assert') {
        calls.push(clean(value));
        if (value.arguments.some(argument => argument.value === PROTECTED_WORKING_SHA256)) {
          const owner = ancestors.findLast(node => node.type === 'IfStatement');
          assert.equal(owner?.test?.type, 'CallExpression'); assert.equal(owner.test.callee.name, 'isProtectedAfternoonWorkingCopy');
          assert.deepEqual(owner.test.arguments.map(argument => argument.name), ['root']); guarded++;
        }
      }
      for (const child of Object.values(value)) if (Array.isArray(child)) child.forEach(node => walk(node, [...ancestors, value])); else if (child && typeof child === 'object') walk(child, [...ancestors, value]);
    }
    walk(parser.parse(fs.readFileSync(path.join(root, name), 'utf8'), { sourceType: 'script' })); result.push({ name, calls });
  }
  assert.equal(result.reduce((count, item) => count + item.calls.length, 0), 488); assert.equal(guarded, 5);
  assert.equal(hash(JSON.stringify(result)), 'ccbb8c08d8a742aa68d62f465872570e72dbe4ba88ef616dfbdbda9a9ec2d821');
});
