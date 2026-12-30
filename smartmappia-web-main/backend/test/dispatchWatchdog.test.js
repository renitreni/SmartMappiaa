'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const repository = require('../repositories/dispatchRepository');
const { config } = require('../lib/config');
const { sweepAbandonedDeliveries, sweepAbandonedShopDeliveries } = require('../lib/dispatch');

const LIMIT = config.dispatch.abandonMinutes * 60 * 1000;

for (const [kind, sweep] of [['food', sweepAbandonedDeliveries], ['shop', sweepAbandonedShopDeliveries]]) {
  test(`${kind}: a rider picked by hand gets time to open the app`, async (t) => {
    let now = Date.parse('2026-12-31T00:00:00Z');
    let seen = null; // last location sent
    let held = [{ order_id: `${kind}-1`, driver_id: 'joel' }];
    const released = [];
    t.mock.method(Date, 'now', () => now);
    t.mock.method(repository, 'abandonedDeliveries', async () => held);
    t.mock.method(repository, 'latestLocation', async () => (seen ? { recorded_at: new Date(seen).toISOString() } : null));
    // false: stop there, what happens after a release is tested elsewhere
    t.mock.method(repository, 'releaseDelivery', async (_kind, id) => { released.push(id); return false; });

    await sweep();
    now += LIMIT - 1000;
    await sweep();
    assert.deepEqual(released, [], 'not taken back while they open the app');

    seen = now; // the app is open and sending
    now += LIMIT - 1000;
    await sweep();
    assert.deepEqual(released, []);

    now += 2000; // silent for longer than the limit
    await sweep();
    assert.deepEqual(released, [`${kind}-1`], 'still taken back from a rider who went silent');

    held = [];
    await sweep();
    held = [{ order_id: `${kind}-1`, driver_id: 'joel' }];
    now += LIMIT;
    await sweep();
    assert.equal(released.length, 1, 'assigning the same rider again starts the time again');
  });
}
