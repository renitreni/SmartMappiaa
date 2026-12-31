// Is a newer build live than the one running in this tab? Each build gives its
// start file a new name (/assets/index-XXXX.js), so the page itself says which
// build it is and no version number has to be kept by hand.
export function buildOf(html) {
  return /<script[^>]+src="([^"]*\/assets\/[^"]+\.js)"/.exec(html || '')?.[1] || null;
}

export async function newVersionIsLive() {
  const running = document.querySelector('script[type="module"][src*="/assets/"]')?.getAttribute('src');
  if (!running) return false; // dev server
  const res = await fetch('/', { cache: 'no-store' });
  if (!res.ok) return false;
  const live = buildOf(await res.text());
  return Boolean(live) && live !== running;
}
