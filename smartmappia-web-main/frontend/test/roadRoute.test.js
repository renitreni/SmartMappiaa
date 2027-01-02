import assert from 'node:assert/strict';
import { test } from 'node:test';
import { needsRoute, trimRoute } from '../src/portal/lib/roadRoute.js';

// About 10 km east, then 5 km north, in Riyadh.
const start = { lat: 24.7, lng: 46.6 };
const corner = { lat: 24.7, lng: 46.7 };
const end = { lat: 24.745, lng: 46.7 };
const route = { coords: [start, corner, end], distanceKm: 15, durationMin: 30 };

test('the line starts at the driver and gets shorter', () => {
  const halfway = { lat: 24.7001, lng: 46.65 };
  const { route: left, offKm } = trimRoute(route, halfway);
  assert.ok(offKm < 0.02);
  assert.deepEqual(left.coords[0], halfway);
  assert.deepEqual(left.coords.slice(-2), [corner, end]);
  assert.ok(left.distanceKm > 9.5 && left.distanceKm < 10.5);
  assert.ok(left.durationMin >= 19 && left.durationMin <= 21);
});

test('driving along the route needs one lookup', () => {
  let last = null;
  let lookups = 0;
  for (let i = 0; i <= 100; i += 1) {
    const from = { lat: 24.7, lng: 46.6 + i * 0.001 };
    if (needsRoute({ last, toKey: 'home', from, route: last && route })) { lookups += 1; last = { from, toKey: 'home' }; }
  }
  assert.equal(lookups, 1);
});

test('leaving the route or a new destination asks again', () => {
  const last = { from: start, toKey: 'restaurant' };
  const from = { lat: 24.71, lng: 46.65 };
  assert.equal(needsRoute({ last, toKey: 'restaurant', from, route }), true);
  assert.equal(needsRoute({ last, toKey: 'home', from: start, route }), true);
});

test('parked away from the road does not ask over and over', () => {
  const parked = { lat: 24.702, lng: 46.6 };
  assert.equal(needsRoute({ last: { from: parked, toKey: 'home' }, toKey: 'home', from: parked, route }), false);
});

test('a failed lookup is tried again after 100 metres', () => {
  const last = { from: start, toKey: 'home' };
  assert.equal(needsRoute({ last, toKey: 'home', from: { lat: 24.7, lng: 46.6005 }, route: null }), false);
  assert.equal(needsRoute({ last, toKey: 'home', from: { lat: 24.7, lng: 46.602 }, route: null }), true);
});
