const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { PAGES, describePage, renderPage, robotsTxt, sitemapXml } = require('../lib/seo');

const baseUrl = 'https://www.example.com';
const ID = '171e5072-7007-41b3-827c-8a6d1872ca66';
const SHELL = '<html><head><title>x</title>\n<meta name="description" content="y" />\n</head><body></body></html>';
const describe = (p, options = {}) => describePage(p, { baseUrl, loadRestaurant: async () => null, ...options });

test('the frontend titles match the server titles', async () => {
  const file = path.join(__dirname, '../../frontend/src/lib/pageTitles.js');
  const { PAGE_TITLES } = await import(pathToFileURL(file).href);
  assert.deepEqual(PAGE_TITLES, Object.fromEntries(Object.entries(PAGES).map(([p, v]) => [p, v.title])));
});

test('public pages have unique titles and descriptions', () => {
  const pages = Object.values(PAGES);
  assert.equal(new Set(pages.map((p) => p.title)).size, pages.length);
  assert.equal(new Set(pages.map((p) => p.description)).size, pages.length);
});

test('duplicate addresses share one canonical page', async () => {
  assert.equal((await describe('/food')).canonicalPath, '/services/food');
  assert.equal((await describe('/services/food/')).canonicalPath, '/services/food');
});

test('account pages stay out of search and unknown pages are 404', async () => {
  for (const p of ['/admin', '/profile', '/track/ABC', '/portal/login']) {
    const page = await describe(p);
    assert.equal(page.status, 200, p);
    assert.equal(page.index, false, p);
  }
  assert.equal((await describe('/no-such-page')).status, 404);
  assert.equal((await describe(`/food/r/${ID}`)).status, 404);
});

test('the shop is indexed only when it is open', async () => {
  assert.equal((await describe('/shop')).index, false);
  assert.equal((await describe('/shop', { shopEnabled: true })).index, true);
});

test('restaurant pages use the restaurant name and escape it', async () => {
  const page = await describe(`/food/r/${ID}`, {
    loadRestaurant: async () => ({ name: `A & B's </script><b>$&`, cuisine_type: 'Filipino', logo_url: '/logo.jpg' }),
  });
  const html = renderPage(SHELL, page, baseUrl);
  assert.match(html, /<title>A &amp; B's &lt;\/script&gt;&lt;b&gt;\$&amp; Menu/);
  assert.equal(html.match(/<\/script>/g).length, 1);
  assert.match(html, /og:image" content="https:\/\/www\.example\.com\/logo\.jpg"/);
});

test('a failed restaurant lookup does not become a 404', async (t) => {
  t.mock.method(console, 'error', () => {});
  const page = await describe(`/food/r/${ID}`, { loadRestaurant: async () => { throw new Error('busy'); } });
  assert.equal(page.status, 200);
});

test('robots.txt and the sitemap list the public site only', () => {
  assert.match(robotsTxt(baseUrl), /Sitemap: https:\/\/www\.example\.com\/sitemap\.xml/);
  const xml = sitemapXml(baseUrl, { restaurants: [{ id: ID }] });
  assert.match(xml, new RegExp(`/food/r/${ID}</loc>`));
  assert.doesNotMatch(xml, /services\/shop|admin|login/);
});
