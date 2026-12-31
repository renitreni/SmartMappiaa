import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

// The service worker and the page once used different names, so alerts that
// arrived while the site was open were dropped.
test('the page listens for the message the service worker sends', () => {
  const read = (file) => fs.readFileSync(new URL(file, import.meta.url), 'utf8');
  const sent = read('../public/sw.js').match(/postMessage\(\{ type: '(\w+)'/)[1];
  const heard = read('../src/portal/lib/useNotifications.js').match(/data\?\.type === '(\w+)'/)[1];
  assert.equal(heard, sent);
});
