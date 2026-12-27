'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { registerOwnerRoutes } = require('../routes/ownerDetails');

function fixture() {
  const handlers = {};
  const calls = [];
  const router = {
    get: (_, ...chain) => { handlers.get = chain; },
    patch: (_, ...chain) => { handlers.patch = chain; },
  };
  const db = {
    transaction: async work => work(db),
    async query(sql, args) {
      calls.push({ sql, args });
      if (sql.includes('JOIN public.profiles')) return { rows: [{ id: 'owner', email: 'old@example.org' }] };
      return { rows: [] };
    },
  };
  registerOwnerRoutes(router, db, async () => {}, { adminEmails: [] });
  async function run(method, superAdmin, changes = {}) {
    const req = { profile: { is_super_admin: superAdmin }, params: { id: 'merchant' },
      body: { ownerId: 'owner', full_name: 'Test Owner', email: 'new@example.org', phone: '+966500000000', ...changes } };
    const res = { code: 200, set() {}, status(n) { this.code = n; return this; }, json(v) { this.data = v; } };
    const stack = [...handlers[method]];
    const next = () => stack.shift()(req, res, next);
    await next();
    return res;
  }
  return { run, calls };
}

test('regular admins cannot read or change linked owner details', async () => {
  const { run, calls } = fixture();
  for (const method of ['get', 'patch']) {
    for (const flag of [undefined, false, 0, 'true']) assert.equal((await run(method, flag)).code, 403);
  }
  assert.equal(calls.length, 0);
});

test('super admin can edit profile and sign-in email for the linked owner only', async () => {
  const { run, calls } = fixture();
  assert.equal((await run('get', true)).data.owner.id, 'owner');
  assert.equal((await run('patch', 1)).code, 200);
  const writes = calls.filter(({ sql }) => sql.startsWith('UPDATE'));
  assert.equal(writes.length, 2);
  assert.deepEqual(writes[0].args, ['new@example.org', 'owner']);
  assert.deepEqual(writes[1].args, ['Test Owner', 'new@example.org', '+966500000000', 'owner']);
});

test('stale owner, invalid contact fields and unexpected account fields cannot write', async () => {
  const { run, calls } = fixture();
  assert.equal((await run('patch', true, { ownerId: 'different' })).code, 409);
  for (const fields of [{ role: 'admin' }, { email: 'invalid' }, { phone: 'abc' }, { full_name: '' }]) {
    assert.equal((await run('patch', true, fields)).code, 400);
  }
  assert.ok(!calls.some(({ sql }) => sql.startsWith('UPDATE')));
});
