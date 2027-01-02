import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createDriverTracking, SEND_EVERY_MS } from '../src/portal/lib/driverTracking.js';

function setup() {
  const s = { calls: [], posts: [], token: 'joel', time: 0 };
  const plugin = {
    stop: async () => { s.calls.push('stop'); },
    start: async (options, onPosition) => { s.calls.push(options.url ? 'job' : 'online'); s.options = options; s.emit = onPosition; },
  };
  s.tracking = createDriverTracking({
    loadPlugin: async () => ({ BackgroundGeolocation: plugin }),
    getToken: () => s.token,
    endpoint: () => 'https://example.com/location',
    post: (options) => { s.posts.push(options); },
    now: () => s.time,
  });
  return s;
}

test('a job is sent by the phone itself, also while parked', async () => {
  const s = setup();
  await s.tracking.sync('job');
  assert.equal(s.options.url, 'https://example.com/location');
  assert.equal(s.options.headers.Authorization, 'Bearer joel');
  assert.equal(s.options.distanceFilter, 0);
  assert.ok(s.options.backgroundMessage);
  s.emit({ latitude: 1 });
  assert.equal(s.posts.length, 0, 'the phone already sent it');
  await s.tracking.sync('job');
  assert.deepEqual(s.calls, ['stop', 'job'], 'asking again does not restart it');
});

test('waiting for work stops when the app is closed, and sends every 8 seconds', async () => {
  const s = setup();
  await s.tracking.sync('online');
  assert.equal(s.options.url, undefined);
  s.emit({ latitude: 1 });
  s.time = SEND_EVERY_MS - 1;
  s.emit({ latitude: 2 });
  s.time = SEND_EVERY_MS;
  s.emit({ latitude: 3 });
  assert.deepEqual(s.posts.map((p) => p.data.latitude), [1, 3]);
});

test('going offline or signing out stops it', async () => {
  const s = setup();
  await s.tracking.sync('online');
  await s.tracking.sync('job');
  await s.tracking.sync(null);
  assert.deepEqual(s.calls, ['stop', 'online', 'stop', 'job', 'stop']);

  await s.tracking.sync('job');
  s.token = null;
  await s.tracking.checkLogin();
  assert.equal(s.calls.at(-1), 'stop');
  await s.tracking.sync('job');
  assert.equal(s.calls.at(-1), 'stop', 'never starts without a login');
});

test('another account on the same phone does not share as the old one', async () => {
  const s = setup();
  await s.tracking.sync('job');
  s.token = 'other';
  await s.tracking.checkLogin();
  assert.equal(s.calls.at(-1), 'stop');
});

test('reopening the app keeps a running job until the driver page knows better', async () => {
  const s = setup();
  await s.tracking.checkLogin();
  assert.deepEqual(s.calls, []);
  await s.tracking.sync(null);
  assert.deepEqual(s.calls, ['stop'], 'left over from before');
});

test('it tries again after location was switched off', async () => {
  const s = setup();
  await s.tracking.sync('job');
  s.emit(undefined, { code: 'NOT_AUTHORIZED', message: 'Location services disabled.' });
  await s.tracking.sync('job');
  assert.deepEqual(s.calls, ['stop', 'job', 'stop', 'job']);
});
