import test from 'node:test';
import assert from 'node:assert/strict';
import { businessRow, saveBusiness, saveOwner } from '../src/portal/admin/merchantOnboarding.js';

const form = { name: ' Cafe ', lat: 24.7, lng: 46.6, is_active: true, is_featured: true };
const fields = { email: ' Owner@example.com ', full_name: 'Sam', phone: '+966 555 555 555', password: 'test-only-123' };

for (const vertical of ['food', 'shop']) {
  test(vertical + ' saves inactive first and retries the same business after a failed link', async () => {
    let creates = 0;
    let attempts = 0;
    const shop = vertical === 'shop';
    const api = {
      [shop ? 'adminShopCreateStore' : 'adminFoodCreateMerchant'](body) {
        creates++;
        assert.deepEqual(body, { ...form, name: 'Cafe', is_active: false, is_featured: false });
        return { [shop ? 'store' : 'merchant']: { id: 'saved' } };
      },
      [shop ? 'adminShopSetOwner' : 'adminFoodSetMerchantOwner'](id, body) {
        assert.equal(id, 'saved');
        assert.equal(body.email, 'owner@example.com');
        if (++attempts === 1) throw new Error('Unavailable');
        return { ownerId: 'linked' };
      },
    };
    const business = await saveBusiness(api, vertical, form);
    await assert.rejects(saveOwner(api, vertical, business, fields), /Unavailable/);
    assert.equal(business.owner, null);
    const result = await saveOwner(api, vertical, businessRow({ id: 'saved', owner_id: null }), fields);
    assert.match(result.message, /created and linked/);
    assert.equal(creates, 1);
    assert.equal(attempts, 2);
    assert.ok(!('password' in business));
  });
}

test('invalid pin, name, email, phone and password stop before the API', async () => {
  for (const lat of [null, '', 91, NaN]) {
    await assert.rejects(saveBusiness({}, 'food', { ...form, lat }), /pickup/);
  }
  await assert.rejects(saveBusiness({}, 'shop', { ...form, name: ' ' }), /name/);
  for (const key of Object.keys(fields)) {
    await assert.rejects(saveOwner({}, 'food', {}, { ...fields, [key]: ' ' }), /required|valid|characters/);
  }
});

test('existing email requires a separate confirmation that cannot follow an email edit', async () => {
  const calls = [];
  const api = { adminShopSetOwner(id, payload) {
    calls.push(payload.confirm_owner_id);
    if (payload.confirm_owner_id) return { ownerId: 'user', reusedExistingAccount: true };
    throw Object.assign(new Error('Confirm'), {
      failure_reason: 'owner_confirmation_required', details: { ownerId: 'user' },
    });
  } };
  const { confirmation } = await saveOwner(api, 'shop', { id: 's' }, fields);
  assert.deepEqual(confirmation, { email: 'owner@example.com', ownerId: 'user' });
  await saveOwner(api, 'shop', { id: 's' }, { ...fields, email: 'other@example.com' }, confirmation);
  const result = await saveOwner(api, 'shop', { id: 's' }, fields, confirmation);
  assert.match(result.message, /password reset/);
  assert.deepEqual(calls, [undefined, undefined, 'user']);
});

test('both list response shapes identify an already linked owner', async () => {
  for (const row of [{ ownerId: 'u', isActive: false }, { owner_id: 'u', is_active: false }]) {
    const business = businessRow({ ...row, ownerEmail: 'sam@example.com' });
    assert.equal(business.owner.email, 'sam@example.com');
    assert.equal(business.is_active, false);
    const api = { adminFoodSetOwnerPassword: () => ({ ok: true }) };
    assert.match((await saveOwner(api, 'food', business, fields)).message, /updated/);
  }
});
