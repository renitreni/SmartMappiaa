require('./helpers/pureEnv');

const test = require('node:test');
const assert = require('node:assert/strict');
const database = require('../lib/database/pool');
const repository = require('../repositories/profileRepository');

test('a new profile gets the default cash limit, and an existing one keeps its own', async (t) => {
  const query = t.mock.method(database, 'query', async () => ({ rows: [{ id: 'p-1' }] }));
  await repository.upsertProfile({ id: 'p-1', role: 'driver' });
  const [sql, values] = query.mock.calls[0].arguments;
  const [insert, update] = sql.split('DO UPDATE SET');
  assert.match(insert, /cash_owed_limit/);
  assert.equal(values.at(-1), 500);
  assert.doesNotMatch(update, /cash_owed_limit/);
});
