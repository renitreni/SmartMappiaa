const { test } = require('node:test');
const assert = require('node:assert/strict');
const { migrationChecksums } = require('../scripts/lib/migrationChecksum');

test('Windows checkouts recognize historical LF and CRLF checksums', () => {
  const lf = migrationChecksums('SELECT 1;\nSELECT 2;\n');
  const windows = migrationChecksums('SELECT 1;\r\nSELECT 2;\r\n');
  assert.equal(lf.canonical, windows.canonical);
  assert.deepEqual(lf.accepted, windows.accepted);
});
test('substantive migration edits still fail checksum comparison', () => {
  const original = migrationChecksums('SELECT 1;\n');
  assert.equal(original.accepted.has(migrationChecksums('SELECT 2;\n').canonical), false);
});
