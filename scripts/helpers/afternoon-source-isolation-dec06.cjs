// Test-only byte identity. Never substitutes bytes or changes a loader/file.
const fs = require('node:fs'), path = require('node:path');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const AFTERNOON_RELATIVE_FILE = 'data/learning-expansion-afternoon-2026-10-16.json';
const PROTECTED_WORKING_SHA256 = '23e6e8fc8fd6c3e1b5ad115b92036b901d0dc3613332d4edd0deb0c283a607c9';
const CANONICAL_RELEASE_SHA256 = '7f9764ac4d41ba85c5a471e1a5a1d0923d25aa3fd60c8ce33821479b4180e2e6';
const fileHash = filename => createHash('sha256').update(fs.readFileSync(filename)).digest('hex');

function isProtectedAfternoonWorkingCopy(root, options) {
  const actualFile = path.resolve(root, AFTERNOON_RELATIVE_FILE);
  const actualHash = fileHash(actualFile);
  const working = actualHash === PROTECTED_WORKING_SHA256;
  if (!working) assert.equal(actualHash, CANONICAL_RELEASE_SHA256, 'Only exact canonical release Afternoon bytes may replace the protected working-file check');
  // Explicit test-fixture paths are additional; they never disable the named
  // external working-file guard supplied by the release runner.
  const protectedFiles = new Set([process.env.JAGDLATEIN_PROTECTED_WORKING_FILE, options?.protectedWorkingFile]);
  protectedFiles.delete(undefined);
  for (const protectedFile of protectedFiles) {
    assert.equal(typeof protectedFile, 'string');
    assert.ok(path.isAbsolute(protectedFile), 'The explicitly named protected working-file path must be absolute');
    assert.equal(fileHash(protectedFile), PROTECTED_WORKING_SHA256, 'The separately named protected working file must remain byte-identical');
  }
  return working;
}

module.exports = { AFTERNOON_RELATIVE_FILE, PROTECTED_WORKING_SHA256, CANONICAL_RELEASE_SHA256, isProtectedAfternoonWorkingCopy };
