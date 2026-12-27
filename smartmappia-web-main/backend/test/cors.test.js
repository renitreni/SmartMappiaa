const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const express = require('express');
const createCors = require('../lib/cors');

async function preflight(t, configured) {
  const app = express();
  app.use(createCors(configured));
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  return async (origin) => {
    const res = await fetch(`http://127.0.0.1:${server.address().port}/api/auth/login`, {
      method: 'OPTIONS',
      headers: {
        Origin: origin,
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'content-type,authorization',
      },
    });
    return res.headers.get('access-control-allow-origin');
  };
}

test('both phone apps can log in even when CORS_ORIGINS leaves them out', async (t) => {
  const allowed = await preflight(t, 'https://www.smartmappia.com/, http://localhost');
  for (const origin of ['https://localhost', 'capacitor://localhost', 'https://www.smartmappia.com', 'http://localhost']) {
    assert.equal(await allowed(origin), origin);
  }
});

test('other sites stay blocked when CORS_ORIGINS is set', async (t) => {
  const allowed = await preflight(t, 'https://www.smartmappia.com');
  for (const origin of ['https://example.org', 'https://localhost.example.org', 'https://www.smartmappia.com.example.org']) {
    assert.equal(await allowed(origin), null);
  }
});

test('an empty list still allows every origin', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const allowed = await preflight(t, '');
  assert.equal(await allowed('https://example.org'), 'https://example.org');
});
