import test from 'node:test';
import assert from 'node:assert/strict';
import { latestPosition } from '../src/portal/lib/riderPosition.js';

const fix = { lat: '0', lng: '123.1234567', at: '2026-01-01T00:00:10Z', accuracy: 8 };

test('poll and broadcast preserve precision, zero coordinates and accuracy', () => {
  assert.deepEqual(latestPosition(null, fix, 4), { ...fix, lat: 0, lng: 123.1234567, etaMinutes: 4 });
});

test('delayed or invalid updates cannot displace the latest rider', () => {
  for (const update of [{ at: '2026-01-01T00:00:01Z' }, { lat: 91 }, { lng: null }, { at: 'invalid' }]) {
    assert.equal(latestPosition(fix, { ...fix, ...update }), fix);
  }
});
