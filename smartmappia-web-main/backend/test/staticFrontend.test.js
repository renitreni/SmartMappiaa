const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { once } = require('node:events');

test('single-origin mode serves the SPA and keeps unmatched API routes as JSON', async (t) => {
  const dist = fs.mkdtempSync(path.join(os.tmpdir(), 'smartmappia-dist-'));
  fs.writeFileSync(path.join(dist, 'index.html'), '<main>Smart Mappia</main>');
  fs.writeFileSync(path.join(dist, 'asset.txt'), 'static asset');

  process.env.FRONTEND_DIST_DIR = dist;
  process.env.SQLITE_PATH = ':memory:';
  process.env.SQLITE_DRIVER = 'node';

  const app = require('../app');
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.close();
    fs.rmSync(dist, { recursive: true, force: true });
  });

  const base = `http://127.0.0.1:${server.address().port}`;
  for (const route of ['/', '/portal/login']) {
    const response = await fetch(base + route);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /^text\/html/);
    assert.equal(await response.text(), '<main>Smart Mappia</main>');
  }

  const asset = await fetch(base + '/asset.txt');
  assert.equal(asset.status, 200);
  assert.equal(await asset.text(), 'static asset');

  const missingApi = await fetch(base + '/api/not-a-route');
  assert.equal(missingApi.status, 404);
  assert.match(missingApi.headers.get('content-type'), /^application\/json/);
  assert.deepEqual(await missingApi.json(), { error: 'Not found' });
});
