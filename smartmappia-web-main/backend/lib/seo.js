'use strict';

// Search engine basics for the single-origin deployment (app.js serves the SPA).
// The SPA shell is one HTML file, so titles, descriptions and link previews are
// filled in per page here: crawlers and link previews see them without running
// JavaScript. frontend/src/lib/pageTitles.js mirrors the titles for in-app
// navigation; test/seo.test.js fails if the two drift apart.

// The service area named in titles and descriptions. Change it here and in
// frontend/src/lib/pageTitles.js.
const REGION = 'the Philippines';
const SITE = 'Smart Mappia';
const PREVIEW_IMAGE = '/promo/all-in-one-app.png';

const PAGES = {
  '/': {
    title: `${SITE} - Airport Pick & Drop, Food & Delivery in ${REGION}`,
    description: `Book airport Pick & Drop, order food and send packages across ${REGION} with real-time tracking.`,
  },
  '/services': {
    title: `Our Services - Food, Shopping & Airport Rides | ${SITE}`,
    description: `Food delivery, shopping and airport rides across ${REGION}, all in one app.`,
  },
  '/services/food': {
    title: `Food Delivery in ${REGION} - Restaurants & Menus | ${SITE}`,
    description: `Browse restaurant menus and order food delivery across ${REGION} with live order tracking.`,
  },
  '/services/shop': {
    title: `Online Shopping & Groceries | ${SITE}`,
    description: `Shop groceries and everyday essentials from partner stores across ${REGION}.`,
    needsShop: true,
  },
  '/services/pick-drop': {
    title: `Airport Pick & Drop - Fixed-Price Rides | ${SITE}`,
    description: 'Book a door-to-terminal airport ride. See the full price before you confirm and track your driver live.',
  },
  '/help-center': {
    title: `Help Center | ${SITE}`,
    description: 'Answers about orders, airport rides, payments and your Smart Mappia account.',
  },
  '/support': {
    title: `Contact Support | ${SITE}`,
    description: 'Contact the Smart Mappia support team for help with an order, a ride or your account.',
  },
  '/privacy-policy': { title: `Privacy Policy | ${SITE}`, description: 'How Smart Mappia collects, uses and protects your data.' },
  '/terms-of-service': { title: `Terms of Service | ${SITE}`, description: 'The terms that apply when you use Smart Mappia.' },
};

// The same content at a second address: point search engines at one of them.
const CANONICAL = { '/food': '/services/food', '/shop': '/services/shop' };

// Real pages that do not belong in search results.
const PRIVATE_PAGES = new Set([
  '/login', '/signup', '/forgot-password', '/reset-password', '/home', '/notifications', '/transactions',
  '/profile', '/payment-methods', '/book', '/driver', '/merchant', '/admin', '/admin/ferdz',
  '/cookie-preferences', '/account-deletion', '/food/cart', '/food/checkout', '/food/orders',
  '/shop/cart', '/shop/checkout', '/shop/orders',
  '/portal/login', // checked by scripts/smoke-test-hostinger.sh
]);
const PRIVATE_PATTERNS = [/^\/pay\/[^/]+$/, /^\/track\/[^/]+$/, /^\/food\/track\/[^/]+$/, /^\/shop\/track\/[^/]+$/, /^\/shop\/s\/[^/]+$/];
const RESTAURANT = /^\/food\/r\/([0-9a-f-]{36})$/i;

const escapeHtml = (value) => String(value)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// "<" must not be able to close the script element.
const jsonLd = (data) => `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;

const normalisePath = (pathname) => (pathname.length > 1 ? pathname.replace(/\/+$/, '') || '/' : '/');

/** What a path should tell search engines. loadRestaurant(id) resolves to a listed restaurant or null. */
async function describePage(rawPath, { baseUrl, shopEnabled = false, loadRestaurant }) {
  const pathname = normalisePath(rawPath);
  const canonicalPath = CANONICAL[pathname] || pathname;
  const page = PAGES[canonicalPath];
  if (page) {
    const structured = canonicalPath === '/' ? {
      '@context': 'https://schema.org', '@type': 'Organization', name: SITE, url: `${baseUrl}/`, logo: `${baseUrl}/mappia-new-logo.png`,
    } : null;
    return { status: 200, ...page, canonicalPath, index: !page.needsShop || shopEnabled, structured };
  }

  const match = RESTAURANT.exec(pathname);
  if (match) {
    let restaurant;
    try {
      restaurant = await loadRestaurant(match[1].toLowerCase());
    } catch (err) {
      // A database hiccup must not turn a real page into a 404.
      console.error('seo restaurant lookup failed:', err.message);
      return { status: 200, ...PAGES['/services/food'], canonicalPath: pathname, index: true };
    }
    if (restaurant) {
      const cuisine = restaurant.cuisine_type ? `${restaurant.cuisine_type} food` : 'food';
      const image = restaurant.logo_url || null;
      return {
        status: 200,
        title: `${restaurant.name} Menu & Delivery | ${SITE}`,
        description: `See the ${restaurant.name} menu and prices, and order ${cuisine} for delivery with ${SITE}.`,
        canonicalPath: pathname,
        index: true,
        image,
        structured: {
          '@context': 'https://schema.org',
          '@type': 'Restaurant',
          name: restaurant.name,
          url: `${baseUrl}${pathname}`,
          ...(restaurant.cuisine_type ? { servesCuisine: restaurant.cuisine_type } : {}),
          ...(image ? { image: new URL(image, baseUrl).href } : {}),
          ...(restaurant.address ? { address: restaurant.address } : {}),
        },
      };
    }
  }

  const isPrivate = PRIVATE_PAGES.has(pathname) || PRIVATE_PATTERNS.some((pattern) => pattern.test(pathname));
  return {
    status: isPrivate ? 200 : 404,
    title: isPrivate ? SITE : `Page not found | ${SITE}`,
    description: PAGES['/'].description,
    canonicalPath: null,
    index: false,
  };
}

function renderPage(html, page, baseUrl) {
  const title = escapeHtml(page.title);
  const description = escapeHtml(page.description);
  const tags = [];
  if (!page.index) tags.push('<meta name="robots" content="noindex" />');
  if (page.canonicalPath) {
    const url = escapeHtml(baseUrl + page.canonicalPath);
    const image = escapeHtml(new URL(page.image || PREVIEW_IMAGE, baseUrl).href);
    tags.push(
      `<link rel="canonical" href="${url}" />`,
      '<meta property="og:type" content="website" />',
      `<meta property="og:site_name" content="${SITE}" />`,
      `<meta property="og:title" content="${title}" />`,
      `<meta property="og:description" content="${description}" />`,
      `<meta property="og:url" content="${url}" />`,
      `<meta property="og:image" content="${image}" />`,
      `<meta name="twitter:card" content="${page.image ? 'summary' : 'summary_large_image'}" />`,
    );
  }
  if (page.structured) tags.push(jsonLd(page.structured));
  // Replacement functions, so "$" in a restaurant name stays literal.
  return html
    .replace(/<title>[^<]*<\/title>/, () => `<title>${title}</title>`)
    .replace(/<meta name="description"[^>]*>/, () => `<meta name="description" content="${description}" />`)
    .replace('</head>', () => `  ${tags.join('\n    ')}\n  </head>`);
}

const robotsTxt = (baseUrl) => `User-agent: *\nAllow: /\n\nSitemap: ${baseUrl}/sitemap.xml\n`;

function sitemapXml(baseUrl, { shopEnabled = false, restaurants = [] } = {}) {
  const paths = Object.keys(PAGES).filter((p) => shopEnabled || !PAGES[p].needsShop)
    .concat(restaurants.map((r) => `/food/r/${r.id}`));
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${
    paths.map((p) => `  <url><loc>${escapeHtml(baseUrl + p)}</loc></url>`).join('\n')}\n</urlset>\n`;
}

module.exports = { PAGES, REGION, describePage, renderPage, robotsTxt, sitemapXml };
