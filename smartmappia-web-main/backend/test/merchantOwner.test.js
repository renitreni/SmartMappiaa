'use strict';

require('./helpers/pureEnv');
process.env.ADMIN_EMAILS = 'reserved@example.com';
const test = require('node:test');
const assert = require('node:assert/strict');
const database = require('../lib/database/pool');
const { provisionOwner } = require('../lib/merchantOwner');

const owner = { email: ' Owner@example.com ', full_name: 'Sam', phone: '555555555', password: 'test-only-123' };

// Model the transaction boundary without connecting to a real database.
function fixture(t, { profile, alreadyLinked = false, failLink = false } = {}) {
  const writes = [];
  const committed = [];
  const client = {
    async query(sql, params) {
      if (sql.startsWith('SELECT owner_id')) return { rows: [{ owner_id: null }] };
      if (sql.startsWith('SELECT id FROM public.app_users')) return { rows: profile ? [{ id: profile.id }] : [] };
      if (sql.startsWith('SELECT id, role')) return { rows: profile ? [profile] : [] };
      if (sql.startsWith('SELECT id FROM public.merchants')) return { rows: alreadyLinked ? [{ id: 'other' }] : [] };
      if (sql.startsWith('INSERT INTO public.app_users')) {
        assert.equal(params[0], 'owner@example.com');
        assert.notEqual(params[1], owner.password);
        writes.push('create');
        return { rows: [{ id: 'new' }] };
      }
      if (sql.startsWith('UPDATE public.app_users')) {
        assert.notEqual(params[1], owner.password);
        writes.push('reset');
        return { rowCount: 1 };
      }
      if (sql.startsWith('INSERT INTO public.profiles')) {
        assert.ok(params.includes('merchant'));
        writes.push('profile');
        return { rows: [{}] };
      }
      if (sql.startsWith('UPDATE public.merchants')) {
        writes.push('link');
        if (failLink) { failLink = false; return { rowCount: 0 }; }
        return { rowCount: 1 };
      }
      assert.fail('Unexpected SQL operation');
    },
  };
  t.mock.method(database, 'transaction', async (work) => {
    writes.length = 0;
    const result = await work(client);
    committed.push(...writes);
    return result;
  });
  return { writes, committed };
}

test('new owner is created, assigned merchant and linked in one transaction', async (t) => {
  const { committed } = fixture(t);
  const result = await provisionOwner('food', 'saved', owner);
  assert.deepEqual(committed, ['create', 'profile', 'link']);
  assert.deepEqual(result, { ownerId: 'new', email: 'owner@example.com', reusedExistingAccount: false });
});

test('invalid credentials are rejected before transaction', async (t) => {
  t.mock.method(database, 'transaction', () => assert.fail('Unexpected transaction'));
  for (const fields of [{ email: 'bad' }, { password: 'short' }]) {
    assert.equal((await provisionOwner('food', 'saved', { ...owner, ...fields })).status, 400);
  }
});

test('existing owner requires matching confirmation before any write', async (t) => {
  const { writes, committed } = fixture(t, { profile: { id: 'existing', role: 'passenger' } });
  for (const confirm_owner_id of [undefined, 'wrong']) {
    const result = await provisionOwner('shop', 'saved', { ...owner, confirm_owner_id });
    assert.equal(result.status, 409);
    assert.equal(result.failure_reason, 'owner_confirmation_required');
    assert.equal(result.details.ownerId, 'existing');
    assert.deepEqual(writes, []);
  }
  const result = await provisionOwner('shop', 'saved', { ...owner, confirm_owner_id: 'existing' });
  assert.equal(result.reusedExistingAccount, true);
  assert.deepEqual(committed, ['reset', 'profile', 'link']);
});

test('confirmation cannot override a staff profile or reserved email', async (t) => {
  const { writes } = fixture(t, { profile: { id: 'staff', role: 'admin' } });
  assert.equal((await provisionOwner('food', 'saved', { ...owner, confirm_owner_id: 'staff' })).status, 403);
  t.mock.method(database, 'transaction', () => assert.fail('Reserved address reached database'));
  assert.equal((await provisionOwner('shop', 'saved', { ...owner, email: 'reserved@example.com' })).status, 403);
  assert.deepEqual(writes, []);
});

test('owner of another business is refused before reset', async (t) => {
  const { writes } = fixture(t, { profile: { id: 'u', role: 'merchant' }, alreadyLinked: true });
  assert.equal((await provisionOwner('shop', 'saved', { ...owner, confirm_owner_id: 'u' })).status, 409);
  assert.deepEqual(writes, []);
});

test('failed final link rolls back account changes and permits retry', async (t) => {
  const { committed } = fixture(t, { failLink: true, profile: { id: 'u', role: 'passenger' } });
  const fields = { ...owner, confirm_owner_id: 'u' };
  await assert.rejects(provisionOwner('shop', 'saved', fields), /link failed/);
  assert.deepEqual(committed, []);
  await provisionOwner('shop', 'saved', fields);
  assert.deepEqual(committed, ['reset', 'profile', 'link']);
});
