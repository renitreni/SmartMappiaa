const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { requireSeedPassword } = require('../scripts/lib/seedPassword');

test('a seed password must be set and long enough', () => {
  assert.throws(() => requireSeedPassword('SEED_PASSWORD', {}), /no default/);
  assert.throws(() => requireSeedPassword('SEED_PASSWORD', { SEED_PASSWORD: 'x'.repeat(11) }), /at least 12/);
  assert.equal(requireSeedPassword('SEED_PASSWORD', { SEED_PASSWORD: 'x'.repeat(12) }), 'x'.repeat(12));
});

for (const script of ['seed-role-users.js', 'seed-mysql-accounts.js']) {
  test(`${script} stops before the database when no password is set`, () => {
    const run = spawnSync(process.execPath, [path.join(__dirname, '../scripts', script)], {
      encoding: 'utf8',
      env: { ...process.env, SEED_PASSWORD: '', SQLITE_DRIVER: 'node', SQLITE_PATH: ':memory:', DATABASE_URL: '' },
    });
    assert.notEqual(run.status, 0);
    assert.match(run.stderr, /Set SEED_PASSWORD/);
  });
}
