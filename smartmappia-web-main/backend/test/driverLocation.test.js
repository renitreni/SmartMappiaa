'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const express = require('express');
const database = require('../lib/database/pool');
const auth = require('../middleware/auth');
const driverRepository = require('../repositories/driverRepository');
const realtime = require('../lib/realtime');

const pushed = [];
realtime.pushFoodOrderStatus = (code, payload) => pushed.push({ code, ...payload });
realtime.pushShopOrderStatus = (code, payload) => pushed.push({ code, ...payload });
realtime.pushBookingStatus = (code, payload) => pushed.push({ code, ...payload });
// The real login check is tested in authSessions.test.js.
auth.requireApprovedDriver = (req, res, next) => {
  if (!req.get('authorization')) return res.status(401).json({ error: 'Please sign in' });
  req.driverId = req.get('x-driver');
  return next();
};
const routes = require('../routes/driver');
const { driverPosition } = require('../lib/tracking');
const { travelEtaMinutes, _clearEtaCache } = require('../lib/eta');
const { config } = require('../lib/config');

const realFetch = global.fetch;
const merchant = { merchant_lat: 24.7, merchant_lng: 46.7 };
const customer = { delivery_lat: 24.9, delivery_lng: 46.9 };

async function setup(t, { food = [], rides = [] } = {}) {
  pushed.length = 0;
  _clearEtaCache();
  delete process.env.MAPBOX_ACCESS_TOKEN;
  const saved = [];
  const lookups = [];
  t.mock.method(global, 'fetch', async (url, options) => {
    if (String(url).startsWith('http://127.0.0.1')) return realFetch(url, options);
    lookups.push(String(url));
    // 10 minutes to the restaurant, 30 to the customer
    const duration = String(url).includes('46.9,24.9') ? 1800 : 600;
    return { ok: true, json: async () => ({ routes: [{ geometry: 'x', distance: 1000, duration }] }) };
  });
  t.mock.method(database, 'query', async (_sql, values) => { saved.push(values); return { rows: [] }; });
  t.mock.method(driverRepository, 'activeRides', async () => rides);
  t.mock.method(driverRepository, 'activeDeliveries', async (kind) => (kind === 'food' ? food : []));
  const app = express();
  app.use(express.json());
  app.use('/driver', routes);
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const send = async (driver, body, path = '/location/native', headers = { authorization: 'Bearer x' }) => {
    const res = await fetch(`http://127.0.0.1:${server.address().port}/driver${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-driver': driver, ...headers },
      body: JSON.stringify(body),
    });
    return { status: res.status, body: await res.json() };
  };
  return { send, saved, lookups };
}

const point = (extra) => ({
  latitude: 24.65, longitude: 46.65, accuracy: 9.5, altitude: 600, altitudeAccuracy: null,
  simulated: false, speed: 10, bearing: 90, time: 1000000, source: 'native', ...extra,
});

test('the phone app format becomes a normal position', async (t) => {
  const { send, saved } = await setup(t);
  assert.equal((await send('a1', point())).status, 200);
  assert.deepEqual(saved[0], ['a1', 24.65, 46.65, 9.5, 90, 36]);
});

test('a parked phone without speed or direction is accepted', async (t) => {
  const { send, saved } = await setup(t);
  assert.equal((await send('a2', point({ speed: null, bearing: -1, accuracy: null }))).status, 200);
  assert.deepEqual(saved[0], ['a2', 24.65, 46.65, null, null, null]);
});

test('bad positions and missing logins are refused', async (t) => {
  const { send, saved } = await setup(t);
  assert.equal((await send('a3', point({ latitude: 91 }))).status, 400);
  assert.equal((await send('a3', { time: 5 })).status, 400);
  assert.equal((await send('a3', point(), '/location/native', {})).status, 401);
  assert.equal(saved.length, 0);
});

test('a late older point does not move the driver back', async (t) => {
  const { send } = await setup(t, { food: [{ order_code: 'F1', status: 'ready', delivery_status: 'assigned', ...merchant, ...customer }] });
  await send('a4', point({ time: 2000000 }));
  const late = await send('a4', point({ time: 1990000, latitude: 24.5 }));
  assert.equal(late.body.ignored, true);
  assert.equal(pushed.length, 1);
  const clockFixed = await send('a4', point({ time: 1000, latitude: 24.5 }));
  assert.equal(clockFixed.body.ignored, undefined, 'a corrected phone clock does not block it');
});

test('arrival time is for the restaurant before pickup and the customer after', async (t) => {
  const order = { order_code: 'F2', status: 'ready', delivery_status: 'assigned', ...merchant, ...customer };
  const { send } = await setup(t, { food: [order] });
  await send('a5', point());
  assert.equal(pushed[0].riderEtaMinutes, 10);
  order.delivery_status = 'picked_up';
  await send('a5', point({ time: 1010000, latitude: 24.68 }));
  assert.equal(pushed[1].riderEtaMinutes, 30);
});

test('arrival time on a ride is for the drop-off once started', async (t) => {
  const { send } = await setup(t, {
    rides: [{ booking_code: 'R1', driver_ride_status: 'started', pickup_lat: 24.7, pickup_lng: 46.7, dropoff_lat: 24.9, dropoff_lng: 46.9 }],
  });
  await send('a6', point());
  assert.equal(pushed[0].etaMinutes, 30);
});

test('a moving driver costs one route lookup per minute, not one per position', async (t) => {
  const { lookups } = await setup(t);
  const to = { lat: 24.9, lng: 46.9 };
  for (let i = 0; i < 20; i += 1) await travelEtaMinutes({ lat: 24.65 + i * 0.002, lng: 46.65 }, to, { trip: 'F3' });
  assert.equal(lookups.length, 1);
  await travelEtaMinutes({ lat: 24.65, lng: 46.65 }, { lat: 24.7, lng: 46.7 }, { trip: 'F3' });
  assert.equal(lookups.length, 2, 'a new destination asks again');
});

test('a silent driver is reported as last seen, without the old position', async (t) => {
  let minutes = 1;
  t.mock.method(database, 'query', async () => ({
    rows: [{ lat: 24.7, lng: 46.7, recorded_at: new Date(Date.now() - minutes * 60000).toISOString() }],
  }));
  assert.equal((await driverPosition('a7')).fix.lat, 24.7);
  minutes = 4;
  const silent = await driverPosition('a7');
  assert.equal(silent.fix, null);
  assert.ok(silent.lastSeenAt);
  assert.deepEqual(await driverPosition(null), { fix: null, lastSeenAt: null });
});

test('an order stays with a silent driver for 15 minutes', () => {
  assert.equal(config.dispatch.abandonMinutes, 15);
});
