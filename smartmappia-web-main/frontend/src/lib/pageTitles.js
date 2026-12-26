// Browser tab titles for in-app navigation. The server fills in the same
// titles for the first page load and for search engines (backend/lib/seo.js);
// backend/test/seo.test.js fails if the two lists differ.
const REGION = 'the Philippines';
const SITE = 'Smart Mappia';

export const PAGE_TITLES = {
  '/': `${SITE} - Airport Pick & Drop, Food & Delivery in ${REGION}`,
  '/services': `Our Services - Food, Shopping & Airport Rides | ${SITE}`,
  '/services/food': `Food Delivery in ${REGION} - Restaurants & Menus | ${SITE}`,
  '/services/shop': `Online Shopping & Groceries | ${SITE}`,
  '/services/pick-drop': `Airport Pick & Drop - Fixed-Price Rides | ${SITE}`,
  '/help-center': `Help Center | ${SITE}`,
  '/support': `Contact Support | ${SITE}`,
  '/privacy-policy': `Privacy Policy | ${SITE}`,
  '/terms-of-service': `Terms of Service | ${SITE}`,
};

const SAME_PAGE = { '/food': '/services/food', '/shop': '/services/shop' };

export function titleForPath(pathname) {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') || '/' : '/';
  return PAGE_TITLES[SAME_PAGE[path] || path] || SITE;
}
